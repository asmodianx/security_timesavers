# NPO Threat Actor Mapper

A standalone, offline HTML/JavaScript application that combines the output of the **Nonprofit Security and CTI Requirements Wizard** (npo_riskassessment) with **MISP Galaxy** cluster data to:

- Screen for publicly documented threat actors whose targeting, geography, behavior, and ATT&CK techniques resemble the organization's risk profile.
- Recommend defensive focus areas mapped to **MITRE D3FEND** tactics and techniques, **CIS Controls v8** safeguards, **NIST CSF 2.0** categories, and the wizard's own controls.
- Show **D3FEND tactic coverage** (version 1.3.0 and later): which tactics the assessment's controls cover, partly cover, or leave open.

**Screening, not attribution.** Results identify actors that are *plausibly relevant* to a profile. They are not evidence that any actor is targeting the organization. Most incidents affecting small nonprofits come from opportunistic, unattributed crime.

## What is new in 1.3.0

Version 1.3.0 accepts the **model 4.2** export from the wizard and uses its new fields. 4.1 and 4.0 files still load.

| Area | Change |
|---|---|
| Model 4.2 accepted | `meta.modelVersion` 4.2 and `threatProfile` schema `npo-riskassessment/threatProfile/4.2`. The profile schema suffix must equal the assessment's model version. |
| Partial credit | Controls may be answered **Partial**. The mapper recomputes each control's credited effect (coverage band, assumed-evidence discount, selected detail answers) with the wizard's formula and uses it in the 16 risk paths. |
| 17 new controls | C21 to C37 (the extended tier). Their risk-path effects mirror the wizard. A blank extended control is *unknown*, not a gap, so an upgraded 4.1 file is not penalized. |
| D3FEND posture | The mapper computes a per-technique and per-tactic status (in place, partial, gap, unknown) from the responses, shows a tactic coverage table, and shows each focus area's D3FEND techniques with their status. |
| Control details | Selected detail answers create findings (for example, DMARC at monitor-only, a restore never tested, personal devices with no controls). See [Findings from control details](#findings-from-control-details). |
| New inputs | Four sectors, three threat sources (ransomware crew, state-sponsored collector, activist), partner/student/exchange countries, context bands, most-likely and most-damaging categories, days operable without core systems, remote-access detail, who-receives-warnings capabilities, and new systems and vendors columns. |
| New focus area | **Network segmentation and outbound filtering** (D3FEND Isolate). |
| Results export | Schema `npo-threat-actor-mapper/results/1.3` adds control posture, D3FEND posture and tactics, partner countries, context bands, and per-focus-area D3FEND status. |

### Fixes to 1.2.0 behavior on 4.1 files

Running the 1.2.0 mapper on real wizard exports exposed four problems. They apply to 4.1 files as well as 4.2, so 4.1 results change slightly.

1. **Technique statuses dropped.** The wizard emits `partial` and `observed` statuses. 1.2.0 discarded those sources, so techniques from prior incidents (for example ransomware T1486) and from partial controls never reached scoring. Both are now counted.
2. **Additional countries ignored.** 1.2.0 read only the older `profile.additionalRegions` text. Countries picked in the wizard (`profile.additionalCountries`) never reached geography matching. They are now used, in addition to the text field.
3. **Category answers ignored.** The wizard's "least prepared for" categories (for example `vendor`, `account_takeover`) were not recognized, so they produced a warning and no weighting. The full category list is now mirrored.
4. **False warnings on valid values.** `ssh`, `remoteSupport`, `unknown`, `contractor`, `mixed`, and `none` were flagged as unrecognized. The enumerations now match the wizard's.

Other 1.2.0 behavior is unchanged. On eight real 4.1 exports, the 1.3.0 code reproduced 1.2.0's actor list, scores, focus-area weights, risk paths, and behavior weights exactly when item 1 and the new technique-to-focus mappings were switched off (see [Testing](#testing)).

## Files

| File | Purpose |
|---|---|
| `index.html` | Application page with a strict Content Security Policy |
| `styles.css` | Styles (light/dark, print) |
| `app.js` | Validation, parsing, scoring, recommendations, and UI |
| `README.md` | This document |

No build step, no dependencies, no CDN. Keep the three application files in one folder with these exact names.

## Supported inputs

| Input | Support |
|---|---|
| Wizard full export, model **4.2** | Full: responses, tables, and the derived threatProfile, including control posture and D3FEND posture |
| Wizard full export, model **4.1** | Full, as in 1.2.0 (with the fixes above). Extended controls and 4.2 fields are not present |
| Wizard full export, model **4.0** | Full, using free-text interpretation where 4.1 and later use picklists |
| CTI Architect JSON | Reduced (sectors, countries, incidents, critical assets) |

## Quick start

1. Open `index.html` in a current browser, or host the folder as static files.
2. **Load the risk assessment** (wizard: **Export full assessment JSON**).
3. **Review the extraction.** Open *Data extracted from the assessment* to see every field read, its value, how it is used, the findings derived from it, and any input warnings.
4. **Download and load MISP Galaxy data** using the links in the app:

| File | Need | Used for |
|---|---|---|
| [threat-actor.json](https://github.com/MISP/misp-galaxy/blob/main/clusters/threat-actor.json) | Required | Actor names, synonyms, victims, target categories, incident types, sponsors |
| [mitre-intrusion-set.json](https://github.com/MISP/misp-galaxy/blob/main/clusters/mitre-intrusion-set.json) | Recommended | Links actors to ATT&CK techniques; needed for exposed-technique overlap |
| [mitre-attack-pattern.json](https://github.com/MISP/misp-galaxy/blob/main/clusters/mitre-attack-pattern.json) | Recommended | Technique IDs, names, and tactics |
| [microsoft-activity-group.json](https://github.com/MISP/misp-galaxy/blob/main/clusters/microsoft-activity-group.json) | Optional | Additional actor records |

5. Adjust sectors, countries, or targeted attention if needed, then click **Identify potential threat actors**.
6. Review actors (with evidence), non-MISP risk sources, D3FEND tactic coverage, and ranked focus areas. Export JSON or CSV, or print to PDF.

## What is read from the assessment

Validation mirrors the wizard's import rules: nesting depth ≤ 10, strings ≤ 5,000 characters, lists ≤ 500 items, ≤ 10,000 properties, and no prototype keys. Checkbox indexes, control IDs and answers, worksheet scores (1 to 5), Yes/No/Not sure fields, picklists, control-detail fields, and context bands are checked. Unexpected values are ignored and reported as warnings.

| Source | Fields | Used for |
|---|---|---|
| Profile | Sectors (19); primary country; additional countries (ISO codes) and regions text; **partner countries (4.2)**; targeted attention; threats received; opposed topics | Sector and geography matching; attention level |
| Intake | Physical-danger population | Attention level and referral notice |
| Threat worksheet | Prior incidents; ratings and "why" notes for the **eight** threat sources; crown jewels; narrative text; categories for least prepared, **most likely, and most damaging (4.2)**; **days operable without core systems (4.2)** | Behavior weighting and focus areas |
| Controls | **37** control answers (Yes, **Partial**, No, Not sure, Not applicable) | Recomputes the 16 risk paths; control posture; D3FEND posture |
| Control details (4.2) | Per control: who provides it, evidence, coverage, plus selected detail fields. "Who can confirm" role text is checked and **discarded** | Partial credit and findings |
| Context | Five flags; **bands for user count, card units, card volume, and payment volume (4.2)** | Raises linked risk paths |
| Attack surface | Uncomfortable questions; leadership and travel checks; email platform and MFA type; website platform and owner; self-hosted servers; remote access and **remote-access detail (4.2)**; logging | Access, identity, exposure, device, vendor, website, patching, and logging findings |
| Intelligence (4.2) | Who receives warnings can: capabilities | Response focus (can a warned person isolate a device or reset passwords?) |
| Tables | Systems (**crown-jewel, single sign-on, backed-up, central-logs columns in 4.2**); vendors (**privileged access, assessment date, single sign-on in 4.2**); accounts | MFA gaps, single points of failure, vendor and access findings |

**Not used:** mission text, staff counts, delivery preferences, contact names and emails, owning-unit text, table notes, "who can confirm" text, and plan tracking.

## How the threatProfile is handled

The `threatProfile` block is derived data, so the mapper treats it as untrusted. It is validated, cross-checked, and only used where it agrees with the responses.

- **Validated:** schema must equal `npo-riskassessment/threatProfile/` plus the model version. ATT&CK IDs must match `T####` or `T####.###`. Source statuses must be `gap`, `observed`, `exposed`, `partial`, or `unknown`. Attention must be `general`, `possible`, or `high`. Behavior weights must be known groups with values from 0 to 100. In 4.2, `controlPosture`, `d3fendPosture`, `d3fendTactics`, `threatSources`, `context`, `capabilities`, `hygiene`, `remoteAccessDetail`, `systemSummary`, `vendorSummary`, and narrative categories are shape-checked. Lists longer than their caps produce a warning.
- **Computed by the mapper from the responses, then cross-checked against the profile:**
  - Each control's status and credited effectiveness (tolerance 0.02).
  - Per-technique D3FEND status.
  - Threat-source ratings, effective context flags, capabilities, and personal/travel checklist counts.
  - Sector labels, countries (by ISO code, not by name), and crown jewels.
  - A profile generated before the assessment's last update is flagged as stale.
- **Disagreements** are reported as warnings, and **the responses win**. The control posture, D3FEND posture, and risk paths shown are always the mapper's own.
- **Used from the profile:**
  - MISP sector terms and country spellings extend matching.
  - Exposed techniques add focus-area weight and up to 10 behavior points per actor that uses them. Per technique: gap or observed 2; exposed 1.5; unknown 1; partial twice (1 minus the control's credited effectiveness) for a control source, or 1.2 otherwise. Sub-techniques match by parent ID.
  - Behavior weights replace the mapper's finding-based weights at half weight, to avoid double counting.
  - The attention level is used when it is higher than the mapper's own.

## Actor scoring (0 to 100)

| Component | Points | Basis |
|---|---|---|
| Sector | 40 (20 if found only in the description) | Nonprofit/NGO terms, sector terms, and MISP sector terms matched against MISP target and victim fields. Broad words count only in those fields |
| Geography | 20 (10 description, 8 "global", **10 partner/student/exchange countries**) | Countries (and MISP names) vs. victim fields. Partner countries match victim fields only. MISP country (actor origin) is not treated as a victim |
| Behavior | up to 25 | Behavior-weight similarity plus ATT&CK overlap with exposed techniques |
| Actor type | up to 15 | Financially motivated actors weigh highest for general profiles. State-associated, espionage, and hacktivist actors weigh higher for high-attention profiles. A possible-attention profile is weighted halfway |

An actor is listed only if it meets the minimum score and has a sector match, or both a behavior and a geography match.

## Partial credit

The mapper uses the wizard's formula so its risk paths match the wizard's index.

| Answer | Credit |
|---|---|
| Yes | 1 |
| Partial | Coverage band: under 50% = 0.25; 50 to 89% = 0.6; 90 to 99% = 0.9; no band = 0.5 |
| No, Not sure, not answered | 0 |
| Not applicable | Not scored |

Two adjustments multiply the credit of a Yes or Partial answer: evidence "Assumed" × 0.75, and these detail answers:

| Detail | Factors |
|---|---|
| C4 DMARC policy | Not published 0; monitor 0.4; quarantine 0.8; reject 1 |
| C6 offline or immutable copy | Yes 1; No 0.7 |
| C6 last test restore | Within 3 months 1; within 12 months 0.9; longer ago 0.7; never 0.5 |
| C8 time to remove access | Same day or 24 hours 1; within a week 0.6; longer 0.3 |
| C15 automatic lock time | 5 minutes 1; 15 minutes 0.75; longer 0.4; none 0 |

A control is **in place** when its credit is essentially 1, **partial** when credited but below 1, **gap** when answered No (or left blank in the core tier), **unknown** when answered Not sure (or left blank in the extended tier), and **not applicable** when marked so. These values are wizard model parameters set by judgment, not measurements.

## Findings from control details

Each fires only on a specific recorded answer, never on a blank, and appears in the extraction details under *Control details*.

| Detail answer | Effect |
|---|---|
| C4 answered Yes or Partial, DMARC not published or monitor-only | Filter focus, financial behavior |
| C6 in place, restore last tested over a year ago or never | Backup focus |
| C6 in place, identity and cloud data not in backup scope | Backup focus |
| C7 personal devices with work data and no controls | Device focus |
| C8 access removal not timely for any named population | Access focus |
| C12 files shareable with anyone who has the link | Data focus |
| C23 automatic forwarding to outside addresses not blocked | Filter and logging focus |
| C37 website admin logins lack a second step or are open to the internet | Web focus |
| C1 administrators with no second step or text-message codes; affiliates with none | Identity focus |
| C5 payment changes with no approval rule | Payment focus |
| C10 fewer than half of administrators use a separate admin account | Access focus |

Other 4.2 findings: days operable without core systems at or below **3** (backup, response), warning recipients who cannot isolate a device or reset passwords (response), crown-jewel systems with no backup or central logs, internet-facing systems with no single sign-on and no confirmed second step, and privileged vendors with no assessment or one over two years old. Website content systems are treated as mitigated when C11 is Yes with a named update owner and C37 is Yes or Partial, and at half weight when only C11 is Yes. A remote-access method that requires a second step and is not reachable from the internet is not counted as exposed.

## Defensive focus areas

Weights come from open and reduced risk paths, prior incidents, assessment findings, exposed techniques, worksheet ratings (including the three new threat sources), and the behaviors, overlap, and techniques of the listed actors.

Each area lists general tasks, D3FEND tactics and techniques (with each technique's status from the assessment), CIS Controls v8 safeguards, NIST CSF 2.0 categories, related wizard controls with their answers (partial controls show the percentage credited), ranking drivers, and driving ATT&CK techniques.

There are 15 focus areas. **Network segmentation and outbound filtering** is new in 1.3.0. The mappings in `app.js` (`FOCUS`, `TECHNIQUE_FOCUS`, `TACTIC_FOCUS`, `BEHAVIORS`, `NARRATIVE`, `TEXT_HINTS`) are curated starting points.

## Security design (OWASP-aligned)

- **No network or storage.** The CSP sets `default-src 'none'` and `connect-src 'none'`. The app uses no fetch, XHR, cookies, or browser storage.
- **No third-party code** and **no inline script or style** (`script-src 'self'`, `style-src 'self'`).
- **Safe rendering.** Untrusted text is inserted as DOM text nodes only. No HTML-string injection, eval, or `new Function`.
- **Input validation:** size limits on all files; strict UTF-8 decoding; wizard-equivalent structural limits; prototype-key rejection; enum, ISO-code, date, ATT&CK-ID, integer-range, and UUID checks; field-by-field copying; wrong-step file detection.
- **Privacy.** "Who can confirm" role text is checked for length and discarded; it never appears in the page or any export.
- **Safe links** (http/https only, no credentials, `rel="noopener noreferrer"`), **safe CSV** (formula prefixes neutralized), and **provenance** (SHA-256 of each loaded MISP file).

## Exports

- **Results JSON** (`npo-threat-actor-mapper/results/1.3`): model version and whether the threatProfile was used; profile, attention level, partner countries, context bands, and days operable; **control posture** (answer, status, effectiveness); **D3FEND posture and tactics**; internet-facing summary; exposed techniques; risk paths; findings and input warnings; dataset provenance; actors with score breakdown, evidence, and exposed techniques used; non-MISP risk sources; focus areas with per-technique D3FEND status.
- **Actors CSV:** one row per actor, including technique-overlap points and exposed techniques used.
- **Print / Save as PDF.**

Exports contain profile and findings data but no contact details, table notes, or role text. Review them before sharing.

## Testing

Run in Node.js and headless Chromium against the delivered files.

- **Regression against 1.2.0 (real 4.1 exports).** Eight 4.1 exports produced by the 4.1 wizard with randomized answers. With legacy status handling and the new technique-to-focus mappings switched off, 1.3.0 matched 1.2.0 on all eight for actor names and scores, focus-area weights, risk paths, and behavior weights. With the changes on, actor lists, scores, risk paths, and behavior weights were still identical on all eight. Only focus-area weights moved (by 0.08 to 0.8), and the new Network focus area appeared at a low weight (0.8) in two of the eight, as item 1 and the new mappings predict.
- **4.0.** A synthetic 4.0 file produced identical results in 1.2.0 and 1.3.0.
- **Real 4.2 exports.** 24 randomized 4.2 exports (random answers including Partial, random control details, countries, sectors, remote access, and tables) produced by the 4.2 wizard parsed with **zero unexpected warnings**, and scoring, recommendations, and the results export ran without errors. Because the cross-checks compare the mapper's computed effectiveness, status, and D3FEND posture with the wizard's, this also confirms the two implementations agree on those values.
- **Tampering and hostile input (51 checks).** Altered control posture, D3FEND posture, threat sources, context, capabilities, hygiene counts, schema versions, sectors, and partner countries are reported and the responses win. Invalid control answers, detail fields, enum values, integers, dates, remote-access detail, context bands, country codes, and over-long text are ignored with a warning. `__proto__` and `constructor` keys, strings over 5,000 characters, lists over 500 items, excessive nesting, and unsupported model versions are rejected.
- **Browser (24 checks).** Page load without console errors; a real 4.2 export loads with no warnings; the summary, extraction table, control posture card, D3FEND tactic coverage table, per-technique status, credited-percentage pills, and Network focus area render; results JSON and CSV export; results contain no role text; no network requests; a 4.1 export loads in the same session; a hostile file is rejected.

**Limits of this testing**

- The 4.2 exports came from a **rebuilt copy of the 4.2 wizard** (the 4.1 wizard with the same change set applied), because the delivered 4.2 wizard files were not available in the session that produced this update. Please confirm with an export from your delivered 4.2 wizard.
- Actor matching was run against the real `threat-actor.json`. The `mitre-attack-pattern.json` and `mitre-intrusion-set.json` files used for technique-overlap tests were small **synthetic** fixtures, not the real MISP files.
- Not tested: Firefox, Safari, mobile browsers, screen readers, print layout, and the CSP delivered as an HTTP header.

## Limitations and UNVERIFIED items

- MISP Galaxy targeting data is uneven, and keyword matching can produce false positives or miss actors. In the test runs every listed actor was state-associated and rated Strong; read the evidence for each.
- **UNVERIFIED:** the D3FEND **tactic** assigned to each technique name (`D3_TACTIC`, copied from the wizard), the CIS safeguard numbers for the new Network focus area (4.4, 4.5, 9.2, 12.2), and the ATT&CK-to-focus mappings for the techniques newly mapped in 1.3.0 (T1528, T1539, T1074, T1560, T1070, T1134, T1505, T1570). D3FEND technique names are the ones the wizard uses. The name `URL Analysis` in the Filtering focus area was replaced with `URL Reputation Analysis`, and `File Analysis` in the Device area was replaced with `Process Analysis` and `Executable Allowlisting`, to match the wizard; verify at d3fend.mitre.org.
- **Judgment values** in this tool: partial technique weight 0.6; the three-day outage threshold; the weights of each finding listed above; the half-weight for partner countries.
- The built-in ISO country table covers about 115 codes. Other codes use the name in the threatProfile; if neither is available the code is used as text and a warning is shown.
- Insider, dispute-driven, accidental, and most opportunistic threats are reported separately as non-MISP sources.
- Recommendations are general guidance, not compliance requirements.
- The Mapper-side recommendations from the wizard gap analysis that this version does **not** implement: guaranteeing actor-type balance in the actor list, a separate weight for ubiquitous discovery techniques, and listing every input warning in the printed report.

## Attribution

MISP Galaxy content is provided by the [MISP Project](https://github.com/MISP/misp-galaxy) and contributors under its repository license. MITRE ATT&CK® and D3FEND™ are trademarks of The MITRE Corporation. CIS Controls® is a trademark of the Center for Internet Security. This project is not affiliated with these organizations.
