import { inflate } from 'pako';

import { ImportCandidateRow } from '@/features/import-export/excelParser';
import { parseFlexibleDate } from '@/utils/date';
import { cleanText, parseAttendanceStatus } from '@/utils/normalize';

export interface PdfExtractionResult {
  isLikelyScanned: boolean;
  extractedLines: string[];
  candidates: ImportCandidateRow[];
  warning: string | null;
}

function decodePdfLiteralString(raw: string): string {
  // Handle UTF-16BE hex string or BOM if passed without parentheses
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === 'n') {
        out += '\n';
        i++;
      } else if (next === 'r') {
        out += '\r';
        i++;
      } else if (next === 't') {
        out += '\t';
        i++;
      } else if (next === '(' || next === ')' || next === '\\') {
        out += next;
        i++;
      } else if (/[0-7]/.test(next)) {
        const oct = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)?.[0] ?? next;
        out += String.fromCharCode(parseInt(oct, 8));
        i += oct.length;
      } else {
        out += next;
        i++;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

function decodeHexPdfString(hex: string): string {
  const cleanHex = hex.replace(/\s+/g, '');
  if (cleanHex.startsWith('FEFF') || cleanHex.startsWith('feff')) {
    let text = '';
    for (let i = 4; i + 3 < cleanHex.length; i += 4) {
      const code = parseInt(cleanHex.slice(i, i + 4), 16);
      if (Number.isFinite(code) && code > 0) {
        text += String.fromCharCode(code);
      }
    }
    return text;
  }

  let text = '';
  for (let i = 0; i + 1 < cleanHex.length; i += 2) {
    const code = parseInt(cleanHex.slice(i, i + 2), 16);
    if (code >= 32 && code <= 126) {
      text += String.fromCharCode(code);
    }
  }
  return text;
}

function extractTextOperators(contentStream: string): string[] {
  const chunks: string[] = [];
  const btBlocks = contentStream.match(/BT[\s\S]*?ET/g) ?? [contentStream];

  for (const block of btBlocks) {
    const lines: string[] = [];
    // Match (...) Tj or [...] TJ or <hex> Tj
    const tokenRegex = /(\((?:\\.|[^\\)])*\)|<([0-9A-Fa-f\s]+)>)\s*Tj|\[([\s\S]*?)\]\s*TJ/g;
    let match: RegExpExecArray | null;
    while ((match = tokenRegex.exec(block)) !== null) {
      if (match[1]) {
        if (match[1].startsWith('(')) {
          lines.push(decodePdfLiteralString(match[1].slice(1, -1)));
        } else if (match[2]) {
          lines.push(decodeHexPdfString(match[2]));
        }
      } else if (match[3]) {
        const inner = match[3];
        const innerRegex = /\((?:\\.|[^\\)])*\)|<([0-9A-Fa-f\s]+)>/g;
        let innerMatch: RegExpExecArray | null;
        let joined = '';
        while ((innerMatch = innerRegex.exec(inner)) !== null) {
          const token = innerMatch[0];
          if (token.startsWith('(')) {
            joined += decodePdfLiteralString(token.slice(1, -1));
          } else if (innerMatch[1]) {
            joined += decodeHexPdfString(innerMatch[1]);
          }
        }
        if (joined) lines.push(joined);
      }
    }

    const nonEmptyLines = lines.map(cleanText).filter(Boolean);
    if (nonEmptyLines.length > 0) {
      chunks.push(...nonEmptyLines);
    }
  }

  return chunks;
}

function bytesToLatin1(bytes: Uint8Array): string {
  let result = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    result += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return result;
}

/**
 * Attempts offline text extraction from text-based PDFs (uncompressed or FlateDecode).
 * Scanned image PDFs cannot be extracted without OCR and will be flagged honestly.
 */
