# NPO Threat Actor Mapper

A standalone, offline HTML/JavaScript application that combines the output of the **Nonprofit Security and CTI Requirements Wizard** (`npo_riskassessment`) with **MISP Galaxy** cluster data to:

1. Screen for publicly documented threat actors whose targeting, geography, behavior, and ATT&CK techniques resemble the organization's risk profile.
2. Recommend defensive focus areas, mapped to **MITRE D3FEND** tactics/techniques, **CIS Controls v8 (IG1)** safeguards, **NIST CSF 2.0** categories, and the wizard's own controls.

> **Screening, not attribution.** Results identify actors that are *plausibly relevant* to a profile. They are not evidence that any actor is targeting the organization. Most incidents affecting small nonprofits come from opportunistic, unattributed crime.

## Files

| File | Purpose |
|---|---|
| `index.html` | Application page with a strict Content Security Policy |
| `styles.css` | Styles (light/dark, print) |
| `app.js` | Validation, parsing, scoring, recommendations, and UI |
| `README.md` | This document |

No build step, no dependencies, no CDN. Keep the three application files in the same folder with these exact names.

## Supported inputs

| Input | Support |
|---|---|
| Wizard full export, model **4.1** | Full. Responses, tables, and the derived `threatProfile` block |
| Wizard full export, model **4.0** | Full, using free-text interpretation where 4.1 now uses picklists |
| CTI Architect JSON | Reduced (sectors, countries, incidents, critical assets) |

## Quick start

1. Open `index.html` in a current browser, or host the folder as static files.
2. **Load the risk assessment** (wizard: **Export full assessment JSON**).
3. **Review the extraction.** Open *Data extracted from the assessment* to see every field read, its value, how it is used, the findings derived from it, and any input warnings.
4. **Download and load MISP Galaxy data** using the links in the app:

| File | Need | Used for |
|---|---|---|
| [`threat-actor.json`](https://github.com/MISP/misp-galaxy/blob/main/clusters/threat-actor.json) | Required | Actor names, synonyms, victims, target categories, incident types, sponsors |
| [`mitre-intrusion-set.json`](https://github.com/MISP/misp-galaxy/blob/main/clusters/mitre-intrusion-set.json) | Recommended | Links actors to ATT&CK techniques; needed for 4.1 exposed-technique overlap |
| [`mitre-attack-pattern.json`](https://github.com/MISP/misp-galaxy/blob/main/clusters/mitre-attack-pattern.json) | Recommended | Technique IDs, names, and tactics |
| [`microsoft-activity-group.json`](https://github.com/MISP/misp-galaxy/blob/main/clusters/microsoft-activity-group.json) | Optional | Additional actor records |

5. Adjust sectors, countries, or targeted attention if needed, then click **Identify potential threat actors**.
6. Review actors (with evidence), non-MISP risk sources, and ranked focus areas. Export JSON or CSV, or print to PDF.

## What is read from the assessment

Validation mirrors the wizard's import rules: nesting depth ≤ 10, strings ≤ 5,000 characters, lists ≤ 500 items, ≤ 10,000 properties, and no prototype keys. Checkbox indexes, control IDs and answers, worksheet scores (1–5), Yes/No/Not sure fields, and 4.1 enums are all checked. Unexpected values are ignored and reported as warnings.

| Source | Fields | Used for |
|---|---|---|
| Profile | Sectors; primary country (ISO code in 4.1, text in 4.0); additional regions; targeted attention; threats received (4.1); opposed topics (4.1) | Sector and geography matching; attention level |
| Intake | Physical-danger population | Attention level and referral notice |
| Threat worksheet | Prior incidents; actor ratings and "why" notes; crown jewels; narrative fields; least-prepared category (4.1) | Behavior weighting and focus areas (ratings of 1 add nothing) |
| Controls and context | All 20 control answers; context flags | Recomputes the 16 risk paths with the wizard's formula |
| Attack surface | Uncomfortable questions (text in 4.0; Yes/No/Not sure + count in 4.1); leadership and travel checks; domain notes | Access, identity, exposure, device, vendor, and response findings |
| Attack surface (4.1) | Email provider, MFA type, legacy sign-in disabled; website platform and update owner; self-hosted servers; remote access; infrastructure patch owner; sign-in logs; alert review | Identity, website, patching, and logging findings |
| Tables | Systems (`mfa` enum, `internetFacing`, `sharedLogin` in 4.1); vendors (`notice` enum, `holdsCrownJewels`); accounts (booleans and `lastReviewed` in 4.1) | MFA gaps, single points of failure, vendor and access findings |

**Not used:** mission text, staff counts, intelligence-delivery preferences, contact names and emails, table notes, and plan tracking. These are not exported.

## How the 4.1 `threatProfile` is handled

The `threatProfile` block is derived data, so the mapper treats it as untrusted:

- **Validated:** the schema must be `npo-riskassessment/threatProfile/4.1`. ATT&CK IDs must match `T####` or `T####.###`. Statuses must be `gap`, `exposed`, or `unknown`. Attention must be `general`, `possible`, or `high`. Behavior weights must be known groups with values from 0 to 100.
- **Cross-checked against the responses:**
  - Sector index/label pairs must match the wizard list and be selected.
  - Countries must be present in the responses.
  - Control-gap answers and crown jewels must agree with the responses.
  - A profile generated before the assessment's last update is flagged as stale.
  - Disagreeing entries are ignored, and the responses win.
- **Used for:**
  - MISP sector terms and country names extend sector and geography matching.
  - Exposed techniques add focus-area weight. They also add up to 10 behavior points per actor that uses them: 2 for a gap, 1.5 for exposed, and 1 for unknown, per technique, with sub-techniques matched by parent ID.
  - Behavior weights replace the mapper's finding-based weights at half weight, to avoid double counting.
  - The attention level is used when it is higher than the mapper's own.

## Actor scoring (0–100)

| Component | Points | Basis |
|---|---|---|
| Sector | 40 (20 if found only in the description) | Nonprofit/NGO terms, sector terms, and 4.1 MISP sector terms matched against MISP target and victim fields. Broad words count only in those fields |
| Geography | 20 (10 description, 8 "global") | Countries (and 4.1 MISP names) vs. victim fields. MISP `country` (actor origin) is not treated as a victim |
| Behavior | up to 25 | Behavior-weight similarity plus ATT&CK overlap with exposed techniques |
| Actor type | up to 15 | Financially motivated actors are weighted highest for general profiles. State-associated, espionage, and hacktivist actors are weighted higher for high-attention profiles. A possible-attention profile is weighted halfway |

An actor is listed only if it meets the minimum score and has a sector match, or both a behavior and a geography match.

## Defensive focus areas

Weights come from:
- Open and reduced risk paths
- Prior incidents and assessment findings
- Exposed techniques
- Worksheet ratings
- Listed actors' behaviors, their overlap with exposed techniques, and their ATT&CK techniques

Each area lists:
- General tasks
- D3FEND tactics and technique names
- CIS v8 IG1 safeguards
- NIST CSF 2.0 categories
- Related wizard controls and the organization's answers
- Ranking drivers
- Driving techniques, labeled "exposed in assessment" and/or "used by listed actors"

The mappings in `app.js` (`FOCUS`, `TECHNIQUE_FOCUS`, `TACTIC_FOCUS`, `BEHAVIORS`, `TEXT_HINTS`) are curated starting points. Verify them at [d3fend.mitre.org](https://d3fend.mitre.org/), [attack.mitre.org](https://attack.mitre.org/), and [cisecurity.org/controls](https://www.cisecurity.org/controls).

## Security design (OWASP-aligned)

- **No network or storage:** the CSP sets `default-src 'none'` and `connect-src 'none'`. The app uses no `fetch`, XHR, cookies, or browser storage.
- **No third-party code** and **no inline script or style** (`script-src 'self'`, `style-src 'self'`).
- **Safe rendering:** untrusted text is inserted as DOM text nodes only. There is no HTML-string injection, `eval`, or `new Function`.
- **Input validation:**
  - Size limits on all files.
  - Strict UTF-8 decoding.
  - Wizard-equivalent structural limits.
  - Prototype-key rejection.
  - Enum, ISO-code, date, ATT&CK-ID, and UUID checks.
  - Field-by-field copying.
  - Wrong-step file detection.
- **Safe links:** only http/https links without credentials are rendered, and they open with `rel="noopener noreferrer"`.
- **Safe CSV:** formula-injection prefixes are neutralized.
- **Provenance:** the SHA-256 hash of each loaded MISP file is shown and exported.

## Exports

- **Results JSON** (`npo-threat-actor-mapper/results/1.2`) includes:
  - Model version and whether the `threatProfile` was used
  - Profile, attention level, internet-facing summary, and exposed techniques
  - Findings and input warnings
  - Dataset provenance
  - Actors with score breakdown, evidence, and exposed techniques used
  - Focus areas
- **Actors CSV:** one row per actor, including technique-overlap points and exposed techniques used.
- **Print / Save as PDF.**

Exports contain profile and findings data, but no contact details or table notes. Review exports before sharing.

## Limitations

- MISP Galaxy targeting data is uneven, and keyword matching can produce false positives or miss actors.
- The 4.1 picklist values recognized without a warning are the ones seen in the sample export. Other safe codes are accepted and reported.
- The built-in ISO country list covers about 60 common codes. Other codes fall back to the name in the `threatProfile`.
- Insider, dispute-driven, accidental, and most opportunistic threats are reported separately as non-MISP sources.
- Recommendations are general guidance, not compliance requirements.

## Testing status

The mapper was tested in Node.js with the real 4.0 and 4.1 wizard exports and synthetic MISP-structured fixtures. Tests covered:

- 4.1 field extraction
- `threatProfile` validation and cross-checks (tampered sector labels, control answers, attention, weights, and technique IDs; stale detection; wrong schema)
- Exposed-technique overlap scoring
- Unsupported model versions and prototype-key rejection
- Absence of contact data in exports
- DOM ID wiring

The browser UI and the live MISP Galaxy files have not been tested.

## Attribution

MISP Galaxy content is provided by the [MISP Project](https://github.com/MISP/misp-galaxy) and contributors under its repository license. MITRE ATT&CK® and D3FEND™ are trademarks of The MITRE Corporation. CIS Controls® is a trademark of the Center for Internet Security. This project is not affiliated with these organizations.
