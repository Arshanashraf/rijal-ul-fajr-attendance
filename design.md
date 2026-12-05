# Rijal-ul-Fajr Attendance App --- System Design

**Product:** Rijal-ul-Fajr (رجال الفجر) Children's Fajr Attendance\
**Platform:** Android-first React Native application, built with Expo\
**Budget target:** PKR 0 recurring infrastructure cost\
**Architecture:** Offline-first, local-first, single-device MVP

## 1. Product goals

Build a simple, reliable attendance application for recording children's
attendance at Fajr prayer.

The main workflow must take only a few taps:

1.  Open the app.
2.  Select or confirm the attendance date (default: today).
3.  See the active student list.
4.  Mark students Present or Absent.
5.  Save attendance.
6.  Export a report when needed.

The app must work without internet access. It must never require an
account, paid API, subscription, cloud database, or hosted backend for
its core features.

## 2. Scope

### MVP features

-   Dashboard with today's attendance summary.
-   Student CRUD: add, edit, archive/deactivate, search and view.
-   Daily attendance with Present and Absent statuses.
-   Bulk actions: Mark all present, Mark all absent, and Clear
    selections, with confirmation where appropriate.
-   Attendance history by date, month and student.
-   Attendance reports and percentage calculations.
-   Excel export (`.xlsx`) and PDF export.
-   Excel import for historical attendance.
-   Import preview, validation, duplicate detection and confirmation
    before database changes.
-   Backup and restore of app data.
-   Offline operation.
-   Basic local app lock/PIN as an optional privacy feature.

### Explicitly out of scope for the first release

-   Cloud synchronization or multi-device real-time updates.
-   Paid APIs or services.
-   Online accounts and authentication servers.
-   Push notifications.
-   GPS, location tracking, photographs or unnecessary child data.
-   Automatic OCR of scanned attendance sheets as a required feature.

## 3. Zero-cost technology choices

  ------------------------------------------------------------------------
  Layer                   Technology               Purpose
  ----------------------- ------------------------ -----------------------
  Mobile app              React Native + Expo      Android application

  Language                TypeScript               Type safety

  Navigation              Expo Router              Screen navigation

  Local database          `expo-sqlite`            Persistent offline
                                                   storage

  Forms                   React Hook Form + Zod    Form handling and
                                                   validation

  Excel                   SheetJS (`xlsx`)         Read and write workbook
                                                   files

  PDF                     `expo-print`             Generate PDF reports
                                                   from HTML

  File selection          `expo-document-picker`   Select import and
                                                   backup files

  File operations         `expo-file-system`       Read/write files

  Sharing                 `expo-sharing`           Share exported reports

  Dates                   `date-fns`               Date formatting and
                                                   calculations

  Icons                   `@expo/vector-icons`     Interface icons

  Tests                   Jest + React Native      Unit and component
                          Testing Library          tests

  Source control          Git + GitHub             Version control
  ------------------------------------------------------------------------

Check current Expo SDK compatibility and package installation
instructions before installing libraries. Prefer `npx expo install` for
Expo-compatible native packages.

**Cost note:** These tools can be used without paid infrastructure.
Publishing on Google Play requires a one-time developer registration
fee; Apple App Store distribution requires a paid Apple Developer
membership. Direct Android APK distribution can avoid the Google Play
registration fee. Development and local testing can be done without
those store memberships.

## 4. Architecture

Use a local-first layered architecture. UI components must not execute
SQL directly.

``` text
┌───────────────────────────────────────────────┐
│                React Native UI                │
│ Dashboard | Students | Attendance | Reports   │
└───────────────────────┬───────────────────────┘
                        │
┌───────────────────────▼───────────────────────┐
│                Application Layer              │
│ StudentService | AttendanceService            │
│ ReportService | ImportExportService            │
│ BackupService                                  │
└───────────────────────┬───────────────────────┘
                        │
┌───────────────────────▼───────────────────────┐
│                 Repository Layer              │
│ StudentRepository | AttendanceRepository      │
│ SessionRepository                              │
└───────────────────────┬───────────────────────┘
                        │
┌───────────────────────▼───────────────────────┐
│                 SQLite Database               │
│ students | attendance_sessions | attendance    │
│ app_settings                                  │
└───────────────────────────────────────────────┘

External files:
Excel import/export | PDF generation | JSON backup/restore
```

