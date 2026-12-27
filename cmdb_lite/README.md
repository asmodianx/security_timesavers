# CMDB Lite

A lightweight, standalone configuration management database (CMDB) for recording organizational assets. CMDB Lite is a **single HTML file** that runs entirely in your browser. There is nothing to install, no server and no third-party libraries, and it makes no network requests.

- **Version:** 1.0.1
- **Data schema:** `cmdb-lite.assets`, version 1

---

## Features

- **Asset records:** identity, network, platform, location, lifecycle, contact and tagging details.
- **Contacts:** business owner, admin contact and technical contact (name, email and phone for each).
- **Network data:** hostname, domains (including wildcards), IPv4/IPv6 addresses with optional CIDR notation, and MAC addresses.
- **Custom tagging:** free-form tags and up to 50 custom key/value fields per asset.
- **Search:** free text plus `field:value` filters, exclusion (`-`), quoted phrases, IPv4 and IPv6 CIDR range matching, and dropdown filters.
- **JSON import and export:** a versioned file format. Every imported record is validated; invalid records are rejected and listed with the reason.
- **Print to PDF reports:** single-asset detail, multi-asset detail, inventory summary and contacts directory, each with a configurable handling marking.
- **Offline by design:** a strict Content Security Policy (CSP) blocks all network connections.
- **Optional browser storage:** off by default; you turn it on in Settings.
- **Accessibility and theming:** keyboard-accessible controls, screen-reader announcements and automatic light/dark themes.

---

## Quick start

1. Download `cmdb-lite.html`.
2. Open it in a current browser (Chrome, Edge or Firefox) by double-clicking the file or using **File → Open**.
3. Click **New asset** to add a record, or **Import JSON** to load an existing data file.
4. Click **Export all** to save your work to a JSON file.

> **Important:** By default, data lives only in the open browser tab. Closing or reloading the tab without exporting loses unsaved changes. While there are unexported changes, the app shows a banner and asks for confirmation before you leave the page.

---

## Asset fields

