'use strict';
/*
 * Nonprofit Security and CTI Requirements Wizard — model 4.1
 * Standalone and offline: no network access, no third-party code, strict CSP (no inline script/style).
 * Untrusted input (imports, saved browser data) is size-limited, structurally inspected, schema-validated,
 * and migrated from 4.0 where needed. Rendering escapes all user text (h()) or uses textContent.
 */
const MODEL_VERSION = '4.1'; const LEGACY_VERSION = '4.0'; const STORAGE_KEY = 'nonprofitRiskWizard.v4';
const STEPS = [...document.querySelectorAll('.step')]; let stepIndex = 0;
const own = (o, k) => o !== null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
const isObj = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);

/* ---------------- Existing lists (indexes unchanged from 4.0) ---------------- */
const actors = [['opportunist', 'The opportunist', 'Runs automated attacks broadly; wants encryption payment or account access.'], ['fraudster', 'The payment fraudster', 'Uses public organizational details to create a convincing payment request.'], ['former', 'The person who used to be here', 'A former employee, volunteer, contractor, or board member with lingering access.'], ['aggrieved', 'The aggrieved party', 'May target reputation, accounts, or staff details because of a dispute.'], ['accident', 'Nobody at all', 'Accidental sharing, lost devices, misdirected email, or a vendor breach.']];
const assets = ['Donor names, addresses, giving history', 'Donor payment details or bank info', 'Records about the people we serve', 'Health, immigration, or family details', 'Employee records, payroll, SSNs', 'Grant applications and funder correspondence', 'Board minutes and internal deliberations', 'Our bank accounts and payment ability', 'Our website and public reputation', 'Volunteer contact lists'];
const domainQs = [['domains', 'What domain names do we own?', 'Check renewal charges; include old campaign domains.'], ['registrar', 'Who is the registrar, and who can log in?', 'Use the renewal receipt.'], ['expiry', 'What happens when the domain expires?', 'Record the expiry date and a 60-day warning.'], ['emailHome', 'Where does email actually live?', 'Business service, web host, or personal accounts.'], ['spoofing', 'Can outsiders send email as us?', 'Confirm whether DMARC (a domain email-protection setting) is enforced; if nobody knows, record Not sure.']];
const systemSeed = ['Email / file storage', 'Donor database or CRM', 'Donation / payment processor', 'Website and hosting', 'Accounting software', 'Payroll', 'Bank', 'Social media accounts', 'Email newsletter tool', 'Event or volunteer software', 'Cloud storage outside the above'];
const personal = ['Personal email has a second sign-in step', 'Personal email recovery options are current and controlled', 'Phone carrier account has a PIN or port-out lock', 'Work password is not reused on personal accounts', 'Old personal email addresses are not recovery contacts for important accounts'];
const travel = ['Home Wi-Fi and router administrator passwords were changed from defaults', 'Devices holding work email lock automatically', 'Organization banking is not performed on a shared or family computer'];
const sectors = ['Humanitarian', 'Human rights', 'Advocacy', 'Journalism / media', 'Healthcare', 'Education', 'Faith-based', 'Community services', 'Democracy / elections', 'Legal services', 'Research', 'Arts / culture', 'Environmental', 'International development', 'Other'];
const incidents = ['Fake email requesting money', 'Stolen account or password', 'Malware', 'Ransomware or extortion', 'Website compromise', 'Website outage or DDoS', 'Impersonation', 'Harassment', 'Doxxing or personal-data exposure', 'Lost or stolen device', 'Vendor security incident', 'Unauthorized access', 'None known', 'Other'];
const recipients = ['General staff member', 'Internal IT staff', 'Volunteer IT', 'Managed service provider', 'Executive director', 'Board member', 'Security professional', 'Other'];
const capabilities = ['Change account settings', 'Reset passwords', 'Install updates', 'Update firewall or network equipment', 'Check logs', 'Run technical queries', 'Modify website', 'Contact vendor or provider', 'Isolate a device', 'No direct technical action'];
const deliveries = ['Urgent email', 'Normal email', 'Weekly digest', 'Ticket', 'Phone or SMS for emergencies', 'Send to IT provider'];
const products = ['Plain-language action alert', 'Step-by-step remediation', 'Technical advisory for IT provider', 'Awareness bulletin', 'Machine-readable indicators'];

/* ---------------- 4.1 controlled vocabularies ---------------- */
const YNU = ['Yes', 'No', 'Not sure'];
const YNUA = ['Yes', 'No', 'Not sure', 'Not applicable'];
const COUNTRIES = 'AD|Andorra;AE|United Arab Emirates;AF|Afghanistan;AG|Antigua and Barbuda;AI|Anguilla;AL|Albania;AM|Armenia;AO|Angola;AQ|Antarctica;AR|Argentina;AS|American Samoa;AT|Austria;AU|Australia;AW|Aruba;AX|Åland Islands;AZ|Azerbaijan;BA|Bosnia and Herzegovina;BB|Barbados;BD|Bangladesh;BE|Belgium;BF|Burkina Faso;BG|Bulgaria;BH|Bahrain;BI|Burundi;BJ|Benin;BL|St. Barthélemy;BM|Bermuda;BN|Brunei;BO|Bolivia;BQ|Caribbean Netherlands;BR|Brazil;BS|Bahamas;BT|Bhutan;BV|Bouvet Island;BW|Botswana;BY|Belarus;BZ|Belize;CA|Canada;CC|Cocos (Keeling) Islands;CD|Congo - Kinshasa;CF|Central African Republic;CG|Congo - Brazzaville;CH|Switzerland;CI|Côte d\'Ivoire;CK|Cook Islands;CL|Chile;CM|Cameroon;CN|China;CO|Colombia;CR|Costa Rica;CU|Cuba;CV|Cape Verde;CW|Curaçao;CX|Christmas Island;CY|Cyprus;CZ|Czechia;DE|Germany;DJ|Djibouti;DK|Denmark;DM|Dominica;DO|Dominican Republic;DZ|Algeria;EC|Ecuador;EE|Estonia;EG|Egypt;EH|Western Sahara;ER|Eritrea;ES|Spain;ET|Ethiopia;FI|Finland;FJ|Fiji;FK|Falkland Islands;FM|Micronesia;FO|Faroe Islands;FR|France;GA|Gabon;GB|United Kingdom;GD|Grenada;GE|Georgia;GF|French Guiana;GG|Guernsey;GH|Ghana;GI|Gibraltar;GL|Greenland;GM|Gambia;GN|Guinea;GP|Guadeloupe;GQ|Equatorial Guinea;GR|Greece;GS|South Georgia and South Sandwich Islands;GT|Guatemala;GU|Guam;GW|Guinea-Bissau;GY|Guyana;HK|Hong Kong SAR China;HM|Heard and McDonald Islands;HN|Honduras;HR|Croatia;HT|Haiti;HU|Hungary;ID|Indonesia;IE|Ireland;IL|Israel;IM|Isle of Man;IN|India;IO|British Indian Ocean Territory;IQ|Iraq;IR|Iran;IS|Iceland;IT|Italy;JE|Jersey;JM|Jamaica;JO|Jordan;JP|Japan;KE|Kenya;KG|Kyrgyzstan;KH|Cambodia;KI|Kiribati;KM|Comoros;KN|St. Kitts and Nevis;KP|North Korea;KR|South Korea;KW|Kuwait;KY|Cayman Islands;KZ|Kazakhstan;LA|Laos;LB|Lebanon;LC|St. Lucia;LI|Liechtenstein;LK|Sri Lanka;LR|Liberia;LS|Lesotho;LT|Lithuania;LU|Luxembourg;LV|Latvia;LY|Libya;MA|Morocco;MC|Monaco;MD|Moldova;ME|Montenegro;MF|St. Martin;MG|Madagascar;MH|Marshall Islands;MK|North Macedonia;ML|Mali;MM|Myanmar (Burma);MN|Mongolia;MO|Macao SAR China;MP|Northern Mariana Islands;MQ|Martinique;MR|Mauritania;MS|Montserrat;MT|Malta;MU|Mauritius;MV|Maldives;MW|Malawi;MX|Mexico;MY|Malaysia;MZ|Mozambique;NA|Namibia;NC|New Caledonia;NE|Niger;NF|Norfolk Island;NG|Nigeria;NI|Nicaragua;NL|Netherlands;NO|Norway;NP|Nepal;NR|Nauru;NU|Niue;NZ|New Zealand;OM|Oman;PA|Panama;PE|Peru;PF|French Polynesia;PG|Papua New Guinea;PH|Philippines;PK|Pakistan;PL|Poland;PM|St. Pierre and Miquelon;PN|Pitcairn Islands;PR|Puerto Rico;PS|Palestinian Territories;PT|Portugal;PW|Palau;PY|Paraguay;QA|Qatar;RE|Réunion;RO|Romania;RS|Serbia;RU|Russia;RW|Rwanda;SA|Saudi Arabia;SB|Solomon Islands;SC|Seychelles;SD|Sudan;SE|Sweden;SG|Singapore;SH|St. Helena;SI|Slovenia;SJ|Svalbard and Jan Mayen;SK|Slovakia;SL|Sierra Leone;SM|San Marino;SN|Senegal;SO|Somalia;SR|Suriname;SS|South Sudan;ST|São Tomé and Príncipe;SV|El Salvador;SX|Sint Maarten;SY|Syria;SZ|Eswatini;TC|Turks and Caicos Islands;TD|Chad;TF|French Southern Territories;TG|Togo;TH|Thailand;TJ|Tajikistan;TK|Tokelau;TL|Timor-Leste;TM|Turkmenistan;TN|Tunisia;TO|Tonga;TR|Türkiye;TT|Trinidad and Tobago;TV|Tuvalu;TW|Taiwan;TZ|Tanzania;UA|Ukraine;UG|Uganda;UM|U.S. Outlying Islands;US|United States;UY|Uruguay;UZ|Uzbekistan;VA|Vatican City;VC|St. Vincent and Grenadines;VE|Venezuela;VG|British Virgin Islands;VI|U.S. Virgin Islands;VN|Vietnam;VU|Vanuatu;WF|Wallis and Futuna;WS|Samoa;YE|Yemen;YT|Mayotte;ZA|South Africa;ZM|Zambia;ZW|Zimbabwe'.split(';').map((x) => { const [code, name] = x.split('|'); return { code, name }; });
const COUNTRY_BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));
// Spellings used by MISP Galaxy threat-actor.json (cfr-suspected-victims) where they differ from the stored English name.
const MISP_COUNTRY_NAMES = { CZ: ['Czech Republic'], TR: ['Turkey'], HK: ['Hong Kong'], MO: ['Macao'], MM: ['Myanmar'], PS: ['Palestine', 'Gaza'], CI: ['Ivory Coast'], RU: ['Russia', 'Russian Federation'], PH: ['Philippines', 'The Philippines'], LB: ['Lebanon', 'Lebonon'] };
const COUNTRY_ALIASES = { 'united states of america': 'US', 'usa': 'US', 'u.s.': 'US', 'u.s.a.': 'US', 'us': 'US', 'america': 'US', 'uk': 'GB', 'u.k.': 'GB', 'great britain': 'GB', 'britain': 'GB', 'england': 'GB', 'republic of korea': 'KR', 'korea, republic of': 'KR', 'russian federation': 'RU', 'czech republic': 'CZ', 'turkey': 'TR', 'ivory coast': 'CI', "cote d'ivoire": 'CI', 'burma': 'MM', 'myanmar': 'MM', 'hong kong': 'HK', 'macao': 'MO', 'macau': 'MO', 'palestine': 'PS', 'the netherlands': 'NL', 'holland': 'NL', 'uae': 'AE', 'vatican': 'VA', 'swaziland': 'SZ', 'macedonia': 'MK' };
const SECTOR_META = [
  { label: 'Humanitarian', mispTerms: ['NGOs', 'Civil society', 'Civil Society', 'Intergovernmental'] },
  { label: 'Human rights', mispTerms: ['Civil society', 'Civil Society', 'NGOs', 'Pro-democracy and human rights political organizations', 'Dissident', 'Individuals'] },
  { label: 'Advocacy', mispTerms: ['Civil society', 'Civil Society', 'NGOs', 'Pro-democracy and human rights political organizations'] },
  { label: 'Journalism / media', mispTerms: ['Media', 'Media and Entertainment', 'Journalists'] },
  { label: 'Healthcare', mispTerms: ['Healthcare', 'Health', 'Medical', 'Pharmaceuticals', 'Biomedical'] },
  { label: 'Education', mispTerms: ['Education', 'Universities'] },
  { label: 'Faith-based', mispTerms: ['Religious organization', 'Religious Organizations'] },
  { label: 'Community services', mispTerms: ['Civil society', 'Civil Society', 'NGOs'] },
  { label: 'Democracy / elections', mispTerms: ['Pro-democracy and human rights political organizations', 'Civil society', 'Civil Society'] },
  { label: 'Legal services', mispTerms: ['Legal'] },
  { label: 'Research', mispTerms: ['Scientific Research', 'Covid-19 research organizations', 'Universities'] },
  { label: 'Arts / culture', mispTerms: ['Media and Entertainment'] },
  { label: 'Environmental', mispTerms: [] },
  { label: 'International development', mispTerms: ['Intergovernmental', 'NGOs', 'Civil society', 'Civil Society'] },
  { label: 'Other', mispTerms: [] }];
