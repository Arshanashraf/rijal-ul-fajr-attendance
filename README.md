
# rijal-ul-fajr-attendance
=======
# Welcome to your Expo app 👋
=======
# Mohammadi Jamia Masjid — Rijal-ul-Fajr Attendance
>>>>>>> 34406ba (attendance app completed)

**محمدی جامع مسجد — رجال الفجر**

A 100% offline-first, zero-recurring-cost React Native (Expo) mobile application for mosque volunteers to record and manage children's Fajr prayer attendance.

---

## Project Identity

- **Mosque (Urdu):** محمدی جامع مسجد
- **Mosque (English):** Mohammadi Jamia Masjid
- **Program:** Rijal-ul-Fajr (رجال الفجر)
- **Centralized Branding Config:** `src/constants/branding.ts`

---

## Key Features Implemented

- **Dashboard:** Today's date, active students count, present/absent/not-recorded counts, attendance percentage, quick attendance action, and recent attendance sessions.
- **Student Management:** Add, edit, search, archive/reactivate students; view individual attendance history and percentages; blocks permanent deletion of students with attendance history.
- **Daily Attendance:** Fast single-screen marking (`Present` / `Absent`), date picker (defaults to today), student filter, bulk actions (`All Present`, `All Absent`, `Clear`), live counts, edit indicator for saved sessions, duplicate prevention (`UNIQUE(session_id, student_id)`), and unsaved-changes confirmation.
- **Attendance History:** Browse by date/month or by student; clearly distinguishes missing sessions from sessions with 0 recorded entries.
- **Reporting System:** Daily, Monthly, Individual Student, Custom Date Range, and Overall Summary reports with `Present / (Present + Absent) × 100` calculation (excluding unrecorded entries).
- **Excel Export (`.xlsx`):** Multi-sheet workbooks (`Summary`, `Attendance`, `Student Summary`) with Mohammadi Jamia Masjid English/Urdu branding.
- **PDF Export (`expo-print`):** Printable, multi-page A4 reports (landscape option for monthly reports) with RTL Urdu rendering (`محمدی جامع مسجد`, `رجال الفجر`), preview/print, and sharing.
- **Historical Excel Import:** Standard and Wide-format workbook parsing, worksheet selection, manual column mapping, invalid row reporting, duplicate policy (`Skip` by default or `Overwrite` with explicit confirmation), unknown/ambiguous student mapping, and atomic SQLite transaction commit.
- **Text-Based PDF Import (Beta):** Pure-JS offline stream text extraction (`pako`) with editable manual review table and honest warning for scanned image PDFs (OCR is out of scope for MVP).
- **Backup & Restore:** Full JSON backup export and validated, previewed, atomic restore (PIN credentials excluded from backups).
- **Privacy & Security:** Minimal child data, no ads/tracking/cloud servers, optional salted SHA-256 local PIN lock (`expo-crypto`), and Light/Dark/System themes persisted in SQLite.

---

## Zero-Cost Architecture & Store Publishing Note

- **Core App Cost:** \$0 recurring infrastructure cost (local SQLite database on device via `expo-sqlite`).
- **Direct Android APK Distribution:** Free to build locally or via EAS `preview` profile (`eas.json`) and install directly on mosque volunteers' Android phones.
- **App Store Publishing:** Google Play Store requires a separate one-time developer registration fee; Apple App Store requires an annual Apple Developer membership.

---

## Running & Testing Locally

### 1. Automated Verification (No Device Needed)

```bash
# TypeScript strict check
npm run typecheck

# ESLint check
npx eslint .

# Run Jest unit, SQLite integration, import/export, backup & UI component tests
npm test
```

### 2. Running on an Android Emulator or Physical Phone

1. Install dependencies (if cloning fresh):
   ```bash
   npm install
   ```
2. Start Expo dev server:
   ```bash
   npm start
   ```
3. Press **`a`** to launch on a connected Android emulator/USB device (or scan the QR code with **Expo Go** on Android).
4. **Offline Test:** Enable Airplane Mode on the Android device/emulator after loading the app, then add students, record attendance, force-close and reopen the app, export Excel/PDF, import an `.xlsx` sheet, and export/restore a JSON backup.

---

## Building a Distributable Android APK (Zero Store Fee)

### Option A: Local Android Build (100% Local, Requires Android Studio / JDK 17+)

```bash
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```
The signed/unsigned APK will be generated under `android/app/build/outputs/apk/release/`.

### Option B: EAS Build (`preview` APK profile in `eas.json`)

<<<<<<< HEAD
### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
>>>>>>> 885f0d7 (Initial commit)
=======
```bash
npm install -g eas-cli
eas login
eas build -p android --profile preview
```
Download the `.apk` from the EAS build link and share it directly with mosque volunteers. (Volunteers enable *"Install unknown apps"* once on Android to install.)
>>>>>>> 34406ba (attendance app completed)