| Section | Field | JSON key | Notes |
|---|---|---|---|
| Identity | Name | `name` | Required, max 200 characters |
| | Asset tag | `assetTag` | Max 64 characters |
| | Type | `type` | See [allowed values](#allowed-values) |
| | Status | `status` | See allowed values |
| | Environment | `environment` | See allowed values |
| | Criticality | `criticality` | See allowed values |
| | Data classification | `classification` | See allowed values |
| | Description | `description` | Multi-line, max 4,000 characters |
| Network | Hostname / FQDN | `hostname` | Valid host name; stored in lowercase |
| | Domains | `domains` | List, max 100; wildcards like `*.example.edu` are allowed; IDNs must be in punycode |
| | IP addresses | `ipAddresses` | List, max 100; IPv4 or IPv6, optional `/prefix` |
| | MAC addresses | `macAddresses` | List, max 100; stored as `aa:bb:cc:dd:ee:ff` |
| Platform | OS / platform | `os` | Max 200 characters |
| | Manufacturer | `manufacturer` | Max 200 characters |
| | Model | `model` | Max 200 characters |
| | Serial number | `serialNumber` | Max 200 characters |
| Location | Location | `location` | Max 200 characters |
| | Department / unit | `department` | Max 200 characters |
| Lifecycle | Last reviewed | `lastReviewed` | `YYYY-MM-DD` |
| | End of support | `endOfSupport` | `YYYY-MM-DD` |
| Contacts | Business owner | `businessOwner` | Object with `name`, `email` and `phone` |
| | Admin contact | `adminContact` | Object with `name`, `email` and `phone` |
| | Technical contact | `technicalContact` | Object with `name`, `email` and `phone` |
| Tagging | Tags | `tags` | List, max 50; each 1–50 characters from `A–Z a–z 0–9 space _ . : / -` |
| | Custom fields | `customFields` | List of `{ "key", "value" }`, max 50; key max 50 characters, value max 500 |
| Other | Notes | `notes` | Multi-line, max 4,000 characters |
| Record | ID | `id` | Generated as a UUID if missing; 1–64 characters from `A–Z a–z 0–9 _ . : -` |
| | Created / updated | `createdAt`, `updatedAt` | ISO 8601 timestamps |

### Allowed values

Matching is case-insensitive on import. An empty value uses the default (**bold** below).

- **`type`:** Server, Virtual Machine, Workstation, Laptop, Mobile Device, Network Device, Firewall, Load Balancer, Storage, Database, Application, Web Site, Cloud Resource, Container/Cluster, IoT/OT Device, Printer, **Other**
- **`status`:** Planned, Active, Maintenance, Inactive, Retired, Disposed, **Unknown**
- **`environment`:** Production, Staging, Test, Development, Disaster Recovery, Lab, **Unknown**
- **`criticality`:** Critical, High, Medium, Low, **Unknown**
- **`classification`:** Restricted, Confidential, Internal, Public, **Unknown**

---

## Search

All search terms must match (logical AND). Free text searches every field, including contacts, tags, custom fields and notes.

| Syntax | Meaning | Example |
|---|---|---|
| `word` | Free-text match in any field | `apache` |
| `"a phrase"` | Exact phrase | `"web tier"` |
| `-term` | Exclude matches | `-status:retired` |
| `name:` | Name or asset tag contains | `name:web` |
| `type:` `status:` `env:` `crit:` `class:` | Value starts with | `crit:high` |
| `tag:` | Exact tag match | `tag:pci` |
| `ip:` | IPv4 or IPv6 CIDR range, or address prefix | `ip:10.20.0.0/16`, `ip:2001:db8::/32`, `ip:192.168.1.` |
| `domain:` | Domains or hostname contain | `domain:example.edu` |
| `host:` | Hostname contains | `host:web01` |
| `mac:` | MAC contains (any separator format) | `mac:00:1a:2b` |
| `contact:` | Any contact's name, email or phone | `contact:jdoe@example.edu` |
| `owner:` | Business owner or department | `owner:finance` |
| `dept:` `loc:` `os:` | Department, location or OS contains | `loc:"Room 101"` |
| `vendor:` | Manufacturer or model contains | `vendor:cisco` |
| `serial:` | Serial number or asset tag contains | `serial:ABC123` |
| `id:` | Record ID contains | `id:web-01` |
| `custom:` | Custom field exists, or contains a value | `custom:Rack`, `custom:Rack=B12` |

CIDR notes for `ip:`:

- A query containing `/` is always treated as a CIDR range. An invalid CIDR (for example `ip:10.0.0.0/33`) matches nothing, and the result count shows a warning.
- IPv4 ranges match only IPv4 addresses, and IPv6 ranges only IPv6 addresses. An IPv4-mapped address such as `::ffff:10.1.2.3` matches `ip:::ffff:10.1.0.0/112`, not `ip:10.1.0.0/16`.
- A stored address with a prefix (such as `10.99.0.1/24`) is matched on its address part.

Click any tag chip in the results table to add it to the search. Click a column heading to sort by that column. The table shows the first 500 matches; exports and reports always include **all** matching assets.

---

## Import and export

### Export

- **Export all:** saves every asset to `cmdb-assets-YYYYMMDD-HHMM.json`. This is your backup.
- **Export filtered:** saves only the current search results, with the search scope recorded in the file. A filtered export is **not** a full backup.

### Import

- **Merge:** adds new assets and overwrites existing assets that have the same `id`.
- **Replace:** removes all current assets, then loads the file. You are asked to confirm first.

Import rules:

- Only `.json` files are accepted, up to **10 MB** and **50,000 assets**.
- The file may be the export wrapper shown below or a plain JSON array of asset objects.
- Unknown properties are dropped. Each record is validated against the field rules above.
- Oversized lists are rejected before their entries are processed (more than 2× the field maximum, or more than 100 custom fields). At most three invalid entries are listed per field.
- Invalid records are **rejected and listed with the reason**; they are never silently altered. Normalization is limited to trimming whitespace, removing control characters, lowercasing network identifiers and emails, and removing duplicate list entries.
- Duplicate IDs within the same file are rejected.
- Files with a different `schema` value, or a newer `schemaVersion`, are refused.
- After a **Replace** import, the unsaved-changes warning is cleared only if the data in the app exactly matches the file: no records were rejected, and no IDs or timestamps had to be generated. Otherwise the warning stays on until you export.

### File format

```json
{
  "schema": "cmdb-lite.assets",
  "schemaVersion": 1,
  "application": "CMDB Lite 1.0.0",
  "exportedAt": "2026-12-26T18:00:00.000Z",
  "assetCount": 1,
  "assets": [
    {
      "id": "web-01",
      "name": "Web Server 01",
      "assetTag": "IT-004512",
      "type": "Server",
      "status": "Active",
      "environment": "Production",
      "criticality": "High",
      "classification": "Internal",
      "description": "Public web front end.",
      "hostname": "web01.example.edu",
      "domains": ["example.edu", "www.example.edu"],
      "ipAddresses": ["10.20.5.10", "2001:db8::10"],
      "macAddresses": ["00:1a:2b:3c:4d:5e"],
      "os": "Ubuntu 24.04 LTS",
      "manufacturer": "Dell",
      "model": "PowerEdge R650",
      "serialNumber": "ABC1234",
      "location": "Data Center A, Rack B12",
      "department": "Central IT",
      "lastReviewed": "2026-11-01",
      "endOfSupport": "2029-04-30",
      "businessOwner": { "name": "Pat Owner", "email": "powner@example.edu", "phone": "785-555-0100" },
      "adminContact": { "name": "Ann Admin", "email": "aadmin@example.edu", "phone": "785-555-0101" },
      "technicalContact": { "name": "Tom Tech", "email": "ttech@example.edu", "phone": "+1 785 555 0102 x12" },
      "tags": ["pci", "web tier"],
      "customFields": [{ "key": "Rack", "value": "B12" }],
      "notes": "",
      "createdAt": "2026-12-01T15:00:00.000Z",
      "updatedAt": "2026-12-20T15:00:00.000Z"
    }
  ]
}
```

On import, list fields (`domains`, `ipAddresses`, `macAddresses`, `tags`) may also be given as comma-separated strings, and `customFields` may be given as a plain `{ "key": "value" }` object. Exports always use the array forms shown above.

---

## Reports (print to PDF)

Click **Print / PDF report** (or **Print / PDF** in an asset's detail pane), choose a report type, then select **Save as PDF** or **Microsoft Print to PDF** in the browser's print dialog.

| Report | Content |
|---|---|
| Selected asset | Full detail for the selected asset |
| Search results: detail | Full detail for each matching asset, one per page |
| Search results: summary | Totals by status, criticality and environment, plus an inventory table |
| Search results: contacts | Business owner, admin and technical contacts for each asset |

Each report includes:

- A title and an optional "Prepared by" name.
- The generation time, the search scope and the asset count.
- A handling marking, printed at the top and bottom (default: `INTERNAL USE ONLY`).

The report is built only when you print and is cleared from the page afterward.

---

## Settings

- **Remember assets in this browser:** saves data to `localStorage` so it survives a reload. This is **off by default**, and turning it on requires a confirmation. Browser storage is **not encrypted** and can be read by anyone with access to the browser profile. Don't enable it for restricted data or on shared computers. Turning it off deletes the stored data.
- **Delete all assets:** clears every record after confirmation.

The exported JSON file is meant to be the system of record.

---

## Security

The app was developed following OWASP-informed practices for client-side applications.

| Area | Control |
|---|---|
| Content Security Policy | `default-src 'none'`. Scripts and styles are allowed only by SHA-256 hash, and `connect-src`, `form-action`, `frame-src`, `object-src` and `base-uri` are all `'none'`. |
| DOM XSS | No `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval` or `new Function`. All output uses `textContent` or DOM nodes, and Trusted Types are enforced with `trusted-types 'none'`. |
| Event handlers | No inline handlers; every listener is attached with `addEventListener`. |
| Input validation | Records are rebuilt from an allow-list of fields, with type, format, length and count limits. Network identifiers, emails, phones and dates are checked for format. |
| Prototype pollution | `__proto__`, `constructor` and `prototype` keys are stripped while JSON is parsed, and only an object's own properties are read. |
| Character spoofing | Control, zero-width and bidirectional-override characters ("Trojan Source") are removed, and text is NFC-normalized. |
| Resource limits | Imports are capped at 10 MB and 50,000 assets. List and custom-field counts are checked before processing, and error output is capped. Other caps:  the table at 500 rendered rows, and search at 500 characters and 25 terms. |
| Integrity | Stored records are frozen. Imports are all-or-nothing per record, and Replace mode requires confirmation. |
| Data exposure | Local persistence is opt-in with a warning, and `referrer` is set to `no-referrer`. File names in downloads are sanitized. |

### Hosting on a web server

The `<meta>` CSP in the file works when the file is opened from disk, but browsers ignore some directives when CSP is delivered that way. If you host the file, send the policy as an HTTP header instead, which also allows `frame-ancestors`. Header CSP and meta CSP are both enforced; the stricter of the two applies.

The header policy for **v1.0.1**:

```
Content-Security-Policy: default-src 'none'; script-src 'sha256-2szvQ2Dw+Yd26quWzpGBgJjNYjV1pxVJqRBDuuKkDok='; style-src 'sha256-aJQJQoWRlna2Xj87sSjwZOjN4QDuSxlWpuq+2joWsBo='; img-src 'none'; font-src 'none'; connect-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; manifest-src 'none'; base-uri 'none'; form-action 'none'; require-trusted-types-for 'script'; trusted-types 'none'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Cache-Control: no-store
```

The hashes change whenever the file is edited. Recompute them as described in [Modifying the app](#modifying-the-app).

Example nginx location block:

```nginx
location = /cmdb-lite.html {
    add_header Content-Security-Policy "<policy above>; frame-ancestors 'none'" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "no-referrer" always;
    add_header Cache-Control "no-store" always;
}
```

Add `Strict-Transport-Security` at the site level when the file is served over HTTPS.

### About `trusted-types 'none'`

`require-trusted-types-for 'script'` together with `trusted-types 'none'` means that no Trusted Types policy can be created, so any HTML or script injection sink (such as `innerHTML`) throws an error. The app uses no such sinks, so this is the strictest setting available and needs no policy. Browsers that do not support Trusted Types ignore these two directives. The rest of the CSP still applies, and the code does not depend on Trusted Types to be safe.

Adding a named policy would only be needed if a future change has to write HTML strings to an injection sink. That would weaken the current design, so it has deliberately not been done.

### Verifying file integrity

Each release includes `cmdb-lite.html.sha256`. Verify the file before opening it:

```bash
# Linux / macOS
sha256sum -c cmdb-lite.html.sha256      # or: shasum -a 256 -c cmdb-lite.html.sha256
```

```powershell
# Windows PowerShell — compare with the value in cmdb-lite.html.sha256
(Get-FileHash .\cmdb-lite.html -Algorithm SHA256).Hash.ToLower()
```

A checksum downloaded from the same place as the file detects corruption, but **not** deliberate tampering by someone who can replace both files. For tamper evidence, publish the checksum through a separate trusted channel (for example a signed release, or a tag with a signed commit). The embedded CSP hashes only protect against injected content; they do not protect the file from being edited.

### Known limitations

- Some protections can only be sent as HTTP headers and do not apply when the file is opened from disk: `frame-ancestors` (clickjacking), HSTS and `X-Content-Type-Options`. See [Hosting on a web server](#hosting-on-a-web-server).
- The app does not encrypt data. Protect exported JSON files and any browser profile with persistence turned on according to your organization's data-handling requirements.
- There is no user authentication, role-based access or audit trail. Anyone who can open the file and the data can change it.
- Simultaneous edits by several people are not supported. Exchange exported JSON files to share data and merge changes.

---

## Modifying the app

The CSP allows the inline `<script>` and `<style>` blocks only by their SHA-256 hashes. **If you edit either block, the browser will block it until you update the matching hash** in the `Content-Security-Policy` meta tag. The browser console reports the expected hash when this happens.

To recompute the hashes, run the following Python script from the folder containing the file:

```python
import base64, hashlib, re
html = open("cmdb-lite.html", encoding="utf-8").read()
for tag in ("script", "style"):
    body = re.search(rf"<{tag}>(.*?)</{tag}>", html, re.S).group(1)
    digest = base64.b64encode(hashlib.sha256(body.encode("utf-8")).digest()).decode()
    print(tag, f"'sha256-{digest}'")
```

Replace the `script-src` and `style-src` hash values with the output, both in the meta tag and in any server header. Then regenerate the release checksum: `sha256sum cmdb-lite.html > cmdb-lite.html.sha256`.

---

## Testing

The 1.0.1 release was tested (40 automated checks) with an automated suite in headless Chromium, with the CSP enforced. It covered:

- Form validation, record creation and the unsaved-changes banner.
- Import of a mixed file containing valid records, invalid records, duplicate IDs, non-object entries, XSS payloads, prototype-pollution keys and bidirectional-override characters. Payloads stayed inert, and no script ran.
- Every search type: IPv4 and IPv6 CIDR (including embedded IPv4, `/0` and invalid prefixes), tags, phrases, exclusion, custom fields, contacts, enum prefixes and MAC normalization.
- Export, then Replace import of that export, with no data lost.
- Rejection of malformed JSON.
- Oversized lists (5,000 IPs, 500 custom fields) rejected before processing, the 51-custom-field limit, capped error output, and MAC separator validation.
- Unsaved-changes behaviour after Replace imports, both clean and with generated IDs or rejected records.
- Building the summary and selected-asset reports, and rendering a PDF.
- Opt-in persistence across a reload, and cleanup when persistence is turned off.
- No console errors or CSP violations.

**Not yet verified:**

- Firefox, Safari and Edge.
- The interactive print dialog in each browser.
- Very large datasets near the 50,000-asset limit.
- The server-header CSP template on a live web server.

---

## Browser support

Requires a current browser that supports `<dialog>`, `BigInt`, `crypto.randomUUID` (or `crypto.getRandomValues`), `Blob` downloads and CSS `@media print`. Current Chromium-based browsers and Firefox meet these requirements.

---

## License

Add your organization's chosen license here.

---

## Changelog

### 1.0.1

- Enforced list and custom-field caps before and during processing, and capped the number of validation errors reported per field.
- Added IPv6 CIDR range matching. Invalid CIDR queries now match nothing and show a warning, instead of falling back to a prefix match.
- A Replace import now keeps the unsaved-changes warning unless the data in the app exactly matches the imported file.
- Simplified MAC address validation into a single pattern (mixed separators are still rejected).
- Documented the HTTP-header CSP template, explained the `trusted-types` design, and added a release SHA-256 checksum.

### 1.0.0

- Initial release.
