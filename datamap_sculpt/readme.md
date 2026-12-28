# DataMap Sculptor

**Data Classification & 3-2-1 Backup Tracker**

DataMap Sculptor is a single-file, standalone HTML/JavaScript application for building an inventory of critical data elements. For each element you record where it lives, how it is classified (e.g. PII, PHI, CUI), the compliance standards that apply (e.g. FERPA, HIPAA, NIST 800-171), and the backup copies that protect it. The app then evaluates each record against the **3-2-1 backup rule**.

- No installation, server, or build step
- No CDN, third-party libraries, or external resources
- No network access (enforced by Content Security Policy)
- No browser storage — your data exists only in the page and in the files you export

---

## Table of Contents

- [Features](#features)
- [Getting Started](#getting-started)
- [Usage](#usage)
  - [1. Define Tags and Standards](#1-define-tags-and-standards)
  - [2. Add a Data Record](#2-add-a-data-record)
  - [3. Document the Backup Strategy](#3-document-the-backup-strategy)
  - [4. Review the Data Map](#4-review-the-data-map)
  - [5. Edit a Record](#5-edit-a-record)
  - [6. Save, Export, and Import](#6-save-export-and-import)
- [How 3-2-1 Is Evaluated](#how-3-2-1-is-evaluated)
- [Example: Student SSN](#example-student-ssn)
- [Data Formats](#data-formats)
- [Security Design](#security-design)
- [Limits](#limits)
- [Browser Support and Testing](#browser-support-and-testing)
- [Known Limitations](#known-limitations)
- [Changelog](#changelog)

---

## Features

- **Schema Manager** – define your own data type tags and compliance standards.
- **Data records** – name, storage location, tags, standards, notes, and file attachments.
- **In-place editing** – edit any record, including its backups and attachments, without deleting and re-adding it.
- **3-2-1 backup strategy per record** – any number of backup copies (up to 20), each with:
  - Description (with suggestions such as *SIS database backup*, *VM snapshot*, *Immutable backup storage*)
  - Storage media type
  - Location: Onsite, Offsite, or Cloud
  - Frequency and retention
  - Last restore test date
  - Immutable flag
- **One-click 3-2-1 template** – pre-fills a database backup, VM snapshot, and offsite immutable copy.
- **Automatic compliance status** – *Meets 3-2-1*, *Partial 3-2-1*, or *No backups documented*, with per-rule check indicators.
- **Search and filter** by text or by 3-2-1 status, with a summary count.
- **Exports** – full JSON data map (re-importable) and a CSV backup report.
- **Import** – JSON exports from this version and earlier versions (legacy records import with no backups documented).

---

## Getting Started

1. Download `datamap_sculptor_321.html`.
2. Open it in a modern browser (Chrome, Edge, Firefox, or Safari) by double-clicking it or using **File → Open**.
3. Start building your data map.

No internet connection is required.

> **Important:** The app does not save automatically. Use **Export Data Map (JSON)** to save your work. The browser will warn you if you try to close the page with unsaved changes.

---

## Usage

### 1. Define Tags and Standards

In the **Schema Manager** panel on the left:

- Enter a data type in **Add Data Type/Tag** (e.g. `PII`, `CUI`) and press **+** or Enter.
- Enter a framework in **Add Compliance Standard** (e.g. `FERPA`, `PCI DSS`) and press **+** or Enter.
- Click **×** on a pill to remove it.

Defaults: tags `PII`, `PHI`, `CUI`, `Public`; standards `NIST 800-171`, `GDPR`, `FERPA`, `HIPAA`.

Removing a tag or standard from the schema does not remove it from records that already use it.

### 2. Add a Data Record

In **Add New Data Record**:

| Field | Description |
|---|---|
| Data Element Name | Required. The data being tracked, e.g. `Student SSN`. |
| Storage Location | System or repository holding the data, e.g. `SIS database`. |
| Data Type / Tags | Check all classifications that apply. |
| Compliance Standards | Check all standards that apply. |
| Description / Notes | Free-text context, e.g. `Student information system`. |
| Attachments | Optional supporting files (max 10 MB each, 20 per record). |

### 3. Document the Backup Strategy

In the **3-2-1 Backup Strategy** section of the form:

- Click **+ Add Backup Copy** to add a row, or **Load 3-2-1 Template** to pre-fill three standard copies.
- Complete each row: description, media, location, frequency, retention, last restore test date, and whether the copy is immutable.
- Click **Remove** to delete a row. Rows with an empty description are ignored when the record is saved.
- Do **not** add the production system as a backup row — the primary copy is counted automatically.

Click **Add to Map** to save the record.

### 4. Review the Data Map

Each record in **Current Data Map** shows:

- Name and location
- Tag pills (blue) and standard pills (orange)
- Notes
- A 3-2-1 status badge and check indicators:
  - `✓/✗ 3+ copies` – total copies including the primary
  - `✓/✗ 2+ media` – distinct storage media types
  - `✓/✗ 1+ offsite` – copies located Offsite or in the Cloud
  - `✓/– immutable` – number of immutable copies (informational)
- A numbered list of backup copies with their details
- Attachment download links

Use the search box to filter by name, location, tag, standard, or backup description, and the status dropdown to show only records that meet, partially meet, or lack a 3-2-1 strategy.

### 5. Edit a Record

1. Click **Edit** on a record in **Current Data Map**.
2. The form changes to **Edit Data Record** and loads the record's fields, tags, standards, backup copies, and attachments. The form gets a gold border, and the record is highlighted in the list.
3. Make your changes:
   - Change any field, or check and uncheck tags and standards.
   - Add, change, or remove backup rows. **Load 3-2-1 Template** replaces the current backup rows.
   - Under **Existing attachments**, click **×** to remove an attachment. Files you choose in **Attachments** are added to the ones already there.
4. Click **Save Changes** to update the record in place, or **Cancel Edit** to discard your changes.

Notes:
- The record keeps its ID and its position in the list.
- If a record uses a tag or standard that has since been removed from the Schema Manager, it still appears on the form with the label *(not in schema)*. Leave it checked to keep it, or uncheck it to remove it.
- If you start editing a different record while the form has content, you are asked to confirm before it is discarded.
- Deleting the record you are editing, or importing a JSON file, resets the form.

### 6. Save, Export, and Import

| Button | Output |
|---|---|
| **Export Data Map (JSON)** | `DataMap_Export_YYYY-MM-DD.json` – the complete data map, including schema, records, backups, and attachments. Use this to save and restore your work. |
| **Export Backup Report (CSV)** | `DataMap_Backups_YYYY-MM-DD.csv` – one row per backup copy (records with no backups get a single row). Opens in Excel. Attachments are not included. |
| **Import JSON** | Loads a JSON export and **replaces** the current data map. You will be asked to confirm if there are unsaved changes. |

---

## How 3-2-1 Is Evaluated

The 3-2-1 rule calls for **3** copies of the data, on **2** different types of storage media, with **1** copy offsite.

| Rule | Passes when |
|---|---|
| 3 copies | Primary copy + backup copies ≥ 3 (i.e. at least 2 backups) |
| 2 media | At least 2 distinct media types, counting the primary as *Primary storage* |
| 1 offsite | At least 1 backup copy with location *Offsite* or *Cloud* |

| Status | Meaning |
|---|---|
| **Meets 3-2-1** | All three rules pass. |
| **Partial 3-2-1** | At least one backup is documented, but one or more rules fail. |
| **No backups documented** | No backup copies are recorded. |

Immutable copies and restore test dates are displayed and exported but do not affect the status. The status reflects what is **documented** in the tool; it does not verify that backups actually exist or can be restored.

---

## Example: Student SSN

**Record**

- Data Element Name: `Student SSN`
- Storage Location: `SIS database`
- Tags: `PII`
- Standards: `FERPA`
- Notes: `Student information system`

**Backups**

| # | Description | Media | Location | Immutable |
|---|---|---|---|---|
| 1 | SIS database backup | Separate disk / NAS | Onsite | No |
| 2 | VM snapshot | Backup appliance | Onsite | No |
| 3 | Immutable backup storage | Immutable storage | Offsite | Yes |

**Result:** Meets 3-2-1 — 4 total copies (including primary), 4 media types, 1 offsite copy, 1 immutable copy.

Quick way to enter this: fill in the record fields, click **Load 3-2-1 Template**, rename backup 1 to `SIS database backup`, and click **Add to Map**.

---

## Data Formats

### JSON export (schema version 2)

```json
{
  "schemaVersion": 2,
  "config": {
    "tags": ["PII", "PHI", "CUI", "Public"],
    "standards": ["NIST 800-171", "GDPR", "FERPA", "HIPAA"]
  },
  "items": [
    {
      "id": "it-...",
      "name": "Student SSN",
      "location": "SIS database",
      "description": "Student information system",
      "tags": ["PII"],
      "standards": ["FERPA"],
      "backups": [
        {
          "description": "SIS database backup",
          "media": "Separate disk / NAS",
          "location": "Onsite",
          "frequency": "Nightly",
          "retention": "30 days",
          "lastTested": "2026-12-01",
          "immutable": false
        }
      ],
      "attachments": [
        { "name": "diagram.pdf", "type": "application/pdf", "data": "data:application/pdf;base64,..." }
      ]
    }
  ]
}
```

**Allowed values**

- `media`: `Primary storage`, `Separate disk / NAS`, `Backup appliance`, `Tape`, `Cloud object storage`, `Immutable storage`, `Removable / offline media`, `Other`
- `location`: `Onsite`, `Offsite`, `Cloud`
- `lastTested`: `YYYY-MM-DD` or empty
- `immutable`: `true` or `false`

On import, invalid `media` values become `Other`, invalid `location` values become `Onsite`, and invalid dates are cleared.

### CSV backup report columns

`Data Element, Location, Tags, Standards, 3-2-1 Status, Total Copies, Media Types, Offsite Copies, Immutable Copies, Backup #, Backup Description, Media, Backup Location, Frequency, Retention, Last Restore Test, Immutable`

---

## Security Design

The app is built following OWASP secure coding guidance:

- **No external dependencies** – no CDN, frameworks, or third-party code.
- **Content Security Policy** – `default-src 'none'`, `connect-src 'none'`, and hash-based allowlisting of the single inline script and stylesheet. No inline event handlers, `eval`, or remote resources.
- **Output encoding** – all user and imported data is rendered with `textContent`; `innerHTML` is not used for data.
- **Input validation** – control characters stripped, lengths capped, enumerations validated, dates format-checked.
- **Safe import** – imported JSON is rebuilt field by field from an allowlist. Unknown keys (including `__proto__` and `constructor`) are discarded, preventing prototype pollution. Record IDs are validated and de-duplicated.
- **Attachment handling** – attachments must be valid base64 data URLs and are only ever downloaded as `application/octet-stream` with sanitized filenames; they are never rendered or opened in the page.
- **CSV injection protection** – cells beginning with `=`, `+`, `-`, `@`, tab, or carriage return are prefixed to prevent spreadsheet formula execution.
- **Resource limits** – caps on record count, attachment size, and import size.
- **Privacy** – no telemetry, cookies, or browser storage; `no-referrer` policy.

### Handling sensitive exports

Exported JSON and CSV files describe where sensitive data lives and may contain attachments. Treat them according to your organization's data classification policy: store them in an approved location, restrict access, and avoid emailing them unencrypted.

---

## Limits

| Item | Limit |
|---|---|
| Records | 5,000 |
| Tags / standards | 100 each |
| Backup copies per record | 20 |
| Attachments per record | 20 |
| Attachment size | 10 MB each |
| Import file size | 100 MB |
| Name / location / backup description | 200 characters |
| Notes | 4,000 characters |

---

## Browser Support and Testing

Tested in headless Chromium:

- Entering the Student SSN example produces *Meets 3-2-1*.
- Editing a record updates it in place, keeping its ID, position, and attachments. Tags removed from the schema stay checked on the record, and the 3-2-1 status is recalculated.
- Cancelling an edit leaves the record unchanged. Deleting the record being edited resets the form.
- An HTML/script payload entered as a record name is displayed as plain text and not executed.
- A crafted import containing a prototype-pollution payload, invalid enumerations, and a non-data-URL attachment was sanitized; the pollution had no effect and the attachment was dropped.
- No console or CSP errors.

Not yet tested: Firefox, Safari, Edge, and very large datasets near the stated limits.

---

## Known Limitations

- No automatic saving; work is lost if not exported.
- Large attachments increase JSON export size and memory use.
- The 3-2-1 status reflects documentation only, not verified backup state.

---

## Changelog

### 2.1
- Added in-place record editing with Save Changes and Cancel Edit, keeping the record's ID and position.
- Existing attachments can be kept or removed during an edit, and new attachments are added to them.
- Tags and standards that were removed from the schema stay visible on records being edited.
- Added protection against double-clicking Save while attachments are still being read.

### 2.0
- Added 3-2-1 backup strategy tracking, template, automatic evaluation, and status filtering.
- Added CSV backup report export.
- Added search, summary counts, delete confirmation, and unsaved-changes warning.
- Security hardening: CSP, removal of inline handlers, `textContent` rendering, allowlist-based import sanitization, attachment download-only handling, CSV injection protection, input limits.
- Fixed malformed export filename and incorrect file reference on import.
- Backward-compatible import of version 1 JSON exports.

### 1.0
- Initial release: schema manager, data records, tags, standards, attachments, and JSON export/import.