const HIGH_ATTENTION_SECTORS = new Set(['Human rights', 'Advocacy', 'Journalism / media', 'Democracy / elections', 'Legal services', 'International development', 'Humanitarian']);
// mispIncidentTypes use only values present in threat-actor.json cfr-type-of-incident.
const INCIDENT_META = [
  { attack: ['T1566', 'T1534', 'T1656', 'T1586.002'], misp: ['Business Email Compromise', 'Financial Theft'], behavior: ['financial', 'credential'] },
  { attack: ['T1078', 'T1110', 'T1566'], misp: [], behavior: ['credential'] },
  { attack: ['T1204', 'T1566.001', 'T1189'], misp: [], behavior: ['financial', 'credential'] },
  { attack: ['T1486', 'T1490', 'T1657'], misp: ['Extortion'], behavior: ['ransomware', 'destructive'] },
  { attack: ['T1190', 'T1505.003', 'T1491.002'], misp: ['Defacement'], behavior: ['web', 'hacktivism'] },
  { attack: ['T1498', 'T1499'], misp: ['Denial of service'], behavior: ['hacktivism'] },
  { attack: ['T1656', 'T1585', 'T1583.001'], misp: ['Business Email Compromise'], behavior: ['financial', 'credential'] },
  { attack: [], misp: ['Information Operations'], behavior: ['harassment', 'hacktivism'] },
  { attack: ['T1589', 'T1591', 'T1593'], misp: [], behavior: ['hacktivism', 'harassment'] },
  { attack: [], misp: [], behavior: [] },
  { attack: ['T1199', 'T1195'], misp: [], behavior: ['supplychain'] },
  { attack: ['T1078'], misp: [], behavior: ['credential'] },
  { attack: [], misp: [], behavior: [] },
  { attack: [], misp: [], behavior: [] }];
const OPPOSED_TOPICS = [['none', 'No, not that we know of'], ['notsure', 'Not sure'], ['reproductive', 'Reproductive health'], ['lgbtq', 'LGBTQ+ rights or services'], ['immigration', 'Immigration or refugees'], ['religion', 'Religious beliefs or religious minorities'], ['ethnic', 'Ethnic or national minorities'], ['government', 'Criticism of a government or officials'], ['elections', 'Elections or voting'], ['foreign', 'A foreign conflict or foreign policy'], ['environment', 'Environment, energy, or land use'], ['techfreedom', 'Privacy, security research, or information freedom'], ['other', 'Another contested topic']];
const NARRATIVE_TYPES = [['payment_fraud', 'Payment fraud or fake invoice', ['financial']], ['account_takeover', 'Someone takes over an account', ['credential']], ['ransomware', 'Ransomware or extortion', ['ransomware']], ['data_loss', 'Losing data', []], ['outage', 'Systems or website go down', []], ['website', 'Website hacked or defaced', ['web', 'hacktivism']], ['targeted', 'A targeted attack aimed at us', ['espionage', 'harassment']], ['insider', 'A current or former insider', []], ['harassment', 'Harassment or doxxing', ['harassment']], ['vendor', 'A vendor or provider problem', ['supplychain']], ['accident', 'An accident or mistake', []], ['other', 'Something else', []]];
const WEB_PLATFORMS = [['static', 'Simple static site (no login or plugins)'], ['wordpress', 'WordPress'], ['othercms', 'Another content system with logins (Drupal, Joomla, etc.)'], ['builder', 'Hosted builder (Squarespace, Wix, etc.)'], ['none', 'We have no website'], ['unknown', 'Not sure']];
const PATCH_OWNERS = [['staff', 'Staff member'], ['volunteer', 'Volunteer'], ['contractor', 'Contractor or IT provider'], ['provider', 'The hosting company does it'], ['nobody', 'Nobody'], ['unknown', 'Not sure'], ['na', 'Does not apply']];
const REMOTE_METHODS = [['vpn', 'VPN (virtual private network)'], ['rdp', 'Remote Desktop (RDP) open to the internet'], ['remoteSupport', 'Remote-support tool (TeamViewer, AnyDesk, etc.)'], ['ssh', 'SSH (secure shell) to a server'], ['none', 'None'], ['unknown', 'Not sure']];
const EMAIL_PROVIDERS = [['microsoft365', 'Microsoft 365'], ['google', 'Google Workspace'], ['hosting', 'Our web host’s email'], ['consumer', 'Personal accounts (Gmail, Outlook.com, Hotmail, Yahoo)'], ['mixed', 'A mix of the above'], ['other', 'Other business service'], ['unknown', 'Not sure']];
const MFA_TYPES = [['none', 'None — password only'], ['sms', 'Text message (SMS) code'], ['app', 'Authenticator app or app prompt'], ['key', 'Security key or passkey'], ['unknown', 'Not sure']];
const SYS_MFA = ['none', 'sms', 'app', 'key', 'unknown'];
const VENDOR_NOTICE = ['contractual', 'informal', 'none', 'unknown'];
const BEHAVIOR_GROUPS = ['financial', 'ransomware', 'credential', 'espionage', 'hacktivism', 'web', 'harassment', 'supplychain', 'destructive'];
const UNCOMFORTABLE = [
  { q: 'Is there any account that several people share?', count: 'How many shared accounts?' },
  { q: 'Is any password written in a document, spreadsheet, or pinned message?', count: 'How many places?' },
  { q: 'Has anyone left in the last two years whose access was never removed?', count: 'How many people?' },
  { q: 'Does anyone use the same password at work and at home?', count: null },
  { q: 'Is there a system only one person knows how to get into?', count: 'How many systems?' },
  { q: 'If that person could not be reached for two weeks, would important work stop?', count: null }];

/* ---------------- Risk model (unchanged from 4.0) ---------------- */
const PATHS = [
  { id: 'P1', n: 'Payment redirected after an email account is taken over', i: 5, l: 4, raise: 'largePayments' }, { id: 'P2', n: 'A password reused from another breach still works here', i: 4, l: 4 }, { id: 'P3', n: 'A lookalike domain sends a convincing fake invoice', i: 5, l: 3, raise: 'largePayments' }, { id: 'P4', n: 'Donor records exported from an unprotected platform', i: 5, l: 3, raise: 'onlineDonations' }, { id: 'P5', n: 'Ransomware with no recoverable backup', i: 5, l: 3 }, { id: 'P6', n: 'Website altered to skim card details or deface the page', i: 4, l: 3, raise: 'onlineDonations' }, { id: 'P7', n: 'Someone who left still has access', i: 4, l: 3, raise: 'more10' }, { id: 'P8', n: 'A shared password in a document opens several systems', i: 4, l: 4 }, { id: 'P9', n: 'Leadership personal email resets work accounts', i: 5, l: 3 }, { id: 'P10', n: 'Organization work occurs on an unmanaged personal device', i: 3, l: 4, raise: 'mixedEmail' }, { id: 'P11', n: 'Public personal details make a fraud call believable', i: 3, l: 4 }, { id: 'P12', n: 'A shared folder is readable by anyone with the link', i: 4, l: 3, raise: 'clientRecords' }, { id: 'P13', n: 'One compromised account controls everything', i: 5, l: 3, raise: 'mixedEmail' }, { id: 'P14', n: 'A lost or stolen device contains unencrypted files', i: 3, l: 3, raise: 'clientRecords' }, { id: 'P15', n: 'A vendor is breached and notice arrives late', i: 4, l: 3 }, { id: 'P16', n: "A board member's account authorizes something", i: 4, l: 3, raise: 'largePayments' }];
const CONTROLS = [
  { id: 'C1', q: 'Every organization email account requires a second sign-in step', done: 'Every account, no exceptions, enforced by policy.', tier: 0, h: 3, c: '$0', r: { P1: .55, P2: .6, P5: .2, P6: .15, P9: .3, P13: .35 } },
  { id: 'C3', q: 'Everyone uses a password manager with a unique password for every account', done: 'Everyone uses it and the old password spreadsheet is deleted, including versions and trash.', tier: 0, h: 4, c: 'low', r: { P1: .2, P2: .6, P4: .35, P8: .5, P9: .3, P13: .2 } },
  { id: 'C6', q: 'Backups exist and a file has actually been restored from one', done: 'One copy is offline or immutable; a restore was opened this quarter.', tier: 0, h: 6, c: 'low', r: { P5: .65 } },
  { id: 'C5', q: 'Payment changes are confirmed by phone before money moves', done: 'Written rule uses a number already on file and applies above a defined threshold.', tier: 0, h: 2, c: '$0', r: { P1: .7, P3: .7, P11: .3, P16: .55 } },
  { id: 'C18', q: 'Everyone knows who to call in the first hour of a problem', done: 'Printed card includes bank, IT, insurer, board chair, and reporting contacts.', tier: 0, h: 2, c: '$0', r: { P1: .25, P4: .15, P5: .2 } },
  { id: 'C2', q: 'Donation platform or donor database requires a second sign-in step', done: 'Enforced for all users after shared accounts are eliminated.', tier: 1, h: 2, c: '$0', r: { P2: .4, P4: .6, P15: .15 } },
  { id: 'C4', q: 'The domain prevents outsiders from sending email that appears to come from it', done: 'SPF and DKIM are valid; DMARC is moved to reject after an observation period.', tier: 1, h: 4, c: '$0', r: { P1: .15, P3: .45 } },
  { id: 'C7', q: 'Laptops and phones update automatically and encrypt storage', done: 'Enabled on every device touching organization data, including personal devices with work email.', tier: 1, h: 4, c: '$0', r: { P5: .4, P10: .5, P14: .6 } },
  { id: 'C8', q: 'Access is removed the same day someone leaves', done: 'Named owner runs a written checklist within 24 hours, including a retroactive review.', tier: 1, h: 2, c: '$0', r: { P7: .7 } },
  { id: 'C9', q: 'Shared logins are avoided and passwords are not kept in documents', done: 'Every account maps to a person; unavoidable shared credentials are managed and rotated.', tier: 1, h: 4, c: '$0', r: { P7: .3, P8: .65 } },
  { id: 'C15', q: 'Every device locks with a PIN, password, or biometric', done: 'Automatic lock after five minutes on all devices touching organization email.', tier: 1, h: 1, c: '$0', r: { P10: .35, P14: .4 } },
  { id: 'C10', q: 'Administrators use separate accounts for administrative work', done: 'No more than two full admins; each uses a normal account for daily work.', tier: 2, h: 4, c: '$0', r: { P4: .3, P6: .2, P7: .25, P12: .3, P13: .6 } },
  { id: 'C11', q: 'Website is updated or hosted where updates are managed', done: 'A named update owner, managed hosting, or a static site; unused plugins removed.', tier: 2, h: 5, c: 'low', r: { P6: .6 } },
  { id: 'C12', q: 'Shared files visible to anyone with the link have been reviewed', done: 'Link-sharing report reviewed, defaults restricted, annual re-check scheduled.', tier: 2, h: 4, c: '$0', r: { P8: .25, P10: .15, P12: .65 } },
  { id: 'C17', q: 'Everyone gets a short annual briefing on fake emails and payment fraud', done: 'Thirty-minute briefing includes real examples, volunteers, board, and no-penalty reporting.', tier: 2, h: 3, c: '$0', r: { P1: .25, P3: .3, P5: .2, P11: .35, P16: .3 } },
  { id: 'C19', q: 'Records no longer needed are deleted on a schedule', done: 'Written retention schedule checked against obligations and actually executed.', tier: 2, h: 4, c: '$0', r: { P4: .2, P12: .25, P15: .3 } },
  { id: 'C13', q: 'Director and board chair personal accounts are protected', done: 'Second step, current recovery options, carrier port-out PIN, and old recovery addresses removed.', tier: 3, h: 3, c: '$0', r: { P9: .6, P16: .45 } },
  { id: 'C14', q: 'Leadership home addresses and phone numbers have been removed from data broker sites', done: 'Search performed, opt-outs submitted, and 60-day re-check planned.', tier: 3, h: 5, c: 'paid', r: { P11: .45 } },
  { id: 'C16', q: 'A list identifies vendors holding data and the contact at each', done: 'List includes what they hold, contact, renewal date, and notification commitment.', tier: 3, h: 3, c: '$0', r: { P15: .4 } },
  { id: 'C20', q: 'One named person is responsible at board level', done: 'Twice-yearly review, agenda item, and budget line appear in minutes.', tier: 3, h: 2, c: '$0', r: { P16: .2 } }];

