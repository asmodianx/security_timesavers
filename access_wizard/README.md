# Personnel Access Wizard

A standalone, offline web application for tracking employees and volunteers, the resources they can access, and their onboarding and offboarding tasks.

The entire application is a single HTML file with no frameworks, libraries, CDNs, build step, or server. Open it in a modern browser to use it.

---

## Features

- **Four-step wizard:** Start, Resources, People, and Review & Output.
- **People records** for employees and volunteers:
  - Type (Employee or Volunteer)
  - Full name and optional preferred name
  - Employee or volunteer ID
  - Hire or start date and time
  - Optional release date and time
  - Assigned resource access
- **Editable resource list** with name, category, owner or approver, and description. Categories auto-suggest from existing entries.
- **Computed status** for each person: *Active*, *Pending start*, or *Released*, based on the local date and time.
- **Search and filter** people by name, ID, type, or status.
- **JSON export and import** for saving, restoring, and sharing data.
- **Printing:**
  - People list
  - Resource list, including who is assigned to each resource
  - Onboarding checklist for one person or for everyone, one person per page
  - Offboarding checklist for one person or for everyone, one person per page
- **Accessibility:** keyboard navigation, focus management between steps, labeled controls, screen reader status announcements, and light and dark color schemes.

---

## Quick Start

1. Download `personnel-access-wizard.html`.
2. Open it in a modern browser by double-clicking it or using **File → Open**.
3. Choose **Start new list** or **Import JSON…**.
4. Add resources, add people, and then export or print from **Review & Output**.

No installation, web server, or internet connection is required.

> **Important:** Data is held only in the open browser tab's memory. Nothing is saved to browser storage or sent over the network. **Export JSON before closing the tab** to keep your work. The app shows an *Unsaved changes* badge and prompts you before you leave the page with unexported changes.

---

## Wizard Steps

| Step | Purpose |
|---|---|
| **1. Start** | Start an empty list or import a previously exported JSON file. Shows current totals. |
| **2. Resources** | Add, edit, or delete resources. Shows how many people are assigned to each resource. If you delete a resource, it is removed from every person's assignments after confirmation. |
| **3. People** | Add, edit, or delete people, set dates, and select resource access. Filter the list by name, ID, type, or status. |
| **4. Review & Output** | Review summary counts, export JSON, and print lists and checklists. |

You can move between steps using the step buttons or **Back** and **Next**.

---

## Checklists

Each checklist includes a header with the person's details, general tasks, resource-specific tasks, and sign-off lines. Each task has spaces for initials and a date.

| Checklist | General tasks | Resource tasks | Sign-off |
|---|---|---|---|
| **Onboarding** | Identity verified, ID recorded, start date confirmed, policy acknowledgments, training, emergency contact, supervisor assigned | **Grant access** to each assigned resource, then verify access | Supervisor and individual |
| **Offboarding** | Release date confirmed, accounts disabled, equipment collected, data transferred or retained, groups and lists removed, shared secrets rotated, confidentiality acknowledged | **Revoke access** to each assigned resource, then verify removal | Supervisor and IT or security verification |

The general task items are currently fixed in the code in `buildChecklist()`. The resource tasks are generated from each person's assigned resources.

---

## JSON Data Format

Exports use the following structure. Imports must match it exactly.

```json
{
  "schema": "personnel-access-wizard",
  "version": 1,
  "exportedAt": "2026-12-26T23:47:00.000Z",
  "resources": [
    {
      "id": "3f2b6c1e-8a4d-4c2e-9b1a-7d5e0f6a1b2c",
      "name": "Building Key - Room 101",
      "category": "Physical access",
      "owner": "Facilities",
      "description": "Master key for room 101"
    }
  ],
  "people": [
    {
      "id": "9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f",
      "type": "employee",
      "fullName": "Jane Q. Example",
      "preferredName": "Jane",
      "employeeId": "E-1001",
      "hireAt": "2026-01-05T08:00",
      "releaseAt": "",
      "resourceIds": ["3f2b6c1e-8a4d-4c2e-9b1a-7d5e0f6a1b2c"]
    }
  ]
}
```

### Field rules

| Field | Rule |
|---|---|
| `schema` / `version` | Must be `"personnel-access-wizard"` and `1`. |
| `id` (both record types) | 1–64 characters: letters, digits, `_`, or `-`. Must be unique. New records use random UUIDs generated with `crypto.getRandomValues`. |
| `resources[].name` | Required, up to 100 characters, and unique regardless of capitalization. |
| `resources[].category` | Optional, up to 60 characters. |
| `resources[].owner` | Optional, up to 100 characters. |
| `resources[].description` | Optional, up to 500 characters. |
| `people[].type` | `"employee"` or `"volunteer"`. |
| `people[].fullName` | Required, up to 150 characters. Allows Unicode letters, spaces, apostrophes, periods, commas, and hyphens. |
| `people[].preferredName` | Optional. Same character rules as `fullName`, up to 100 characters. |
| `people[].employeeId` | Required. Must start with a letter or digit, followed by up to 31 letters, digits, `.`, `_`, or `-`. Must be unique regardless of capitalization. |
| `people[].hireAt` | Required. Must be a local date and time in `YYYY-MM-DDTHH:MM` format, using a real calendar date in a year from 1900 through 2200. Seconds are accepted on import and dropped. |
| `people[].releaseAt` | Optional and may be empty. Uses the same format as `hireAt` and cannot be earlier than `hireAt`. |
| `people[].resourceIds` | Array of IDs that must match resources in the same file. Duplicate IDs are removed. |

