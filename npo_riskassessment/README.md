# Nonprofit Security and CTI Requirements Wizard (`npo_riskassessment`)

A standalone, offline, browser-based self-assessment that helps small nonprofits understand their cybersecurity exposure, pick the next three most useful actions, and produce intelligence requirements. Model **4.1** adds controlled answers and a derived **threat profile** so the results can be matched by the **NPO Threat Actor Mapper** against MISP Galaxy threat-actor data and MITRE ATT&CK.

> **This is a self-assessment, not an audit.** It records whether defined controls exist; it does not test how well they are configured. Framework mappings are analyst judgment and some are marked UNVERIFIED (see [Limitations](#limitations-and-unverified-mappings)).

---

## Contents

- [Features](#features)
- [Security and privacy design](#security-and-privacy-design)
- [Installation](#installation)
- [How to use](#how-to-use)
- [Saving, importing, and exporting](#saving-importing-and-exporting)
- [Upgrading from model 4.0](#upgrading-from-model-40)
- [Export format (model 4.1)](#export-format-model-41)
- [Using the export with the NPO Threat Actor Mapper](#using-the-export-with-the-npo-threat-actor-mapper)
- [Testing](#testing)
- [Limitations and UNVERIFIED mappings](#limitations-and-unverified-mappings)
- [Changelog](#changelog)

---

## Features

- **Nine-step guided wizard:** Start, Intake, Threat model, Attack surface, Intelligence capability, Controls & score, Results, Engagement, Report & export.
- **Risk-path model:** 16 common nonprofit attack paths (P1–P16) are scored against 20 controls (C1–C20), producing an exposure index (0–100), number of paths closed, and maturity tier (0–3).
- **Top three recommendations** ranked by modeled index improvement relative to hours and cost.
- **Plain-language questions** written for non-technical staff. Framework references (ATT&CK, D3FEND, CIS Controls v8, NIST CSF 2.0) are stored as metadata and shown only when **Show framework references** is turned on.
- **Controlled answers** (Yes / No / Not sure / Not applicable, picklists, counts, dates, ISO country codes) with optional notes fields so owners can still explain.
- **Model 4.1 question areas:** internet-facing services, email and sign-in platform, sign-in records and alert review, and targeting indicators.
- **Printable report** (browser Print / Save as PDF) and copy-to-clipboard report text.
- **Exports:**
  - Full assessment JSON, including the derived `threatProfile` block.
  - CTI Intelligence Requirements Architect–compatible JSON (GIRs, FCRs, IERs, DIRs, PIRs, SIRs).
- **Backward compatibility:** imports model 4.0 files, migrates them to 4.1, and shows a migration summary.

## Security and privacy design

- **No network access.** No CDN, no third-party libraries, no analytics. The Content Security Policy is:
  `default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; connect-src 'none'; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`
- **No inline script or style.** All code is in `app.js`; all styling in `styles.css`.
- **OWASP-aligned input handling:**
  - Imports are limited to 5 MB, 10 levels of nesting, 10,000 properties, 500 items per array, and 5,000 characters per string.
  - `__proto__`, `prototype`, and `constructor` keys are rejected.
  - Every enum, ISO country code, boolean, count, and date is validated; unknown fields and invalid values cause the import to fail with a clear message.
  - All user text is escaped or written with `textContent` when rendered.
- **Data stays local.** Progress is saved only to this browser's `localStorage`, and only when you click **Save my progress so far**.
- **Private notes stay out of exports by default.** Names entered in the "uncomfortable questions" notes are excluded from the JSON export unless you tick **Include private notes**.
- **The threat profile never contains names or contact details.** It is built only from controlled answers and fixed labels.

## Installation

No build step and no server are required.

1. Download or clone the repository.
2. Keep these three files together in one folder:

   ```
   index.html
   styles.css
   app.js
   ```

3. Open `index.html` in a current desktop browser (tested in Chromium).

To host it internally, serve the same three files from any static web server. Adding the CSP above as an HTTP header is recommended.

## How to use

Plan on about 60–90 minutes for a first pass. Answer **Not sure** rather than guessing; "Not sure" answers are listed in the report as items to confirm.

1. **Start** — Read the scope notes. Use **Resume saved progress** if you saved earlier, or **Import** to load a JSON file.
2. **Intake** — Organization name, mission, who handles technology, and referral triggers. If the page says **Refer or pause** (for example, possible active compromise), stop and get help first.
   - Pick your **primary country** and any **other countries** from the lists. Use the regions box for U.S. states or metro areas.
   - Answer the two targeting questions: threats or harassment in the past two years, and topics a government or group opposes.
3. **Threat model** — Rate the five threat actors, mark the information you hold and your **crown jewels**, tick past incidents, and describe what is most likely, most damaging, and what you are least prepared for (choose the closest category, then add your own words).
4. **Attack surface** —
   - **Internet-facing services:** website platform, who updates it, any self-run servers, remote-access methods, and who updates those.
   - **Email and sign-in:** email service, type of second sign-in step, and whether older sign-in methods are turned off.
   - **Sign-in records:** whether sign-ins are recorded and whether anyone reads security alerts.
   - **Tables:** fill in Systems (second-step type, reachable from the internet, shared login), Vendors (breach-notice commitment, holds crown jewels), and Accounts (email, money, admin, still active, date last reviewed).
   - **Uncomfortable questions:** answer Yes / No / Not sure and give a count where asked. Put names only in the private notes.
5. **Intelligence capability** — Who receives security information, what they can act on, and preferred formats.
6. **Controls & score** — Answer C1–C20. Each control shows what "done" looks like. The score updates as you go.
7. **Results** — Review the exposure index, paths closed, tier, top three recommendations, and attack-path table. Assign an owner and due date to each recommendation.
8. **Engagement** — Optional checklist for advisors running this with an organization.
9. **Report & export** — Review the report, then **Print / Save as PDF**, **Copy report text**, **Export JSON**, or **Export CTI Architect JSON**.

**Show framework references** (in the header) displays ATT&CK, D3FEND, CIS, and CSF tags under each question and control. It is meant for IT providers and advisors; it does not appear in print.

## Saving, importing, and exporting

| Action | What it does |
|---|---|
| **Save my progress so far** | Stores the assessment in this browser's `localStorage`. Not automatic. |
| **Resume saved progress** | Loads and re-validates the saved copy (4.0 copies are migrated). |
| **Import** | Loads a 4.0 or 4.1 JSON file after validation. Click Save afterwards to keep it in the browser. |
| **Export JSON** | Downloads `nonprofit-risk-assessment-YYYY-MM-DD.json` with `meta`, `responses`, `tables`, and a freshly built `threatProfile`. |
| **Export CTI Architect JSON** | Downloads intelligence requirements in the CTI Intelligence Requirements Architect format. |
| **Erase** | Clears the browser copy and reloads. Export first if you need a copy. |

Treat exported JSON as **sensitive**: the full export contains free-text answers, table contents, and (if you chose) private notes. Share the report or the `threatProfile` when less detail is needed.

## Upgrading from model 4.0

Import a 4.0 file normally. The wizard converts free text to controlled values **only when the meaning is clear**; otherwise it leaves the answer as `unknown` or blank and keeps the original text in a notes field. A banner lists every change (before → after, and the rule used).

| 4.0 field | 4.1 rule |
|---|---|
| Country text | Exact name or known alias (e.g., "united states of america", "USA", "UK") → ISO code; anything else is kept in the regions notes. |
| Systems `mfa` | SMS/text → `sms`; authenticator/app/push/TOTP → `app`; security key/passkey/FIDO → `key`; 1fa/none/off → `none`; anything else (including `2fa`, `mfa`, `yes`) → `unknown`. |
| Vendors `notice` | Contract/SLA/DPA → `contractual`; informal/verbal → `informal`; no/none → `none`; anything else → `unknown`. |
| Accounts yes/no | yes/true/x → `true`; no/false → `false`; anything else → `null`. |
| Uncomfortable questions | no/none/nobody → No; "n/a" → left blank; named items → Yes (with count for the leavers question). Original text moves to private notes. |
| Email provider | Derived from the "where does email live" text when it names a recognized service; multiple → `mixed`. |
| Least prepared for | Category set only when exactly one keyword category matches. |

Review the converted answers, fill in the new 4.1 questions, then **Save** and **Export**.

## Export format (model 4.1)

```text
{
  meta:          { modelVersion: "4.1", created, updated, migratedFrom?, privateNotesIncluded },
  responses:     { intake, profile, threat, surface, controls, context, plan, intelligence, engagement },
  tables:        { systems[], vendors[], accounts[] },
  threatProfile: { ...derived, read-only... }
}
```

Key enumerations:

| Field | Allowed values |
|---|---|
| `tables.systems[].mfa`, `surface.identity.mfaType` | `none`, `sms`, `app`, `key`, `unknown` |
| `tables.vendors[].notice` | `contractual`, `informal`, `none`, `unknown` |
| `surface.web.platform` | `static`, `wordpress`, `othercms`, `builder`, `none`, `unknown` |
| `surface.web.patchOwner`, `surface.infraPatchOwner` | `staff`, `volunteer`, `contractor`, `provider`, `nobody`, `unknown`, `na` |
| `surface.remoteAccess.*` | `vpn`, `rdp`, `remoteSupport`, `ssh`, `none`, `unknown` (booleans) |
| `surface.identity.provider` | `microsoft365`, `google`, `hosting`, `consumer`, `mixed`, `other`, `unknown` |
| Yes/No questions | `Yes`, `No`, `Not sure` (plus `Not applicable` for controls and legacy sign-in) |
| Countries | ISO 3166-1 alpha-2 codes |

### `threatProfile` (derived, read-only)

Rebuilt on every export; any imported `threatProfile` is discarded.

| Key | Contents |
|---|---|
| `countries` | ISO code, English name, MISP spelling(s), primary flag |
| `sectors`, `mispTerms` | Selected sectors and MISP `cfr-target-category` terms |
| `incidents` | Past incidents with ATT&CK IDs and MISP `cfr-type-of-incident` values |
| `attentionLevel` | `general`, `possible`, or `high`, plus `attentionSources` |
| `exposedTechniques` | ATT&CK IDs, each with the source question/control and status (`gap`, `partial`, `unknown`, `exposed`, `observed`) |
| `controlGaps` | Controls not answered Yes/N/A, with D3FEND, CIS, CSF, and behavior tags |
| `behaviorWeights` | Weight and source questions per Mapper group: financial, ransomware, credential, espionage, hacktivism, web, harassment, supplychain, destructive |
| `crownJewels` | Selected crown-jewel asset labels |
| `internetFacing` | Website, self-hosting, remote access, email, MFA, legacy sign-in, and logging answers |

**Attention level rule:**
- **high** — threatened in the past two years, targeted attention = Yes, dangerous-population = Yes, a high-attention sector (human rights, advocacy, journalism, democracy, legal, international development, humanitarian), or an opposed topic selected.
- **possible** — none of the above, but one of those answers is "Not sure" or "least prepared for" is a targeted attack.
- **general** — otherwise.

**Behavior weight rule:** past incident +1.5; unfavorable answer or control gap +1; "Not sure"/unknown +0.5; "least prepared for" category +1.

## Using the export with the NPO Threat Actor Mapper

1. Export JSON from the wizard.
2. Load it into the NPO Threat Actor Mapper along with MISP Galaxy `threat-actor.json`.

> **Compatibility:** Mapper v1.1.0 accepts model 4.0 only. It must be updated to read model 4.1 and the `threatProfile` block (accept `4.1`, read countries/sectors/incidents from `threatProfile`, use the table enums instead of free-text parsing, seed behavior weights, and feed `exposedTechniques` into recommendations). Until then, keep a 4.0 export for use with the current Mapper.

## Testing

Executed in headless Chromium against the delivered files:

- Page loads with no console or page errors.
- A real 4.0 export imports, migrates to 4.1, and shows the migration summary.
- Export → import → export produces identical data.
- Private notes are excluded from export by default; the threat profile contains no names, emails, or organization identifiers from the sample.
- Every new input binds and exports correctly; save → reload → resume preserves multi-select countries.
- Rejected as expected: invalid enum, invalid ISO code, invalid date, free text in enum/boolean table cells, wrong model version, `__proto__` key, files over 5 MB, strings over 5,000 characters.
- Script in user text renders as plain text.

**Not tested:** Firefox, Safari, mobile browsers, screen readers, print/PDF layout, CSP delivered as an HTTP header, and Mapper consumption of 4.1 files.

## Limitations and UNVERIFIED mappings

- The exposure index measures modeled control coverage against the organization's own baseline. It is **not** a breach probability and should not be used to compare organizations.
- ATT&CK technique IDs, D3FEND technique names, CIS Controls v8 safeguard numbers, and NIST CSF 2.0 categories were assigned by analyst judgment and **not checked against official releases or crosswalks**. Verify before relying on them.
- MISP sector and incident terms exist in the referenced `threat-actor.json`; how they are assigned to wizard sectors and incidents is judgment. "Environmental" has no matching MISP term.
- Country names come from the browser's Unicode CLDR data, not the ISO maintenance agency's official short names.
- Self-reported answers may be incomplete or inaccurate. Confirm "Not sure" items with whoever manages each system.

## Changelog

### 4.1
- Controlled answers for countries, systems MFA, accounts, vendor breach notice, uncomfortable questions, and "least prepared for."
- New questions: internet-facing services, email and sign-in platform, sign-in records and alert review, targeting indicators.
- Framework metadata on questions and controls C1–C20, with an optional display toggle.
- Derived `threatProfile` in the JSON export; private notes excluded by default.
- 4.0 import and migration with a summary banner; validation for every new enum, code, and date.

### 4.0
- Previous release: risk-path model, controls C1–C20, report, print, and CTI Architect export.