### Architecture rules

-   SQLite is the single source of truth.
-   Use repositories for all database access.
-   Use services for business rules and workflows.
-   Keep screens focused on presentation and user interaction.
-   Use transactions when saving a complete attendance session or
    importing records.
-   Do not add a backend just to make the app appear more scalable.
-   Design interfaces so a future optional sync layer could be added
    without rewriting business logic, but do not implement sync in the
    MVP.

## 5. Database design

Use SQLite with foreign keys enabled. Store dates as ISO `YYYY-MM-DD`
text in the local device's chosen calendar/time-zone context. Store
timestamps in ISO 8601 format.

### `students`

  Column          Type      Rules
  --------------- --------- -----------------------------------
  id              TEXT      Primary key, UUID
  full_name       TEXT      Required
  guardian_name   TEXT      Optional
  notes           TEXT      Optional; avoid sensitive details
  is_active       INTEGER   1 active, 0 archived
  created_at      TEXT      Required ISO timestamp
  updated_at      TEXT      Required ISO timestamp

Do not permanently delete a student who has attendance history. Archive
the student instead so old reports remain correct.

### `attendance_sessions`

One session represents attendance for one date.

  Column            Type   Rules
  ----------------- ------ ------------------------
  id                TEXT   Primary key, UUID
  attendance_date   TEXT   Required, unique
  notes             TEXT   Optional
  created_at        TEXT   Required ISO timestamp
  updated_at        TEXT   Required ISO timestamp

### `attendance`

  Column       Type   Rules
  ------------ ------ ------------------------------------
  id           TEXT   Primary key, UUID
  session_id   TEXT   Foreign key to attendance_sessions
  student_id   TEXT   Foreign key to students
  status       TEXT   `present` or `absent`
  note         TEXT   Optional
  created_at   TEXT   Required ISO timestamp
  updated_at   TEXT   Required ISO timestamp

Add a unique constraint on `(session_id, student_id)` to prevent
duplicate attendance for one student in one session.

### `app_settings`

  Column   Type   Rules
  -------- ------ -------------
  key      TEXT   Primary key
  value    TEXT   Required

Use this for preferences such as theme, report title, and optional local
lock configuration. Never store plaintext passwords.

### Important database rules

-   Enable `PRAGMA foreign_keys = ON`.
-   Create indexes for `attendance_sessions.attendance_date`,
    `attendance.student_id`, and `attendance.session_id`.
-   Use database migrations with version tracking.
-   Seed no fake student data in production.
-   Preserve historical attendance when a student is archived.
-   Define how an attendance session treats students added after that
    date. Recommended: reports for a date include only students
    explicitly recorded in that session; do not silently assume newly
    added students were absent in historical sessions.

## 6. Attendance business rules

-   One attendance session per date.
-   One record per student per session.
-   A student can be marked `present` or `absent`.
-   A session may remain a draft until the user saves/finalizes it.
-   The user can edit a saved session, with a visible indication that it
    was changed.
-   Inactive students are hidden from new attendance lists by default
    but remain visible in historical reports.
-   Never silently convert a missing attendance record into an absence.
-   Display three distinct counts where relevant: Present, Absent, and
    Not recorded.
-   Attendance percentage = Present / (Present + Absent) × 100. Exclude
    Not recorded entries from the denominator.
-   Confirm destructive actions and show clear success/error messages.

## 7. Main screens

### 7.1 Dashboard

Show: - Today's date. - Total active students. - Present count. - Absent
count. - Not recorded count. - Today's attendance percentage. - Primary
action: Take Attendance. - Shortcuts: Students, History, Reports,
Import/Export.

### 7.2 Students

-   Search by student name.
-   Add student form.
-   Edit student details.
-   Archive/deactivate student.
-   Student detail with attendance summary and history.
-   Confirm archive action.

### 7.3 Take Attendance

-   Date picker, defaulting to today.
-   Search/filter students.
-   Student rows with clear Present and Absent controls.
-   Visible counts for present, absent and not recorded.
-   Mark all present action.
-   Save attendance action.
-   Warn before leaving with unsaved changes.
-   Avoid requiring a separate screen for each student.

