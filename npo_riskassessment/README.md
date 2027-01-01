# Nonprofit Security and CTI Requirements Wizard (npo_riskassessment)

A standalone, offline, browser-based self-assessment that helps nonprofits and nonprofit-like units understand their cybersecurity exposure, pick the next three most useful actions, and produce intelligence requirements. Model **4.2** refines the 4.1 questionnaire so the **NPO Threat Actor Mapper** can tell what to prioritize and what to de-prioritize when it matches answers and sectors to threat-actor targeting and to MITRE ATT&CK and D3FEND.

**This is a self-assessment, not an audit.** It records whether defined controls exist; it does not test how well they are configured. Framework mappings are analyst judgment and some are marked UNVERIFIED (see [Limitations](#limitations-and-unverified-mappings)).

## Contents
- [What is new in 4.2](#what-is-new-in-42)
- [Features](#features)
- [Security and privacy design](#security-and-privacy-design)
- [Installation](#installation)
- [How to use](#how-to-use)
- [Answer model and scoring](#answer-model-and-scoring)
- [Controls C21 to C37 (extended tier)](#controls-c21-to-c37-extended-tier)
- [Saving, importing, and exporting](#saving-importing-and-exporting)
- [Upgrading from 4.0 or 4.1](#upgrading-from-40-or-41)
- [Export format (model 4.2)](#export-format-model-42)
- [Using the export with the NPO Threat Actor Mapper](#using-the-export-with-the-npo-threat-actor-mapper)
- [Testing](#testing)
- [Limitations and UNVERIFIED mappings](#limitations-and-unverified-mappings)
- [Changelog](#changelog)

## What is new in 4.2

4.2 applies the recommendations of the 4.1 questionnaire gap analysis.

| Area | Change |
|---|---|
| Answer model | Controls accept **Partial**. Each control has optional **coverage** (under 50%, 50 to 89%, 90 to 99%), **who provides it** (we do, parent organization or central IT, vendor, nobody), **how you know** (tested, owner-reported, assumed), and **who can confirm** (a role). |
| New controls | **C21 to C37** cover endpoint detection, script and macro control, mail filtering, phishing-resistant sign-in, risky sign-in handling, third-party app consent, DNS and outbound filtering, segmentation, local-admin control, patch speed, inventory, central logging, crown-jewel data stores, vendor access, incident readiness, CUI or export-controlled research, and website protection. They sit in a separate **Extended tier (4)**, so the Tier 0 to 3 scale keeps its 4.1 meaning. |
| Clarified controls | Details for C1, C4, C5, C6, C7, C8, C9, C10, C11, C12, C15, C16, and C19. Wording updated for C13, C14, C15, C19, and C20 so they fit public institutions and affiliates. |
| Scoring fixes | Unknown MFA on an internet-facing system is now **unknown**, not a gap. A content system (WordPress, Drupal, and similar) can be treated as partly or fully mitigated. Remote access records whether a second step is required and whether it is internet-reachable. C15 now carries an ATT&CK technique; C18, C20, and C35 are marked as governance controls. |
| Context | Bands for people with accounts, card-accepting units, card volume, and payment volume. The five original flags still work; the bands switch the matching ones on. |
| Lists | Sectors: **Higher education**, **Academic medical or clinical**, **Federally funded research (CUI or export-controlled)**, **Athletics, ticketing, and student services**. Threat sources: **ransomware or extortion crew**, **state-sponsored collector**, **issue-motivated activist**. New field for partner, student, and study-abroad countries. |
| Tables | Systems: crown-jewel data, single sign-on, backed up, central logs, owning unit. Vendors: privileged access, assessment date, single sign-on. |
| Scenarios | "Most likely" and "most damaging" now have a category picker. New field for days the organization can operate without core systems. |
| Not sure | Results show the index if every "Not sure" were confirmed in place, and list who can confirm each one. |
| Reports | The report lists controls with under one index point of modeled gain as lower priority for now. |
| Export | The threat profile adds control posture, D3FEND technique and tactic posture, context, capabilities, threat-source ratings, partner countries, narrative categories, and system and vendor summaries. |

## Features

- **Nine-step guided wizard:** Start, Intake, Threat model, Attack surface, Intelligence capability, Controls & score, Results, Engagement, Report & export.
- **Risk-path model:** 16 common attack paths (P1 to P16) scored against 37 controls (C1 to C37), producing an exposure index (0 to 100), paths closed, and maturity tier (0 to 3, plus an extended tier 4).
- **Top three recommendations** ranked by modeled index improvement relative to hours and cost.
- **Plain-language questions.** Framework references (ATT&CK, D3FEND, CIS Controls v8, NIST CSF 2.0) are stored as metadata and shown only when **Show framework references** is on.
- **Controlled answers** (Yes, Partial, No, Not sure, Not applicable; picklists; counts; dates; ISO country codes) with optional notes.
- **Printable report** and copy-to-clipboard text.
- **Exports:** full assessment JSON with a derived threat profile, and CTI Intelligence Requirements Architect-compatible JSON.
- **Backward compatibility:** imports 4.0 and 4.1 files and upgrades them to 4.2.

## Security and privacy design

- **No network access.** No CDN, no third-party libraries, no analytics. The Content Security Policy is:
  `default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; connect-src 'none'; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`
- **No inline script or style.** All code is in `app.js`; all styling is in `styles.css`.
- **OWASP-aligned input handling.**
  - Imports are limited to 5 MB, 10 levels of nesting, 10,000 properties, 500 items per array, and 5,000 characters per string.
  - `__proto__`, `prototype`, and `constructor` keys are rejected.
  - Every enum, ISO country code, boolean, count, date, control answer, control-detail field, and context band is validated. Unknown fields and invalid values fail the import with a clear message.
  - All user text is escaped or written with `textContent` when rendered.
- **Data stays local.** Progress is saved to this browser's localStorage only when you click **Save my progress so far**.
- **Private notes stay out of exports by default.** Names in the "uncomfortable questions" notes are excluded unless you tick **Include private notes**.
- **The threat profile never contains names, contact details, or free text.** It is built from controlled answers, counts, and fixed labels. The "who can confirm" role text is kept in the full export only.

## Installation

No build step and no server are required.

1. Download or clone the repository.
2. Keep these three files together in one folder: `index.html`, `styles.css`, `app.js`.
3. Open `index.html` in a current desktop browser (tested in Chromium).

To host it internally, serve the same three files from any static web server. Adding the CSP above as an HTTP header is recommended.

## How to use

Plan on about 60 to 90 minutes for a first pass, longer if you complete the extended controls and details. Answer **Not sure** rather than guessing.

1. **Start.** Read the scope notes. Resume saved progress or import a JSON file.
2. **Intake.** Organization, mission, who handles technology, referral triggers, primary country, other countries, partner and student countries, sectors, and targeting questions.
3. **Threat model.** Rate the eight threat sources, mark what you hold and your crown jewels, tick past incidents, and describe what is most likely, most damaging, and least prepared for. Pick the closest category for each, add days you could operate without core systems.
4. **Attack surface.** Website platform and who updates it, self-run servers, remote access (and for each method whether a second step is required and whether it is internet-reachable), email and sign-in, sign-in records, systems, vendors, accounts, and the uncomfortable questions.
5. **Intelligence capability.** Who receives warnings and what they can do.
6. **Controls & score.** Set the context bands, then answer C1 to C37. For any control, open **Coverage, evidence, and details** to say who provides it, how you know, what share is covered, and who can confirm it.
7. **Results.** Index, paths closed, tier, top three actions, path status, and follow-up questions, including the best-case index if every "Not sure" were confirmed.
8. **Report & export.** Print or save as PDF, copy the report text, export JSON, or export CTI Architect JSON.

**Show framework references** (in the bar at the bottom of each page) displays ATT&CK, D3FEND, CIS, and CSF tags under each question and control. It is meant for IT providers and advisors and does not print.

## Answer model and scoring

The exposure index compares residual risk with an unmitigated baseline across 16 attack paths. Each control reduces the paths it is mapped to by its modeled effect multiplied by its **credit**.

| Answer | Credit |
|---|---|
| Yes | 1 |
| Partial | Coverage band: under 50% = 0.25; 50 to 89% = 0.6; 90 to 99% = 0.9; no band chosen = 0.5 |
| No, Not sure, not answered | 0 |
| Not applicable | Not scored, and not recommended |

Two further adjustments multiply the credit of a Yes or Partial answer:

- **Evidence "Assumed"** multiplies by 0.75.
- **Detail answers that change the credit** (all other detail answers are recorded and exported but do not change the index):

| Control and detail | Factor |
|---|---|
| C4 DMARC policy | Not published 0; monitor only 0.4; quarantine 0.8; reject 1 |
| C6 offline or immutable copy | Yes 1; No 0.7 |
| C6 last successful test restore | Within 3 months 1; within 12 months 0.9; longer ago 0.7; never 0.5 |
| C8 usual time to remove access | Same day or 24 hours 1; within a week 0.6; longer 0.3 |
| C15 automatic lock time | 5 minutes or less 1; 15 minutes 0.75; longer 0.4; none 0 |

These factors are model parameters set by judgment, not measured values. Adjust them in `app.js` if your organization weighs them differently.

- **Closed paths and tiers.** A path is closed when residual risk is 25% or less of its baseline. Tiers 0 to 3 require a **Yes** on every control in that tier and all lower tiers; Partial does not count. Tier 4 (the extended controls) counts Yes or Not applicable.
- **Context.** Each of the five flags raises the matching paths by one step. Selecting a band switches the matching flag on: any card volume or card-accepting unit turns on online donations; payment volume of $100,000 or more turns on large payments; an account band of 10 or more turns on the more-than-10-accounts flag.
- **Ranking.** Recommendations rank by modeled index gain (unrounded) divided by hours and cost. A control whose gain is under one index point appears in the report as lower priority for now.
- **Not sure.** It scores as No. The Results page shows the index if every "Not sure" were confirmed in place.
- **Left blank.** A blank control in Tiers 0 to 3 is treated as a gap in the threat profile, as in 4.1. A blank **extended** control (C21 to C37) is treated as **unknown**, so an upgraded 4.1 file is not penalized for questions it never saw.

## Controls C21 to C37 (extended tier)

| ID | Control (short form) | ATT&CK focus | D3FEND names used |
|---|---|---|---|
| C21 | Managed anti-malware or endpoint detection, alerts reviewed | T1059, T1204, T1547.001, T1003, T1486 | Process Analysis |
| C22 | Macros blocked; unapproved scripts and programs cannot run on servers and admin PCs | T1059.x, T1204.002, T1566.001 | Executable Allowlisting; Application Configuration Hardening |
| C23 | Mail scanned, outside senders tagged, auto-forwarding blocked | T1566.x, T1114.003, T1534 | Email Filtering; Sender Reputation Analysis; URL Reputation Analysis |
| C24 | Security keys or passkeys for admins; stolen-session sign-ins challenged | T1111, T1539, T1528 | Multi-factor Authentication |
| C25 | Risky sign-ins blocked or challenged; guest accounts expire | T1078, T1078.004, T1110.003, T1133 | User Geolocation Logon Pattern Analysis; Authentication Event Thresholding; Account Locking |
| C26 | Third-party app consent restricted | T1528, T1098, T1199 | User Account Permissions; Application Configuration Hardening |
| C27 | Protective DNS; server outbound traffic limited | T1105, T1071.001, T1041, T1567.002 | Outbound Traffic Filtering; DNS Denylisting |
| C28 | Network segmentation; lateral file-share and remote-desktop traffic blocked | T1021.001, T1021.002, T1570 | Network Isolation; Broadcast Domain Isolation |
| C29 | No local admin for everyday users; unique local admin passwords; admin tiering | T1003, T1078.003, T1068 | User Account Permissions; Credential Rotation |
| C30 | Written fix window for known-exploited flaws; unsupported software tracked | T1190, T1203, T1068 | Software Update; Asset Vulnerability Enumeration |
| C31 | Inventory of devices, software, cloud services, and crown-jewel data | T1190, T1195, T1213 | Asset Inventory |
| C32 | Central logs, retention set, alerts reviewed | T1562.008, T1098, T1114.003 | User Behavior Analysis; Authentication Event Thresholding |
| C33 | Crown-jewel stores: access list, encryption, bulk-export alert | T1530, T1213, T1005 | User Account Permissions; File Encryption |
| C34 | Vendor access named, protected, time-limited | T1199, T1219, T1133 | Multi-factor Authentication; User Account Permissions |
| C35 | Incident plan practiced; sessions reset and devices isolated within an hour | Governance | Session Termination; Credential Revoking; Restore File |
| C36 | CUI, export-controlled, or federally restricted data in a protected environment | T1005, T1213, T1560, T1041 | Network Isolation; File Encryption |
| C37 | Website behind firewall or CDN; CMS admin protected | T1190, T1505.003, T1491.002 | Inbound Traffic Filtering; Multi-factor Authentication; Application Configuration Hardening |

Small organizations can mark controls they do not have a use for as **Not applicable**.

## Saving, importing, and exporting

| Action | What it does |
|---|---|
| **Save my progress so far** | Stores the assessment in this browser's localStorage. Not automatic. |
| **Resume saved progress** | Loads and re-validates the saved copy. 4.0 and 4.1 copies are upgraded. |
| **Import** | Loads a 4.0, 4.1, or 4.2 JSON file after validation. Click Save afterwards to keep it in the browser. |
| **Export JSON** | Downloads `nonprofit-risk-assessment-YYYY-MM-DD.json` with meta, responses, tables, and a freshly built threatProfile. |
| **Export CTI Architect JSON** | Downloads intelligence requirements in the CTI Intelligence Requirements Architect format. |
| **Erase** | Clears the browser copy and reloads. Export first if you need a copy. |

Treat exported JSON as **sensitive**. The full export contains free-text answers, table contents, "who can confirm" roles, and (if you chose) private notes. Share the report or the threatProfile when less detail is needed.

## Upgrading from 4.0 or 4.1

- **From 4.1:** import normally. Your answers are unchanged and the index, paths closed, and tier are the same. The new 4.2 questions are blank. A banner confirms the upgrade. The recommended top three can change slightly because ranking now uses unrounded gains, and the C13 question has new wording.
- **From 4.0:** import normally. Free text is converted to controlled values **only when the meaning is clear**; otherwise the answer is left unknown or blank and the original text is kept in a notes field. A banner lists every change (before, after, and rule). The conversion rules are unchanged from 4.1.

| 4.0 field | Rule |
|---|---|
| Country text | Exact name or known alias (for example "USA", "UK") becomes an ISO code; anything else stays in the regions notes. |
| Systems mfa | SMS or text: sms; authenticator, app, or push: app; security key, passkey, or FIDO: key; 1fa, none, or off: none; anything else: unknown. |
| Vendors notice | Contract, SLA, or DPA: contractual; informal or verbal: informal; no or none: none; anything else: unknown. |
| Accounts yes/no | yes, true, or x: true; no or false: false; anything else: null. |
| Uncomfortable questions | no, none, or nobody: No; "n/a": left blank; named items: Yes (with a count for the leavers question). Original text moves to private notes. |
| Email provider | Derived from "where does email live" when it names a recognized service; several: mixed. |
| Least prepared for | Category set only when exactly one keyword category matches. |

## Export format (model 4.2)

```
{
  meta:          { modelVersion: "4.2", created, updated, migratedFrom?, privateNotesIncluded },
  responses:     { intake, profile, threat, surface, controls, controlDetail, context, plan, intelligence, engagement },
  tables:        { systems[], vendors[], accounts[] },
  threatProfile: { ...derived, read-only... }
}
```

New or extended response fields:

| Field | Allowed values |
|---|---|
| `controls.<id>` | Yes, Partial, No, Not sure, Not applicable |
| `controlDetail.<id>.providedBy` | own, parent, vendor, none |
| `controlDetail.<id>.evidence` | tested, reported, assumed |
| `controlDetail.<id>.coverage` | lt50, 50-89, 90-99 |
| `controlDetail.<id>.confirmBy` | Text up to 200 characters (a role, not a name) |
| `controlDetail.<id>.<detail>` | Per-control enum, count (0 to 10000), or date; see `CONTROL_DETAIL` in `app.js` |
| `context.userBand`, `cardUnits`, `cardVolume`, `paymentVolume` | Band codes; see `USER_BANDS`, `CARD_UNITS`, `VOL_BANDS` |
| `surface.remoteAccessDetail.<vpn, rdp, remoteSupport, ssh>` | `mfa` and `exposed`: Yes, No, Not sure; `count`: whole number |
| `threat.mostLikelyType`, `mostDamagingType` | Same list as `leastPreparedType` |
| `threat.outageDays` | Whole number, 0 to 10000 |
| `profile.partnerCountries` | List of up to 50 ISO 3166-1 alpha-2 codes |
| `profile.sectors` index 15 to 18 | Higher education; Academic medical or clinical; Federally funded research; Athletics, ticketing, and student services |
| `tables.systems[]` added | `crown`, `sso`, `backedUp`, `centralLogs` (true, false, or null); `ownerEntity` (text) |
| `tables.vendors[]` added | `privileged`, `sso` (true, false, or null); `assessedOn` (date) |

Existing enumerations (MFA types, vendor notice, web platform, patch owner, remote access, email provider, countries) are unchanged from 4.1.

### threatProfile (derived, read-only)

Rebuilt on every export; any imported threatProfile is discarded. Keys marked **new** are added in 4.2.

| Key | Contents |
|---|---|
| `countries`, `partnerCountries` (**new**) | ISO code, English name, MISP spelling(s); primary flag on `countries` |
| `sectors`, `mispTerms` | Selected sectors and MISP cfr-target-category terms |
| `incidents` | Past incidents with ATT&CK IDs and MISP cfr-type-of-incident values |
| `attentionLevel`, `attentionSources`, `opposedTopics` | general, possible, or high, with the answers that drove it |
| `exposedTechniques` | ATT&CK IDs, each with source and status (gap, partial, unknown, exposed, observed) |
| `controlGaps` | Controls not fully in place. **New:** `status` (gap, partial, unknown), `effectiveness`, `kind` (technical or governance), `coverage`, `providedBy`, `evidence`. A Yes reduced by detail or assumed evidence also appears here as partial. |
| `controlPosture` (**new**) | Every control: answer, status (in-place, partial, gap, unknown, na), effectiveness 0 to 1, coverage, providedBy, evidence, and coded detail answers |
| `d3fendPosture` (**new**) | One entry per D3FEND technique named in the metadata: tactic, worst-case status across the controls that map to it, the controls, and counts of in-place, partial, gap, and unknown |
| `d3fendTactics` (**new**) | Per tactic (Model, Harden, Detect, Isolate, Deceive, Evict, Restore): counts by status. **Deceive is deliberately not assessed.** |
| `behaviorWeights` | Weight and source questions per Mapper group (financial, ransomware, credential, espionage, hacktivism, web, harassment, supplychain, destructive) |
| `threatSources` (**new**) | The 1 to 5 rating given to each of the eight threat sources |
| `narrative` | `leastPreparedType`; **new:** `mostLikelyType`, `mostDamagingType`, `outageDays` |
| `context` (**new**) | Flags ticked, flags in effect (after bands), and band codes |
| `capabilities` (**new**) | What recipients can realistically do (for example, isolate a device) |
| `hygiene` (**new**) | Counts of personal and travel checklist items ticked, and totals. No item text. |
| `remoteAccessDetail`, `systemSummary`, `vendorSummary` (**new**) | Coded remote-access answers and counts of systems and vendors by attribute. No names. |
| `crownJewels`, `internetFacing` | As in 4.1 |

**Attention level rule:**
- **high:** threatened in the past two years, targeted attention = Yes, dangerous-population = Yes, a high-attention sector (human rights, advocacy, journalism, democracy, legal, international development, humanitarian), or an opposed topic selected.
- **possible:** none of the above, but one of those answers is "Not sure", or "least prepared for" is a targeted attack.
- **general:** otherwise.

**Behavior weight rule:** past incident +1.5; unfavorable answer or control gap +1; a Partial control (or a Yes reduced by coverage, evidence, or detail) +(1 minus its effectiveness); "Not sure" or unknown +0.5; each narrative category (most likely, most damaging, least prepared) +1.

## Using the export with the NPO Threat Actor Mapper

1. Export JSON from the wizard.
2. Load it into the NPO Threat Actor Mapper along with MISP Galaxy `threat-actor.json`.

**Compatibility:** all 4.1 threatProfile keys keep their names and meaning, and the new keys are additive. The profile `schema` is now `npo-riskassessment/threatProfile/4.2` and `meta.modelVersion` is `4.2`. **The Mapper has not been tested with 4.2 files.** If it rejects the new version string, keep a 4.1 export for it until it is updated. To get the full benefit of 4.2, the Mapper should:

- rank on residual exposure using `controlPosture.effectiveness` and the `partial` weights, so a verified control lowers a focus area;
- read `d3fendPosture` and `d3fendTactics` to show which D3FEND tactics are covered;
- use `threatSources`, the new sectors, and `partnerCountries` so actor matching is not all state-associated groups;
- treat `controlGaps[].kind = governance` as having no direct technique by design.

## Testing

Executed in headless Chromium against the delivered files:

- **Regression against 4.1.** Seven 4.1 inputs (the supplied file and six with randomized controls, website, remote-access, context, and system answers) were run through the 4.1 and 4.2 apps. The exposure index, paths closed, and tier matched on all seven. Other differences were the expected ones: extended controls left blank, the new scoring rules, and near-tie reordering of recommendations.
- **35 feature checks:** page load without console or page errors; 37 control cards; eight threat sources; 19 sectors; new table columns; Partial, coverage, evidence, and detail effects on the index; best-case Not-sure text; "who can confirm" rendered as plain text (a script payload did not execute); context bands; CMS and remote-access scoring; narrative, outage, and partner-country export; controlPosture, d3fendPosture, and d3fendTactics; no "who can confirm" text in the threat profile; and a 4.2 export, import, export round trip with identical data.
- **26 import checks:** 23 hostile or invalid files were rejected with a clear message (bad answers, unknown controls or fields, bad enums, numbers, dates, text length, `__proto__` keys, oversized strings, wrong version, table columns), and 3 valid files were accepted (a 4.1 file upgraded, a file using a new sector, and a 4.0 file migrated).
- **Save, reload, resume** preserved the assessment.

**Not tested:** Firefox, Safari, mobile browsers, screen readers, print or PDF layout, CSP delivered as an HTTP header, and Mapper consumption of 4.2 files.

## Limitations and UNVERIFIED mappings

- The exposure index measures modeled control coverage against the organization's own baseline. It is **not** a breach probability and should not be used to compare organizations.
- **ATT&CK technique IDs, CIS Controls v8 safeguard numbers and implementation-group flags, and NIST CSF 2.0 categories** were assigned by analyst judgment and **not checked against official releases or crosswalks**.
- **D3FEND technique names** introduced in 4.2 were checked against pages on d3fend.mitre.org (version shown on those pages: 1.6.0): Process Analysis, Executable Allowlisting, Email Filtering, Sender Reputation Analysis, URL Reputation Analysis, Outbound Traffic Filtering, DNS Denylisting, Network Isolation, Broadcast Domain Isolation, Asset Vulnerability Enumeration, User Geolocation Logon Pattern Analysis, Session Termination, and File Encryption. Names reused from 4.1 (for example Multi-factor Authentication, Account Locking, Credential Revoking, and Restore File) were not re-checked in this version. The mapping of each control to these names is judgment. **The assignment of each technique to a D3FEND tactic (`D3_TACTIC` in `app.js`) is UNVERIFIED**, particularly Asset Vulnerability Enumeration (placed under Model).
- **Credit values** (coverage bands, the 0.5 default for Partial, the 0.75 discount for assumed evidence, and the detail factors in [Answer model and scoring](#answer-model-and-scoring)) and the **per-path effects for C21 to C37** are modeling judgment.
- **C15** now carries ATT&CK technique T1005 with no D3FEND technique; **C18, C20, and C35** are governance controls with no direct ATT&CK technique by design.
- The ATT&CK techniques many threat actors share for execution, discovery, and command and control are covered only through C21 to C37; the questionnaire still cannot test how well any of them is configured.
- "Environmental" has no matching MISP term. MISP terms for the four new sectors exist in the referenced `threat-actor.json`, but how they are assigned is judgment.
- Country names come from the browser's Unicode CLDR data, not the ISO maintenance agency's official short names.
- Self-reported answers may be incomplete or inaccurate. Confirm "Not sure" items with whoever manages each system.
- **Not in this app:** Mapper-side changes from the gap analysis (residual-exposure ranking, actor-type balance, a mitigability weight for discovery techniques, input-warning detail, version stamps) must be made in the Mapper itself.

## Changelog

### 4.2
- Partial answers with coverage, provider, evidence, and who-can-confirm for every control; per-control details; best-case index for "Not sure".
- Controls C21 to C37 in a separate extended tier; clarified wording for C13, C14, C15, C19, and C20.
- Scoring fixes for unknown MFA on internet-facing systems, content-system platforms, and remote access.
- Context bands, four new sectors, three new threat sources, partner countries, narrative pickers, days without core systems, and new systems and vendors columns.
- Threat profile adds control posture, D3FEND posture and tactics, context, capabilities, threat sources, and summaries.
- Report lists lower-priority controls. 4.1 and 4.0 files import and upgrade.

### 4.1
- Controlled answers for countries, systems MFA, accounts, vendor breach notice, uncomfortable questions, and "least prepared for."
- New questions: internet-facing services, email and sign-in platform, sign-in records and alert review, targeting indicators.
- Framework metadata on questions and controls C1 to C20, with an optional display toggle.
- Derived threatProfile in the JSON export; private notes excluded by default.
- 4.0 import and migration with a summary banner.

### 4.0
- Risk-path model, controls C1 to C20, report, print, and CTI Architect export.