/* ---------------- Framework metadata (data only; never shown in question text) ----------------
 * attack: ATT&CK technique IDs exposed if the answer is unfavorable. d3fend: D3FEND technique names.
 * cis: CIS v8 safeguards (IG1 unless suffixed "(IG2)"). csf: NIST CSF 2.0 categories. behavior: Mapper groups.
 * Assignments are analyst judgment; see the UNVERIFIED list delivered with this version. */
const M = (attack, d3fend, cis, csf, behavior) => ({ attack, d3fend, cis, csf, behavior });
const CONTROL_META = {
  C1: M(['T1078.004', 'T1110', 'T1114.002'], ['Multi-factor Authentication'], ['6.3', '6.5'], ['PR.AA'], ['credential', 'financial']),
  C3: M(['T1110.004', 'T1552.001', 'T1078'], ['Strong Password Policy'], ['5.2'], ['PR.AA'], ['credential']),
  C6: M(['T1486', 'T1490', 'T1485'], ['Restore File', 'Restore Database'], ['11.1', '11.2', '11.3', '11.4'], ['RC.RP', 'PR.DS'], ['ransomware', 'destructive']),
  C5: M(['T1656', 'T1534', 'T1566'], [], ['14.2'], ['PR.AT', 'GV.RM'], ['financial']),
  C18: M([], [], ['17.1', '17.2', '17.3'], ['RS.MA', 'RS.CO'], ['ransomware', 'financial']),
  C2: M(['T1078.004', 'T1530', 'T1213'], ['Multi-factor Authentication'], ['6.3'], ['PR.AA'], ['credential', 'financial']),
  C4: M(['T1566', 'T1656'], [], ['9.5 (IG2)'], ['PR.PS'], ['financial', 'credential']),
  C7: M(['T1203', 'T1068', 'T1005'], ['Software Update', 'Disk Encryption'], ['7.3', '7.4', '3.6'], ['PR.PS', 'PR.DS'], ['ransomware', 'credential']),
  C8: M(['T1078'], ['Credential Revoking', 'Account Locking'], ['6.2', '5.3'], ['PR.AA'], ['credential', 'harassment']),
  C9: M(['T1078', 'T1552.001'], ['User Account Permissions', 'Credential Rotation'], ['5.1', '5.2'], ['PR.AA'], ['credential']),
  C15: M([], [], ['4.3'], ['PR.PS'], []),
  C10: M(['T1078', 'T1098'], ['User Account Permissions'], ['5.4'], ['PR.AA'], ['credential', 'ransomware']),
  C11: M(['T1190', 'T1505.003', 'T1491.002'], ['Software Update', 'Application Configuration Hardening'], ['7.4', '2.2'], ['PR.PS'], ['web', 'hacktivism']),
  C12: M(['T1530', 'T1213'], ['User Account Permissions'], ['3.3'], ['PR.DS', 'PR.AA'], ['espionage', 'harassment']),
  C17: M(['T1566', 'T1656', 'T1204'], [], ['14.1', '14.2', '14.6'], ['PR.AT'], ['financial', 'credential']),
  C19: M(['T1530', 'T1213'], [], ['3.4', '3.5'], ['PR.DS'], ['espionage']),
  C13: M(['T1586.002', 'T1078'], ['Multi-factor Authentication'], ['5.2', '6.3'], ['PR.AA'], ['credential', 'harassment', 'financial']),
  C14: M(['T1589', 'T1591', 'T1593'], [], [], ['ID.RA'], ['harassment', 'financial']),
  C16: M(['T1199', 'T1195'], ['Asset Inventory'], ['15.1'], ['GV.SC'], ['supplychain']),
  C20: M([], [], [], ['GV.RR', 'GV.OV'], [])};
const Q_META = {
  'profile.threatsReceived': M(['T1589', 'T1593', 'T1598'], [], ['14.2'], ['ID.RA', 'GV.OC'], ['harassment', 'hacktivism', 'espionage']),
  'profile.opposedTopics': M(['T1589', 'T1591', 'T1566.002'], [], ['14.2'], ['ID.RA', 'GV.OC'], ['espionage', 'harassment', 'hacktivism']),
  'surface.web.platform': M(['T1190', 'T1505.003', 'T1491.002'], ['Software Update', 'Application Configuration Hardening'], ['2.2', '4.1', '7.4'], ['ID.AM', 'PR.PS'], ['web', 'hacktivism']),
  'surface.web.patchOwner': M(['T1190', 'T1505.003'], ['Software Update'], ['7.4', '7.1'], ['PR.PS', 'GV.RR'], ['web']),
  'surface.selfHosted': M(['T1190', 'T1133'], ['Inbound Traffic Filtering', 'Software Update'], ['4.4', '12.1'], ['PR.IR', 'PR.PS'], ['ransomware', 'web']),
  'surface.remoteAccess': M(['T1133', 'T1021.001', 'T1219', 'T1110'], ['Multi-factor Authentication', 'Inbound Traffic Filtering'], ['6.4', '4.4'], ['PR.AA', 'PR.IR'], ['ransomware', 'credential']),
  'surface.infraPatchOwner': M(['T1190', 'T1133'], ['Software Update'], ['7.3', '7.4'], ['PR.PS', 'GV.RR'], ['ransomware']),
  'surface.identity.provider': M(['T1078.004', 'T1586.002'], ['User Account Permissions'], ['5.1'], ['PR.AA', 'ID.AM'], ['credential']),
  'surface.identity.mfaType': M(['T1078.004', 'T1110.003', 'T1110.004', 'T1111'], ['Multi-factor Authentication'], ['6.3'], ['PR.AA'], ['credential']),
  'surface.identity.legacyAuth': M(['T1110.003', 'T1078.004'], ['Application Configuration Hardening'], ['6.3', '4.8 (IG2)'], ['PR.AA', 'PR.PS'], ['credential']),
  'surface.logging.signinLogs': M(['T1078', 'T1562.008'], ['User Behavior Analysis', 'Authentication Event Thresholding'], ['8.1', '8.2', '8.3'], ['DE.CM'], ['credential', 'espionage']),
  'surface.logging.alertReview': M(['T1078', 'T1114.003'], ['User Behavior Analysis'], ['8.11 (IG2)'], ['DE.AE', 'DE.CM'], ['credential', 'espionage']),
  'surface.uncomfortable.0': M(['T1078'], ['User Account Permissions'], ['5.1'], ['PR.AA'], ['credential']),
  'surface.uncomfortable.1': M(['T1552.001'], ['Strong Password Policy'], ['5.2'], ['PR.AA'], ['credential']),
  'surface.uncomfortable.2': M(['T1078'], ['Credential Revoking', 'Account Locking'], ['5.3', '6.2'], ['PR.AA'], ['credential', 'harassment']),
  'surface.uncomfortable.3': M(['T1110.004'], ['Strong Password Policy'], ['5.2'], ['PR.AA'], ['credential']),
  'surface.uncomfortable.4': M([], [], ['5.1'], ['GV.RR', 'RC.RP'], []),
  'surface.uncomfortable.5': M([], [], ['11.1', '17.1'], ['RC.RP', 'GV.RR'], []),
  'tables.systems.mfa': M(['T1078.004', 'T1110', 'T1111'], ['Multi-factor Authentication'], ['6.3', '6.5'], ['PR.AA'], ['credential']),
  'tables.systems.internetFacing': M(['T1133', 'T1190'], ['Inbound Traffic Filtering'], ['1.1', '4.4'], ['ID.AM', 'PR.IR'], ['web']),
  'tables.systems.sharedLogin': M(['T1078'], ['User Account Permissions'], ['5.1'], ['PR.AA'], ['credential']),
  'tables.accounts.inactiveAdmin': M(['T1078', 'T1098'], ['Credential Revoking', 'Account Locking'], ['5.3', '5.4'], ['PR.AA'], ['credential']),
  'tables.vendors.notice': M(['T1199', 'T1195'], [], ['15.1', '15.4 (IG2)'], ['GV.SC'], ['supplychain'])};
const PATCH_HELP = 'Who installs updates?';

function blankData() { return { meta: { modelVersion: MODEL_VERSION, created: new Date().toISOString(), updated: null }, responses: {}, tables: { systems: systemSeed.map((x) => blankRow('systems', x)), vendors: [blankRow('vendors'), blankRow('vendors'), blankRow('vendors')], accounts: [blankRow('accounts'), blankRow('accounts')] } }; }

/* ---------------- Table schema ---------------- */
const TRI = [['', 'Choose'], ['true', 'Yes'], ['false', 'No']];
const TABLES = {
  systems: [
    { f: 'system', h: 'System', t: 'text' }, { f: 'holds', h: 'What it holds', t: 'text' }, { f: 'admin', h: 'Who administers it', t: 'text' }, { f: 'others', h: 'Who else can log in', t: 'text' },
    { f: 'mfa', h: 'Second sign-in step', t: 'enum', opts: [['', 'Choose'], ['none', 'None'], ['sms', 'Text message'], ['app', 'App'], ['key', 'Security key / passkey'], ['unknown', 'Not sure']] },
    { f: 'internetFacing', h: 'Reachable from the internet?', t: 'bool' }, { f: 'sharedLogin', h: 'Shared login?', t: 'bool' }, { f: 'notes', h: 'Notes', t: 'text' }],
  vendors: [
    { f: 'vendor', h: 'Vendor', t: 'text' }, { f: 'holds', h: 'What they hold or can do', t: 'text' }, { f: 'contact', h: 'Contact', t: 'text' },
    { f: 'notice', h: 'Would they tell us if breached?', t: 'enum', opts: [['', 'Choose'], ['contractual', 'Yes, it is in the contract'], ['informal', 'Yes, they said so (not in writing)'], ['none', 'No'], ['unknown', 'Not sure']] },
    { f: 'holdsCrownJewels', h: 'Holds our crown jewels?', t: 'bool' }, { f: 'notes', h: 'Notes', t: 'text' }],
  accounts: [
    { f: 'person', h: 'Person', t: 'text' }, { f: 'role', h: 'Role', t: 'text' }, { f: 'email', h: 'Has email', t: 'bool' }, { f: 'money', h: 'Can move money', t: 'bool' }, { f: 'admin', h: 'Full admin rights', t: 'bool' }, { f: 'active', h: 'Still active?', t: 'bool' },
    { f: 'lastReviewed', h: 'Access last reviewed', t: 'date' }, { f: 'notes', h: 'Notes', t: 'text' }]};
function blankRow(table, system) { const r = {}; TABLES[table].forEach((c) => { r[c.f] = c.t === 'bool' ? null : ''; }); if (system) r.system = system; return r; }
let data = blankData();
let privateNotesOnExport = false;