### 7.4 Attendance History

-   Calendar or date-grouped list.
-   Monthly summary.
-   Open a date to review or edit attendance.
-   Filter by student.
-   Clearly distinguish no session from a session with zero recorded
    entries.

### 7.5 Reports

-   Daily report.
-   Monthly report.
-   Per-student report.
-   Date range report.
-   Present/absent totals and percentage.
-   Export as Excel or PDF.
-   Allow the user to preview a report before sharing.

### 7.6 Import and Backup

-   Import historical Excel workbook.
-   Preview detected columns and sample rows.
-   Map columns if headers differ.
-   Validate all rows before import.
-   Show errors and duplicates.
-   Require explicit confirmation.
-   Export full JSON backup.
-   Restore backup only after validation and confirmation.

## 8. Excel import/export design

### Recommended workbook format

Use a workbook with a `Students` sheet and an `Attendance` sheet.

`Students` columns: - `student_name` - `guardian_name` (optional) -
`active` (optional)

`Attendance` columns: - `attendance_date` (YYYY-MM-DD) -
`student_name` - `status` (`Present` or `Absent`) - `note` (optional)

The importer should also support a simple wide-format attendance sheet
where the first column is the student name and remaining columns are
dates, with cells containing values such as `P`, `Present`, `A`, or
`Absent`. Provide a column/header mapping step rather than assuming
every old sheet uses the same format.

### Import pipeline

``` text
Select file
   ↓
Check file type and size
   ↓
Parse workbook
   ↓
Preview rows and detected columns
   ↓
Normalize dates, names and statuses
   ↓
Validate required values
   ↓
Detect duplicate rows and unknown students
   ↓
Show import summary and issues
   ↓
User confirms
   ↓
Write in SQLite transaction
   ↓
Show imported / skipped / failed counts
```

-   Never import silently.
-   Never overwrite existing attendance without telling the user.
-   Provide duplicate policies: skip duplicates by default; allow an
    explicitly confirmed update mode.
-   Match students using normalized names only as a suggestion. If names
    are ambiguous, ask the user to map them.
-   Preserve the original file unchanged.
-   Keep an import summary for the user.

### PDF import limitations

PDF is a presentation format, not a reliable structured data format. For
the MVP, generate clean PDFs for reports, but make Excel the preferred
historical import format. If PDF import is included, support text-based
PDFs only where extraction is reliable and always show a review/mapping
screen before saving. Scanned PDFs require OCR, which may be unreliable
and should be treated as a later optional feature. Do not claim that
every PDF can be imported automatically.

## 9. PDF and Excel report output

### PDF

Generate a print-friendly report containing: - Mohammadi Jamia Masjid (محمدی جامع مسجد) as the mosque heading, followed by Rijal-ul-Fajr (رجال الفجر) as the attendance program name. -
Report type and date/date range. - Student names. - Present/Absent
status. - Summary counts and percentage. - Generated date. - Page
numbers where practical.

Use readable typography, repeated table headers, and landscape
orientation for wide monthly reports.

### Excel

Generate a workbook with: - `Summary` sheet. - `Attendance` sheet. -
Optional `Student Summary` sheet.

Use clear headers, frozen header rows where supported, date formats, and
consistent status labels. Avoid macros.

## 10. Backup and restore

-   Provide a full JSON backup containing a schema version, export
    timestamp, students, sessions, attendance and settings that are safe
    to export.
-   Validate JSON structure and version before restore.
-   Preview record counts before restore.
-   Recommend making a backup of current data before replacing it.
-   Make restore atomic using a transaction where possible.
-   Do not include secrets or PIN values in exported backups.
-   Explain that uninstalling the app or losing the device can remove
    local data unless the user has exported a backup.

## 11. Privacy and security

This app stores information about children. Collect only what is
necessary.

-   Prefer student name only; guardian name is optional.
-   Do not collect date of birth, home address, phone number,
    photographs, GPS or other sensitive details unless there is a clear
    approved need.
-   Keep data on the device by default.
-   Do not add analytics, advertising SDKs or third-party tracking.
-   Offer an optional app lock.
-   Avoid logging student names or attendance details to console or
    crash logs.