Dates are stored as local time without a time zone offset. `exportedAt` is informational and is not used during import.

### Limits

| Limit | Value |
|---|---|
| Import file size | 5 MB |
| Resources | 500 |
| People | 5,000 |
| Import errors displayed | First 25 |

---

## Security

The application follows OWASP-informed practices for client-side applications.

### Content Security Policy

The page includes a strict CSP in a `<meta>` tag:

- `default-src 'none'`
- The single script and stylesheet are allowed only by **SHA-256 hash**. No `'unsafe-inline'` and no `'unsafe-eval'` are used.
- `connect-src 'none'`, `img-src 'none'`, `font-src 'none'`, `frame-src 'none'`, `object-src 'none'`, `worker-src 'none'`, `form-action 'none'`, and `base-uri 'none'`
- `require-trusted-types-for 'script'` and `trusted-types 'none'` block HTML-string sinks in browsers that support Trusted Types.

The page also sets a `no-referrer` referrer policy.

> **Note:** A meta-tag CSP cannot enforce `frame-ancestors`. That directive is not needed for a file opened locally. If you host the file on a server, set CSP, `frame-ancestors`, and related security headers on the server.

### Output encoding (XSS prevention)

- All user and imported data is rendered with `textContent` or `createElement`.
- The code does not use `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, or `new Function`.
- The HTML contains no inline event handlers and no inline `style` attributes.

### Input validation

- Text inputs are validated against allow-lists and length limits, normalized to Unicode NFC, and have whitespace collapsed.
- Control characters, zero-width characters, and bidirectional override characters are rejected, including the Trojan Source style `U+202A`–`U+202E` and `U+2066`–`U+2069` ranges.
- Date and time values are checked for format and calendar validity, and release times are checked against hire times.
- References between people and resources are verified.

### Safe import

- Files are checked against the size limit before they are read.
- JSON is parsed with a reviver that removes `__proto__`, `constructor`, and `prototype` keys to prevent prototype pollution.
- Imported values must be plain objects and arrays.
- Each record is validated and **rebuilt from allow-listed fields only**. Unknown fields are discarded.
- Imports are all-or-nothing: if any record fails, nothing is changed and the errors are listed.
- The app asks for confirmation before replacing existing data.

### Other safeguards

- The app makes no network requests and stores nothing in browser storage.
- Exports are created as Blob downloads, and object URLs are revoked after use.
- Destructive actions, including deleting records, replacing data, and starting a new list, require confirmation.

---

## Modifying the Code (Recalculating CSP Hashes)

The CSP allows the inline `<script>` and `<style>` blocks only by exact hash. **Any edit to either block, including whitespace changes, requires updating the hashes.** Otherwise, the browser will block the script or styles.

Run this from the folder that contains the file. It requires Python 3.

```bash
python3 - <<'EOF'
import re, hashlib, base64
path = "personnel-access-wizard.html"
s = open(path, encoding="utf-8").read()
h = lambda t: base64.b64encode(hashlib.sha256(t.encode("utf-8")).digest()).decode()
js  = re.search(r"<script>(.*?)</script>", s, re.S).group(1)
css = re.search(r"<style>(.*?)</style>", s, re.S).group(1)
s = re.sub(r"script-src 'sha256-[^']*'", f"script-src 'sha256-{h(js)}'", s)
s = re.sub(r"style-src 'sha256-[^']*'",  f"style-src 'sha256-{h(css)}'",  s)
open(path, "w", encoding="utf-8").write(s)
print("CSP hashes updated")
EOF
```

If the page loads without styles or does nothing when you click, open the browser developer console to check for a CSP violation message.

---

## Browser Support

The app targets current versions of Chromium-based browsers (Edge, Chrome), Firefox, and Safari. It uses modern APIs such as `Element.replaceChildren`, Unicode property escapes in regular expressions, `Blob.text()`, and `crypto.getRandomValues`. Browsers without Trusted Types support ignore the Trusted Types directives, and the other protections still apply.

---

## Data Handling

This tool stores personnel information such as names, IDs, and employment dates. Exported JSON files and printed lists or checklists are **not encrypted**. Store, share, and dispose of them according to your organization's data classification and retention requirements.

---

## Known Limitations

- Data is not saved automatically. You must export JSON to keep your work.
- Only one list can be open per browser tab.
- General checklist items are fixed in code and cannot be edited in the interface.
- Dates are stored as local time without a time zone, so files shared across time zones keep the same local date and time values.
- Exported files are neither encrypted nor signed.

---

## Testing Status

- **Verified:** JavaScript syntax check, and unit tests of the validation logic. The unit tests covered valid input, invalid types, malformed names and IDs, impossible dates, release-before-hire errors, duplicate IDs, unknown resource references, bidirectional control characters, and prototype-pollution keys.
- **Not yet verified:** full interactive browser testing, print layout across browsers, and confirmation of CSP enforcement in each target browser. Test these before production use.

---

## Project Structure

```
personnel-access-wizard.html   # The complete application (HTML, CSS, JS, CSP)
README.md                      # This file
```

---

## License

Add a license file (for example, `LICENSE`) appropriate for your organization before publishing.
