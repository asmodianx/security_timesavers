# Email Header, Body & Attachment Analyzer

A standalone, offline, single-file HTML/JavaScript tool for triaging suspicious email. Drop in an Outlook `.msg` or RFC 822 `.eml` file to analyze its headers, sender authentication, message bodies, and attachments. The tool extracts indicators of compromise (IOCs), computes attachment hashes, and flags common phishing and obfuscation techniques.

Everything runs locally in the browser tab. Nothing is uploaded, rendered, executed, or fetched.

> **Version:** 2.1.0
> **Dependencies:** none (no third-party libraries, no CDNs, no build step required to use)

---

## Table of contents

- [Features](#features)
- [Quick start](#quick-start)
- [Using the tool](#using-the-tool)
- [Exports](#exports)
- [Security design](#security-design)
- [Limits](#limits)
- [Known limitations](#known-limitations)
- [Interpreting results](#interpreting-results)
- [Browser support](#browser-support)
- [License](#license)

---

## Features

### Message parsing
- **EML:** full MIME parsing, including nested multiparts, base64, quoted-printable, RFC 2047 encoded headers, RFC 2231 filename continuations, and attached `message/rfc822` messages.
- **MSG:** native Outlook (OLE compound file) reader. Extracts plain-text, HTML, and compressed RTF bodies, recipients, attachments, and embedded `.msg` attachments, which are analyzed recursively.
- **RTF bodies:** decompresses `PR_RTF_COMPRESSED` (LZFu) and de-encapsulates HTML from `\fromhtml1` RTF.

### Sender authentication (SPF / DKIM / DMARC / ARC / compauth)
Assessed offline from header values:
- Parses `Authentication-Results`, `Received-SPF`, `ARC-*`, and `X-Original-Authentication-Results`, including Google's and Microsoft 365's formats.
- Ignores `Authentication-Results` headers that appear below every `Received` header (added before the first relay, likely by the sender).
- Computes DMARC alignment of the From domain against the SPF and DKIM domains, under relaxed and strict rules, and compares it with the receiver's verdict.
- Explains Microsoft composite authentication (`compauth`) reason codes.
- Inspects DKIM signatures:
  - Recomputes the body hash (`bh=`) for `.eml` files
  - Estimates RSA key size
  - Flags `rsa-sha1`, `l=` body-length limits, From not signed or not oversigned, and expired or future timestamps
- Flags spoofing clues: multiple From headers, DMARC evaluated for a different domain than the one displayed, email addresses in the display name, a mismatched Reply-To, and `Received` timestamps that go backwards.
- Shows a `Received` hop table with IPs, delays, and TLS indicators, plus related filtering headers such as `X-Forefront-Antispam-Report`.

### Body analysis and obfuscation detection
- **Hidden HTML text:** zero-point and microscopic fonts, `display:none`, `visibility:hidden`, `opacity:0`, `mso-hide:all`, hiding through CSS class rules, off-screen positioning, clipping, zero-size containers, and text the same color as its background.
- **Filter-evasion tricks:** words split by HTML comments, single-character element fragmentation, letters encoded as numeric HTML entities, text injected through CSS `::before`/`::after`, and `bidi-override` text reversal.
- **Hidden text in RTF:** `\v` hidden text and `\fs0`–`\fs2` tiny text.
- **Suspicious characters:** zero-width characters, bidirectional controls (including RTLO), non-printable control characters, Unicode TAG characters (hidden text is decoded and shown), variation selectors, private-use characters, and mixed-script homoglyph words such as Cyrillic letters inside Latin words.
- **Body comparison:** plain-text, HTML, and RTF versions are compared by word overlap, with lists of words and URLs that appear in only one version. Visible and hidden HTML text are also compared.

### Links and active content
- Detects link text that doesn't match the real destination.
- Flags `javascript:`, `data:`, `file:`, and UNC links.
- Flags URLs with IP or punycode hosts, embedded credentials, non-standard ports, shorteners, or commonly abused hosting platforms.
- Unwraps Microsoft Safe Links, Proofpoint URL Defense, and common redirect parameters.
- Detects forms (including password fields), scripts, event handlers, iframes and embedded objects, meta refresh, `<base href>`, tracking pixels, and remote resources.

### Attachment analysis
- **Hashes:** SHA-256, SHA-1, and MD5 for every attachment, including files found inside archives.
- **File identity:** detects the real file type from its content and compares it with the extension and declared MIME type. Also reports entropy.
- **Filename tricks:** RTLO and other invisible characters, double extensions, padded names, and high-risk extensions.
- **Archives:** ZIP, GZIP, and TAR files are unpacked and analyzed recursively, with limits. Flags password-protected archives, nested archives, path traversal, and possible decompression bombs. If the message body contains what looks like the password, that is reported too.
- **Office Open XML** (`.docx`, `.xlsm`, …): VBA projects, Excel 4.0 macro sheets, ActiveX, remote template injection, external OLE links and protocol-handler targets, DDE fields, embedded objects, and hidden or tiny text runs.
- **Legacy Office / OLE:** VBA storage, encrypted documents, Equation Editor objects, XLM macro sheets, and embedded OLE Package objects, which are extracted and analyzed.
- **PDF:** JavaScript, OpenAction, AA, Launch, embedded files, SubmitForm, XFA, and encryption. Decodes hex-escaped names such as `/J#61vaScript` and extracts link URLs, including ones inside compressed streams.
- **RTF:** embedded objects, `\objupdate`, Equation Editor object classes, field codes, and malformed headers.
- **HTML / SVG attachments:** full HTML analysis plus HTML-smuggling detection.
- **Other file types:**
  - Executables (PE, ELF, Mach-O, Java)
  - LNK shortcuts
  - ISO, VHD, and VHDX disk images
  - OneNote files (embedded files are extracted)
  - CHM help files
  - Data appended after the end of an image
  - Script and command indicators

### IOC extraction
- URLs, domains, IPv4/IPv6 addresses, email addresses, MD5/SHA-1/SHA-256 hashes, Bitcoin addresses, and phone numbers.
- Recognizes defanged input (`hxxp`, `[.]`, `[at]`).
- Each IOC lists its source and notes. Private and reserved IP ranges are labeled, and XML schema/namespace domains can be hidden.

---

## Quick start

1. Download `email_analyzer_v2.1.html`.
2. Open it in a current Chromium-based browser (Microsoft Edge or Google Chrome) or Firefox.
3. Drag a `.msg` or `.eml` file onto the drop area, or click it to choose a file.

No installation, server, or internet connection is needed.

> **Tip:** For the most complete results, analyze the original `.eml` or `.msg` file. Pasted headers or screenshots aren't supported. `.eml` files allow DKIM body-hash checks; `.msg` files don't keep the original encoded body.

---

## Using the tool

| Tab | What it shows |
|---|---|
| **Findings** | Every finding sorted by severity (High / Medium / Low / Info), with a minimum-severity filter |
| **Headers** | Key headers and the full technical header block |
| **Authentication** | SPF/DKIM/DMARC/compauth/ARC summary, alignment table, parsed `Authentication-Results`, DKIM signature details, ARC chain, `Received` hops, related headers |
| **Body** | Plain-text body, visible and hidden HTML text, link table, HTML source (shown as text, never rendered), RTF body and source, MIME structure |
| **Obfuscation** | Character scans with code points and context, decoded TAG text, homoglyph words, hidden HTML blocks, CSS-generated text |
| **Comparison** | Word and URL differences between the plain-text, HTML, and RTF bodies |
| **Attachments** | Summary table with hashes and flags, plus per-file details (archive entries, OLE streams, PDF keywords, extracted document text) |
| **IOCs** | Filterable indicator table with optional defanging |
| **Export** | Download buttons for reports (see below) |

**Options**
- **Reveal invisible characters:** shows hidden characters as visible markers such as `⟦U+200B ZERO WIDTH SPACE⟧`.
- **Hide XML namespace/schema domains:** removes noise such as `schemas.openxmlformats.org` from the IOC list and exports.

**Embedded messages:** forwarded or attached emails get their own analysis. Use the **Message** selector on the Headers, Authentication, Body, Obfuscation, and Comparison tabs to switch between them.

---

## Exports

| Export | Format | Contents |
|---|---|---|
| Full report | JSON | Findings, IOCs, attachment tree with hashes and flags, per-message headers, bodies, authentication assessment, character scans, comparisons |
| IOCs | CSV | type, value, defanged value, count, sources, notes |
| IOCs defanged | TXT | Defanged indicators grouped by type, ready to paste into tickets |
| Attachment hashes | CSV | Path, name, size, detected type, SHA-256, SHA-1, MD5 (includes the email file itself) |
| Findings | CSV | Severity, category, finding, detail, source |

Exports are generated locally. CSV cells beginning with `=`, `+`, `-`, `@`, tab, or carriage return are prefixed with an apostrophe to prevent formula injection.

---

## Security design

The tool is built to handle hostile input safely and follows OWASP-informed practices:

- **No network access.** A hash-pinned Content-Security-Policy (`default-src 'none'`, `connect-src 'none'`, `img-src 'none'`, `form-action 'none'`, `base-uri 'none'`) blocks all outbound requests and any script or style that isn't part of the app.
- **No HTML injection.** Untrusted content only enters the page as text nodes. The app doesn't use `innerHTML`, `eval`, or inline event handlers.
- **Inert HTML parsing.** Email HTML is parsed with `DOMParser` into a document that is never displayed. Scripts don't run and remote resources are never loaded.
- **Prototype-pollution resistant.** Parsed parameter and property maps use null-prototype objects.
- **Bounded processing.** File size, decompression output, archive entries, nesting depth, MIME parts, and display length are all capped (see [Limits](#limits)).
- **Local hashing.** WebCrypto is used for SHA-1 and SHA-256. Pure-JavaScript fallbacks (MD5, SHA-1, SHA-256) were checked against Node.js `crypto`.

> **Note:** When you open the browser's developer console, you may see Content-Security-Policy errors while a message is analyzed. They come from the email's own inline styles being blocked by the policy, which is expected.

---

## Limits

| Limit | Value |
|---|---|
| Maximum input file size | 50 MB |
| Decompressed output per archive entry / PDF stream | 10 MB |
| Total decompressed output per analysis | 64 MB |
| Nested archive / embedded message depth | 3 |
| ZIP entries listed / analyzed | 2,000 / 200 |
| PDF streams inspected | 300 |
| MIME nesting depth / total parts | 25 / 500 |
| Bytes scanned for strings per binary file | 16 MB |
| Characters displayed per text view | 200,000 (full content is in the JSON export) |

When a limit is reached, the tool notes it in the findings or the attachment details.

---

## Known limitations

- **No DNS lookups.** SPF records, DKIM public keys, and DMARC policies are not retrieved. DKIM header signatures are not cryptographically verified; the receiver's verdict is shown, and alignment and body hashes are checked locally.
- **DKIM body-hash checks need `.eml`.** A body-hash mismatch on received mail is often harmless (for example, Safe Links rewriting or re-saving a message). It is rated low when the receiver reported DKIM pass.
- **Organizational domains** are found using a built-in subset of the Public Suffix List, so rare suffixes may be grouped incorrectly.
- **Not unpacked:** RAR, 7z, CAB, BZIP2, and XZ archives are identified and flagged, but their contents are not inspected. ZIP64 archives are listed only partially.
- **No VBA source decompression.** Macro detection is based on file structure and text strings.
- **No QR-code decoding** of image attachments.
- **No reputation lookups.** IOCs are not checked against threat-intelligence services.
- Pre-encrypted content (encrypted archives, documents, and PDFs) cannot be inspected.

---

## Interpreting results

Findings are **indicators for analyst review, not verdicts**. Many legitimate messages trigger findings, for example:

- Marketing mail often has tracking pixels, hidden preheader text, a different Reply-To domain, and third-party DKIM signers.
- Forwarding and mailing lists commonly break SPF, DKIM body hashes, and DMARC. ARC results may explain the failure if the sealer is trusted.
- A Microsoft `compauth=fail` is a filtering signal, not proof the message was blocked or malicious. Check message trace for the actual delivery outcome.

Weigh findings together. For example, a DMARC failure plus link-text mismatches, hidden text, and a credential form is far more significant than any single item.

---

## Browser support

Tested in Chromium and Microsoft Edge. Requires a modern browser with `DecompressionStream`, `DOMParser`, `TextDecoder`, and Unicode property escapes in regular expressions (current Edge, Chrome, Firefox, and Safari). WebCrypto is used when available, with built-in fallbacks otherwise.

Light and dark themes follow the operating system setting.

---

## License

Add your organization's preferred license here (for example, MIT) before publishing.
