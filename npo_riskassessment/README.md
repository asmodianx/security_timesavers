# Nonprofit Security and CTI Requirements Wizard

A standalone, zero-dependency static web application that guides general-purpose nonprofits through cybersecurity intake, threat modeling, attack-surface discovery, control assessment, risk scoring, action planning, and Cyber Threat Intelligence (CTI) requirements generation.

> **Assessment Boundary:** This tool is a **self-assessment**, not an audit, vulnerability scan, penetration test, incident-response service, or legal opinion. If an active compromise is suspected, stop the assessment and follow your incident-response process.

---

## Table of Contents

- [Features](#features)
- [Usage](#usage)
  - [Running Locally or Hosted](#running-locally-or-hosted)
  - [Assessment Workflow](#assessment-workflow)
  - [Data Management & Exports](#data-management--exports)
- [Architecture & Design](#architecture--design)
  - [File Structure](#file-structure)
  - [Risk & Scoring Model](#risk--scoring-model)
  - [CTI Requirements Generation](#cti-requirements-generation)
  - [Security & Privacy Design](#security--privacy-design)
  - [Accessibility & Print Support](#accessibility--print-support)
- [Browser Compatibility](#browser-compatibility)
- [License / Attribution](#license--attribution)

---

## Features

- **Zero Dependencies & Offline-First:** Pure HTML, CSS, and vanilla JavaScript. Makes no network requests and requires no build step, backend, or package manager.
- **9-Step Guided Wizard:** Covers intake, threat modeling, attack-surface discovery, CTI capability scoping, control assessment, results/action planning, engagement runbook, and reporting.
- **Live Risk Scoring Engine:** Models 16 nonprofit attack paths against 20 tiered security controls, updating the Exposure Index, closed paths, and maturity tier in real time.
- **Prioritized Recommendations:** Automatically surfaces the top 3 highest-value controls based on modeled risk reduction relative to effort and cost.
- **Referral & Finding Gates:** Automatically flags high-risk intake conditions (e.g., populations at physical risk, lack of owner authority, suspected active compromise) and administrative account hygiene issues.
- **Dual JSON Exports:**
  - Full assessment JSON backup (for saving, sharing, or resuming later).
  - **CTI Intelligence Requirements Architect** compatible JSON (`GIRs`, `FCRs`, `IERs`, `DIRs`, `PIRs`, `SIRs`).
- **Print-Ready Reporting:** Dedicated `@media print` stylesheet formats the assessment for PDF export while automatically hiding personal/sensitive leadership checklists.

---

## Usage

### Running Locally or Hosted

1. **Direct local use:** Open `index.html` directly in any modern web browser.
2. **Static hosting:** Serve `index.html`, `app.js`, and `styles.css` from any static host (e.g., GitHub Pages, Netlify, S3, or an internal web server). When hosting, enable **HTTPS** and configure appropriate server security headers.
3. **Embedded use:** The app can be embedded inside an `<iframe>` if needed.

### Assessment Workflow

The wizard is organized into 9 sequential sections accessible via the sidebar navigation (or the **Previous** / **Next** buttons):

| Step | Section | Purpose |
| :--- | :--- | :--- |
| **1** | **Start** | Privacy notice, assessment boundaries, resume from browser storage, start fresh, or import a JSON file. |
| **2** | **Intake** | Stage 0 screening (6 intake questions, mission, sectors, regions) with automated **referral/pause triggers**. |
| **3** | **Threat model** | Worksheet 1: Rate 5 threat actors, inventory 10 asset categories (selecting 2 "crown jewels"), document 3 "bad day" scenarios (Money, Data, Outage), and note prior incidents. |
| **4** | **Attack surface** | Worksheet 2: Domain/DNS/DMARC status, dynamic tables for **Systems**, **Vendors**, and **Accounts** (with automated admin findings), operational "uncomfortable questions," and private personal hygiene checks. |
| **5** | **Intelligence capability** | Identify warning recipients, realistic technical capabilities, preferred delivery channels, and product types. |
| **6** | **Controls & score** | Answer 20 controls (`Yes`, `No`, `Not sure`, `Not applicable`) across Tiers 0–3 and toggle 5 organizational context adjustments. |
| **7** | **Results** | View the Exposure Index, paths closed (`x/16`), tier reached, top 3 recommended actions, path-by-path breakdown, follow-up list (`Not sure`), and 90-day / 6-month ownership. |
| **8** | **Engagement** | Advisor runbook covering stages 0–6, review checklist, scope discipline, and pre-engagement checklist. |
| **9** | **Report & export** | Review the formatted summary report, inspect derived CTI requirements, export JSON files, print/save as PDF, copy report text, or erase local data. |

### Data Management & Exports

- **Manual Browser Save:** Progress is **not** auto-saved. Click **Save my progress so far** to store data in `localStorage` under the key `nonprofitRiskWizard.v4`.
- **JSON Export / Import:** Use **Export full assessment JSON** to create a portable backup file (`nonprofit-risk-assessment-YYYY-MM-DD.json`). Re-import it from the **Start** step (maximum file size: **5 MB**).
- **CTI Architect Export:** Use **Export CTI Architect JSON** to download derived intelligence requirements (`CTI_Architect_Compatible_YYYY-MM-DD.json`).
- **Print / PDF:** Use **Print / Save as PDF**. Fields marked with the `.sensitive` class (Part C — personal security) are automatically excluded from print output.
- **Erase Data:** Click **Erase local data** (or **Restart from scratch**) to remove the locally saved browser copy and reload the form.

> **Important:** Browser `localStorage` is **not encrypted**, and full JSON exports include **all** recorded responses (even sections hidden during printing). Do not enter passwords, credentials, full SSNs, bank account numbers, or protected client details.

---

## Architecture & Design

### File Structure

```text
├── index.html   # Semantic HTML structure, 9 wizard steps, strict CSP meta tag
├── app.js       # Data model (v4.0), DOM rendering, scoring engine, CTI generator, import/export
└── styles.css   # Responsive layout, CSS custom properties, dark mode, print stylesheet
```

### Risk & Scoring Model

The application uses **Model Version `4.0`**, which evaluates residual risk relative to the organization's own unmitigated baseline (it is **not** a breach probability or a cross-organization benchmark):

- **Attack Paths (`PATHS`):** 16 nonprofit-specific scenarios (`P1`–`P16`), each with a base impact ($i \in [3, 5]$) and likelihood ($l \in [3, 4]$).
- **Context Adjustments:** Five checkboxes (`onlineDonations`, `clientRecords`, `largePayments`, `more10`, `mixedEmail`) raise both $i$ and $l$ by $1$ (capped at $5$) on applicable paths.
- **Inherent Risk:** For each path, $\text{inherent} = i \times l$.
- **Controls (`CONTROLS`):** 20 controls (`C1`–`C20`) grouped into **Tiers 0–3**, each with estimated effort hours ($h$), cost tier (`$0`, `low`, `paid`), and per-path reduction factors ($r$).
- **Residual Risk:** Only controls answered `Yes` reduce risk (`Not sure` scores the same as `No`). For each path:
  $$\text{residual} = \max\left(0.08 \times \text{inherent},\; \text{inherent} \times \prod_{c \in \text{Yes}} (1 - r_c)\right)$$
- **Exposure Index:**
  $$\text{Index} = \text{round}\left(\frac{\sum \text{residual}}{\sum \text{inherent}} \times 100\right)$$
- **Path Status Thresholds:**
  - **Closed:** $\text{residual} / \text{inherent} \le 0.25$
  - **Reduced:** $0.25 < \text{residual} / \text{inherent} < 0.75$
  - **Open:** $\text{residual} / \text{inherent} \ge 0.75$
- **Maturity Tier:** Highest sequential tier ($0$–$3$) in which **every** control in that tier is answered `Yes`.
- **Action Prioritization:** Remaining actionable controls are ranked by:
  $$\text{priority} = \frac{\Delta\text{Index}}{(h / 3) + \text{costWeight} + 1}$$
  where `costWeight` is `0` (`$0`), `1` (`low`), or `2` (`paid`).

### CTI Requirements Generation

The `architectStore()` function transforms assessment inputs into structured requirements compatible with the **CTI Intelligence Requirements Architect**:

- **GIRs (`GIR-001`–`GIR-003`):** General Intelligence Requirements covering mission/sector, crown jewels/critical assets, and technologies/vendors.
- **FCRs (`FCR-001`–`FCR-003`):** Functional Collection Requirements linked to each GIR.
- **IERs (`IER-001`–`IER-002`):** Information Extraction Requirements for campaign targeting and vulnerability exploitation status.
- **DIRs (`DIR-001`+):** Data/Collection requirements generated dynamically from each row in the **Systems** table.
- **PIRs (`PIR-001`–`PIR-002`):** Priority Intelligence Requirements focused on actionable threats and active exploitation.
- **SIRs (`SIR-001`+):** Specific Intelligence Requirements generated from selected prior incidents (excluding `"None known"`).

### Security & Privacy Design

- **Strict Content Security Policy (CSP):** `index.html` enforces:
  `default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; connect-src 'none'; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`
- **XSS Mitigation:** All user-supplied text rendered via HTML templates is escaped with `h()`, and dynamic tables/CTI lists are built using safe DOM methods (`createElement`, `textContent`, `replaceChildren`).
- **Import Validation & Prototype Pollution Defense:** `validateImport()` and `inspectTree()` enforce:
  - Maximum file size of `5 MB`.
  - Maximum object nesting depth of `10`, max `500` array elements, max `10,000` properties, and max `5,000` characters per string.
  - Rejection of forbidden keys (`__proto__`, `prototype`, `constructor`).
  - Strict verification of `meta.modelVersion === '4.0'` and required table schemas.
- **Print Privacy:** Personal security hygiene fields (Part C) carry the `.sensitive` class and are hidden via `@media print`.

### Accessibility & Print Support

- Semantic HTML landmarks (`<header>`, `<main>`, `<nav>`, `<section>`, `<fieldset>`, `<legend>`).
- Screen-reader helpers (`.sr-only`, `aria-label`, `aria-current="step"`, `role="status"`, `aria-live="polite"`).
- High-visibility keyboard focus indicators (`outline: 3px solid var(--focus)`).
- Responsive layout collapsing sidebar navigation to a horizontal scrollable bar below `800px`.
- Automatic dark mode via `@media (prefers-color-scheme: dark)`.

---

## Browser Compatibility

Works in all modern evergreen browsers (Chrome, Firefox, Edge, Safari) with JavaScript and `localStorage` enabled. Clipboard copy falls back gracefully to manual selection if the Clipboard API is unavailable.

---

## License / Attribution

No license file is currently included in the repository. Add a `LICENSE` file if you intend to distribute or open-source this project.