-   Provide clear backup/export controls because exported files can
    contain children's information.
-   Restrict access to the device and its exported files; local storage
    is not a substitute for device-level security.
-   Obtain appropriate permission from the responsible
    organization/guardians before collecting children's information.

## 12. Implemented folder structure

> **Note:** Expo SDK 58 configures `src/app/` as the Expo Router root directory (`@/*` mapped to `./src/*`).

``` text
rijal-ul-fajr/
├── src/
│   ├── app/
│   │   ├── _layout.tsx
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx
│   │   │   ├── index.tsx
│   │   │   ├── attendance.tsx
│   │   │   ├── students.tsx
│   │   │   ├── history.tsx
│   │   │   ├── reports.tsx
│   │   │   └── settings.tsx
│   │   ├── students/
│   │   │   ├── add.tsx
│   │   │   └── [id].tsx
│   │   ├── attendance/
│   │   │   └── [date].tsx
│   │   └── import-export/
│   │       ├── excel-import.tsx
│   │       ├── pdf-import.tsx
│   │       └── backup.tsx
│   ├── components/
│   ├── features/
│   │   ├── attendance/
│   │   ├── reports/
│   │   └── import-export/
│   ├── database/
│   │   ├── db.ts
│   │   ├── types.ts
│   │   ├── migrations/
│   │   └── repositories/
│   ├── services/
│   ├── schemas/
│   ├── hooks/
│   ├── utils/
│   ├── constants/
│   └── types/
├── assets/
├── __tests__/
├── design.md
├── eas.json
├── app.json
├── package.json
└── tsconfig.json
```

## 13. Development phases

1.  **Foundation:** Expo + TypeScript setup, navigation, theme, SQLite
    initialization and migrations.
2.  **Students:** Student CRUD, search, archive and validation.
3.  **Attendance:** Daily session, marking, saving, editing and
    duplicate prevention.
4.  **History and reports:** Daily/monthly/student summaries and
    percentage calculations.
5.  **Export:** Excel and PDF generation with previews and sharing.
6.  **Import:** Excel parser, column mapping, validation, duplicate
    handling and transaction-based import.
7.  **Backup:** JSON backup and restore.
8.  **Quality:** Test edge cases, offline use, app restarts, large
    student lists and import failures.
9.  **Release:** Build Android APK/AAB and document installation and
    backup instructions.

## 14. Acceptance criteria

The MVP is complete only when:

-   A user can add, edit, search and archive students.
-   Attendance can be recorded with no internet connection.
-   Attendance remains available after closing and reopening the app.
-   The same student cannot have duplicate records for the same date.
-   A saved session can be reviewed and edited.
-   Daily, monthly and student reports show correct totals.
-   Missing records are not counted as absences.
-   Excel and PDF exports open correctly and can be shared.
-   A supported Excel template can be imported with a preview.
-   Invalid rows and duplicate rows are reported clearly.
-   Import does not partially corrupt the database if it fails.
-   A backup can be exported and restored after validation.
-   The app does not depend on paid services or a hosted backend.

## 15. Mosque branding

- Official Urdu mosque name: **محمدی جامع مسجد**.
- English mosque name: **Mohammadi Jamia Masjid**.
- Attendance program name: **Rijal-ul-Fajr (رجال الفجر)**.
- Use the mosque name on the dashboard, app header, PDF reports, Excel report title/summary, and relevant settings/about screens.
- Use the program name as the product/attendance feature identity, not as a replacement for the mosque name.
- Ensure Urdu is displayed right-to-left with correct connected letter shaping; do not render Urdu as disconnected characters.
- Keep branding text configurable in one place so spelling can be corrected later without editing many screens.

## 16. Important product decisions

-   Build Android-first, but keep the code compatible with Expo's
    cross-platform approach.
-   Use SQLite rather than a cloud database for the \$0, offline-first
    MVP.
-   Prefer Excel for historical imports; PDF is primarily for report
    output.
-   Keep the attendance workflow extremely fast and easy for a volunteer
    to use.
-   Do not add features that increase cost, collect unnecessary child
    data, or complicate daily attendance.
