import * as XLSX from 'xlsx';

import { BRANDING } from '@/constants/branding';
import { AttendanceReport } from '@/services/ReportService';
import { formatDisplayDate, nowIsoTimestamp } from '@/utils/date';
import { formatPercentage } from '@/utils/stats';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildExcelWorkbook(report: AttendanceReport): XLSX.WorkBook {
  const workbook = XLSX.utils.book_new();
  const generatedAt = nowIsoTimestamp().slice(0, 19).replace('T', ' ');

  // 1. Summary Sheet
  const summaryRows: (string | number)[][] = [
    [BRANDING.mosqueNameEnglish, BRANDING.mosqueNameUrdu],
    [BRANDING.programNameEnglish, BRANDING.programNameUrdu],
    ['Report Title', report.title],
    ['Period', report.periodLabel],
    ['Generated At (UTC)', generatedAt],
    [],
    ['Metric', 'Value'],
    ['Sessions Count', report.sessionsCount],
    ['Total Present', report.presentCount],
    ['Total Absent', report.absentCount],
    ['Total Not Recorded', report.notRecordedCount],
    ['Attendance Percentage', formatPercentage(report.attendancePercentage)],
  ];
  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 30 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');

  // 2. Attendance Sheet
  const attendanceHeader = ['Date', 'Student Name', 'Guardian Name', 'Status', 'Note'];
  const attendanceRows: (string | number)[][] = [
    [
      `${BRANDING.mosqueNameEnglish} (${BRANDING.mosqueNameUrdu}) — ${BRANDING.programNameEnglish}`,
      '',
      '',
      '',
      '',
    ],
    [`Period: ${report.periodLabel}`, '', '', '', ''],
    attendanceHeader,
    ...report.records.map((rec) => [
      rec.attendanceDate,
      rec.studentName,
      rec.guardianName ?? '',
      rec.status === 'present' ? 'Present' : 'Absent',
      rec.note ?? '',
    ]),
  ];
  const attendanceSheet = XLSX.utils.aoa_to_sheet(attendanceRows);
  attendanceSheet['!cols'] = [
    { wch: 14 },
    { wch: 26 },
    { wch: 22 },
    { wch: 12 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(workbook, attendanceSheet, 'Attendance');

  // 3. Student Summary Sheet
  const studentHeader = [
    'Student Name',
    'Guardian Name',
    'Status',
    'Present',
    'Absent',
    'Total Recorded',
    'Attendance %',
  ];
  const studentRows: (string | number)[][] = [
    [
      `${BRANDING.mosqueNameEnglish} (${BRANDING.mosqueNameUrdu}) — Student Summary`,
      '',
      '',
      '',
      '',
      '',
      '',
    ],
    studentHeader,
    ...report.studentSummaries.map((item) => [
      item.studentName,
      item.guardianName ?? '',
      item.isActive ? 'Active' : 'Archived',
      item.presentCount,
      item.absentCount,
      item.totalRecorded,
      formatPercentage(item.attendancePercentage),
    ]),
  ];
  const studentSheet = XLSX.utils.aoa_to_sheet(studentRows);
  studentSheet['!cols'] = [
    { wch: 26 },
    { wch: 22 },
    { wch: 12 },
    { wch: 10 },
    { wch: 10 },
    { wch: 16 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(workbook, studentSheet, 'Student Summary');

  return workbook;
}

export function buildReportHtml(
  report: AttendanceReport,
  options: { landscape?: boolean } = {}
): string {
  const generatedDate = new Date().toLocaleString();
  const pageSize = options.landscape ? 'A4 landscape' : 'A4 portrait';

  const summaryTableRows = report.studentSummaries
    .map(
      (item, index) => `
      <tr>
        <td>${index + 1}</td>
        <td><strong>${escapeHtml(item.studentName)}</strong>${item.isActive ? '' : ' <span class="muted">(Archived)</span>'}</td>
        <td>${escapeHtml(item.guardianName ?? '—')}</td>
        <td class="num present-text">${item.presentCount}</td>
        <td class="num absent-text">${item.absentCount}</td>
        <td class="num">${item.totalRecorded}</td>
        <td class="num"><strong>${escapeHtml(formatPercentage(item.attendancePercentage))}</strong></td>
      </tr>`
    )
    .join('');

  const detailTableRows = report.records
    .map(
      (rec, index) => `
      <tr>
        <td>${index + 1}</td>
        <td>${escapeHtml(formatDisplayDate(rec.attendanceDate))}</td>
        <td><strong>${escapeHtml(rec.studentName)}</strong></td>
        <td>
          <span class="badge ${rec.status === 'present' ? 'badge-present' : 'badge-absent'}">
            ${rec.status === 'present' ? 'Present' : 'Absent'}
          </span>
        </td>
        <td>${escapeHtml(rec.note ?? '—')}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(BRANDING.appName)}</title>
  <style>
    @page {
      size: ${pageSize};
      margin: 14mm;
    }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans Arabic", sans-serif;
      color: #132019;
      margin: 0;
      padding: 0;
      font-size: 12px;
      line-height: 1.45;
    }
    .header {
      background: #0F5132;
      color: #FFFFFF;
      padding: 16px 20px;
      border-radius: 10px;
      border-bottom: 4px solid #B8860B;
      margin-bottom: 14px;
    }
    .header-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .urdu-title {
      font-size: 24px;
      font-weight: 700;
      direction: rtl;
      text-align: right;
      unicode-bidi: isolate;
      margin: 0 0 4px 0;
    }
    .english-title {
      font-size: 18px;
      font-weight: 700;
      margin: 0;
    }
    .program-pill {
      display: inline-block;
      background: #FAF5E8;
      color: #0F5132;
      padding: 4px 10px;
      border-radius: 999px;
      font-weight: 700;
      font-size: 11px;
    }
    .meta {
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      background: #FAF5E8;
      border: 1px solid #E9DFC4;
      border-radius: 8px;
      padding: 10px 14px;
      margin-bottom: 14px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 16px;
    }
    .kpi {
      border: 1px solid #DCE3DD;
      border-radius: 8px;
      padding: 10px 12px;
      background: #FFFFFF;
    }
    .kpi-value {
      font-size: 20px;
      font-weight: 800;
      margin-bottom: 2px;
    }
    .kpi-label {
      font-size: 11px;
      color: #4E5F55;
      font-weight: 600;
    }
    h2 {
      font-size: 14px;
      color: #0F5132;
      margin: 16px 0 8px 0;
      border-bottom: 1px solid #DCE3DD;
      padding-bottom: 4px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 14px;
    }
    thead {
      display: table-header-group;
    }
    tr {
      page-break-inside: avoid;
    }
    th, td {
      border: 1px solid #DCE3DD;
      padding: 6px 8px;
      text-align: left;
      vertical-align: middle;
    }
    th {
      background: #E6F2EC;
      color: #0F5132;
      font-weight: 700;
      font-size: 11px;
    }
    .num {
      text-align: right;
    }
    .present-text { color: #157347; font-weight: 700; }
    .absent-text { color: #C0392B; font-weight: 700; }
    .muted { color: #6C757D; font-size: 10px; }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
    }
    .badge-present { background: #E6F4EC; color: #0F5132; }
    .badge-absent { background: #FDECEC; color: #922B21; }
    .footer {
      margin-top: 18px;
      font-size: 10px;
      color: #52635A;
      border-top: 1px solid #DCE3DD;
      padding-top: 8px;
      display: flex;
      justify-content: space-between;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="header-top">
      <div>
        <span class="program-pill">${escapeHtml(BRANDING.programNameEnglish)} • <span dir="rtl" lang="ur">${escapeHtml(BRANDING.programNameUrdu)}</span></span>
        <p class="english-title" style="margin-top: 8px;">${escapeHtml(BRANDING.mosqueNameEnglish)}</p>
      </div>
      <div dir="rtl" lang="ur">
        <p class="urdu-title">${escapeHtml(BRANDING.mosqueNameUrdu)}</p>
        <div style="text-align: right; font-size: 12px; color: #FAF5E8;">${escapeHtml(BRANDING.programNameUrdu)}</div>
      </div>
    </div>
  </div>

  <div class="meta">
    <div><strong>Report:</strong> ${escapeHtml(report.title)}</div>
    <div><strong>Period:</strong> ${escapeHtml(report.periodLabel)}</div>
    <div><strong>Generated:</strong> ${escapeHtml(generatedDate)}</div>
  </div>

  <div class="kpi-grid">
    <div class="kpi">
      <div class="kpi-value present-text">${report.presentCount}</div>
      <div class="kpi-label">Total Present</div>
    </div>
    <div class="kpi">
      <div class="kpi-value absent-text">${report.absentCount}</div>
      <div class="kpi-label">Total Absent</div>
    </div>
    <div class="kpi">
      <div class="kpi-value">${report.notRecordedCount}</div>
      <div class="kpi-label">Not Recorded</div>
    </div>
    <div class="kpi">
      <div class="kpi-value" style="color: #0F5132;">${escapeHtml(formatPercentage(report.attendancePercentage))}</div>
      <div class="kpi-label">Attendance % (Present / Recorded)</div>
    </div>
  </div>

  ${
    report.studentSummaries.length > 0
      ? `<h2>Student Summary</h2>
  <table>
    <thead>
      <tr>
        <th style="width: 36px;">#</th>
        <th>Student Name</th>
        <th>Guardian</th>
        <th class="num">Present</th>
        <th class="num">Absent</th>
        <th class="num">Recorded</th>
        <th class="num">Attendance %</th>
      </tr>
    </thead>
    <tbody>${summaryTableRows}</tbody>
  </table>`
      : ''
  }

  <h2>Attendance Records (${report.records.length})</h2>
  ${
    report.records.length > 0
      ? `<table>
    <thead>
      <tr>
        <th style="width: 36px;">#</th>
        <th>Date</th>
        <th>Student Name</th>
        <th>Status</th>
        <th>Note</th>
      </tr>
    </thead>
    <tbody>${detailTableRows}</tbody>
  </table>`
      : '<p class="muted">No attendance records recorded in this period.</p>'
  }

  <div class="footer">
    <span>${escapeHtml(BRANDING.appName)}</span>
    <span>Note: Unrecorded entries are excluded from attendance percentage denominator.</span>
  </div>
</body>
</html>`;
}