export function extractAttendanceFromPdfBytes(
  bytes: Uint8Array,
  fallbackDate?: string
): PdfExtractionResult {
  const rawString = bytesToLatin1(bytes);
  if (!rawString.startsWith('%PDF-')) {
    throw new Error('The selected file does not appear to be a valid PDF document.');
  }

  const extractedLines: string[] = [];
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;

  while ((match = streamRegex.exec(rawString)) !== null) {
    const streamBody = match[1];
    const streamBytes = new Uint8Array(streamBody.length);
    for (let i = 0; i < streamBody.length; i++) {
      streamBytes[i] = streamBody.charCodeAt(i) & 0xff;
    }

    let decodedText = '';
    try {
      const inflated = inflate(streamBytes);
      decodedText = new TextDecoder('utf-8', { fatal: false }).decode(inflated);
    } catch {
      decodedText = streamBody;
    }

    if (decodedText.includes('Tj') || decodedText.includes('TJ')) {
      const chunks = extractTextOperators(decodedText);
      for (const chunk of chunks) {
        const subLines = chunk
          .split(/\r?\n/)
          .map(cleanText)
          .filter((l) => l.length > 0);
        extractedLines.push(...subLines);
      }
    }
  }

  if (extractedLines.length === 0) {
    return {
      isLikelyScanned: true,
      extractedLines: [],
      candidates: [],
      warning:
        'No extractable text was found in this PDF. It appears to be a scanned image PDF or uses unsupported font encoding. Automatic scanned-PDF OCR is not included in this offline release — please use Excel import or manual entry.',
    };
  }

  const candidates = parseLinesToCandidates(extractedLines, fallbackDate);

  return {
    isLikelyScanned: false,
    extractedLines,
    candidates,
    warning:
      candidates.length === 0
        ? 'Text was extracted from the PDF, but attendance rows could not be automatically structured. Review the extracted lines below or use Excel import.'
        : null,
  };
}

export function parseLinesToCandidates(
  lines: string[],
  fallbackDate?: string
): ImportCandidateRow[] {
  const candidates: ImportCandidateRow[] = [];
  let activeDate = fallbackDate && parseFlexibleDate(fallbackDate) ? fallbackDate : null;

  for (let i = 0; i < lines.length; i++) {
    const line = cleanText(lines[i]);
    if (!line) continue;

    // Update activeDate if line itself contains a recognizable standalone/header date
    const dateMatch = line.match(
      /(\d{4}[-/]\d{2}[-/]\d{2}|\d{1,2}[-/]\d{1,2}[-/]\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/
    );
    const matchedIso = dateMatch ? parseFlexibleDate(dateMatch[1]) : null;
    if (matchedIso && line.length <= 40 && !/(present|absent|\bp\b|\ba\b)/i.test(line)) {
      activeDate = matchedIso;
      continue;
    }

    // Try splitting by common delimiters: |, tab, comma, semicolon, or multiple spaces
    const parts = line
      .split(/\s*\|\s*|\t|,|;|\s{2,}/)
      .map(cleanText)
      .filter(Boolean);

    let rowDate = matchedIso ?? activeDate;
    let status: 'present' | 'absent' | null = null;
    let nameParts: string[] = [];

    if (parts.length >= 2) {
      for (const part of parts) {
        const asDate = parseFlexibleDate(part);
        const asStatus = parseAttendanceStatus(part);
        if (asDate) {
          if (!rowDate) {
            rowDate = asDate;
          }
        } else if (asStatus === 'present' || asStatus === 'absent') {
          status = asStatus;
        } else if (!/^\d{1,3}$/.test(part)) {
          // Skip leading serial numbers like "1", "2"
          nameParts.push(part);
        }
      }
    } else {
      // Single-line pattern like "Ahmed Ali - Present" or "Ahmed Ali Present"
      const trailingStatus = line.match(/\b(present|absent|p|a)\s*$/i);
      if (trailingStatus) {
        const parsed = parseAttendanceStatus(trailingStatus[1]);
        if (parsed === 'present' || parsed === 'absent') {
          status = parsed;
          const withoutStatus = line.slice(0, trailingStatus.index).replace(/[-–:|]+$/, '');
          const withoutDate = dateMatch ? withoutStatus.replace(dateMatch[0], '') : withoutStatus;
          const cleanedName = cleanText(withoutDate.replace(/^\d+[.)]\s*/, ''));
          if (cleanedName) nameParts = [cleanedName];
        }
      }
    }

    const studentName = cleanText(nameParts.join(' '));
    if (rowDate && status && studentName.length >= 2) {
      candidates.push({
        rowNumber: i + 1,
        sourceLabel: `PDF Line ${i + 1}`,
        attendanceDate: rowDate,
        studentName,
        status,
        note: null,
      });
    }
  }

  return candidates;
}
