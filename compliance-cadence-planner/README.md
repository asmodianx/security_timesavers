# Compliance Cadence Planner

A standalone, offline browser application for planning recurring information security and privacy compliance activities. Select the compliance regimes that apply to you, scope each activity to your environment, accept or override the recommended cadence, tailor the checklist, and export a reusable JSON configuration, an iCalendar (`.ics`) schedule, and printable reports.

> [!WARNING]
> **Compliance requirements change without notice.** Laws, regulations, contracts, and standards (and their interpretation) are revised regularly. The cadences, checklists, and requirement references in this tool are a planning aid derived from a point-in-time dataset. They are **not legal advice and not an authoritative statement of your obligations**. Always verify your compliance cadence with a qualified subject-matter authority, such as your compliance office, legal counsel, auditor/QSA, or the relevant regulator, before relying on it.

---

## Features

- **Regime selection:** choose from CUI Program (32 CFR 2002), DoD (DFARS/CMMC), FERPA, GLBA, HIPAA, NIST SP 800-171, NIST SP 800-53, and PCI DSS. Only the activities and the framework-specific checklist steps for your selections are offered.
- **Recommended cadence:** calculated from your selected regimes:
  1. the strictest **mandatory** cadence, otherwise
  2. the shortest **org-defined / recommended** cadence, otherwise
  3. **event-driven** (listed as triggers and not scheduled).
  
  The governing requirement and source link are shown for each activity.
- **Scoped records:** add the same activity multiple times for different scopes. A scope can be a list of assets (for example, workstations), a specific application, a situation or process, or the whole organization.
- **Custom cadences:** every N days, weeks, months, or years; weekdays only; or event-driven only. Each record can have its own first due date.
- **Editable checklists:** add, edit, reorder, or remove steps; assign lead roles; or reset to the recommended steps.
- **Full record editing:** enable or disable, duplicate, edit, or delete records. Each record also has an assignee, a reference (control ID or ticket), and notes.
- **Exports:**
  - **Configuration JSON** that you can re-import later.
  - **iCalendar (`.ics`)** with one recurring event per record (RFC 5545 `RRULE`) that stops at an optional plan end date, plus an optional single **reminder on the end date to review and update the compliance cadence**.
- **Printable reports** through the browser's native print dialog ("Save as PDF"):
  - **By-day list**, with optional checkbox checklists.
  - **Monthly calendar view** (landscape).
  - An appendix of event-driven activities.
- **Autosave** to this browser's `localStorage`. If a saved plan can't be loaded, a **recovery copy** is kept so it isn't overwritten.

## Security and design

- Pure HTML/CSS/vanilla JavaScript: **no CDN, no third-party libraries, no build step, and no network access**.
- Strict Content Security Policy: `default-src 'none'`, `script-src 'self'`, `connect-src 'none'`, and no inline scripts or styles.
- Follows OWASP-informed coding practices:
  - All dynamic content is rendered with `textContent` and DOM APIs (no `innerHTML` with data).
  - Imported JSON is limited to 5 MB, parsed in a way that drops `__proto__`, `constructor`, and `prototype` keys, and rebuilt field by field against an allow-list with type, enum, length, and date validation.
  - Calendar text is escaped and folded per RFC 5545 to prevent injection.
  - Only `https://` source links from the embedded catalog are rendered, with `rel="noopener noreferrer"`.
- All data stays on your device unless you export it.

## Files

| File | Purpose |
|---|---|
| `index.html` | Application shell and CSP |
| `styles.css` | Screen and print styles |
| `app.js` | Application logic |
| `catalog.js` | Embedded reference catalog: 44 unified activities, framework requirements, checklists, and roles |

## Getting started

1. Download or clone the repository and keep all four files in the same folder.
2. Open `index.html` in a current version of Chrome, Edge, Firefox, or Safari. No server is required; opening it with `file://` works.

## Usage

### 1. Compliance requirements
Check each regime that applies to your organization. The summary shows how many unified activities apply.

### 2. Plan settings
- Enter the organization, plan name, and owner.
- Set the **plan start date**, which is the default first due date.
- Optionally set a **plan end date**. Recurrences stop on this date.
- Optionally enable the **end-date reminder** to review and update the cadence.
- Choose all-day events or timed events (floating local time, with a start time and duration).

### 3. Activities and records
- Click **Add** on an activity, or **Add all not yet added**, to create records with the recommended cadence and checklist. Use **+ Custom activity** for anything not in the catalog.
- Click **Edit** to set:
  - **Scope:** type, label, and items or criteria (one per line).
  - **Cadence:** recommended, custom, or event-driven, plus an optional first due date.
  - **Lead role, assignee, reference, and notes.**
  - **Checklist** changes.
- Use **Duplicate** to apply the same activity to another scope.

### 4. Import / Export
- **Export configuration (.json):** saves your complete plan.
- **Export calendar (.ics):** imports into Outlook, Google Calendar, Apple Calendar, and other calendar apps.
- **Import configuration:** loads a previously exported JSON file and replaces the current plan.
- **Recovery copy:** download or discard an autosaved plan that couldn't be loaded.

### 5. Reports
Choose a date range of up to 36 months and preview or print:
- **By-day list:** each due date with its activities, scope, lead, and checklist.
- **Monthly view:** a calendar grid with one month per page.

In the print dialog, choose **Save as PDF**.

## Notes and limitations

- **Month-end due dates:** iCalendar rules skip months that don't contain the due day. For example, a monthly item due on the 31st won't occur in 30-day months or February. The app flags these items in the records table, the export messages, and the reports. Use a first due date on or before the 28th to avoid this.
- **Floating times:** timed events show at the same clock time in whatever time zone the calendar viewer is in.
- **Event-driven activities** (breach notification, incident reporting, and similar) are listed with their triggers and deadlines. They are not scheduled.
- **Autosave** applies only to the current browser and profile. Export the JSON regularly to keep a durable copy.
- **Not yet tested:** importing the `.ics` file into specific calendar clients, and browsers other than Chromium. Test the `.ics` in your own calendar before you distribute it.

## Disclaimer

This project is provided **as is**, for planning and awareness purposes only. **Compliance requirements may change without notice**, and an organization's obligations depend on its contracts, data types, scope, and regulator guidance. The embedded catalog reflects a point-in-time interpretation and may be incomplete or out of date. **Verify your compliance activities and cadences with a qualified subject-matter authority** (for example, compliance or legal counsel, your auditor or QSA, or the responsible regulator) before relying on this tool. The authors accept no liability for decisions made using it.