/* ---------------- Helpers ---------------- */
function node(tag, text, attrs = {}) { const n = document.createElement(tag); if (text !== undefined && text !== null) n.textContent = String(text); for (const [k, v] of Object.entries(attrs)) { if (k === 'class') n.className = v; else n.setAttribute(k, String(v)); } return n; }
function clear(el) { el.replaceChildren(); return el; }
function add(p, ...children) { p.append(...children); return p; }
const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
function inspectTree(v, d = 0, s = { n: 0 }) { if (d > 10) throw new Error('Import nesting too deep'); if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) { if (typeof v === 'string' && v.length > 5000) throw new Error('Imported value too long'); if (typeof v === 'number' && !Number.isFinite(v)) throw new Error('Invalid number'); return; } if (typeof v !== 'object') throw new Error('Unsupported value type'); if (Array.isArray(v) && v.length > 500) throw new Error('Imported array too large'); for (const k of Object.keys(v)) { if (++s.n > 10000) throw new Error('Too many properties'); if (FORBIDDEN_KEYS.has(k)) throw new Error('Unsafe property name'); inspectTree(v[k], d + 1, s); } }
function safeText(v) { return typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? String(v) : ''; }
function h(v) { return safeText(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function getIn(root, path) { return path.split('.').reduce((o, k) => (own(o, k) ? o[k] : undefined), root); }
function get(path) { return getIn(data.responses, path); }
function markDirty() { document.getElementById('saveStatus').textContent = 'Changes not saved'; }
function setIn(root, path, val) { const ks = path.split('.'); if (ks.some((k) => FORBIDDEN_KEYS.has(k))) throw new Error('Unsafe key'); let o = root; ks.slice(0, -1).forEach((k) => { if (!own(o, k) || !isObj(o[k])) o[k] = {}; o = o[k]; }); o[ks.at(-1)] = val; }
function set(path, val) { setIn(data.responses, path, val); markDirty(); if (path.startsWith('controls.') || path.startsWith('context.')) updateAll(); else if (path.startsWith('intake.')) updateGate(); else if (path.startsWith('threat.') || path.startsWith('plan.')) { const c = calc(); renderReport(c, tier(), recommendations(c)); } }
const isDate = (v) => { if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false; const d = new Date(v + 'T00:00:00Z'); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v; };
const optionsHtml = (opts, blank = 'Choose') => `<option value="">${h(blank)}</option>` + opts.map(([v, l]) => `<option value="${h(v)}">${h(l)}</option>`).join('');
function fwText(meta) { if (!meta) return ''; const p = []; if (meta.attack.length) p.push('ATT&CK ' + meta.attack.join(', ')); if (meta.d3fend.length) p.push('D3FEND ' + meta.d3fend.join(', ')); if (meta.cis.length) p.push('CIS ' + meta.cis.join(', ')); if (meta.csf.length) p.push('CSF ' + meta.csf.join(', ')); return p.join(' · '); }
function fwRef(meta) { const t = fwText(meta); return t ? `<p class="fwref small">Framework references: ${h(t)}</p>` : ''; }

/* ---------------- Rendering ---------------- */
function renderStatic() {
  document.getElementById('stepsNav').innerHTML = STEPS.map((s, i) => `<button type="button" data-step="${i}">${i + 1}. ${h(s.dataset.title)}</button>`).join('');
  document.getElementById('actors').innerHTML = actors.map(([id, n, d]) => `<fieldset><legend>${h(n)}</legend><p>${h(d)}</p><div class="grid2"><label>Plausibility (1–5)<select data-key="threat.actors.${id}.score"><option value="">Choose</option>${[1, 2, 3, 4, 5].map((x) => `<option>${x}</option>`).join('')}</select></label><label>Why<textarea data-key="threat.actors.${id}.why" maxlength="1200"></textarea></label></div></fieldset>`).join('');
  document.getElementById('assetsBody').innerHTML = assets.map((a, i) => `<tr><th scope="row">${h(a)}</th><td><input aria-label="We hold ${h(a)}" type="checkbox" data-key="threat.assets.${i}.held"></td><td><textarea aria-label="Who gets hurt: ${h(a)}" data-key="threat.assets.${i}.public" maxlength="1200"></textarea></td><td><textarea aria-label="What stops: ${h(a)}" data-key="threat.assets.${i}.outage" maxlength="1200"></textarea></td><td><input aria-label="Crown jewel: ${h(a)}" type="checkbox" data-key="threat.assets.${i}.crown"></td></tr>`).join('');
  document.getElementById('domainQuestions').innerHTML = domainQs.map(([id, q, help]) => `<div class="field"><label>${h(q)}<textarea data-key="surface.${id}" maxlength="2000"></textarea></label><div class="small">${h(help)}</div></div>`).join('');
  document.getElementById('uncomfortable').innerHTML = UNCOMFORTABLE.map((u, i) => `<fieldset><legend>${h(u.q)}</legend><div class="radios">${YNU.map((v) => `<label><input type="radio" name="unc${i}" value="${v}" data-key="surface.uncomfortable.${i}.answer"> ${v}</label>`).join('')}</div>${u.count ? `<div class="field narrow"><label>${h(u.count)}<input type="number" min="0" max="10000" data-type="int" data-key="surface.uncomfortable.${i}.count"></label></div>` : ''}<div class="field sensitive"><label>Private notes (names or details; left out of the JSON export unless you choose to include them)<textarea data-key="surface.uncomfortable.${i}.notes" maxlength="1600"></textarea></label></div>${fwRef(Q_META['surface.uncomfortable.' + i])}</fieldset>`).join('');
  document.getElementById('personalChecks').innerHTML = personal.map((q, i) => `<label><input type="checkbox" data-key="surface.personal.${i}"> ${h(q)}</label><br>`).join('');
  document.getElementById('travelChecks').innerHTML = travel.map((q, i) => `<label><input type="checkbox" data-key="surface.travel.${i}"> ${h(q)}</label><br>`).join('');
  document.getElementById('sectorChecks').innerHTML = sectors.map((q, i) => `<label><input type="checkbox" data-key="profile.sectors.${i}"> ${h(q)}</label>`).join('');
  document.getElementById('incidentChecks').innerHTML = incidents.map((q, i) => `<label><input type="checkbox" data-key="threat.incidents.${i}"> ${h(q)}</label>`).join('');
  document.getElementById('recipientChecks').innerHTML = recipients.map((q, i) => `<label><input type="checkbox" data-key="intelligence.recipients.${i}"> ${h(q)}</label>`).join('');
  document.getElementById('capabilityChecks').innerHTML = capabilities.map((q, i) => `<label><input type="checkbox" data-key="intelligence.capabilities.${i}"> ${h(q)}</label>`).join('');
  document.getElementById('deliveryChecks').innerHTML = deliveries.map((q, i) => `<label><input type="checkbox" data-key="intelligence.deliveries.${i}"> ${h(q)}</label>`).join('');
  document.getElementById('productChecks').innerHTML = products.map((q, i) => `<label><input type="checkbox" data-key="intelligence.products.${i}"> ${h(q)}</label>`).join('');
  document.getElementById('controlCards').innerHTML = CONTROLS.map((c) => `<fieldset><legend><span class="pill">${c.id} · Tier ${c.tier} · ${c.h}h · ${c.c}</span> ${h(c.q)}</legend><p class="small"><strong>Done looks like:</strong> ${h(c.done)}</p><div class="radios">${YNUA.map((v) => `<label><input type="radio" name="control_${c.id}" value="${v}" data-key="controls.${c.id}"> ${v}</label>`).join('')}</div>${fwRef(CONTROL_META[c.id])}</fieldset>`).join('');
  // 4.1 picklists
  const countryOpts = COUNTRIES.map((c) => [c.code, c.name]).sort((a, b) => a[1].localeCompare(b[1]));
  document.getElementById('primaryCountry').innerHTML = optionsHtml(countryOpts);
  document.getElementById('additionalCountries').innerHTML = countryOpts.map(([v, l]) => `<option value="${h(v)}">${h(l)}</option>`).join('');
  document.getElementById('opposedTopics').innerHTML = OPPOSED_TOPICS.map(([v, l]) => `<label><input type="checkbox" data-key="profile.opposedTopics.${v}"> ${h(l)}</label>`).join('');
  document.getElementById('remoteAccess').innerHTML = REMOTE_METHODS.map(([v, l]) => `<label><input type="checkbox" data-key="surface.remoteAccess.${v}"> ${h(l)}</label>`).join('');
  [['leastPreparedType', NARRATIVE_TYPES], ['webPlatform', WEB_PLATFORMS], ['webPatchOwner', PATCH_OWNERS], ['infraPatchOwner', PATCH_OWNERS], ['emailProvider', EMAIL_PROVIDERS], ['mfaType', MFA_TYPES]].forEach(([id, list]) => { document.getElementById(id).innerHTML = optionsHtml(list.map((x) => [x[0], x[1]])); });
  document.querySelectorAll('[data-fw]').forEach((el) => { el.textContent = fwText(Q_META[el.dataset.fw]) ? 'Framework references: ' + fwText(Q_META[el.dataset.fw]) : ''; });
  renderAllTables();
  const stages = ['0. Intake — return intake form', '1. Kickoff — agree on scope and worksheet due date', '2. Self-assessment — worksheets and tool output received', '3. Advisor review — report drafted', '4. Readout — owner and three actions named', '5. Day 90 check-in — actions completed or deferred with reason', '6. Month 6 reassessment — compare indices']; document.getElementById('stages').innerHTML = stages.map((x, i) => `<label><input type="checkbox" data-key="engagement.stages.${i}"> ${h(x)}</label><br>`).join('');
  document.getElementById('reviewChecks').innerHTML = ['Check contradictions between answers', 'Identify a single person who is the only route into a critical system', 'Verify domain ownership and expiry using public information', 'Align top actions to the organization’s crown jewels'].map((x, i) => `<label><input type="checkbox" data-key="engagement.review.${i}"> ${h(x)}</label><br>`).join('');
  document.getElementById('scopeCards').innerHTML = ['Scanning or testing requires a separate written scope and authorization.', 'Hands-on fixes are outside this advisory engagement.', 'Never accept client credentials.', 'Suspected compromise stops the assessment and becomes incident response.', 'Provide the report to the organization; let it communicate with insurers or funders.'].map((x) => `<div class="card">${h(x)}</div>`).join('');
  document.getElementById('beforeChecks').innerHTML = ['One-page engagement letter covers scope, no testing, no warranty, advisory-only, and report ownership', 'Professional liability coverage for unpaid advisory work checked', 'Active-compromise response decision documented', 'Worksheet handling and deletion schedule communicated'].map((x, i) => `<label><input type="checkbox" data-key="engagement.before.${i}"> ${h(x)}</label><br>`).join('');
  bindInputs();
}
function renderTable(host, id) {
  const cols = TABLES[id]; const root = clear(document.getElementById(host)), wrap = node('div', null, { class: 'table-wrap' }), table = node('table'), thead = node('thead'), hr = node('tr');
  cols.forEach((c) => add(hr, node('th', c.h, { scope: 'col' }))); add(hr, node('th', 'Remove', { scope: 'col' })); add(thead, hr);
  const tbody = node('tbody');
  (data.tables[id] || []).forEach((row, i) => {
    const tr = node('tr');
    cols.forEach((c) => {
      const td = node('td'); const base = { 'aria-label': `${c.h} row ${i + 1}`, 'data-table': id, 'data-row': i, 'data-field': c.f };
      let input;
      if (c.t === 'enum' || c.t === 'bool') {
        input = node('select', null, base); (c.t === 'bool' ? TRI : c.opts).forEach(([v, l]) => add(input, node('option', l, { value: v })));
        input.value = c.t === 'bool' ? (row[c.f] === true ? 'true' : row[c.f] === false ? 'false' : '') : safeText(row[c.f]);
      } else { input = node('input', null, { ...base, type: c.t === 'date' ? 'date' : 'text', maxlength: '800' }); input.value = safeText(row[c.f]); }
      add(td, input); add(tr, td);
    });
    const td = node('td'); add(td, node('button', 'Remove', { type: 'button', class: 'danger remove-row', 'data-table': id, 'data-row': i })); add(tr, td); add(tbody, tr);
  });
  add(table, thead, tbody); add(wrap, table); add(root, wrap, node('button', 'Add row', { type: 'button', class: 'secondary add-row', 'data-table': id })); bindTable(host);
}
function bindTable(host) {
  const el = document.getElementById(host);
  el.querySelectorAll('[data-field]').forEach((x) => x.addEventListener(x.tagName === 'SELECT' ? 'change' : 'input', (e) => {
    const t = e.target, col = TABLES[t.dataset.table].find((c) => c.f === t.dataset.field), row = data.tables[t.dataset.table][+t.dataset.row]; if (!col || !row) return;
    row[col.f] = col.t === 'bool' ? (t.value === 'true' ? true : t.value === 'false' ? false : null) : (col.t === 'enum' && !col.opts.some(([v]) => v === t.value) ? '' : t.value);
    markDirty(); if (t.dataset.table === 'accounts') updateAll();
  }));
  el.querySelectorAll('.add-row').forEach((x) => x.addEventListener('click', () => { if (data.tables[x.dataset.table].length >= 500) return; data.tables[x.dataset.table].push(blankRow(x.dataset.table)); rerenderTables(); }));
  el.querySelectorAll('.remove-row').forEach((x) => x.addEventListener('click', () => { data.tables[x.dataset.table].splice(+x.dataset.row, 1); rerenderTables(); }));
}
function renderAllTables() { renderTable('systemsTable', 'systems'); renderTable('vendorsTable', 'vendors'); renderTable('accountsTable', 'accounts'); }
function rerenderTables() { renderAllTables(); markDirty(); updateAll(); }
function bindInputs() {
  document.querySelectorAll('[data-key]').forEach((el) => {
    if (!el.dataset.bound) {
      el.addEventListener(el.type === 'checkbox' || el.type === 'radio' || el.tagName === 'SELECT' ? 'change' : 'input', (e) => {
        const t = e.target; if (t.type === 'radio' && !t.checked) return;
        let v = t.type === 'checkbox' ? t.checked : t.value;
        if (t.multiple) v = [...t.selectedOptions].map((o) => o.value).filter((c) => COUNTRY_BY_CODE.has(c)).slice(0, 50);
        else if (t.dataset.type === 'int') { const n = Number.parseInt(t.value, 10); v = Number.isFinite(n) ? Math.min(10000, Math.max(0, n)) : null; }
        set(t.dataset.key, v);
      });
      el.dataset.bound = 'true';
    }
    const v = get(el.dataset.key);
    if (el.type === 'checkbox') el.checked = v === true; else if (el.type === 'radio') el.checked = v === el.value;
    else if (el.multiple) { const arr = Array.isArray(v) ? v : []; [...el.options].forEach((o) => { o.selected = arr.includes(o.value); }); }
    else if (document.activeElement !== el) el.value = v === undefined || v === null ? '' : String(v);
  });
}

/* ---------------- Scoring (unchanged) ---------------- */
function calc(overrides = {}) { let inherentTotal = 0, resTotal = 0, closed = 0; const rows = PATHS.map((p) => { let impact = p.i, like = p.l; if (p.raise && get('context.' + p.raise)) { impact = Math.min(5, impact + 1); like = Math.min(5, like + 1); } const inherent = impact * like; let rem = 1; CONTROLS.forEach((c) => { const ans = own(overrides, c.id) ? overrides[c.id] : get('controls.' + c.id); if (ans === 'Yes' && c.r[p.id]) rem *= 1 - c.r[p.id]; }); const residual = Math.max(inherent * .08, inherent * rem); inherentTotal += inherent; resTotal += residual; const ratio = residual / inherent; if (ratio <= .25) closed++; return { ...p, inherent, residual, ratio, status: ratio <= .25 ? 'Closed' : ratio < .75 ? 'Reduced' : 'Open' }; }); return { index: Math.round(resTotal / inherentTotal * 100), closed, rows }; }
function tier() { let reached = -1; for (let t = 0; t <= 3; t++) { if (CONTROLS.filter((c) => c.tier === t).every((c) => get('controls.' + c.id) === 'Yes')) reached = t; else break; } return reached; }
function recommendations(base) { return CONTROLS.filter((c) => get('controls.' + c.id) !== 'Yes' && get('controls.' + c.id) !== 'Not applicable').map((c) => { const next = calc({ [c.id]: 'Yes' }); const delta = base.index - next.index; const cw = c.c === '$0' ? 0 : c.c === 'low' ? 1 : 2; return { ...c, delta, next: next.index, priority: delta / (c.h / 3 + cw + 1) }; }).sort((a, b) => b.priority - a.priority).slice(0, 3); }
function selected(list, path) { return list.filter((x, i) => get(`${path}.${i}`) === true); }
function priorityFor(kind) { if (kind === 'pir') return 'High'; if (get('profile.targetedAttention') === 'Yes') return 'High'; return 'Medium'; }
function countryNames() { const codes = [get('profile.primaryCountry'), ...(Array.isArray(get('profile.additionalCountries')) ? get('profile.additionalCountries') : [])].filter((c) => COUNTRY_BY_CODE.has(c)); return [...new Set(codes)].map((c) => COUNTRY_BY_CODE.get(c).name); }
function architectStore() {
  const held = assets.filter((a, i) => get(`threat.assets.${i}.held`)); const crown = assets.filter((a, i) => get(`threat.assets.${i}.crown`)); const systems = (data.tables.systems || []).filter((x) => safeText(x.system)); const vendors = (data.tables.vendors || []).filter((x) => safeText(x.vendor)); const sect = selected(sectors, 'profile.sectors'); const inc = selected(incidents, 'threat.incidents').filter((x) => x !== 'None known'); const team = safeText(get('intelligence.requestingTeam')) || safeText(get('intake.owner')) || 'Organization'; const outputs = selected(products, 'intelligence.products').join('; ') || 'Plain-language action alert';
  const scope = [sect.join(', '), countryNames().join(', '), safeText(get('profile.additionalRegions'))].filter(Boolean).join('; ');
  const girs = [], fcrs = [], iers = [], dirs = [], pirs = [], sirs = [];
  const addG = (id, req, desc, priority = 'Medium') => girs.push({ id, priority, req, desc });
  addG('GIR-001', 'Identify cyber threats relevant to the organization’s mission, sector, and operating context.', `Mission: ${safeText(get('intake.mission')) || 'Not provided'}. Scope: ${scope || 'Not provided'}.`, priorityFor('gir'));
  addG('GIR-002', 'Identify threats to the organization’s critical information and services.', `Critical assets: ${(crown.length ? crown : held).join('; ') || 'Not identified'}.`, priorityFor('gir'));
  addG('GIR-003', 'Identify threats and vulnerabilities affecting technologies and service providers used by the organization.', `Systems: ${systems.map((x) => x.system).join('; ') || 'Not identified'}. Vendors: ${vendors.map((x) => x.vendor).join('; ') || 'Not identified'}.`, priorityFor('gir'));
  const fcr = (id, link, req, desc, type = 'External', dtype = 'Threat reporting') => fcrs.push({ id, link, priority: 'Medium', coll: type, team, scope, dtype, output: outputs, req, desc });
  fcr('FCR-001', 'GIR-001', 'Collect reporting on campaigns targeting comparable nonprofit, NGO, or mission-driven organizations.', `Relevant sectors: ${sect.join('; ') || 'Not identified'}.`);
  fcr('FCR-002', 'GIR-002', 'Collect reporting on threats to identified crown jewels, sensitive data, financial processes, and critical services.', `Assets: ${(crown.length ? crown : held).join('; ') || 'Not identified'}.`);
  fcr('FCR-003', 'GIR-003', 'Collect authoritative and credible reporting on active exploitation affecting used technologies and critical vendors.', `Technologies: ${systems.map((x) => x.system).join('; ') || 'Not identified'}. Vendors: ${vendors.map((x) => x.vendor).join('; ') || 'Not identified'}.`);
  iers.push({ id: 'IER-001', link: 'GIR-001', priority: 'Medium', scope, dep: 'External advisories and trusted reports', dtype: 'Campaign, sector, geography, actor behavior', req: 'Extract targeted sectors, geographies, missions, tactics, and recommended actions.', desc: 'Normalize information needed to determine organizational relevance.' });
  iers.push({ id: 'IER-002', link: 'GIR-003', priority: 'High', scope, dep: 'Vendor advisories and vulnerability sources', dtype: 'Product, version, CVE, exploitation status, mitigation', req: 'Extract affected product, exploitation status, evidence, mitigation, and source.', desc: 'Supports technology and vendor relevance matching.' });
  systems.forEach((x, i) => { const n = String(i + 1).padStart(3, '0'); dirs.push({ id: `DIR-${n}`, linkgir: 'GIR-003', linkfcr: 'FCR-003', priority: 'Medium', datareq: safeText(x.system), dtype: 'Technology or service', req: `Collect threat and vulnerability data relevant to ${safeText(x.system)}.`, desc: `What it holds or does: ${safeText(x.holds) || 'Not documented'}. Administrator: ${safeText(x.admin) || 'Not documented'}.` }); });
  pirs.push({ id: 'PIR-001', priority: 'High', req: 'What current cyber threats require a decision or defensive action by this organization?', desc: `Focus on mission, critical assets, used technologies, critical vendors, and actionable mitigations. Most damaging: ${safeText(get('threat.mostDamaging')) || 'Not provided'}.` });
  pirs.push({ id: 'PIR-002', priority: 'High', req: 'Are actively exploited vulnerabilities or campaigns affecting technologies or providers used by the organization?', desc: 'Prioritize confirmed exploitation and specific defensive action over generic indicator volume.' });
  inc.forEach((x, i) => { const n = String(i + 1).padStart(3, '0'); sirs.push({ id: `SIR-${n}`, priority: 'Medium', req: `What observable behaviors or indicators would help identify recurrence of ${x}?`, desc: 'Provide technically usable observations only when the organization or its provider can act on them.' }); });
  return { girs, fcrs, iers, dirs, pirs, sirs };
}
function renderIntelProfile() { const s = architectStore(), root = document.getElementById('intelOutput'); if (!root) return; clear(root); add(root, node('div', 'Export format: CTI Intelligence Requirements Architect. Review before sharing.', { class: 'warning' })); [['GIRs', s.girs], ['FCRs', s.fcrs], ['IERs', s.iers], ['DIRs', s.dirs], ['PIRs', s.pirs], ['SIRs', s.sirs]].forEach(([label, items]) => { add(root, node('h4', `${label}: ${items.length}`)); const ul = node('ul'); items.forEach((x) => add(ul, node('li', `${x.id}: ${x.req}`))); add(root, ul); }); }
function download(name, obj) { const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
function exportArchitectJSON() { download(`CTI_Architect_Compatible_${new Date().toISOString().slice(0, 10)}.json`, architectStore()); }
function updateAll() {
  const c = calc(), t = tier(), recs = recommendations(c);
  document.getElementById('indexScore').textContent = c.index; document.getElementById('pathsClosed').textContent = `${c.closed} / 16`; document.getElementById('tierReached').textContent = t < 0 ? 'Not yet Tier 0' : `Tier ${t}`; document.getElementById('resultIndex').textContent = c.index; document.getElementById('resultClosed').textContent = `${c.closed}/16`; document.getElementById('resultTier').textContent = t < 0 ? '—' : t;
  document.getElementById('recommendations').innerHTML = recs.length ? recs.map((r, i) => `<div class="card"><h3>${i + 1}. ${h(r.q)}</h3><p>${r.h} hours · ${h(r.c)} · modeled index change ${c.index} → ${r.next} (${r.delta} points)</p><p class="small">${h(r.done)}</p><div class="grid2"><label>Who does it?<input data-key="plan.actions.${i}.owner" maxlength="200"></label><label>By when<input data-key="plan.actions.${i}.date" type="date"></label></div></div>`).join('') : '<p>All modeled controls are in place or marked not applicable.</p>';
  bindInputs();
  document.getElementById('pathResults').innerHTML = `<table><thead><tr><th>ID</th><th>Path</th><th>Inherent</th><th>Residual</th><th>Status</th></tr></thead><tbody>${c.rows.map((p) => `<tr><td>${p.id}</td><td>${h(p.n)}</td><td>${p.inherent.toFixed(1)}</td><td>${p.residual.toFixed(1)}</td><td>${p.status}</td></tr>`).join('')}</tbody></table>`;
  const ns = CONTROLS.filter((x) => get('controls.' + x.id) === 'Not sure'); document.getElementById('notSureList').innerHTML = ns.length ? ns.map((x) => `<li>${h(x.q)}</li>`).join('') : '<li>No controls are currently marked “Not sure.”</li>';
  const acc = data.tables.accounts || []; const admins = acc.filter((x) => x.admin === true).length; const inactiveAdmin = acc.some((x) => x.admin === true && x.active === false);
  document.getElementById('adminFinding').textContent = inactiveAdmin ? 'Urgent review: an inactive account appears to retain full administrator rights.' : admins > 2 ? `Finding: ${admins} people appear to hold full administrator rights; review and reduce to no more than two where feasible.` : 'Administrator-rights count does not currently trigger the worksheet finding.';
  updateGate(); renderReport(c, t, recs); renderIntelProfile(); markComplete();
}
function updateGate() { const reasons = []; if (get('intake.dangerPop') === 'Yes') reasons.push('The organization serves a population for whom disclosure could cause physical danger; refer for a specialized threat model.'); if (get('intake.authority') === 'No') reasons.push('The internal owner lacks authority to make a small change or purchase.'); if (get('intake.techHandler') === 'Nobody') reasons.push('Nobody currently handles technology.'); if (/currently being attacked|active compromise|compromised now/i.test(safeText(get('intake.prompted')))) reasons.push('Possible active compromise is incident response, not this assessment.'); document.getElementById('intakeGate').innerHTML = reasons.length ? `<strong>Refer or pause:</strong><ul>${reasons.map((x) => `<li>${h(x)}</li>`).join('')}</ul>` : 'No referral trigger identified from the current intake answers.'; }
function renderReport(c, t, recs) { const org = get('intake.orgName') || '[Organization]'; const notSure = CONTROLS.filter((x) => get('controls.' + x.id) === 'Not sure'); const crown = assets.filter((a, i) => get(`threat.assets.${i}.crown`)); document.getElementById('reportContent').innerHTML = `<p class="print-only">Model version ${MODEL_VERSION} · Self-assessment, not an audit</p><h2>NONPROFIT SECURITY ASSESSMENT</h2><p><strong>${h(org)}</strong> · ${new Date().toLocaleDateString()} · Model ${MODEL_VERSION}</p><h3>1. In your own words</h3><ul><li>Most likely: ${h(get('threat.mostLikely') || 'Not answered')}</li><li>Most damaging: ${h(get('threat.mostDamaging') || 'Not answered')}</li><li>Least prepared for: ${h(get('threat.leastPrepared') || 'Not answered')}</li></ul><p><strong>Crown jewels:</strong> ${crown.length ? h(crown.join('; ')) : 'Not selected'}</p><h3>2. Where you stand</h3><p>Exposure index: <strong>${c.index}/100</strong> · Paths closed: <strong>${c.closed}/16</strong> · Maturity: <strong>${t < 0 ? 'Not yet Tier 0' : `Tier ${t}`}</strong>.</p><p>This index describes modeled control coverage relative to this organization’s own baseline. It does not predict the probability of a breach and is not suitable for cross-organization benchmarking.</p><h3>3. Do these three things</h3>${recs.map((r, i) => `<p><strong>${i + 1}. ${h(r.q)}</strong><br>${r.h} hours · ${h(r.c)} · modeled index ${c.index} → ${r.next}. Owner: ${h(get(`plan.actions.${i}.owner`) || 'TBD')} · Due: ${h(get(`plan.actions.${i}.date`) || 'TBD')}</p>`).join('') || '<p>No remaining modeled recommendation.</p>'}<h3>4. Confirm these</h3>${notSure.length ? `<ul>${notSure.map((x) => `<li>${h(x.q)}</li>`).join('')}</ul>` : '<p>No “Not sure” answers recorded.</p>'}<h3>5. What we are not worrying about yet</h3><p>Do not prioritize advanced monitoring, broad vulnerability scanning, dark-web monitoring, or complex endpoint detection ahead of unfinished foundational controls. Purchase decisions must match the organization’s capacity to operate and respond.</p><h3>6. What we measured</h3><p>This is a self-reported assessment of whether defined controls exist. Control configuration quality was not tested. Re-run the same model in six months and compare the organization to its own baseline.</p><p><strong>Next:</strong> Owner ${h(get('plan.owner') || 'TBD')} · 90-day check ${h(get('plan.day90') || 'TBD')} · Reassessment ${h(get('plan.month6') || 'TBD')}</p>`; }
function markComplete() { STEPS.forEach((s, i) => { const b = document.querySelector(`[data-step="${i}"]`); if (b && i < stepIndex) b.classList.add('complete'); }); }
function showStep(i) { stepIndex = Math.max(0, Math.min(STEPS.length - 1, i)); STEPS.forEach((s, n) => s.classList.toggle('active', n === stepIndex)); document.querySelectorAll('[data-step]').forEach((b, n) => { if (n === stepIndex) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); document.getElementById('prevBtn').disabled = stepIndex === 0; document.getElementById('nextBtn').disabled = stepIndex === STEPS.length - 1; window.scrollTo(0, 0); data.meta.lastStep = stepIndex; markDirty(); updateAll(); }

/* ---------------- Derived threatProfile (read-only; never contains contact details or personal names) ---------------- */
/* attentionLevel rule:
 *   high     = targetedAttention Yes OR dangerPop Yes OR threatsReceived Yes OR any high-attention sector
 *              OR any opposed topic other than "none"/"notsure".
 *   possible = (not high) AND (targetedAttention / dangerPop / threatsReceived is "Not sure"
 *              OR opposedTopics "notsure" OR leastPreparedType = "targeted").
 *   general  = otherwise.
 * behaviorWeights rule: incident +1.5 per mapped group; unfavorable answer or control gap (No / unanswered) +1;
 *   "Not sure" or unknown +0.5; narrative picklist +1; elevated attention adds nothing here (the Mapper applies it). */
function buildThreatProfile() {
  const sel = (path, list) => list.filter((x, i) => get(`${path}.${i}`) === true);
  const tp = { schema: 'npo-riskassessment/threatProfile/4.1', derived: true, generated: new Date().toISOString() };
  const codes = [...new Set([get('profile.primaryCountry'), ...(Array.isArray(get('profile.additionalCountries')) ? get('profile.additionalCountries') : [])].filter((c) => COUNTRY_BY_CODE.has(c)))];
  tp.countries = codes.map((c) => ({ code: c, name: COUNTRY_BY_CODE.get(c).name, mispNames: MISP_COUNTRY_NAMES[c] || [COUNTRY_BY_CODE.get(c).name], primary: c === get('profile.primaryCountry') }));
  const sectorIdx = sectors.map((s, i) => i).filter((i) => get(`profile.sectors.${i}`) === true);
  tp.sectors = sectorIdx.map((i) => ({ index: i, label: sectors[i], mispTerms: SECTOR_META[i].mispTerms }));
  tp.mispTerms = [...new Set(tp.sectors.flatMap((s) => s.mispTerms))];
  const incIdx = incidents.map((s, i) => i).filter((i) => get(`threat.incidents.${i}`) === true);
  tp.incidents = incIdx.map((i) => ({ index: i, label: incidents[i], attack: INCIDENT_META[i].attack, mispIncidentTypes: INCIDENT_META[i].misp, behavior: INCIDENT_META[i].behavior }));
  const topics = OPPOSED_TOPICS.map(([v]) => v).filter((v) => get(`profile.opposedTopics.${v}`) === true);
  const realTopics = topics.filter((v) => v !== 'none' && v !== 'notsure');
  const ta = get('profile.targetedAttention'), dp = get('intake.dangerPop'), tr = get('profile.threatsReceived');
  const highSector = tp.sectors.some((s) => HIGH_ATTENTION_SECTORS.has(s.label));
  const attentionWhy = [];
  if (ta === 'Yes') attentionWhy.push('profile.targetedAttention'); if (dp === 'Yes') attentionWhy.push('intake.dangerPop'); if (tr === 'Yes') attentionWhy.push('profile.threatsReceived'); if (highSector) attentionWhy.push('profile.sectors'); if (realTopics.length) attentionWhy.push('profile.opposedTopics');
  if (attentionWhy.length) tp.attentionLevel = 'high';
  else {
    if (ta === 'Not sure') attentionWhy.push('profile.targetedAttention'); if (dp === 'Not sure') attentionWhy.push('intake.dangerPop'); if (tr === 'Not sure') attentionWhy.push('profile.threatsReceived'); if (topics.includes('notsure')) attentionWhy.push('profile.opposedTopics'); if (get('threat.leastPreparedType') === 'targeted') attentionWhy.push('threat.leastPreparedType');
    tp.attentionLevel = attentionWhy.length ? 'possible' : 'general';
  }
  tp.attentionSources = attentionWhy; tp.opposedTopics = topics;
  const tech = new Map(), weights = Object.fromEntries(BEHAVIOR_GROUPS.map((g) => [g, { weight: 0, sources: [] }]));
  const addB = (groups, w, src) => groups.forEach((g) => { if (!weights[g] || !w) return; weights[g].weight += w; if (!weights[g].sources.includes(src)) weights[g].sources.push(src); });
  const expose = (meta, src, status, extra) => { if (!meta) return; meta.attack.forEach((id) => { if (!tech.has(id)) tech.set(id, []); tech.get(id).push({ source: src, status, ...(extra ? { detail: extra } : {}) }); }); addB(meta.behavior, status === 'unknown' ? 0.5 : 1, src); };
  tp.incidents.forEach((x) => { x.attack.forEach((id) => { if (!tech.has(id)) tech.set(id, []); tech.get(id).push({ source: `threat.incidents.${x.index}`, status: 'observed' }); }); addB(x.behavior, 1.5, `threat.incidents.${x.index}`); });
  tp.controlGaps = [];
  CONTROLS.forEach((c) => { const a = get('controls.' + c.id); if (a === 'Yes' || a === 'Not applicable') return; const m = CONTROL_META[c.id]; const answer = a || 'Not answered'; tp.controlGaps.push({ control: c.id, label: c.q, answer, attack: m.attack, d3fend: m.d3fend, cis: m.cis, csf: m.csf, behavior: m.behavior }); expose(m, `controls.${c.id}`, a === 'Not sure' ? 'unknown' : 'gap'); });
  const q = (key, fav, unk) => { const v = get(key); if (v === undefined || v === '' || v === null) return; const status = unk(v) ? 'unknown' : fav(v) ? null : 'gap'; if (status) expose(Q_META[key], key, status); };
  q('profile.threatsReceived', (v) => v === 'No', (v) => v === 'Not sure');
  if (realTopics.length) expose(Q_META['profile.opposedTopics'], 'profile.opposedTopics', 'exposed'); else if (topics.includes('notsure')) expose(Q_META['profile.opposedTopics'], 'profile.opposedTopics', 'unknown');
  q('surface.web.platform', (v) => ['static', 'builder', 'none'].includes(v), (v) => v === 'unknown');
  q('surface.web.patchOwner', (v) => !['nobody', 'unknown'].includes(v), (v) => v === 'unknown');
  q('surface.selfHosted', (v) => v === 'No', (v) => v === 'Not sure');
  const ra = REMOTE_METHODS.map(([v]) => v).filter((v) => get(`surface.remoteAccess.${v}`) === true);
  const raAttack = { vpn: ['T1133'], rdp: ['T1133', 'T1021.001', 'T1110'], remoteSupport: ['T1219', 'T1133'], ssh: ['T1133', 'T1110'] };
  ra.filter((v) => raAttack[v]).forEach((v) => expose({ ...Q_META['surface.remoteAccess'], attack: raAttack[v] }, `surface.remoteAccess.${v}`, v === 'rdp' ? 'gap' : 'exposed'));
  if (ra.includes('unknown')) expose(Q_META['surface.remoteAccess'], 'surface.remoteAccess.unknown', 'unknown');
  if (get('surface.selfHosted') === 'Yes' || ra.some((v) => raAttack[v])) q('surface.infraPatchOwner', (v) => !['nobody', 'unknown'].includes(v), (v) => v === 'unknown');
  q('surface.identity.provider', (v) => !['consumer', 'mixed', 'unknown'].includes(v), (v) => v === 'unknown');
  const mt = get('surface.identity.mfaType');
  if (mt === 'none') expose({ ...Q_META['surface.identity.mfaType'], attack: ['T1078.004', 'T1110.003', 'T1110.004'] }, 'surface.identity.mfaType', 'gap');
  else if (mt === 'sms') expose({ ...Q_META['surface.identity.mfaType'], attack: ['T1111'] }, 'surface.identity.mfaType', 'partial');
  else if (mt === 'unknown') expose(Q_META['surface.identity.mfaType'], 'surface.identity.mfaType', 'unknown');
  q('surface.identity.legacyAuth', (v) => v === 'Yes' || v === 'Not applicable', (v) => v === 'Not sure');
  q('surface.logging.signinLogs', (v) => v === 'Yes', (v) => v === 'Not sure');
  q('surface.logging.alertReview', (v) => v === 'Yes', (v) => v === 'Not sure');
  UNCOMFORTABLE.forEach((u, i) => { const v = get(`surface.uncomfortable.${i}.answer`); if (!v) return; const yesBad = v === 'Yes'; if (v === 'Not sure') expose(Q_META['surface.uncomfortable.' + i], `surface.uncomfortable.${i}`, 'unknown'); else if (yesBad) { const n = get(`surface.uncomfortable.${i}.count`); expose(Q_META['surface.uncomfortable.' + i], `surface.uncomfortable.${i}`, 'gap', Number.isInteger(n) ? `count ${n}` : undefined); } });
  (data.tables.systems || []).forEach((r, i) => {
    if (!safeText(r.holds) && !safeText(r.admin) && !r.mfa && r.internetFacing === null && r.sharedLogin === null) return;
    const src = `tables.systems[${i}]`;
    if (r.mfa === 'none') expose({ ...Q_META['tables.systems.mfa'], attack: ['T1078.004', 'T1110'] }, src + '.mfa', 'gap'); else if (r.mfa === 'sms') expose({ ...Q_META['tables.systems.mfa'], attack: ['T1111'] }, src + '.mfa', 'partial'); else if (r.mfa === 'unknown') expose(Q_META['tables.systems.mfa'], src + '.mfa', 'unknown');
    if (r.internetFacing === true && (r.mfa === 'none' || r.mfa === 'unknown' || !r.mfa)) expose(Q_META['tables.systems.internetFacing'], src + '.internetFacing', 'gap');
    if (r.sharedLogin === true) expose(Q_META['tables.systems.sharedLogin'], src + '.sharedLogin', 'gap');
  });
  (data.tables.accounts || []).forEach((r, i) => { if (r.admin === true && r.active === false) expose(Q_META['tables.accounts.inactiveAdmin'], `tables.accounts[${i}]`, 'gap'); });
  (data.tables.vendors || []).forEach((r, i) => { if (!safeText(r.vendor)) return; if (r.notice === 'none' || (r.holdsCrownJewels === true && r.notice !== 'contractual')) expose(Q_META['tables.vendors.notice'], `tables.vendors[${i}].notice`, r.notice === 'unknown' || !r.notice ? 'unknown' : 'gap'); else if (r.notice === 'unknown') expose(Q_META['tables.vendors.notice'], `tables.vendors[${i}].notice`, 'unknown'); });
  ['leastPreparedType'].forEach((k) => { const v = get('threat.' + k), n = NARRATIVE_TYPES.find((x) => x[0] === v); if (n) addB(n[2], 1, 'threat.' + k); });
  tp.narrative = { leastPreparedType: get('threat.leastPreparedType') || '' };
  tp.exposedTechniques = [...tech.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([id, sources]) => ({ id, sources }));
  tp.behaviorWeights = Object.fromEntries(Object.entries(weights).map(([g, v]) => [g, { weight: Math.round(v.weight * 10) / 10, sources: v.sources }]));
  tp.crownJewels = assets.map((a, i) => i).filter((i) => get(`threat.assets.${i}.crown`) === true).map((i) => ({ index: i, label: assets[i] }));
  tp.internetFacing = { websitePlatform: get('surface.web.platform') || '', selfHosted: get('surface.selfHosted') || '', remoteAccess: ra, emailProvider: get('surface.identity.provider') || '', mfaType: mt || '', legacyAuthDisabled: get('surface.identity.legacyAuth') || '', signinLogs: get('surface.logging.signinLogs') || '', alertReview: get('surface.logging.alertReview') || '' };
  return tp;
}
function exportJSON() {
  const out = JSON.parse(JSON.stringify(data)); out.meta.modelVersion = MODEL_VERSION; out.meta.privateNotesIncluded = privateNotesOnExport;
  if (!privateNotesOnExport) { const u = getIn(out.responses, 'surface.uncomfortable'); if (isObj(u)) Object.values(u).forEach((x) => { if (isObj(x)) delete x.notes; }); }
  out.threatProfile = buildThreatProfile();
  download(`nonprofit-risk-assessment-${new Date().toISOString().slice(0, 10)}.json`, out);
}

/* ---------------- Validation (4.1) ---------------- */
const vals = (list) => list.map((x) => x[0]);
const ENUM_FIELDS = {
  'intake.authority': YNU, 'intake.dangerPop': YNU, 'intake.techHandler': ['Staff', 'Volunteer', 'Contractor', 'Nobody', 'Other / not sure'], 'profile.targetedAttention': YNU, 'profile.threatsReceived': YNU, 'surface.breachCheck': YNU,
  'surface.web.platform': vals(WEB_PLATFORMS), 'surface.web.patchOwner': vals(PATCH_OWNERS), 'surface.selfHosted': YNU, 'surface.infraPatchOwner': vals(PATCH_OWNERS),
  'surface.identity.provider': vals(EMAIL_PROVIDERS), 'surface.identity.mfaType': vals(MFA_TYPES), 'surface.identity.legacyAuth': YNUA, 'surface.logging.signinLogs': YNU, 'surface.logging.alertReview': YNU,
  'threat.leastPreparedType': vals(NARRATIVE_TYPES)};
function validateResponses41(r) {
  const err = (m) => { throw new Error(m); };
  for (const [p, allowed] of Object.entries(ENUM_FIELDS)) { const v = getIn(r, p); if (v !== undefined && v !== '' && !allowed.includes(v)) err(`Invalid value for ${p}`); }
  const pc = getIn(r, 'profile.primaryCountry'); if (pc !== undefined && pc !== '' && !COUNTRY_BY_CODE.has(pc)) err('profile.primaryCountry must be an ISO 3166-1 alpha-2 code');
  const ac = getIn(r, 'profile.additionalCountries'); if (ac !== undefined && (!Array.isArray(ac) || ac.length > 50 || ac.some((c) => !COUNTRY_BY_CODE.has(c)))) err('profile.additionalCountries must be a list of up to 50 ISO codes');
  const boolMap = (p, keys) => { const o = getIn(r, p); if (o === undefined) return; if (!isObj(o)) err(`${p} must be an object`); for (const [k, v] of Object.entries(o)) { if (keys && !keys.includes(k)) err(`Unknown key ${p}.${k}`); if (typeof v !== 'boolean') err(`${p}.${k} must be true/false`); } };
  boolMap('profile.opposedTopics', vals(OPPOSED_TOPICS)); boolMap('surface.remoteAccess', vals(REMOTE_METHODS));
  const idxMap = (p, n) => { const o = getIn(r, p); if (o === undefined) return; if (!isObj(o)) err(`${p} must be an object`); for (const [k, v] of Object.entries(o)) { if (!/^\d+$/.test(k) || +k >= n) err(`Unknown key ${p}.${k}`); if (typeof v !== 'boolean') err(`${p}.${k} must be true/false`); } };
  idxMap('profile.sectors', sectors.length); idxMap('threat.incidents', incidents.length); idxMap('surface.personal', personal.length); idxMap('surface.travel', travel.length);
  const c = getIn(r, 'controls'); if (c !== undefined) { if (!isObj(c)) err('controls must be an object'); for (const [k, v] of Object.entries(c)) { if (!CONTROL_META[k]) err(`Unknown control ${k}`); if (!YNUA.includes(v)) err(`Invalid answer for ${k}`); } }
  const u = getIn(r, 'surface.uncomfortable'); if (u !== undefined) { if (!isObj(u)) err('surface.uncomfortable must be an object'); for (const [k, v] of Object.entries(u)) { if (!/^\d+$/.test(k) || +k >= UNCOMFORTABLE.length || !isObj(v)) err(`Invalid surface.uncomfortable.${k}`); for (const [f, x] of Object.entries(v)) { if (f === 'answer') { if (x !== '' && !YNU.includes(x)) err(`Invalid answer for surface.uncomfortable.${k}`); } else if (f === 'count') { if (x !== null && !(Number.isInteger(x) && x >= 0 && x <= 10000)) err(`Invalid count for surface.uncomfortable.${k}`); } else if (f === 'notes') { if (typeof x !== 'string') err('Notes must be text'); } else err(`Unknown field surface.uncomfortable.${k}.${f}`); } } }
  ['plan.day90', 'plan.month6'].forEach((p) => { const v = getIn(r, p); if (v !== undefined && v !== '' && !isDate(v)) err(`${p} must be a valid date (YYYY-MM-DD)`); });
  const acts = getIn(r, 'plan.actions'); if (isObj(acts)) Object.values(acts).forEach((a) => { if (isObj(a) && a.date !== undefined && a.date !== '' && !isDate(a.date)) err('Action dates must be valid dates'); });
  const sc = getIn(r, 'threat.actors'); if (isObj(sc)) Object.values(sc).forEach((a) => { if (isObj(a) && a.score !== undefined && a.score !== '' && !['1', '2', '3', '4', '5'].includes(String(a.score))) err('Actor scores must be 1–5'); });
}
function validateTables41(t) {
  for (const k of ['systems', 'vendors', 'accounts']) {
    if (!Array.isArray(t[k]) || t[k].length > 500) throw new Error(`Invalid ${k} table`);
    t[k].forEach((r, i) => {
      if (!isObj(r)) throw new Error('Invalid row');
      for (const [f, v] of Object.entries(r)) {
        const col = TABLES[k].find((c) => c.f === f); if (!col) throw new Error(`Unknown column ${k}.${f}`);
        if (col.t === 'text' && typeof v !== 'string') throw new Error(`${k}[${i}].${f} must be text`);
        if (col.t === 'bool' && v !== null && typeof v !== 'boolean') throw new Error(`${k}[${i}].${f} must be true, false, or null`);
        if (col.t === 'enum' && (typeof v !== 'string' || (v !== '' && !col.opts.some(([o]) => o === v)))) throw new Error(`${k}[${i}].${f} has an invalid value`);
        if (col.t === 'date' && (typeof v !== 'string' || (v !== '' && !isDate(v)))) throw new Error(`${k}[${i}].${f} must be a valid date`);
      }
      TABLES[k].forEach((c) => { if (!own(r, c.f)) r[c.f] = c.t === 'bool' ? null : ''; });
    });
  }
}
function validateImport(o) {
  inspectTree(o);
  if (!isObj(o)) throw new Error('Root must be an object');
  if (!isObj(o.meta)) throw new Error('Missing meta');
  if (!isObj(o.responses)) throw new Error('Missing responses');
  if (!isObj(o.tables)) throw new Error('Missing tables');
  let copy = JSON.parse(JSON.stringify(o)), summary = null;
  if (copy.meta.modelVersion === LEGACY_VERSION) { validateLegacyTables(copy.tables); const m = migrate40(copy); copy = m.data; summary = m.summary; }
  else if (copy.meta.modelVersion !== MODEL_VERSION) throw new Error(`Expected model version ${MODEL_VERSION} or ${LEGACY_VERSION}`);
  delete copy.threatProfile; // derived; always recomputed on export
  validateResponses41(copy.responses); validateTables41(copy.tables);
  return { data: { meta: copy.meta, responses: copy.responses, tables: copy.tables }, summary };
}
function validateLegacyTables(t) { for (const k of ['systems', 'vendors', 'accounts']) { if (!Array.isArray(t[k]) || t[k].length > 500) throw new Error(`Invalid ${k} table`); t[k].forEach((r) => { if (!isObj(r)) throw new Error('Invalid row'); Object.values(r).forEach((v) => { if (typeof v !== 'string') throw new Error('Table values must be text'); }); }); } }

/* ---------------- Migration 4.0 -> 4.1 ---------------- */
const norm = (s) => safeText(s).toLowerCase().replace(/\s+/g, ' ').trim();
function countryCode(text) { const n = norm(text).replace(/^the /, '').replace(/[.]$/, ''); if (!n) return ''; if (COUNTRY_ALIASES[n]) return COUNTRY_ALIASES[n]; if (/^[a-z]{2}$/.test(n) && COUNTRY_BY_CODE.has(n.toUpperCase()) && n !== 'us') return n.toUpperCase(); const hit = COUNTRIES.find((c) => norm(c.name) === n); return hit ? hit.code : ''; }
function migrateMfa(v) { const s = norm(v); if (!s) return ''; if (/\b(sms|text( message)?)\b/.test(s)) return 'sms'; if (/\b(security key|yubikey|fido2?|passkey|webauthn)\b/.test(s)) return 'key'; if (/\b(authenticator|totp|duo|push|app)\b/.test(s)) return 'app'; if (/(^|[^a-z0-9])(1fa|none|no|off|disabled|false|password only|single factor)([^a-z0-9]|$)/.test(s)) return 'none'; return 'unknown'; }
function migrateBool(v, field) { const s = norm(v); if (!s) return null; if (/^(y|yes|true|x|1)$/.test(s)) return true; if (/^(n|no|false|0)$/.test(s)) return false; if (field === 'active' && /^(left|inactive|gone|former)$/.test(s)) return false; if (field === 'active' && /^(active|current)$/.test(s)) return true; return undefined; }
function migrateNotice(v) { const s = norm(v); if (!s) return ''; if (/\b(contract|contractual|guaranteed|sla|dpa|within \d+)\b/.test(s)) return 'contractual'; if (/^(informal|they said so|verbal)$/.test(s)) return 'informal'; if (/^(no|none|never|n)$/.test(s)) return 'none'; return 'unknown'; }
const EMPTYISH = /^\s*(no|none|nope|nothing|nobody|no one|0)\s*\.?\s*$/i;
function narrativeType(text) { const s = norm(text); if (!s) return ''; const hits = [['payment_fraud', /\b(fraud|invoice|wire|scam|payment)/], ['account_takeover', /\b(account takeover|hacked account|phish|password|credential)/], ['ransomware', /\bransom/], ['data_loss', /\b(data loss|lose data|lost data)/], ['outage', /\b(outage|down(time)?|offline)\b/], ['website', /\b(deface|website hack)/], ['targeted', /\btarget(ed|ing)?\b/], ['insider', /\b(insider|former|disgruntled)/], ['harassment', /\b(harass|dox)/], ['vendor', /\b(vendor|provider)/], ['accident', /\b(accident|mistake)/]].filter(([, re]) => re.test(s)).map(([k]) => k); return hits.length === 1 ? hits[0] : ''; }
function migrate40(o) {
  const r = o.responses, s = []; const log = (field, before, after, rule) => s.push({ field, before: safeText(before), after: typeof after === 'object' ? JSON.stringify(after) : safeText(after), rule });
  if (!isObj(r.profile)) r.profile = {}; if (!isObj(r.surface)) r.surface = {}; if (!isObj(r.threat)) r.threat = {};
  // Countries
  const pcText = r.profile.primaryCountry; const extraText = safeText(r.profile.additionalRegions); const unmapped = [];
  if (pcText !== undefined) { const code = countryCode(pcText); r.profile.primaryCountry = code; if (!code && safeText(pcText)) unmapped.push(safeText(pcText)); log('profile.primaryCountry', pcText, code || '(unset)', code ? 'Exact name or listed alias matched ISO code' : 'No exact match; original text moved to profile.additionalRegions'); }
  if (extraText) { const parts = extraText.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean); const codes = []; const rest = []; parts.forEach((p) => { const c = countryCode(p); if (c) codes.push(c); else rest.push(p); }); r.profile.additionalCountries = [...new Set(codes)].slice(0, 50); r.profile.additionalRegions = rest.join('; '); log('profile.additionalRegions', extraText, { additionalCountries: r.profile.additionalCountries, additionalRegions: r.profile.additionalRegions }, 'Each comma/semicolon part converted only on exact country match; other text kept as regional context'); }
  if (unmapped.length) r.profile.additionalRegions = [safeText(r.profile.additionalRegions), ...unmapped.map((x) => `Original country text: ${x}`)].filter(Boolean).join('; ').slice(0, 1200);
  // Uncomfortable questions
  const unc = r.surface.uncomfortable; const newUnc = {};
  if (unc !== undefined) {
    if (!isObj(unc)) throw new Error('surface.uncomfortable is not an object');
    Object.entries(unc).forEach(([k, v]) => {
      if (!/^\d+$/.test(k) || +k >= UNCOMFORTABLE.length) return; const t = safeText(v).trim(); if (!t) return;
      let answer = '', count = null, rule;
      if (/^n\/?a$/i.test(t)) rule = '"n/a" is ambiguous; left unanswered, original kept in notes';
      else if (EMPTYISH.test(t)) { answer = 'No'; rule = 'Explicit negative ("no", "none", "nobody")'; }
      else if (+k === 3 && /^(yes|y)$/i.test(t)) { answer = 'Yes'; rule = 'Explicit yes'; }
      else if (+k <= 4) { answer = 'Yes'; rule = 'Question asks "if yes, which/who"; a named item implies Yes'; const items = t.split(/[,;]/).map((x) => x.trim()).filter(Boolean); if (+k === 2 && items.length > 1) { count = items.length; rule += `; count = ${items.length} comma-separated entries`; } }
      else rule = 'Text does not state yes or no; left unanswered, original kept in notes';
      newUnc[k] = { answer, count, notes: t }; log(`surface.uncomfortable.${k}`, t, { answer: answer || '(unset)', count }, rule);
    });
    r.surface.uncomfortable = newUnc;
  }
  // Email provider from free text (kept unchanged in surface.emailHome)
  const eh = norm(r.surface.emailHome);
  if (eh) { const cats = new Set(); if (/(microsoft 365|office 365|m365|o365|exchange online)/.test(eh)) cats.add('microsoft365'); if (/(google workspace|g suite|gsuite)/.test(eh)) cats.add('google'); if (/(hosting|web host|cpanel|shared host)/.test(eh)) cats.add('hosting'); if (/(hotmail|outlook\.com|gmail|yahoo|aol|personal)/.test(eh)) cats.add('consumer'); const v = cats.size === 1 ? [...cats][0] : cats.size > 1 ? 'mixed' : ''; if (v) { if (!isObj(r.surface.identity)) r.surface.identity = {}; r.surface.identity.provider = v; } log('surface.identity.provider', r.surface.emailHome, v || '(unset)', v ? `Derived from surface.emailHome (${[...cats].join(' + ')})` : 'No recognized provider in surface.emailHome'); }
  // Narrative picklists
  [['leastPrepared', 'leastPreparedType']].forEach(([src, dst]) => { const t = r.threat[src]; if (!safeText(t)) return; const v = narrativeType(t); if (v) r.threat[dst] = v; log(`threat.${dst}`, t, v || '(unset)', v ? 'Exactly one category keyword matched' : 'Zero or several categories matched; left unset'); });
  // Tables
  const T = o.tables;
  T.systems = T.systems.map((row, i) => { const n = blankRow('systems'); ['system', 'holds', 'admin', 'others'].forEach((f) => { n[f] = safeText(row[f]); }); const before = safeText(row.mfa); n.mfa = migrateMfa(before); if (before) { n.notes = `Original MFA answer: ${before}`; log(`tables.systems[${i}].mfa (${n.system})`, before, n.mfa, n.mfa === 'unknown' ? 'States a second step exists (or is unclear) but not its type → unknown' : 'Keyword rule'); } return n; });
  T.vendors = T.vendors.map((row, i) => { const n = blankRow('vendors'); ['vendor', 'holds', 'contact'].forEach((f) => { n[f] = safeText(row[f]); }); const before = safeText(row.notice); n.notice = migrateNotice(before); if (before) { n.notes = `Original breach-notice answer: ${before}`; log(`tables.vendors[${i}].notice (${n.vendor || 'row ' + (i + 1)})`, before, n.notice, n.notice === 'unknown' ? 'Not an explicit contractual, informal, or negative answer → unknown' : 'Keyword rule'); } return n; });
  T.accounts = T.accounts.map((row, i) => { const n = blankRow('accounts'); ['person', 'role'].forEach((f) => { n[f] = safeText(row[f]); }); const notes = []; ['email', 'money', 'admin', 'active'].forEach((f) => { const before = safeText(row[f]); if (!before) return; const b = migrateBool(before, f); n[f] = b === undefined ? null : b; if (b === undefined) notes.push(`Original ${f}: ${before}`); log(`tables.accounts[${i}].${f}`, before, b === undefined ? 'null' : b, b === undefined ? 'Not an explicit yes/no → null, original kept in notes' : 'Explicit yes/no'); }); n.notes = notes.join('; '); return n; });
  o.meta.modelVersion = MODEL_VERSION; o.meta.migratedFrom = LEGACY_VERSION; o.meta.migratedAt = new Date().toISOString();
  return { data: o, summary: s };
}
function showMigration(summary) {
  const box = document.getElementById('migrationSummary'), list = clear(document.getElementById('migrationList'));
  if (!summary) { box.hidden = true; return; }
  summary.forEach((x) => add(list, node('li', `${x.field}: “${x.before}” → ${x.after} — ${x.rule}`)));
  if (!summary.length) add(list, node('li', 'No free-text fields needed conversion.'));
  box.hidden = false;
}

/* ---------------- Save / load / import ---------------- */
function save() { try { data.meta.updated = new Date().toISOString(); localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); document.getElementById('saveStatus').textContent = `Progress saved ${new Date().toLocaleTimeString()}`; document.getElementById('resumeText').textContent = `Saved progress found${data.meta.updated ? ' from ' + new Date(data.meta.updated).toLocaleString() : ''}.`; } catch (e) { document.getElementById('saveStatus').textContent = 'Could not save progress'; } }
function reset() { if (!confirm('Erase the current assessment and its manually saved browser copy? This cannot be undone unless you exported JSON.')) return; localStorage.removeItem(STORAGE_KEY); location.reload(); }
function loadSaved() { try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) { if (raw.length > 5 * 1024 * 1024) throw new Error('Saved data too large'); const res = validateImport(JSON.parse(raw)); data = res.data; showMigration(res.summary); document.getElementById('resumeText').textContent = `Saved progress found${data.meta.updated ? ' from ' + new Date(data.meta.updated).toLocaleString() : ''}.`; renderAllTables(); bindInputs(); showStep(Number.isInteger(data.meta.lastStep) ? data.meta.lastStep : 1); } else showStep(1); } catch (e) { alert('Saved data could not be loaded: ' + e.message); } }
document.addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (b) showStep(+b.dataset.step); });
document.getElementById('prevBtn').addEventListener('click', () => showStep(stepIndex - 1)); document.getElementById('nextBtn').addEventListener('click', () => showStep(stepIndex + 1)); document.getElementById('saveBtn').addEventListener('click', save); document.getElementById('resumeBtn').addEventListener('click', loadSaved); document.getElementById('restartBtn').addEventListener('click', reset); document.getElementById('eraseBtn').addEventListener('click', reset); document.getElementById('exportBtn').addEventListener('click', exportJSON); document.getElementById('exportIntelBtn').addEventListener('click', exportArchitectJSON); document.getElementById('printBtn').addEventListener('click', () => window.print());
document.getElementById('copyReportBtn').addEventListener('click', async () => { try { await navigator.clipboard.writeText(document.getElementById('reportContent').innerText); alert('Report text copied.'); } catch (e) { alert('Clipboard access is unavailable. Select and copy the report manually.'); } });
document.getElementById('includePrivate').addEventListener('change', (e) => { privateNotesOnExport = e.target.checked; });
document.getElementById('fwToggle').addEventListener('change', (e) => { document.body.classList.toggle('show-fw', e.target.checked); });
document.getElementById('dismissMigration').addEventListener('click', () => { document.getElementById('migrationSummary').hidden = true; });
document.getElementById('importFile').addEventListener('change', (e) => { const f = e.target.files[0]; if (!f) return; if (f.size > 5 * 1024 * 1024) { alert('File is larger than 5 MB.'); e.target.value = ''; return; } const r = new FileReader(); r.onload = () => { try { const res = validateImport(JSON.parse(r.result)); data = res.data; markDirty(); renderAllTables(); bindInputs(); showMigration(res.summary); showStep(1); alert(res.summary ? `Model 4.0 assessment imported and upgraded to 4.1 (${res.summary.length} field changes). Review the migration summary at the top of the page, then click Save my progress so far if you want to store it in this browser.` : 'Assessment imported. Click Save my progress so far if you want to store it in this browser.'); } catch (err) { alert('Import failed: ' + err.message); } finally { e.target.value = ''; } }; r.onerror = () => alert('The file could not be read.'); r.readAsText(f); });
renderStatic(); try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) { const peek = JSON.parse(raw); if (peek.meta && peek.meta.updated) document.getElementById('resumeText').textContent = 'Saved progress found from ' + new Date(peek.meta.updated).toLocaleString(); } } catch (e) { /* ignore unreadable saved data until the user resumes */ } showStep(0);
