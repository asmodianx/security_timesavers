'use strict';
/*
 * NPO Threat Actor Mapper v1.2.0
 * Standalone, offline. No network access, no storage, no third-party code.
 * Accepts wizard assessment exports (model 4.0 and 4.1) and CTI Architect JSON.
 * Untrusted inputs are size-limited, structurally validated against the producing schema,
 * and copied field-by-field into new objects. The 4.1 threatProfile block is treated as
 * untrusted derived data: it is validated, cross-checked against responses, and only
 * used where consistent. All rendering uses DOM APIs with text nodes only.
 */
const Core = (() => {
  const APP_VERSION = '1.2.0';
  const RESULT_SCHEMA = 'npo-threat-actor-mapper/results/1.2';
  const SUPPORTED_MODELS = ['4.0', '4.1'];
  const TP_SCHEMA = 'npo-riskassessment/threatProfile/4.1';
  const LIMITS = { assessmentBytes: 5 * 1024 * 1024, galaxyBytes: 80 * 1024 * 1024, maxFiles: 12, maxValues: 60000, maxRelated: 5000, maxMetaItems: 3000, maxStr: 20000, maxDepth: 12,
    wizardDepth: 10, wizardStr: 5000, wizardArray: 500, wizardProps: 10000 };
  const FORBIDDEN = new Set(['__proto__', 'prototype', 'constructor']);

  /* ---------- Lists mirrored from the wizard; indexes must match ---------- */
  const SECTORS = ['Humanitarian', 'Human rights', 'Advocacy', 'Journalism / media', 'Healthcare', 'Education', 'Faith-based', 'Community services', 'Democracy / elections', 'Legal services', 'Research', 'Arts / culture', 'Environmental', 'International development', 'Other'];
  const INCIDENTS = ['Fake email requesting money', 'Stolen account or password', 'Malware', 'Ransomware or extortion', 'Website compromise', 'Website outage or DDoS', 'Impersonation', 'Harassment', 'Doxxing or personal-data exposure', 'Lost or stolen device', 'Vendor security incident', 'Unauthorized access', 'None known', 'Other'];
  const ASSETS = ['Donor names, addresses, giving history', 'Donor payment details or bank info', 'Records about the people we serve', 'Health, immigration, or family details', 'Employee records, payroll, SSNs', 'Grant applications and funder correspondence', 'Board minutes and internal deliberations', 'Our bank accounts and payment ability', 'Our website and public reputation', 'Volunteer contact lists'];
  const UNCOMFORTABLE = ['Account everyone shares', 'Password written in a document or message', 'Someone who left whose access was never removed', 'Same password used at work and at home', 'System only one person can access', 'Something cannot be done if that person is unreachable'];
  const PERSONAL = ['Personal email has a second sign-in step', 'Personal email recovery options are current and controlled', 'Phone carrier account has a PIN or port-out lock', 'Work password is not reused on personal accounts', 'Old personal email addresses are not recovery contacts for important accounts'];
  const TRAVEL = ['Home Wi-Fi and router administrator passwords changed from defaults', 'Devices holding work email lock automatically', 'Organization banking is not performed on a shared or family computer'];
  const CONTEXT_FLAGS = { largePayments: 'Makes large or frequent payments', onlineDonations: 'Accepts online donations', more10: 'More than 10 people with access', mixedEmail: 'Work and personal email mixed', clientRecords: 'Holds client records' };
  const WIZARD_ACTORS = { opportunist: 'The opportunist', fraudster: 'The payment fraudster', former: 'The person who used to be here', aggrieved: 'The aggrieved party', accident: 'Nobody at all (accident)' };
  const CONTROL_ANSWERS = ['Yes', 'No', 'Not sure', 'Not applicable'];
  const YNU = ['Yes', 'No', 'Not sure'];
  /* 4.1 enumerations. Values seen in the 4.1 sample are listed; other safe tokens are accepted and reported. */
  const MFA_ENUM = ['none', 'sms', 'app', 'key', 'unknown'];
  const NOTICE_ENUM = ['contractual', 'informal', 'none', 'unknown'];
  const ATTENTION_ENUM = { general: 0, possible: 0.5, high: 1 };
  const KNOWN = {
    provider: ['consumer', 'microsoft365', 'google', 'hosting', 'other', 'unknown'],
    mfaType: MFA_ENUM,
    platform: ['static', 'wordpress', 'othercms', 'builder', 'other', 'unknown'],
    owner: ['staff', 'volunteer', 'provider', 'vendor', 'nobody', 'unknown'],
    remote: ['none', 'vpn', 'rdp', 'remotesupport', 'other']
  };
  const ISO = { US: 'United States', CA: 'Canada', MX: 'Mexico', GB: 'United Kingdom', IE: 'Ireland', FR: 'France', DE: 'Germany', NL: 'Netherlands', BE: 'Belgium', ES: 'Spain', IT: 'Italy', PT: 'Portugal', CH: 'Switzerland', AT: 'Austria', SE: 'Sweden', NO: 'Norway', DK: 'Denmark', FI: 'Finland', PL: 'Poland', UA: 'Ukraine', RU: 'Russia', TR: 'Turkey', IL: 'Israel', PS: 'Palestine', SA: 'Saudi Arabia', AE: 'United Arab Emirates', IR: 'Iran', IQ: 'Iraq', SY: 'Syria', EG: 'Egypt', NG: 'Nigeria', KE: 'Kenya', ZA: 'South Africa', ET: 'Ethiopia', IN: 'India', PK: 'Pakistan', BD: 'Bangladesh', CN: 'China', HK: 'Hong Kong', TW: 'Taiwan', JP: 'Japan', KR: 'South Korea', KP: 'North Korea', VN: 'Vietnam', TH: 'Thailand', PH: 'Philippines', ID: 'Indonesia', MY: 'Malaysia', SG: 'Singapore', AU: 'Australia', NZ: 'New Zealand', BR: 'Brazil', AR: 'Argentina', CO: 'Colombia', VE: 'Venezuela', CL: 'Chile', PE: 'Peru', GT: 'Guatemala', HN: 'Honduras', SV: 'El Salvador', CU: 'Cuba', HT: 'Haiti' };
  const PATHS = [
    { id: 'P1', n: 'Payment redirected after an email account is taken over', i: 5, l: 4, raise: 'largePayments' }, { id: 'P2', n: 'A password reused from another breach still works here', i: 4, l: 4 },
    { id: 'P3', n: 'A lookalike domain sends a convincing fake invoice', i: 5, l: 3, raise: 'largePayments' }, { id: 'P4', n: 'Donor records exported from an unprotected platform', i: 5, l: 3, raise: 'onlineDonations' },
    { id: 'P5', n: 'Ransomware with no recoverable backup', i: 5, l: 3 }, { id: 'P6', n: 'Website altered to skim card details or deface the page', i: 4, l: 3, raise: 'onlineDonations' },
    { id: 'P7', n: 'Someone who left still has access', i: 4, l: 3, raise: 'more10' }, { id: 'P8', n: 'A shared password in a document opens several systems', i: 4, l: 4 },
    { id: 'P9', n: 'Leadership personal email resets work accounts', i: 5, l: 3 }, { id: 'P10', n: 'Organization work occurs on an unmanaged personal device', i: 3, l: 4, raise: 'mixedEmail' },
    { id: 'P11', n: 'Public personal details make a fraud call believable', i: 3, l: 4 }, { id: 'P12', n: 'A shared folder is readable by anyone with the link', i: 4, l: 3, raise: 'clientRecords' },
    { id: 'P13', n: 'One compromised account controls everything', i: 5, l: 3, raise: 'mixedEmail' }, { id: 'P14', n: 'A lost or stolen device contains unencrypted files', i: 3, l: 3, raise: 'clientRecords' },
    { id: 'P15', n: 'A vendor is breached and notice arrives late', i: 4, l: 3 }, { id: 'P16', n: "A board member's account authorizes something", i: 4, l: 3, raise: 'largePayments' }];
  const CONTROLS = [
    { id: 'C1', q: 'Second sign-in step on every email account', r: { P1: .55, P2: .6, P5: .2, P6: .15, P9: .3, P13: .35 } },
    { id: 'C3', q: 'Password manager with unique passwords', r: { P1: .2, P2: .6, P4: .35, P8: .5, P9: .3, P13: .2 } },
    { id: 'C6', q: 'Backups exist and a restore has been tested', r: { P5: .65 } },
    { id: 'C5', q: 'Payment changes confirmed by phone', r: { P1: .7, P3: .7, P11: .3, P16: .55 } },
    { id: 'C18', q: 'First-hour contact card', r: { P1: .25, P4: .15, P5: .2 } },
    { id: 'C2', q: 'Second sign-in step on donation platform / donor database', r: { P2: .4, P4: .6, P15: .15 } },
    { id: 'C4', q: 'SPF, DKIM, and DMARC prevent domain spoofing', r: { P1: .15, P3: .45 } },
    { id: 'C7', q: 'Automatic updates and storage encryption on devices', r: { P5: .4, P10: .5, P14: .6 } },
    { id: 'C8', q: 'Same-day access removal', r: { P7: .7 } },
    { id: 'C9', q: 'No shared logins or passwords in documents', r: { P7: .3, P8: .65 } },
    { id: 'C15', q: 'Device screen lock', r: { P10: .35, P14: .4 } },
    { id: 'C10', q: 'Separate administrator accounts', r: { P4: .3, P6: .2, P7: .25, P12: .3, P13: .6 } },
    { id: 'C11', q: 'Website updates managed', r: { P6: .6 } },
    { id: 'C12', q: 'Link-shared files reviewed', r: { P8: .25, P10: .15, P12: .65 } },
    { id: 'C17', q: 'Annual fake-email and payment-fraud briefing', r: { P1: .25, P3: .3, P5: .2, P11: .35, P16: .3 } },
    { id: 'C19', q: 'Records deleted on a retention schedule', r: { P4: .2, P12: .25, P15: .3 } },
    { id: 'C13', q: 'Leadership personal accounts protected', r: { P9: .6, P16: .45 } },
    { id: 'C14', q: 'Leadership details removed from data brokers', r: { P11: .45 } },
    { id: 'C16', q: 'Vendor data-holder and contact list', r: { P15: .4 } },
    { id: 'C20', q: 'Named board-level owner', r: { P16: .2 } }];
  const CONTROL_IDS = new Set(CONTROLS.map((c) => c.id));

  /* ---------- Matching vocabularies ---------- */
  const NPO_TERMS = ['ngo', 'non-governmental', 'nongovernmental', 'non-profit', 'nonprofit', 'not-for-profit', 'charit', 'civil society', 'civil-society', 'international organization', 'international organisation', 'think tank', 'think-tank'];
  const SECTOR_TERMS = {
    'Humanitarian': ['humanitarian', 'aid organization', 'aid organisation', 'relief', 'refugee'],
    'Human rights': ['human rights', 'human-rights', 'activist', 'dissident', 'uyghur', 'tibetan', 'minorit'],
    'Advocacy': ['advocacy', 'activist', 'campaigner', 'lobby'],
    'Journalism / media': ['journalis', 'media', 'news', 'press', 'reporter', 'broadcast'],
    'Healthcare': ['health', 'hospital', 'medical', 'pharma', 'clinic'],
    'Education': ['education', 'universit', 'academi', 'school', 'student'],
    'Faith-based': ['religio', 'church', 'faith', 'mosque', 'temple'],
    'Community services': ['social service', 'local government', 'municipal', 'community organization', 'community organisation'],
    'Democracy / elections': ['election', 'political part', 'politic', 'democra', 'campaign staff', 'parliament'],
    'Legal services': ['legal', 'law firm', 'lawyer', 'attorney'],
    'Research': ['research', 'think tank', 'academi', 'scientist'],
    'Arts / culture': ['entertainment', 'cultural', 'museum'],
    'Environmental': ['environment', 'climate'],
    'International development': ['international organization', 'international organisation', 'united nations', 'intergovernmental'],
    'Other': []
  };
  const DESC_EXCLUDED = new Set(['media', 'news', 'press', 'health', 'legal', 'research', 'relief', 'school', 'student', 'politic', 'faith', 'temple', 'lobby', 'environment', 'climate', 'minorit', 'education', 'academi', 'municipal', 'universities']);
  const BEHAVIORS = {
    financial: { label: 'Financial fraud / cybercrime', terms: ['financial', 'cybercrim', 'cyber crime', 'criminal', 'fraud', 'business email compromise', 'bec', 'banking', 'theft of funds', 'payment card', 'carding'] },
    ransomware: { label: 'Ransomware / extortion', terms: ['ransom', 'extortion', 'double extortion', 'leak site', 'data leak site', 'encrypts'] },
    credential: { label: 'Credential theft / account takeover', terms: ['credential', 'phishing', 'spearphish', 'spear-phish', 'spear phish', 'password', 'account takeover', 'mfa'] },
    espionage: { label: 'Espionage / surveillance', terms: ['espionage', 'intelligence gathering', 'information theft', 'surveil', 'spyware'] },
    hacktivism: { label: 'Hacktivism / disruption', terms: ['hacktivis', 'defacement', 'deface', 'ddos', 'denial of service', 'denial-of-service', 'doxx', 'doxing', 'hack-and-leak', 'hack and leak'] },
    web: { label: 'Website compromise / skimming', terms: ['skimm', 'magecart', 'web shell', 'webshell', 'watering hole', 'watering-hole', 'compromised website', 'web server', 'cms'] },
    harassment: { label: 'Targeting of civil society / influence', terms: ['harass', 'intimidat', 'disinformation', 'influence operation', 'propaganda', 'activist', 'dissident', 'journalis'] },
    supplychain: { label: 'Supply chain / service providers', terms: ['supply chain', 'supply-chain', 'managed service provider', 'msp', 'third-party', 'third party', 'software vendor'] },
    destructive: { label: 'Destructive / sabotage', terms: ['wiper', 'destructive', 'sabotage', 'data destruction'] }
  };
  const INCIDENT_BEHAVIORS = {
    'Fake email requesting money': ['financial', 'credential'], 'Stolen account or password': ['credential'], 'Malware': ['financial', 'credential'],
    'Ransomware or extortion': ['ransomware', 'destructive'], 'Website compromise': ['web', 'hacktivism'], 'Website outage or DDoS': ['hacktivism'],
    'Impersonation': ['financial', 'credential'], 'Harassment': ['harassment', 'hacktivism'], 'Doxxing or personal-data exposure': ['hacktivism', 'harassment'],
    'Vendor security incident': ['supplychain'], 'Unauthorized access': ['credential']
  };
  const INCIDENT_FOCUS = { 'Fake email requesting money': ['PAYMENT', 'FILTER'], 'Stolen account or password': ['IDENTITY', 'LOGGING'], 'Malware': ['DEVICE', 'PATCH'], 'Ransomware or extortion': ['BACKUP', 'RESPONSE'], 'Website compromise': ['WEB'], 'Website outage or DDoS': ['AVAILABILITY'], 'Impersonation': ['PAYMENT', 'EXPOSURE'], 'Harassment': ['EXPOSURE'], 'Doxxing or personal-data exposure': ['EXPOSURE', 'DATA'], 'Lost or stolen device': ['DEVICE'], 'Vendor security incident': ['VENDOR'], 'Unauthorized access': ['ACCESS', 'LOGGING'] };
  const PATH_BEHAVIORS = { P1: ['financial', 'credential'], P2: ['credential'], P3: ['financial', 'credential'], P4: ['credential'], P5: ['ransomware', 'destructive'], P6: ['web', 'financial'], P9: ['credential'], P11: ['financial'], P13: ['credential'], P15: ['supplychain'], P16: ['financial', 'credential'] };
  const WIZARD_ACTOR_BEHAVIORS = { opportunist: ['ransomware', 'financial', 'credential'], fraudster: ['financial'], aggrieved: ['hacktivism', 'harassment'] };
  const ASSET_MAP = [
    { b: ['financial', 'credential'], f: ['DATA', 'IDENTITY'] }, { b: ['financial'], f: ['DATA', 'PAYMENT'] }, { b: ['harassment', 'espionage'], f: ['DATA', 'EXPOSURE'] },
    { b: ['harassment', 'espionage'], f: ['DATA', 'EXPOSURE'] }, { b: ['financial', 'ransomware'], f: ['DATA'] }, { b: ['espionage'], f: ['DATA'] },
    { b: ['hacktivism'], f: ['DATA'] }, { b: ['financial'], f: ['PAYMENT', 'IDENTITY'] }, { b: ['hacktivism', 'web'], f: ['WEB', 'AVAILABILITY'] }, { b: ['hacktivism'], f: ['DATA'] }];
  const TEXT_HINTS = [
    { re: /\btarget(ed|ing)?\b/, b: { espionage: 1, hacktivism: 1, harassment: .5 }, f: {}, label: 'mentions targeted attacks' },
    { re: /\bransom/, b: { ransomware: 1 }, f: { BACKUP: 1 }, label: 'mentions ransomware' },
    { re: /\b(fraud|invoice|wire|scam)/, b: { financial: 1 }, f: { PAYMENT: 1 }, label: 'mentions fraud or payments' },
    { re: /\b(phish|password|credential|account takeover|hacked account)/, b: { credential: 1 }, f: { IDENTITY: 1 }, label: 'mentions accounts or phishing' },
    { re: /\b(reputation|deface|embarrass)/, b: { hacktivism: 1, web: .5 }, f: { WEB: .5, EXPOSURE: .5 }, label: 'mentions reputation damage' },
    { re: /\b(harass|dox|stalk|threat(en)?s?\b)/, b: { harassment: 1, hacktivism: .5 }, f: { EXPOSURE: 1 }, label: 'mentions harassment or doxxing' },
    { re: /\b(outage|ddos|down(time)?\b|offline|no web ?site)/, b: { hacktivism: .5 }, f: { AVAILABILITY: 1, BACKUP: .5 }, label: 'mentions outages' },
    { re: /\b(data loss|lose data|lost data|backup|snapshot)/, b: {}, f: { BACKUP: 1 }, label: 'mentions data loss or backups' },
    { re: /\b(vendor|provider|hosting|registrar)/, b: { supplychain: .5 }, f: { VENDOR: .5 }, label: 'mentions vendors or providers' },
    { re: /\b(dispute|disgruntled|grudge|former|ex-)/, b: { harassment: .5 }, f: { ACCESS: 1 }, label: 'mentions disputes or former members' },
    { re: /\b(accident|mistake|misdirect|lost (laptop|phone|device))/, b: {}, f: { DATA: .5, DEVICE: .5 }, label: 'mentions accidents' }];
  const HIGH_ATTENTION_SECTORS = new Set(['Human rights', 'Advocacy', 'Journalism / media', 'Democracy / elections', 'Legal services', 'International development', 'Humanitarian']);
  const MERGE_RELATIONS = new Set(['similar', 'same-as', 'synonym', 'alias', 'is-similar']);
  const COUNTRY_ALIASES = {
    'united states': ['united states', 'united states of america', 'usa', 'u.s.', 'us', 'u.s.a.'],
    'united kingdom': ['united kingdom', 'uk', 'u.k.', 'great britain', 'britain', 'england'],
    'south korea': ['south korea', 'republic of korea', 'korea'], 'russia': ['russia', 'russian federation'], 'iran': ['iran', 'islamic republic of iran']
  };
  const GLOBAL_TERMS = ['global', 'worldwide', 'world-wide', 'multiple countries'];

  /* ---------- Defensive focus catalog ---------- */
  const FOCUS = {
    IDENTITY: { title: 'Identity protection and MFA', d3fend: ['Harden'], d3t: ['Multi-factor Authentication', 'Strong Password Policy', 'Credential Rotation'], cis: ['5.2 Use unique passwords', '6.3 Require MFA for externally-exposed applications', '6.4 Require MFA for remote network access', '6.5 Require MFA for administrative access'], csf: ['PR.AA'], controls: ['C1', 'C2', 'C3', 'C13'], tasks: ['Enforce MFA on email, donor, finance, website, and admin accounts with no exceptions; prefer app or security-key methods over SMS.', 'Roll out a password manager and delete password documents.', 'Disable legacy sign-in protocols and reset passwords known or suspected to be reused or exposed.'] },
    ACCESS: { title: 'Account lifecycle and least privilege', d3fend: ['Harden', 'Evict'], d3t: ['User Account Permissions', 'Credential Revoking', 'Account Locking'], cis: ['5.1 Account inventory', '5.3 Disable dormant accounts', '5.4 Restrict admin privileges to dedicated admin accounts', '6.1 Access granting process', '6.2 Access revoking process'], csf: ['PR.AA'], controls: ['C8', 'C9', 'C10'], tasks: ['Run a written offboarding checklist within 24 hours of departure.', 'Review all accounts quarterly and disable dormant ones.', 'Eliminate shared accounts; where one person holds all access, document a sealed break-glass procedure for a second trusted person.'] },
    FILTER: { title: 'Email authenticity, phishing, and web filtering', d3fend: ['Detect', 'Isolate'], d3t: ['Sender Reputation Analysis', 'URL Analysis', 'DNS Denylisting'], cis: ['9.1 Use supported browsers and email clients', '9.2 Use DNS filtering services', '14.2 Train to recognize social engineering', '9.5 Implement DMARC (IG2)'], csf: ['PR.AT', 'DE.CM'], controls: ['C4', 'C17'], tasks: ['Publish SPF and DKIM; move DMARC toward reject after monitoring.', 'Enable the mail provider’s phishing and impersonation protection.', 'Use a protective DNS service on office and remote devices.'] },
    PAYMENT: { title: 'Payment and impersonation verification', d3fend: [], d3t: [], process: 'Business-process control; outside D3FEND technical scope.', cis: ['14.2 Train to recognize social engineering', '14.6 Train to recognize and report incidents'], csf: ['GV.RM', 'PR.AT'], controls: ['C5', 'C17', 'C20'], tasks: ['Adopt a written call-back rule using a number already on file for any payment or bank-detail change.', 'Require two-person approval above a set threshold.', 'Brief finance staff, leadership, and board on current fraud scripts.'] },
    PATCH: { title: 'Asset inventory and software updates', d3fend: ['Model', 'Harden'], d3t: ['Asset Inventory', 'Software Update'], cis: ['1.1 Enterprise asset inventory', '2.1 Software inventory', '2.2 Ensure software is supported', '7.3 Automated OS patching', '7.4 Automated application patching'], csf: ['ID.AM', 'PR.PS'], controls: ['C7', 'C11'], tasks: ['Keep a simple list of devices, software, self-hosted servers, and cloud services.', 'Turn on automatic updates; retire unsupported software; name an owner for each internet-facing server and VPN.', 'Prioritize updates listed in the CISA Known Exploited Vulnerabilities catalog.'] },
    WEB: { title: 'Website and public-facing services', d3fend: ['Harden', 'Isolate'], d3t: ['Application Configuration Hardening', 'Multi-factor Authentication', 'Inbound Traffic Filtering'], cis: ['7.4 Automated application patching', '2.2 Ensure software is supported', '4.1 Secure configuration process', '6.3 Require MFA for externally-exposed applications'], csf: ['PR.PS', 'PR.IR'], controls: ['C11', 'C10'], tasks: ['Enable MFA on hosting, CMS, and registrar logins.', 'Remove unused plugins, themes, and admin accounts; keep a named update owner.', 'Use the hosting provider’s web application firewall where available.'] },
    BACKUP: { title: 'Backup and recovery', d3fend: ['Restore'], d3t: ['Restore File', 'Restore Database', 'Restore Configuration'], cis: ['11.1 Data recovery process', '11.2 Automated backups', '11.3 Protect recovery data', '11.4 Isolated instance of recovery data'], csf: ['RC.RP', 'PR.DS'], controls: ['C6'], tasks: ['Keep one backup copy offline or immutable.', 'Restore a real file each quarter and record the result.', 'Include cloud data (email, file storage, website, donor CRM) in backup scope.'] },
    DEVICE: { title: 'Endpoint protection and device security', d3fend: ['Harden', 'Detect'], d3t: ['Disk Encryption', 'Software Update', 'File Analysis'], cis: ['3.6 Encrypt data on end-user devices', '4.1 Secure configuration process', '4.3 Automatic session locking', '10.1 Deploy anti-malware', '10.2 Automatic anti-malware updates'], csf: ['PR.PS', 'DE.CM'], controls: ['C7', 'C15'], tasks: ['Enable device encryption and five-minute screen lock.', 'Keep built-in anti-malware enabled and updated.', 'Do organization banking and admin work only on a dedicated, non-shared device.'] },
    DATA: { title: 'Data exposure, sharing, and retention', d3fend: ['Model', 'Harden'], d3t: ['Asset Inventory', 'User Account Permissions', 'File Encryption'], cis: ['3.1 Data management process', '3.2 Data inventory', '3.3 Data access control lists', '3.5 Securely dispose of data'], csf: ['ID.AM', 'PR.DS'], controls: ['C12', 'C19', 'C2'], tasks: ['Review “anyone with the link” sharing and restrict defaults.', 'Document where crown-jewel data lives and who can reach it.', 'Delete records past their retention period.'] },
    VENDOR: { title: 'Vendor and service-provider risk', d3fend: ['Model'], d3t: ['Asset Inventory'], cis: ['15.1 Service provider inventory'], csf: ['GV.SC'], controls: ['C16'], tasks: ['List vendors holding data, their contact, and breach-notice terms.', 'Require MFA and least-privilege for vendor and MSP access; enable registrar lock and auto-renew.', 'Ask critical vendors how and when they notify customers of incidents.'] },
    RESPONSE: { title: 'Incident response readiness', d3fend: ['Evict', 'Restore'], d3t: ['Credential Revoking', 'Session Termination', 'Restore Access'], cis: ['17.1 Designate incident-handling personnel', '17.2 Maintain incident contact information', '17.3 Enterprise process for reporting incidents'], csf: ['RS.MA', 'RS.CO', 'GV.RR'], controls: ['C18', 'C20'], tasks: ['Print a first-hour card: bank, IT, insurer, board chair, reporting contacts.', 'Practice one tabletop scenario a year (payment fraud or ransomware).', 'Know how to revoke sessions and reset accounts in your email platform.'] },
    EXPOSURE: { title: 'Public-information and personal exposure reduction', d3fend: [], d3t: [], process: 'OSINT reduction; outside D3FEND technical scope.', cis: ['14.1 Security awareness program', '14.2 Train to recognize social engineering'], csf: ['PR.AT', 'GV.RM'], controls: ['C14', 'C13'], tasks: ['Review staff pages, Form 990, and social posts for details useful to impostors.', 'Remove leadership home details from data-broker sites and re-check in 60 days.', 'Secure leadership personal email and phone carrier accounts (port-out PIN).'] },
    LOGGING: { title: 'Log collection and alert review', d3fend: ['Detect'], d3t: ['User Behavior Analysis', 'Authentication Event Thresholding'], cis: ['8.1 Audit log management process', '8.2 Collect audit logs', '8.3 Ensure adequate audit log storage'], csf: ['DE.CM', 'DE.AE'], controls: [], tasks: ['Confirm sign-in and mailbox audit logs are on in your email platform.', 'Turn on alerts for impossible travel, new forwarding rules, and admin changes.', 'Agree who reviews alerts (staff or IT provider) and how quickly.'] },
    AVAILABILITY: { title: 'Availability and DDoS resilience', d3fend: ['Isolate'], d3t: ['Inbound Traffic Filtering'], cis: ['12.1 Ensure network infrastructure is up-to-date'], csf: ['PR.IR', 'RC.RP'], controls: ['C11'], tasks: ['Use hosting or a CDN service that includes DDoS protection.', 'Keep an offline way to reach members and clients if the website is down.', 'Note provider support contacts on the first-hour card.'] }
  };
  const BEHAVIOR_FOCUS = { financial: ['PAYMENT', 'FILTER', 'IDENTITY'], ransomware: ['BACKUP', 'PATCH', 'DEVICE', 'RESPONSE'], credential: ['IDENTITY', 'FILTER', 'LOGGING'], espionage: ['IDENTITY', 'FILTER', 'LOGGING', 'EXPOSURE'], hacktivism: ['WEB', 'AVAILABILITY', 'EXPOSURE'], web: ['WEB', 'PATCH'], harassment: ['EXPOSURE', 'IDENTITY'], supplychain: ['VENDOR', 'ACCESS'], destructive: ['BACKUP', 'RESPONSE'] };
  const PATH_FOCUS = { P1: ['PAYMENT', 'IDENTITY', 'FILTER'], P2: ['IDENTITY'], P3: ['FILTER', 'PAYMENT'], P4: ['IDENTITY', 'DATA'], P5: ['BACKUP', 'PATCH', 'DEVICE'], P6: ['WEB', 'PATCH'], P7: ['ACCESS'], P8: ['IDENTITY', 'ACCESS'], P9: ['IDENTITY', 'EXPOSURE'], P10: ['DEVICE'], P11: ['EXPOSURE', 'PAYMENT'], P12: ['DATA'], P13: ['ACCESS', 'IDENTITY'], P14: ['DEVICE'], P15: ['VENDOR'], P16: ['PAYMENT', 'IDENTITY'] };
  const TECHNIQUE_FOCUS = {
    T1566: ['FILTER'], T1598: ['FILTER', 'EXPOSURE'], T1078: ['IDENTITY', 'ACCESS', 'LOGGING'], T1110: ['IDENTITY', 'LOGGING'], T1111: ['IDENTITY'], T1133: ['IDENTITY', 'PATCH'], T1190: ['PATCH', 'WEB'],
    T1189: ['PATCH', 'FILTER'], T1195: ['VENDOR', 'PATCH'], T1199: ['VENDOR', 'ACCESS'], T1204: ['DEVICE', 'FILTER'], T1059: ['DEVICE'], T1203: ['PATCH'], T1068: ['PATCH'], T1098: ['ACCESS', 'LOGGING'],
    T1136: ['ACCESS', 'LOGGING'], T1114: ['IDENTITY', 'LOGGING'], T1530: ['DATA', 'IDENTITY'], T1213: ['DATA'], T1567: ['DATA', 'LOGGING'], T1048: ['DATA', 'LOGGING'], T1041: ['DATA', 'LOGGING'],
    T1486: ['BACKUP', 'RESPONSE'], T1490: ['BACKUP', 'RESPONSE'], T1485: ['BACKUP', 'RESPONSE'], T1561: ['BACKUP', 'RESPONSE'], T1491: ['WEB', 'BACKUP'], T1498: ['AVAILABILITY'], T1499: ['AVAILABILITY'],
    T1583: ['FILTER', 'EXPOSURE'], T1584: ['FILTER'], T1585: ['EXPOSURE', 'FILTER'], T1586: ['FILTER', 'IDENTITY'], T1589: ['EXPOSURE'], T1591: ['EXPOSURE'], T1593: ['EXPOSURE'], T1594: ['EXPOSURE'],
    T1656: ['PAYMENT'], T1534: ['FILTER', 'PAYMENT'], T1555: ['IDENTITY', 'DEVICE'], T1003: ['IDENTITY', 'DEVICE'], T1552: ['IDENTITY', 'ACCESS'], T1021: ['ACCESS'], T1219: ['DEVICE', 'LOGGING'],
    T1105: ['FILTER'], T1071: ['FILTER', 'LOGGING'], T1090: ['LOGGING'], T1572: ['LOGGING'], T1547: ['DEVICE', 'LOGGING'], T1053: ['DEVICE', 'LOGGING'], T1027: ['DEVICE'], T1562: ['LOGGING']
  };
  const TACTIC_FOCUS = { reconnaissance: ['EXPOSURE'], 'resource-development': ['FILTER'], 'initial-access': ['FILTER', 'PATCH'], execution: ['DEVICE'], persistence: ['LOGGING', 'ACCESS'], 'privilege-escalation': ['ACCESS', 'PATCH'], 'defense-evasion': ['DEVICE', 'LOGGING'], 'credential-access': ['IDENTITY'], discovery: ['LOGGING'], 'lateral-movement': ['ACCESS'], collection: ['DATA'], 'command-and-control': ['FILTER'], exfiltration: ['DATA'], impact: ['BACKUP', 'RESPONSE'] };
  const EXPOSURE_STATUS = { gap: 1, exposed: 0.75, unknown: 0.5 };

  const DATASETS = [
    { file: 'threat-actor.json', need: 'Required', use: 'Threat actor names, synonyms, targeted sectors and countries, incident types, suspected sponsors.' },
    { file: 'mitre-intrusion-set.json', need: 'Recommended', use: 'Links actors to ATT&CK techniques (load with the next file). Required for matching against techniques exposed in a 4.1 assessment.' },
    { file: 'mitre-attack-pattern.json', need: 'Recommended', use: 'ATT&CK technique IDs, names, and tactics for technique-driven defense mapping.' },
    { file: 'microsoft-activity-group.json', need: 'Optional', use: 'Additional actor names and descriptions (merged where MISP links them).' }
  ];
  const REPO = 'https://github.com/MISP/misp-galaxy';

  /* ---------- Generic helpers ---------- */
  const own = (o, k) => o !== null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
  const isObj = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
  function str(v, max = LIMITS.maxStr) { if (typeof v === 'string') return v.slice(0, max); if (typeof v === 'number' && Number.isFinite(v)) return String(v); if (typeof v === 'boolean') return String(v); return ''; }
  function strList(v, maxItems = LIMITS.maxMetaItems, maxLen = 2000) { const arr = Array.isArray(v) ? v : [v]; const out = []; for (const x of arr) { if (out.length >= maxItems) break; const s = str(x, maxLen).trim(); if (s) out.push(s); } return out; }
  const norm = (s) => str(s).toLowerCase().replace(/\s+/g, ' ').trim();
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const reCache = new Map();
  function termRe(term) { let r = reCache.get(term); if (!r) { const t = term.toLowerCase(); r = new RegExp('(?:^|[^a-z0-9])' + escRe(t) + (t.length <= 4 ? '(?![a-z0-9])' : '')); reCache.set(term, r); } return r; }
  const hasTerm = (text, term) => !!text && termRe(term).test(text);
  const round1 = (n) => Math.round(n * 10) / 10;
  const clampInt = (v, lo, hi, dflt) => { const n = Number.parseInt(v, 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const TECH_RE = /\bT\d{4}(?:\.\d{3})?\b/;
  const TECH_EXACT = /^T\d{4}(?:\.\d{3})?$/;
  const TOKEN_RE = /^[A-Za-z0-9_.-]{1,40}$/;
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const EMPTYISH = /^\s*(no|none|nope|n\/?a|na|nothing|nobody|no one|-+|\.+|0)?\s*\.?\s*$/i;
  const techBase = (id) => id.split('.')[0];

  function checkDepth(v, depth = 0) {
    if (depth > LIMITS.maxDepth) throw new Error('Data is nested too deeply.');
    if (v && typeof v === 'object') { for (const k of Object.keys(v)) { if (FORBIDDEN.has(k)) throw new Error('Unsafe property name in file.'); checkDepth(v[k], depth + 1); } }
  }
  function inspectWizardTree(v, d = 0, s = { n: 0 }) {
    if (d > LIMITS.wizardDepth) throw new Error('Assessment nesting is too deep.');
    if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) {
      if (typeof v === 'string' && v.length > LIMITS.wizardStr) throw new Error('An assessment value is longer than 5,000 characters.');
      if (typeof v === 'number' && !Number.isFinite(v)) throw new Error('Assessment contains an invalid number.');
      return;
    }
    if (typeof v !== 'object') throw new Error('Assessment contains an unsupported value type.');
    if (Array.isArray(v) && v.length > LIMITS.wizardArray) throw new Error('An assessment list has more than 500 items.');
    for (const k of Object.keys(v)) { if (++s.n > LIMITS.wizardProps) throw new Error('Assessment has too many properties.'); if (FORBIDDEN.has(k)) throw new Error('Unsafe property name in assessment.'); inspectWizardTree(v[k], d + 1, s); }
  }
  function safeHttpUrl(u) { try { const x = new URL(str(u, 2000)); return (x.protocol === 'https:' || x.protocol === 'http:') && !x.username && !x.password ? x.href : null; } catch { return null; } }
  function attackUrl(id) { const m = /^T(\d{4})(?:\.(\d{3}))?$/.exec(id); return m ? `https://attack.mitre.org/techniques/T${m[1]}/${m[2] ? m[2] + '/' : ''}` : null; }
  function datasetLinks(file) { return { page: `${REPO}/blob/main/clusters/${file}`, raw: `https://raw.githubusercontent.com/MISP/misp-galaxy/main/clusters/${file}` }; }

  /* ---------- Assessment parsing ---------- */
  function getPath(root, path) { return path.split('.').reduce((o, k) => (own(o, k) ? o[k] : undefined), root); }
  function computePaths(resp) {
    return PATHS.map((p) => {
      let impact = p.i, like = p.l;
      if (p.raise && getPath(resp, 'context.' + p.raise) === true) { impact = Math.min(5, impact + 1); like = Math.min(5, like + 1); }
      const inherent = impact * like; let rem = 1;
      CONTROLS.forEach((c) => { if (getPath(resp, 'controls.' + c.id) === 'Yes' && c.r[p.id]) rem *= 1 - c.r[p.id]; });
      const residual = Math.max(inherent * 0.08, inherent * rem), ratio = residual / inherent;
      return { id: p.id, name: p.n, inherent, residual: round1(residual), ratio, status: ratio <= 0.25 ? 'Closed' : ratio < 0.75 ? 'Reduced' : 'Open' };
    });
  }
  function emptyProfile() {
    return { source: 'none', modelVersion: '', orgName: '', sectors: [], sectorMispTerms: {}, countries: [], countryMispNames: {}, targetedAttention: '', dangerPop: '', threatsReceived: '', opposedTopics: [],
      incidents: [], wizardActors: {}, wizardActorWhy: {}, paths: [], controls: {}, context: [], crownJewels: [], heldAssets: [], narrative: {}, systems: [],
      accounts: { total: 0, admins: 0, inactiveAdmins: 0, concentrated: [] }, vendors: [], surface: {}, internetFacing: null,
      exposedTechniques: [], tpBehavior: null, tpAttention: null, tpAttentionSources: [], threatProfileUsed: false,
      signals: [], review: [], warnings: [], ignored: [] };
  }
  function checkedList(resp, path, list, p) {
    const o = getPath(resp, path); if (o === undefined) return [];
    if (!isObj(o)) { p.warnings.push(`${path}: expected an object of checkboxes; ignored.`); return []; }
    const out = [];
    for (const k of Object.keys(o)) {
      const i = Number(k);
      if (!/^\d+$/.test(k) || i >= list.length) { p.warnings.push(`${path}.${k}: index outside the wizard's list (${list.length} items); ignored.`); continue; }
      if (o[k] === true) out.push(list[i]); else if (o[k] !== false) p.warnings.push(`${path}.${k}: expected true/false; ignored.`);
    }
    return list.filter((x) => out.includes(x));
  }
  function enumVal(resp, path, allowed, p) {
    const v = getPath(resp, path); if (v === undefined || v === '' || v === null) return '';
    if (allowed.includes(v)) return v;
    p.warnings.push(`${path}: unexpected value "${str(v, 40)}"; treated as not answered.`); return '';
  }
  /* Safe token for 4.1 picklists. Known values pass silently; other safe tokens pass with a note. */
  function tokenVal(resp, path, known, p) {
    const v = getPath(resp, path); if (v === undefined || v === '' || v === null) return '';
    if (typeof v !== 'string' || !TOKEN_RE.test(v)) { p.warnings.push(`${path}: value is not a valid picklist code; ignored.`); return ''; }
    if (known && !known.includes(v)) p.warnings.push(`${path}: unrecognized code "${v}"; used as-is.`);
    return v;
  }
  function tokenKeys(resp, path, known, p) {
    const o = getPath(resp, path); if (o === undefined) return [];
    if (!isObj(o)) { p.warnings.push(`${path}: expected an object of checkboxes; ignored.`); return []; }
    const out = [];
    for (const k of Object.keys(o)) {
      if (!TOKEN_RE.test(k)) { p.warnings.push(`${path}: invalid key ignored.`); continue; }
      if (o[k] !== true && o[k] !== false) { p.warnings.push(`${path}.${k}: expected true/false; ignored.`); continue; }
      if (known && !known.includes(k)) p.warnings.push(`${path}.${k}: unrecognized option; used as-is.`);
      if (o[k] === true) out.push(k);
    }
    return out;
  }
  function txt(resp, path, max = 2000) { const v = getPath(resp, path); return typeof v === 'string' ? v.trim().slice(0, max) : ''; }
  /* MFA state from 4.1 enum or 4.0 free text. */
  function mfaState(v) {
    if (MFA_ENUM.includes(v)) return v === 'none' ? 'off' : v === 'unknown' ? 'unknown' : v === 'sms' ? 'weak' : 'on';
    const s = norm(v); if (!s) return 'unknown';
    if (/(^|[^a-z0-9])(1fa|single|password only|no|none|off|disabled|false|local)([^a-z0-9]|$)/.test(s)) return 'off';
    if (/(^|[^a-z0-9])(sms|text)([^a-z0-9]|$)/.test(s)) return 'weak';
    if (/(^|[^a-z0-9])(2fa|mfa|2sv|yes|on|enabled|true|totp|otp|duo|yubikey|fido|passkey|security key|authenticator|okta|app|key)([^a-z0-9]|$)/.test(s)) return 'on';
    if (/not sure|unsure|unknown|\?/.test(s)) return 'unknown';
    return 'unrecognized';
  }
  /* Tri-state boolean: 4.1 uses true/false/null; 4.0 used free text. */
  function tri(v) {
    if (v === true || v === false) return v;
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'string') { if (/^(y|yes|true|x)$/i.test(v.trim())) return true; if (/^(n|no|false|inactive|left)$/i.test(v.trim())) return false; }
    return null;
  }
  function countryFromCode(code) { return ISO[code] || ''; }
  function addSignal(p, source, text, behaviors, focus) { p.signals.push({ source, text, behaviors: behaviors || {}, focus: focus || {} }); }

  /* Validates the 4.1 threatProfile and cross-checks it with responses. Returns a sanitized copy or null. */
  function parseThreatProfile(tp, p, meta) {
    if (tp === undefined) { p.warnings.push('Model 4.1 export has no threatProfile block; using responses only.'); return; }
    if (!isObj(tp)) { p.warnings.push('threatProfile is not an object; ignored.'); return; }
    if (tp.schema !== TP_SCHEMA) { p.warnings.push(`threatProfile schema "${str(tp.schema, 60) || 'missing'}" is not ${TP_SCHEMA}; ignored.`); return; }
    const gen = Date.parse(str(tp.generated, 40)), upd = Date.parse(str(meta.updated, 40));
    if (Number.isFinite(gen) && Number.isFinite(upd) && gen + 1000 < upd) p.warnings.push('threatProfile was generated before the last edit to the assessment and may be stale. Re-export from the wizard.');
    let mismatches = 0;
    // Countries: add MISP spellings for countries present in responses.
    if (Array.isArray(tp.countries)) tp.countries.slice(0, 30).forEach((c, i) => {
      if (!isObj(c) || !/^[A-Z]{2}$/.test(str(c.code, 3))) { p.warnings.push(`threatProfile.countries[${i}] is invalid; ignored.`); return; }
      const name = str(c.name, 80).trim() || countryFromCode(c.code);
      if (!p.countries.some((x) => norm(x) === norm(name))) { mismatches++; p.warnings.push(`threatProfile country ${c.code} (${name}) is not in the responses; ignored.`); return; }
      p.countryMispNames[norm(name)] = strList(c.mispNames, 10, 80);
    });
    // Sectors: MISP target terms, only for sectors present in responses with matching labels.
    if (Array.isArray(tp.sectors)) tp.sectors.slice(0, SECTORS.length).forEach((s, i) => {
      if (!isObj(s) || !Number.isInteger(s.index) || s.index < 0 || s.index >= SECTORS.length) { p.warnings.push(`threatProfile.sectors[${i}] is invalid; ignored.`); return; }
      const label = SECTORS[s.index];
      if (str(s.label, 80) !== label) { mismatches++; p.warnings.push(`threatProfile sector index ${s.index} is labeled "${str(s.label, 60)}" but the wizard list says "${label}"; ignored.`); return; }
      if (!p.sectors.includes(label)) { mismatches++; p.warnings.push(`threatProfile sector "${label}" is not selected in the responses; ignored.`); return; }
      p.sectorMispTerms[label] = [...new Set(strList(s.mispTerms, 20, 80).map((t) => t.toLowerCase()))];
    });
    // Attention level.
    if (own(tp, 'attentionLevel')) {
      if (own(ATTENTION_ENUM, tp.attentionLevel)) { p.tpAttention = tp.attentionLevel; p.tpAttentionSources = strList(tp.attentionSources, 10, 80); }
      else p.warnings.push(`threatProfile.attentionLevel "${str(tp.attentionLevel, 20)}" is not general/possible/high; ignored.`);
    }
    // Exposed techniques.
    const exp = new Map();
    if (Array.isArray(tp.exposedTechniques)) tp.exposedTechniques.slice(0, 300).forEach((t, i) => {
      if (!isObj(t) || !TECH_EXACT.test(str(t.id, 12))) { p.warnings.push(`threatProfile.exposedTechniques[${i}] has an invalid ATT&CK ID; ignored.`); return; }
      const srcs = (Array.isArray(t.sources) ? t.sources : []).slice(0, 30).filter(isObj).map((s) => ({ source: str(s.source, 80), status: own(EXPOSURE_STATUS, s.status) ? s.status : '', detail: str(s.detail, 80) })).filter((s) => s.source && s.status);
      if (!srcs.length) { p.warnings.push(`threatProfile technique ${t.id} has no valid sources; ignored.`); return; }
      const best = srcs.reduce((a, s) => (EXPOSURE_STATUS[s.status] > EXPOSURE_STATUS[a] ? s.status : a), 'unknown');
      exp.set(t.id, { id: t.id, status: best, sources: srcs });
    });
    p.exposedTechniques = [...exp.values()];
    // Behavior weights.
    if (isObj(tp.behaviorWeights)) {
      const bw = {};
      for (const k of Object.keys(tp.behaviorWeights)) {
        const v = tp.behaviorWeights[k];
        if (!own(BEHAVIORS, k)) { p.warnings.push(`threatProfile.behaviorWeights.${k}: unknown behavior group; ignored.`); continue; }
        const w = isObj(v) ? v.weight : v;
        if (typeof w !== 'number' || !Number.isFinite(w) || w < 0 || w > 100) { p.warnings.push(`threatProfile.behaviorWeights.${k}: weight out of range; ignored.`); continue; }
        bw[k] = { weight: w, sources: isObj(v) ? strList(v.sources, 30, 80) : [] };
      }
      p.tpBehavior = bw;
    }
    // Cross-check control gaps and crown jewels.
    if (Array.isArray(tp.controlGaps)) tp.controlGaps.slice(0, 40).forEach((g) => {
      if (!isObj(g) || !CONTROL_IDS.has(g.control)) return;
      if (p.controls[g.control] !== g.answer) { mismatches++; p.warnings.push(`threatProfile lists ${g.control} as "${str(g.answer, 20)}" but the response is "${p.controls[g.control] || 'not answered'}".`); }
    });
    if (Array.isArray(tp.crownJewels)) tp.crownJewels.slice(0, ASSETS.length).forEach((c) => {
      if (!isObj(c) || !Number.isInteger(c.index) || !ASSETS[c.index]) return;
      if (!p.crownJewels.includes(ASSETS[c.index])) { mismatches++; p.warnings.push(`threatProfile crown jewel "${ASSETS[c.index]}" is not marked in the responses.`); }
    });
    if (mismatches) p.warnings.push(`${mismatches} threatProfile value(s) disagree with the responses. Responses were used; re-export from the wizard to refresh the profile.`);
    p.threatProfileUsed = true;
  }

  function parseFullAssessment(obj) {
    inspectWizardTree(obj);
    const ver = str(obj.meta.modelVersion, 20);
    if (!SUPPORTED_MODELS.includes(ver)) throw new Error(`Unsupported assessment model version "${ver || 'none'}". Supported: ${SUPPORTED_MODELS.join(', ')}.`);
    if (!isObj(obj.responses)) throw new Error('Assessment is missing "responses".');
    const v41 = ver === '4.1';
    const r = obj.responses, p = emptyProfile(); p.source = 'full'; p.modelVersion = ver;
    const review = (field, value, use) => p.review.push({ field, value: value === '' || value === undefined || value === null || (Array.isArray(value) && !value.length) ? '—' : Array.isArray(value) ? value.join('; ') : String(value), use });
    for (const sec of ['intake', 'profile', 'threat', 'surface', 'context', 'controls', 'intelligence', 'plan', 'engagement']) {
      if (own(r, sec) && !isObj(r[sec])) { p.warnings.push(`responses.${sec} is not an object; ignored.`); delete r[sec]; }
    }
    if (!isObj(r.profile)) p.warnings.push('No organization profile was found; sector and geography matching will be weak.');
    if (!isObj(r.controls)) p.warnings.push('No control answers were found; all 16 risk paths will appear open.');
    review('Model version', ver + (obj.meta.migratedFrom ? ` (migrated from ${str(obj.meta.migratedFrom, 10)})` : ''), 'Selects the field formats to validate');

    // Organization profile
    p.orgName = txt(r, 'intake.orgName', 200);
    p.sectors = checkedList(r, 'profile.sectors', SECTORS, p);
    const primaryRaw = txt(r, 'profile.primaryCountry', 200);
    let primary = primaryRaw;
    if (/^[A-Z]{2}$/.test(primaryRaw)) { primary = countryFromCode(primaryRaw); if (!primary) { p.warnings.push(`profile.primaryCountry code "${primaryRaw}" is not in the built-in list; using threatProfile name if available.`); const c = isObj(obj.threatProfile) && Array.isArray(obj.threatProfile.countries) ? obj.threatProfile.countries.find((x) => isObj(x) && x.code === primaryRaw) : null; primary = c ? str(c.name, 80) : primaryRaw; } }
    else if (v41 && primaryRaw) p.warnings.push('profile.primaryCountry is not an ISO 3166-1 alpha-2 code; used as text.');
    const extraRaw = getPath(r, 'profile.additionalRegions');
    const extra = Array.isArray(extraRaw) ? extraRaw.slice(0, 30).map((x) => { const s = str(x, 80).trim(); return /^[A-Z]{2}$/.test(s) ? (countryFromCode(s) || s) : s; }) : str(extraRaw, 1200).split(/[,;\n]/);
    p.countries = [primary, ...extra].map((x) => x.trim()).filter(Boolean).slice(0, 30);
    p.targetedAttention = enumVal(r, 'profile.targetedAttention', YNU, p);
    p.dangerPop = enumVal(r, 'intake.dangerPop', YNU, p);
    p.threatsReceived = enumVal(r, 'profile.threatsReceived', YNU, p);
    p.opposedTopics = tokenKeys(r, 'profile.opposedTopics', null, p);
    review('Sectors', p.sectors, 'Sector matching against MISP target fields');
    review('Countries / regions', p.countries, 'Geography matching against MISP victim fields');
    review('Targeted attention', p.targetedAttention, 'Actor-type weighting (Yes = high, Not sure = partial)');
    review('Physical-danger population', p.dangerPop, 'Actor-type weighting and referral notice');
    if (v41) { review('Threats received (past 2 years)', p.threatsReceived, 'Yes raises attention to high'); review('Opposed topics', p.opposedTopics, 'Any selection raises attention to at least possible'); }
    if (!p.sectors.length) p.warnings.push('No sector selected; only nonprofit/NGO terms will be used for sector matching.');
    if (!p.countries.length) p.warnings.push('No country recorded; geography will not contribute to scores.');
    if (p.threatsReceived === 'Yes') addSignal(p, 'Targeting indicators', 'Threats, harassment, or politically motivated contact received in the past 2 years', { harassment: 1.5, hacktivism: 1, espionage: .5 }, { EXPOSURE: 2, IDENTITY: 1 });

    // Threat worksheet
    p.incidents = checkedList(r, 'threat.incidents', INCIDENTS, p).filter((s) => s !== 'None known' && s !== 'Other');
    review('Prior incidents', p.incidents, 'Behavior weighting and focus areas');
    const actorsObj = getPath(r, 'threat.actors');
    if (actorsObj !== undefined && !isObj(actorsObj)) p.warnings.push('threat.actors is not an object; ignored.');
    if (isObj(actorsObj)) for (const k of Object.keys(actorsObj)) if (!own(WIZARD_ACTORS, k)) p.warnings.push(`threat.actors.${k}: unknown worksheet actor; ignored.`);
    for (const k of Object.keys(WIZARD_ACTORS)) {
      const raw = getPath(r, `threat.actors.${k}.score`);
      if (raw === undefined || raw === '') continue;
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 1 || n > 5) { p.warnings.push(`threat.actors.${k}.score: "${str(raw, 10)}" is not 1–5; ignored.`); continue; }
      p.wizardActors[k] = n; p.wizardActorWhy[k] = txt(r, `threat.actors.${k}.why`, 600);
    }
    review('Worksheet actor ratings', Object.entries(p.wizardActors).map(([k, v]) => `${WIZARD_ACTORS[k]} ${v}/5`), 'Behavior weighting (rating 1 adds nothing; 5 adds most)');
    const assetsObj = getPath(r, 'threat.assets');
    if (isObj(assetsObj)) for (const k of Object.keys(assetsObj)) {
      const i = Number(k);
      if (!/^\d+$/.test(k) || i >= ASSETS.length || !isObj(assetsObj[k])) { p.warnings.push(`threat.assets.${k}: not a recognized asset row; ignored.`); continue; }
      if (assetsObj[k].crown === true) p.crownJewels.push(ASSETS[i]);
      if (assetsObj[k].held === true || assetsObj[k].crown === true) p.heldAssets.push(ASSETS[i]);
    }
    review('Crown jewels', p.crownJewels, 'Behavior weighting (who would target this) and focus areas');
    for (const [k, label] of [['mostLikely', 'Most likely'], ['mostDamaging', 'Most damaging'], ['leastPrepared', 'Least prepared for'], ['scenarioMoney', 'Money scenario'], ['scenarioData', 'Data scenario'], ['scenarioOutage', 'Outage scenario']]) {
      p.narrative[k] = txt(r, `threat.${k}`, 1200); review(label, p.narrative[k], 'Keyword hints (low weight, shown as evidence)');
    }
    const lpt = tokenVal(r, 'threat.leastPreparedType', Object.keys(BEHAVIORS).concat(['accident', 'insider', 'outage', 'unknown']), p);
    if (lpt) { p.narrative.leastPreparedType = lpt; review('Least prepared for (category)', lpt, 'Behavior weighting'); if (own(BEHAVIORS, lpt)) addSignal(p, 'Least prepared for', `Category: ${BEHAVIORS[lpt].label}`, { [lpt]: 1.5 }, Object.fromEntries(BEHAVIOR_FOCUS[lpt].map((f) => [f, 1]))); }

    // Controls and context
    const ctl = getPath(r, 'controls');
    if (isObj(ctl)) for (const k of Object.keys(ctl)) {
      if (!CONTROL_IDS.has(k)) { p.warnings.push(`controls.${k}: unknown control ID; ignored.`); continue; }
      if (CONTROL_ANSWERS.includes(ctl[k])) p.controls[k] = ctl[k]; else p.warnings.push(`controls.${k}: unexpected answer "${str(ctl[k], 30)}"; treated as not answered.`);
    }
    const unanswered = CONTROLS.filter((c) => !p.controls[c.id]).map((c) => c.id);
    if (isObj(ctl) && unanswered.length) p.warnings.push(`Controls not answered (treated as not in place): ${unanswered.join(', ')}.`);
    review('Control answers', CONTROL_ANSWERS.map((a) => `${a}: ${Object.values(p.controls).filter((v) => v === a).length}`), 'Risk-path recomputation; gaps shown against each focus area');
    const ctx = getPath(r, 'context');
    if (isObj(ctx)) for (const k of Object.keys(ctx)) { if (!own(CONTEXT_FLAGS, k)) p.warnings.push(`context.${k}: unknown flag; ignored.`); else if (ctx[k] === true) p.context.push(CONTEXT_FLAGS[k]); }
    review('Context flags', p.context, 'Raise impact/likelihood of linked risk paths');
    p.paths = computePaths({ controls: p.controls, context: isObj(ctx) ? ctx : {} });
    const open = p.paths.filter((x) => x.status === 'Open').map((x) => x.id), reduced = p.paths.filter((x) => x.status === 'Reduced').map((x) => x.id);
    review('Risk paths (recomputed)', [`Open: ${open.join(', ') || 'none'}`, `Reduced: ${reduced.join(', ') || 'none'}`], 'Behavior weighting and focus areas');

    // Attack surface: uncomfortable questions (4.0 free text or 4.1 {answer,count})
    const UNC_FOCUS = [{ ACCESS: 2 }, { IDENTITY: 2, ACCESS: 1 }, { ACCESS: 2.5 }, { IDENTITY: 2 }, { ACCESS: 1.5, RESPONSE: 1.5 }, { RESPONSE: 1.5 }];
    const UNC_BEH = [{ credential: .5 }, { credential: .5 }, { harassment: .5 }, { credential: 1 }, {}, {}];
    const unc = getPath(r, 'surface.uncomfortable'), uncHits = [], uncUnsure = [];
    if (unc !== undefined && !isObj(unc)) p.warnings.push('surface.uncomfortable is not an object; ignored.');
    if (isObj(unc)) UNCOMFORTABLE.forEach((q, i) => {
      const v = unc[String(i)]; if (v === undefined) return;
      if (isObj(v)) {
        const ans = YNU.includes(v.answer) ? v.answer : '';
        if (v.answer !== undefined && v.answer !== '' && !ans) p.warnings.push(`surface.uncomfortable.${i}.answer: unexpected value; ignored.`);
        let count = null;
        if (v.count !== null && v.count !== undefined && v.count !== '') { if (Number.isInteger(v.count) && v.count >= 0 && v.count <= 10000) count = v.count; else p.warnings.push(`surface.uncomfortable.${i}.count: not a whole number 0–10000; ignored.`); }
        if (ans === 'Yes') uncHits.push([i, count !== null ? `Yes (count ${count})` : 'Yes', count]);
        else if (ans === 'Not sure') uncUnsure.push(i);
      } else if (typeof v === 'string') { const a = v.trim().slice(0, 300); if (a && !EMPTYISH.test(a)) uncHits.push([i, `“${a}”`, null]); }
      else p.warnings.push(`surface.uncomfortable.${i}: unsupported format; ignored.`);
    });
    uncHits.forEach(([i, a, count]) => { const m = count && count > 1 ? Math.min(1.5, 1 + (count - 1) * 0.1) : 1; addSignal(p, 'Uncomfortable questions', `${UNCOMFORTABLE[i]}: ${a}`, UNC_BEH[i], Object.fromEntries(Object.entries(UNC_FOCUS[i]).map(([k, w]) => [k, round1(w * m)]))); });
    uncUnsure.forEach((i) => addSignal(p, 'Uncomfortable questions', `${UNCOMFORTABLE[i]}: Not sure`, {}, Object.fromEntries(Object.entries(UNC_FOCUS[i]).map(([k, w]) => [k, round1(w * .4)]))));
    review('Uncomfortable questions with a finding', uncHits.map(([i, a]) => `${UNCOMFORTABLE[i]}: ${a}`).concat(uncUnsure.map((i) => `${UNCOMFORTABLE[i]}: Not sure`)), 'Focus areas (access, identity, response)');
    const personalOk = checkedList(r, 'surface.personal', PERSONAL, p), personalMissing = PERSONAL.filter((x) => !personalOk.includes(x));
    if (getPath(r, 'surface.personal') !== undefined) personalMissing.forEach((x) => addSignal(p, 'Leadership personal accounts', `Not confirmed: ${x}`, { credential: .5 }, /carrier/.test(x) ? { EXPOSURE: 1, IDENTITY: .5 } : { IDENTITY: 1 }));
    review('Leadership personal-account checks not confirmed', getPath(r, 'surface.personal') === undefined ? 'Section not completed' : personalMissing, 'Focus areas (identity, exposure)');
    const travelOk = checkedList(r, 'surface.travel', TRAVEL, p), travelMissing = TRAVEL.filter((x) => !travelOk.includes(x));
    if (getPath(r, 'surface.travel') !== undefined) travelMissing.forEach((x) => addSignal(p, 'Home and travel', `Not confirmed: ${x}`, {}, /banking/.test(x) ? { DEVICE: 1, PAYMENT: 1 } : { DEVICE: 1 }));
    review('Home/travel checks not confirmed', getPath(r, 'surface.travel') === undefined ? 'Section not completed' : travelMissing, 'Focus area (device)');
    p.surface = { domains: txt(r, 'surface.domains', 300), emailHome: txt(r, 'surface.emailHome', 300), spoofing: txt(r, 'surface.spoofing', 300), expiry: txt(r, 'surface.expiry', 300) };
    if (p.surface.spoofing && p.controls.C4 === 'Yes' && /\b(none|p=none|monitor)/i.test(p.surface.spoofing)) addSignal(p, 'Domain', `C4 answered Yes but spoofing note says “${p.surface.spoofing}”`, { financial: .5 }, { FILTER: 1.5 });
    if (/(poof|lapse|no auto|manual|don.?t know|unknown)/i.test(p.surface.expiry)) addSignal(p, 'Domain', `Domain expiry handling: “${p.surface.expiry}”`, {}, { VENDOR: 1, AVAILABILITY: .5 });

    // 4.1 identity, internet-facing services, and logging
    const provider = tokenVal(r, 'surface.identity.provider', KNOWN.provider, p);
    const mfaType = tokenVal(r, 'surface.identity.mfaType', KNOWN.mfaType, p);
    const legacy = enumVal(r, 'surface.identity.legacyAuth', YNU, p);
    const platform = tokenVal(r, 'surface.web.platform', KNOWN.platform, p);
    const webOwner = tokenVal(r, 'surface.web.patchOwner', KNOWN.owner, p);
    const selfHosted = enumVal(r, 'surface.selfHosted', YNU, p);
    const remote = tokenKeys(r, 'surface.remoteAccess', KNOWN.remote, p).filter((x) => x !== 'none');
    const infraOwner = tokenVal(r, 'surface.infraPatchOwner', KNOWN.owner, p);
    const signin = enumVal(r, 'surface.logging.signinLogs', YNU, p), alerts = enumVal(r, 'surface.logging.alertReview', YNU, p);
    const has41Surface = [provider, mfaType, legacy, platform, selfHosted, signin, alerts].some(Boolean) || remote.length;
    if (has41Surface) {
      p.internetFacing = { emailProvider: provider, mfaType, legacyAuthDisabled: legacy, websitePlatform: platform, websitePatchOwner: webOwner, selfHosted, remoteAccess: remote, infraPatchOwner: infraOwner, signinLogs: signin, alertReview: alerts };
      review('Email platform / MFA type / legacy sign-in disabled', [provider || '—', mfaType || '—', legacy || '—'], 'Identity findings');
      review('Website platform / update owner', [platform || '—', webOwner || '—'], 'Website findings');
      review('Self-hosted internet-facing servers / remote access / owner', [selfHosted || '—', remote.join(', ') || 'none', infraOwner || '—'], 'Patching and identity findings');
      review('Sign-in logs kept / alerts reviewed', [signin || '—', alerts || '—'], 'Logging findings');
    }
    if (provider === 'consumer') addSignal(p, 'Email platform', 'Organization email runs on consumer accounts (limited admin control, audit, and recovery)', { credential: 1 }, { IDENTITY: 1.5, ACCESS: 1, LOGGING: .5 });
    else if (!provider && /(hotmail|outlook\.com|gmail|yahoo|aol|personal)/i.test(p.surface.emailHome)) addSignal(p, 'Email', `Email partly hosted on personal/consumer accounts: “${p.surface.emailHome}”`, { credential: .5 }, { IDENTITY: 1, ACCESS: .5 });
    if (mfaType === 'none') addSignal(p, 'Email platform', 'No second sign-in step on email', { credential: 2 }, { IDENTITY: 3 });
    else if (mfaType === 'sms') addSignal(p, 'Email platform', 'Email second sign-in step uses SMS (vulnerable to SIM swap)', { credential: .5 }, { IDENTITY: 1, EXPOSURE: .5 });
    if (legacy === 'No') addSignal(p, 'Email platform', 'Legacy sign-in protocols are not disabled (bypass MFA)', { credential: 1 }, { IDENTITY: 2 });
    else if (legacy === 'Not sure') addSignal(p, 'Email platform', 'Unknown whether legacy sign-in protocols are disabled', { credential: .5 }, { IDENTITY: 1 });
    if (['wordpress', 'othercms'].includes(platform)) addSignal(p, 'Website', `Website runs on a ${platform === 'wordpress' ? 'WordPress' : 'content-management'} platform that needs regular updates`, { web: 1, hacktivism: .5 }, { WEB: 2, PATCH: 1 });
    if (platform && platform !== 'static' && ['nobody', 'unknown'].includes(webOwner)) addSignal(p, 'Website', 'No clear owner for website updates', { web: .5 }, { WEB: 1.5, PATCH: 1 });
    if (selfHosted === 'Yes') addSignal(p, 'Internet-facing services', 'Self-hosted servers are reachable from the internet', { ransomware: .5, web: .5 }, { PATCH: 2, LOGGING: 1, BACKUP: .5 });
    else if (selfHosted === 'Not sure') addSignal(p, 'Internet-facing services', 'Unknown whether self-hosted servers are reachable from the internet', {}, { PATCH: 1 });
    if (remote.length) addSignal(p, 'Internet-facing services', `Remote access in use: ${remote.join(', ')}`, { ransomware: remote.includes('rdp') ? 1.5 : .5, credential: .5 }, { IDENTITY: 1, PATCH: remote.includes('rdp') ? 2 : 1, LOGGING: .5 });
    if ((selfHosted === 'Yes' || remote.length) && ['nobody', 'unknown'].includes(infraOwner)) addSignal(p, 'Internet-facing services', 'No clear owner for patching servers or remote access', { ransomware: .5 }, { PATCH: 1.5 });
    if (signin === 'No' || signin === 'Not sure') addSignal(p, 'Logging', `Sign-in logs kept: ${signin}`, {}, { LOGGING: signin === 'No' ? 2 : 1 });
    if (alerts === 'No' || alerts === 'Not sure') addSignal(p, 'Logging', `Security alerts reviewed: ${alerts}`, {}, { LOGGING: alerts === 'No' ? 2 : 1, RESPONSE: .5 });

    // Tables
    const tables = isObj(obj.tables) ? obj.tables : {};
    if (!isObj(obj.tables)) p.warnings.push('Assessment has no "tables" section; systems, vendors, and accounts were not evaluated.');
    const rows = (name, textFields, otherFields) => {
      const t = tables[name]; if (t === undefined) return [];
      if (!Array.isArray(t)) { p.warnings.push(`tables.${name} is not a list; ignored.`); return []; }
      const out = [];
      t.forEach((row, i) => {
        if (!isObj(row)) { p.warnings.push(`tables.${name}[${i}] is not an object; ignored.`); return; }
        const clean = {}; let bad = false;
        for (const f of textFields) { if (own(row, f) && row[f] !== null && typeof row[f] !== 'string') bad = true; clean[f] = typeof row[f] === 'string' ? row[f].trim().slice(0, 800) : ''; }
        for (const f of otherFields) { const v = row[f]; if (v === undefined || v === null || typeof v === 'boolean' || typeof v === 'string') clean[f] = typeof v === 'string' ? v.trim().slice(0, 100) : v; else { bad = true; clean[f] = null; } }
        if (bad) p.warnings.push(`tables.${name}[${i}] has values of an unexpected type; those cells were ignored.`);
        if (textFields.some((f) => clean[f])) out.push(clean);
      });
      return out;
    };
    const sys = rows('systems', ['system', 'holds', 'admin', 'others'], ['mfa', 'internetFacing', 'sharedLogin']).filter((s) => s.holds || s.admin || s.others || s.mfa);
    p.systems = sys.map((s) => {
      if (v41 && s.mfa && !MFA_ENUM.includes(s.mfa)) p.warnings.push(`tables.systems "${s.system}": MFA value "${s.mfa}" is not one of ${MFA_ENUM.join('/')}; interpreted as text.`);
      return { system: s.system, holds: s.holds, admin: s.admin, others: s.others, mfa: typeof s.mfa === 'string' ? s.mfa : '', mfaState: mfaState(typeof s.mfa === 'string' ? s.mfa : ''), internetFacing: tri(s.internetFacing), sharedLogin: tri(s.sharedLogin) };
    });
    p.systems.forEach((s) => {
      const isWeb = /web|site|hosting/i.test(s.system), isMoney = /bank|payment|donation|payroll|accounting/i.test(s.system), exposed = s.internetFacing === true ? 1.3 : 1;
      if (s.mfaState === 'off') addSignal(p, 'Systems table', `${s.system}: no second sign-in step${s.mfa && !MFA_ENUM.includes(s.mfa) ? ` (“${s.mfa}”)` : ''}${s.internetFacing ? ', internet-facing' : ''}`, { credential: 1, ...(isWeb ? { web: 1, hacktivism: .5 } : {}), ...(isMoney ? { financial: 1 } : {}) }, { IDENTITY: round1(2.5 * exposed), ...(isWeb ? { WEB: 2 } : {}), ...(isMoney ? { PAYMENT: 1 } : {}) });
      else if (s.mfaState === 'weak') addSignal(p, 'Systems table', `${s.system}: second sign-in step uses SMS`, {}, { IDENTITY: 1 });
      else if (s.mfaState === 'unknown' || s.mfaState === 'unrecognized') addSignal(p, 'Systems table', `${s.system}: second sign-in step ${s.mfa && s.mfa !== 'unknown' ? `unclear (“${s.mfa}”)` : 'not confirmed'}`, {}, { IDENTITY: 1 });
      if (s.sharedLogin === true) addSignal(p, 'Systems table', `${s.system}: login is shared`, { credential: .5 }, { ACCESS: 1.5, IDENTITY: .5 });
    });
    review('Systems in use (rows with data)', p.systems.map((s) => `${s.system} — MFA: ${s.mfa || 'not recorded'} (${s.mfaState})${s.internetFacing === true ? ', internet-facing' : ''}${s.sharedLogin === true ? ', shared login' : ''}`), 'MFA gaps and single points of failure');
    const withAdmin = p.systems.filter((s) => s.admin), soleAdmins = withAdmin.filter((s) => !s.others && /^[^,;/&]+$/.test(s.admin));
    if (soleAdmins.length >= 2 && soleAdmins.length === withAdmin.length && new Set(soleAdmins.map((s) => s.admin.toLowerCase())).size === 1) addSignal(p, 'Systems table', 'One person administers every recorded system with no one else able to log in', {}, { RESPONSE: 1.5, ACCESS: 1 });
    else soleAdmins.forEach((s) => addSignal(p, 'Systems table', `${s.system}: single administrator and no one else can log in`, {}, { RESPONSE: .5, ACCESS: .5 }));
    p.vendors = rows('vendors', ['vendor', 'holds'], ['notice', 'holdsCrownJewels']).filter((x) => x.vendor).map((x) => ({ vendor: x.vendor, holds: x.holds, notice: typeof x.notice === 'string' ? x.notice : '', holdsCrownJewels: tri(x.holdsCrownJewels) }));
    p.vendors.forEach((x) => {
      if (v41 && x.notice && !NOTICE_ENUM.includes(x.notice)) p.warnings.push(`tables.vendors "${x.vendor}": notice "${x.notice}" is not one of ${NOTICE_ENUM.join('/')}; interpreted as text.`);
      const ok = x.notice === 'contractual' || /^(yes|y|contract|guaranteed|within)/i.test(x.notice);
      if (!ok) addSignal(p, 'Vendors table', `${x.vendor}: breach notice ${x.notice ? `“${x.notice}”` : 'not recorded'}${x.holdsCrownJewels ? '; holds crown-jewel data' : ''}`, { supplychain: x.holdsCrownJewels ? 1 : .5 }, { VENDOR: x.holdsCrownJewels ? 2 : 1 });
    });
    review('Vendors', p.vendors.map((x) => `${x.vendor} (notice: ${x.notice || 'not recorded'}${x.holdsCrownJewels ? ', holds crown jewels' : ''})`), 'Supply-chain weighting');
    const acc = rows('accounts', ['person', 'role'], ['email', 'money', 'admin', 'active', 'lastReviewed']).filter((a) => a.person || a.role);
    p.accounts.total = acc.length;
    const admins = acc.filter((a) => tri(a.admin) === true);
    p.accounts.admins = admins.length;
    p.accounts.inactiveAdmins = admins.filter((a) => tri(a.active) === false).length;
    p.accounts.concentrated = admins.filter((a) => tri(a.money) === true).map((a) => a.role || 'unnamed role');
    if (p.accounts.inactiveAdmins) addSignal(p, 'Accounts table', `${p.accounts.inactiveAdmins} inactive account(s) still have full admin rights`, { harassment: .5 }, { ACCESS: 3, LOGGING: 1 });
    if (p.accounts.admins > 2) addSignal(p, 'Accounts table', `${p.accounts.admins} people hold full admin rights`, {}, { ACCESS: 1.5 });
    if (p.accounts.concentrated.length) addSignal(p, 'Accounts table', `Same account can administer systems and move money (role: ${p.accounts.concentrated.join(', ')})`, { financial: .5 }, { PAYMENT: 1, IDENTITY: 1 });
    if (v41 && admins.length) {
      const yearAgo = Date.now() - 365 * 864e5;
      const stale = admins.filter((a) => { const d = typeof a.lastReviewed === 'string' && DATE_RE.test(a.lastReviewed) ? Date.parse(a.lastReviewed) : NaN; if (a.lastReviewed && !DATE_RE.test(a.lastReviewed)) p.warnings.push('tables.accounts: lastReviewed is not YYYY-MM-DD; treated as not reviewed.'); return !Number.isFinite(d) || d < yearAgo; });
      if (stale.length) addSignal(p, 'Accounts table', `${stale.length} admin account(s) without a review in the past year`, {}, { ACCESS: 1 });
    }
    review('Accounts', p.accounts.total ? [`${p.accounts.total} people`, `${p.accounts.admins} full admin`, `${p.accounts.inactiveAdmins} inactive admin`, `admin + money: ${p.accounts.concentrated.length}`] : '', 'Access and payment focus areas');

    // Owner's own words and crown jewels
    const corpus = [...Object.entries(p.narrative).filter(([k]) => k !== 'leastPreparedType'), ...Object.entries(p.wizardActorWhy).map(([k, v]) => [`${k} why`, v])].filter(([, v]) => v);
    TEXT_HINTS.forEach((h) => { const hits = corpus.filter(([, v]) => h.re.test(v.toLowerCase())); if (hits.length) addSignal(p, 'Owner’s own words', `${h.label} (${hits.map(([k]) => k).join(', ')})`, h.b, h.f); });
    p.crownJewels.forEach((a) => { const m = ASSET_MAP[ASSETS.indexOf(a)]; addSignal(p, 'Crown jewels', a, Object.fromEntries(m.b.map((g) => [g, 1])), Object.fromEntries(m.f.map((f) => [f, 1.5]))); });

    // 4.1 derived profile (validated and cross-checked)
    if (v41) parseThreatProfile(obj.threatProfile, p, obj.meta);
    else if (own(obj, 'threatProfile')) p.warnings.push('threatProfile is present in a 4.0 export; ignored.');
    if (p.threatProfileUsed) {
      review('threatProfile: MISP sector terms', Object.entries(p.sectorMispTerms).map(([k, v]) => `${k}: ${v.join(', ')}`), 'Added to sector matching');
      review('threatProfile: MISP country names', Object.entries(p.countryMispNames).map(([k, v]) => `${k}: ${v.join(', ')}`), 'Added to geography matching');
      review('threatProfile: attention level', p.tpAttention ? `${p.tpAttention}${p.tpAttentionSources.length ? ' (' + p.tpAttentionSources.join(', ') + ')' : ''}` : '', 'Actor-type weighting (higher of wizard and mapper)');
      review('threatProfile: exposed ATT&CK techniques', p.exposedTechniques.map((t) => `${t.id} (${t.status})`), 'Actor technique overlap and focus areas');
      review('threatProfile: behavior weights', p.tpBehavior ? Object.entries(p.tpBehavior).filter(([, v]) => v.weight > 0).map(([k, v]) => `${k} ${v.weight}`) : '', 'Replaces finding-based behavior weights (half weight)');
    }

    p.ignored = [
      'intake mission, owner, staff/volunteer counts, and engagement fields (not used for actor matching)',
      'intelligence recipients, capabilities, deliveries, products, and primary contact (CTI delivery preferences; contact details are not read or exported)',
      'system/vendor/account names, contacts, and notes fields (not exported)',
      'plan and engagement tracking fields'];
    if (p.dangerPop === 'Yes') p.warnings.push('Intake indicates a data leak could cause physical danger. The wizard recommends a specialized threat model; treat these results as supplementary.');
    return p;
  }

  function parseArchitect(obj) {
    checkDepth(obj);
    const p = emptyProfile(); p.source = 'architect';
    const gir1 = obj.girs.find((g) => isObj(g) && g.id === 'GIR-001');
    const desc = gir1 ? str(gir1.desc, 4000) : '';
    const scope = (/Scope:\s*(.*)$/s.exec(desc) || [])[1] || '';
    const parts = scope.replace(/\.$/, '').split(';').map((x) => x.trim()).filter(Boolean);
    p.sectors = SECTORS.filter((s) => (parts[0] || '').split(',').map((x) => x.trim()).includes(s));
    p.countries = parts.slice(p.sectors.length ? 1 : 0).flatMap((x) => x.split(',')).map((x) => { const t = x.trim(); return /^[A-Z]{2}$/.test(t) ? (countryFromCode(t) || t) : t; }).filter((x) => x && x !== 'Not provided').slice(0, 30);
    (Array.isArray(obj.sirs) ? obj.sirs : []).forEach((s) => { if (!isObj(s)) return; const m = /recurrence of (.+)\?$/.exec(str(s.req, 500)); if (m && INCIDENTS.includes(m[1])) p.incidents.push(m[1]); });
    if ((obj.girs || []).some((g) => isObj(g) && g.priority === 'High')) p.targetedAttention = 'Yes';
    const gir2 = obj.girs.find((g) => isObj(g) && g.id === 'GIR-002');
    const crown = gir2 ? ((/Critical assets:\s*(.*)\.$/s.exec(str(gir2.desc, 4000)) || [])[1] || '') : '';
    p.crownJewels = ASSETS.filter((a) => crown.split(';').map((x) => x.trim()).includes(a));
    p.crownJewels.forEach((a) => { const m = ASSET_MAP[ASSETS.indexOf(a)]; addSignal(p, 'Critical assets (GIR-002)', a, Object.fromEntries(m.b.map((g) => [g, 1])), Object.fromEntries(m.f.map((f) => [f, 1.5]))); });
    const r = (f, v, u) => p.review.push({ field: f, value: Array.isArray(v) ? (v.join('; ') || '—') : (v || '—'), use: u });
    r('Sectors', p.sectors, 'Sector matching'); r('Countries / regions', p.countries, 'Geography matching'); r('Prior incidents (from SIRs)', p.incidents, 'Behavior weighting');
    r('Targeted attention (inferred from GIR priority)', p.targetedAttention, 'Actor-type weighting'); r('Critical assets', p.crownJewels, 'Behavior and focus weighting');
    p.warnings.push('CTI Architect export has no control answers, risk paths, worksheet ratings, systems, accounts, or threatProfile. Use the full assessment JSON for complete results.');
    if (!p.sectors.length) p.warnings.push('No recognized sector found in GIR-001 scope.');
    return p;
  }
  function parseAssessment(obj) {
    if (!isObj(obj)) throw new Error('Assessment root must be a JSON object.');
    if (isObj(obj.meta) && own(obj, 'responses')) return parseFullAssessment(obj);
    if (Array.isArray(obj.girs) && Array.isArray(obj.pirs)) return parseArchitect(obj);
    if (Array.isArray(obj.values) && own(obj, 'category')) throw new Error('This looks like a MISP Galaxy cluster file. Load it in step 2.');
    throw new Error('Unrecognized file. Use the wizard’s “Export full assessment JSON” or CTI Architect JSON export.');
  }

  /* ---------- MISP Galaxy parsing ---------- */
  function parseCluster(obj, fileName) {
    checkDepth(obj);
    if (isObj(obj) && isObj(obj.meta) && own(obj, 'responses')) throw new Error(`${fileName}: this is the risk assessment. Load it in step 1.`);
    if (!isObj(obj) || !Array.isArray(obj.values)) throw new Error(`${fileName}: not a MISP Galaxy cluster (missing "values" array). Download the raw JSON from the clusters folder, not the GitHub HTML page or a galaxies/ definition file.`);
    if (obj.values.length > LIMITS.maxValues) throw new Error(`${fileName}: too many values (${obj.values.length}).`);
    const type = str(obj.type, 120), category = str(obj.category, 120);
    let kind = null;
    if (type === 'mitre-attack-pattern' || type === 'mitre-enterprise-attack-attack-pattern') kind = 'attack';
    else if (category === 'actor' || type === 'threat-actor' || type === 'mitre-intrusion-set') kind = 'actor';
    const info = { fileName: str(fileName, 200), name: str(obj.name, 200) || type, type, category, version: str(obj.version, 40), uuid: UUID_RE.test(str(obj.uuid, 40)) ? obj.uuid.toLowerCase() : '', kind, count: 0, skipped: 0, coverage: {} };
    if (!kind) return { info, records: [] };
    const records = [];
    const cov = { targeting: 0, victims: 0, incident: 0, description: 0, related: 0, techniqueId: 0, tactics: 0 };
    for (const v of obj.values) {
      if (!isObj(v)) { info.skipped++; continue; }
      const uuid = str(v.uuid, 40); if (!UUID_RE.test(uuid)) { info.skipped++; continue; }
      const name = str(v.value, 300).trim(); if (!name) { info.skipped++; continue; }
      const meta = isObj(v.meta) ? v.meta : {};
      const related = [];
      if (Array.isArray(v.related)) for (const rel of v.related.slice(0, LIMITS.maxRelated)) { if (!isObj(rel)) continue; const d = str(rel['dest-uuid'], 40); if (UUID_RE.test(d)) related.push({ dest: d.toLowerCase(), type: norm(rel.type).slice(0, 60) }); }
      if (related.length) cov.related++;
      if (kind === 'attack') {
        const idSrc = strList(meta.external_id, 10, 40).find((x) => TECH_RE.test(x)) || (TECH_RE.exec(name) || [])[0] || '';
        const id = (TECH_RE.exec(idSrc) || [])[0] || '';
        const tactics = strList(meta.kill_chain, 30, 200).map((k) => k.split(':').pop().trim().toLowerCase()).filter((t) => own(TACTIC_FOCUS, t));
        if (id) cov.techniqueId++; if (tactics.length) cov.tactics++;
        records.push({ uuid: uuid.toLowerCase(), id, name: name.replace(/\s+-\s+T\d{4}(?:\.\d{3})?$/, ''), tactics: [...new Set(tactics)] });
        continue;
      }
      const rec = { uuid: uuid.toLowerCase(), name, cluster: info.name, clusterType: type, description: str(v.description, 8000), synonyms: [], refs: [], target: [], victims: [], incident: [], sponsor: [], country: [], confidence: '', related };
      for (const k of Object.keys(meta)) {
        if (FORBIDDEN.has(k)) continue;
        const key = k.toLowerCase(), vals = strList(meta[k]);
        if (key === 'synonyms') rec.synonyms = vals.map((x) => x.slice(0, 200)).slice(0, 200);
        else if (key === 'refs') rec.refs = vals.map(safeHttpUrl).filter(Boolean).slice(0, 100);
        else if (key.includes('sponsor')) rec.sponsor.push(...vals);
        else if (key === 'country') rec.country.push(...vals);
        else if (key.includes('victim') || key === 'targeted-country' || key === 'target-country') rec.victims.push(...vals);
        else if (key.includes('target') || key.includes('sector')) rec.target.push(...vals);
        else if (key.includes('incident') || key.includes('motiv') || key.includes('goal') || key.includes('objective')) rec.incident.push(...vals);
        else if (key.includes('confidence')) rec.confidence = vals.join(', ').slice(0, 40);
      }
      if (rec.target.length) cov.targeting++; if (rec.victims.length) cov.victims++; if (rec.incident.length) cov.incident++; if (rec.description) cov.description++;
      records.push(rec);
    }
    info.count = records.length; info.coverage = cov;
    return { info, records };
  }
  function galaxyChecks(clusters, profile) {
    const out = [], list = [...clusters];
    const actorFiles = list.filter((c) => c.info.kind === 'actor'), hasType = (t) => list.some((c) => c.info.type === t);
    if (!list.length) return out;
    if (!actorFiles.length) out.push({ level: 'error', text: 'No actor cluster is loaded. Load threat-actor.json.' });
    if (!hasType('threat-actor')) out.push({ level: 'warning', text: 'threat-actor.json is not loaded. It is the main source of victim country, target category, and incident-type data; other actor clusters rarely include them.' });
    const pair = hasType('mitre-intrusion-set') && hasType('mitre-attack-pattern');
    if (hasType('mitre-intrusion-set') !== hasType('mitre-attack-pattern')) out.push({ level: 'warning', text: 'Technique mapping needs both mitre-intrusion-set.json and mitre-attack-pattern.json. Only one is loaded, so no ATT&CK techniques will be linked.' });
    if (profile && profile.exposedTechniques.length && !pair) out.push({ level: 'warning', text: `The assessment lists ${profile.exposedTechniques.length} exposed ATT&CK techniques, but actor-technique overlap needs mitre-intrusion-set.json and mitre-attack-pattern.json.` });
    list.forEach((c) => {
      const cv = c.info.coverage, n = c.info.count || 1;
      if (c.info.kind === 'actor') {
        const pct = (x) => Math.round(100 * x / n);
        if (c.info.type === 'threat-actor' && cv.victims + cv.targeting === 0) out.push({ level: 'warning', text: `${c.info.fileName}: no records have victim or target fields. The file may be truncated or a different format.` });
        out.push({ level: 'note', text: `${c.info.fileName}: ${c.info.count} actors · ${pct(cv.victims)}% with victim countries · ${pct(cv.targeting)}% with target categories · ${pct(cv.incident)}% with incident types · ${pct(cv.description)}% with descriptions${c.info.skipped ? ` · ${c.info.skipped} malformed values skipped` : ''}.` });
      } else if (c.info.kind === 'attack') {
        if (!cv.techniqueId) out.push({ level: 'warning', text: `${c.info.fileName}: no ATT&CK technique IDs found.` });
        else out.push({ level: 'note', text: `${c.info.fileName}: ${c.info.count} techniques · ${cv.techniqueId} with IDs · ${cv.tactics} with tactics.` });
      } else out.push({ level: 'note', text: `${c.info.fileName}: category "${c.info.category || 'unknown'}" is not used and was ignored.` });
    });
    return out;
  }

  function buildIndex(parsedClusters) {
    const actors = new Map(), attack = new Map(), datasets = [], techNames = new Map();
    for (const { info, records } of parsedClusters) {
      datasets.push(info);
      if (info.kind === 'attack') records.forEach((r) => { attack.set(r.uuid, r); if (r.id) techNames.set(r.id, r.name); });
      else if (info.kind === 'actor') records.forEach((r) => { if (!actors.has(r.uuid)) actors.set(r.uuid, r); });
    }
    const parent = new Map([...actors.keys()].map((k) => [k, k]));
    const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
    const types = new Map([...actors.values()].map((r) => [r.uuid, new Set([r.clusterType])]));
    const union = (a, b) => {
      const ra = find(a), rb = find(b); if (ra === rb) return;
      const ta = types.get(ra), tb = types.get(rb);
      for (const t of tb) if (ta.has(t)) return;
      tb.forEach((t) => ta.add(t)); parent.set(rb, ra);
    };
    const byName = new Map();
    for (const r of actors.values()) {
      const n = norm(r.name); if (byName.has(n)) union(byName.get(n), r.uuid); else byName.set(n, r.uuid);
      r.related.forEach((rel) => { if (actors.has(rel.dest) && MERGE_RELATIONS.has(rel.type)) union(r.uuid, rel.dest); });
    }
    const groups = new Map();
    for (const r of actors.values()) { const root = find(r.uuid); if (!groups.has(root)) groups.set(root, []); groups.get(root).push(r); }
    const merged = [];
    for (const recs of groups.values()) {
      recs.sort((a, b) => (b.clusterType === 'threat-actor') - (a.clusterType === 'threat-actor'));
      const primary = recs[0];
      const uniq = (arr, max) => [...new Map(arr.map((x) => [x.toLowerCase(), x])).values()].slice(0, max);
      const names = uniq(recs.flatMap((r) => [r.name, ...r.synonyms]), 300);
      const techniques = new Map();
      recs.forEach((r) => r.related.forEach((rel) => { const t = attack.get(rel.dest); if (t && t.id) techniques.set(t.id, t); }));
      merged.push({
        uuid: primary.uuid, uuids: recs.map((r) => r.uuid), name: primary.name, synonyms: names.filter((n) => n.toLowerCase() !== primary.name.toLowerCase()).slice(0, 60),
        clusters: uniq(recs.map((r) => r.cluster), 10), description: recs.map((r) => r.description).filter(Boolean).join('\n\n').slice(0, 16000),
        refs: uniq(recs.flatMap((r) => r.refs), 50), target: uniq(recs.flatMap((r) => r.target), 400), victims: uniq(recs.flatMap((r) => r.victims), 400), incident: uniq(recs.flatMap((r) => r.incident), 100),
        sponsor: uniq(recs.flatMap((r) => r.sponsor), 20), country: uniq(recs.flatMap((r) => r.country), 20), confidence: recs.map((r) => r.confidence).find(Boolean) || '',
        techniques: [...techniques.values()]
      });
    }
    return { actors: merged, attackCount: attack.size, datasets, techNames };
  }

  /* ---------- Scoring ---------- */
  function countryTerms(profile) {
    const terms = new Set(), exact = new Set();
    for (const c of profile.countries) {
      const n = norm(c).replace(/^the /, ''); if (!n) continue;
      const canon = Object.keys(COUNTRY_ALIASES).find((k) => COUNTRY_ALIASES[k].includes(n));
      const list = [...(canon ? COUNTRY_ALIASES[canon] : [n]), ...(profile.countryMispNames[n] || []).map(norm)];
      list.forEach((t) => { exact.add(t); if (t.length >= 4) terms.add(t); });
    }
    return { terms: [...terms], exact };
  }
  function attentionLevel(profile) {
    let a = 0;
    if (profile.targetedAttention === 'Yes' || profile.dangerPop === 'Yes' || profile.threatsReceived === 'Yes' || profile.sectors.some((s) => HIGH_ATTENTION_SECTORS.has(s))) a = 1;
    else if (profile.targetedAttention === 'Not sure' || profile.dangerPop === 'Not sure' || profile.threatsReceived === 'Not sure' || profile.opposedTopics.length || /\btarget(ed|ing)?\b/i.test(profile.narrative.leastPrepared || '')) a = 0.5;
    if (profile.tpAttention) a = Math.max(a, ATTENTION_ENUM[profile.tpAttention]);
    return a;
  }
  function behaviorWeights(profile) {
    const w = Object.fromEntries(Object.keys(BEHAVIORS).map((k) => [k, 0])), why = Object.fromEntries(Object.keys(BEHAVIORS).map((k) => [k, []]));
    const addW = (g, v, reason) => { if (!v || !own(w, g)) return; w[g] += v; if (!why[g].includes(reason)) why[g].push(reason); };
    profile.incidents.forEach((inc) => (INCIDENT_BEHAVIORS[inc] || []).forEach((g) => addW(g, 1.5, `Prior incident: ${inc}`)));
    profile.paths.filter((p) => p.status !== 'Closed').forEach((p) => (PATH_BEHAVIORS[p.id] || []).forEach((g) => addW(g, p.status === 'Open' ? 1 : 0.5, `${p.status} risk path ${p.id}`)));
    for (const [k, gs] of Object.entries(WIZARD_ACTOR_BEHAVIORS)) { const s = profile.wizardActors[k]; if (s > 1) gs.forEach((g) => addW(g, (s - 1) / 4 * 1.5, `Worksheet: ${WIZARD_ACTORS[k]} rated ${s}/5`)); }
    // Finding-based weights: from the validated 4.1 threatProfile when present, otherwise from the mapper's own findings. Never both.
    if (profile.tpBehavior) Object.entries(profile.tpBehavior).forEach(([g, v]) => addW(g, v.weight * 0.5, `threatProfile behavior weight ${v.weight}${v.sources.length ? ' (' + v.sources.slice(0, 4).join(', ') + (v.sources.length > 4 ? ', …' : '') + ')' : ''}`));
    else profile.signals.forEach((sg) => Object.entries(sg.behaviors).forEach(([g, v]) => addW(g, v * 0.5, `${sg.source}: ${sg.text}`)));
    const att = attentionLevel(profile);
    if (att) { addW('espionage', 2 * att, att === 1 ? 'High targeted-attention profile' : 'Possible targeted attention'); addW('harassment', 1.5 * att, att === 1 ? 'High targeted-attention profile' : 'Possible targeted attention'); }
    if (Object.values(w).every((v) => v === 0)) ['financial', 'ransomware', 'credential'].forEach((g) => addW(g, 1, 'Default baseline for nonprofits'));
    return { w, why, att };
  }
  function matchTerms(texts, terms) { const hits = new Set(); for (const t of terms) if (texts.some((x) => hasTerm(x, t))) hits.add(t); return [...hits]; }
  function classify(actor, texts) {
    const any = (g) => BEHAVIORS[g].terms.some((t) => hasTerm(texts.inc, t) || hasTerm(texts.desc, t));
    if (actor.sponsor.length) return 'State-associated';
    if (any('ransomware') || any('financial')) return 'Financially motivated';
    if (any('hacktivism')) return 'Hacktivist / ideological';
    if (any('espionage')) return 'Espionage (unattributed sponsor)';
    return 'Unknown';
  }
  const ALIGN_HIGH = { 'State-associated': 15, 'Espionage (unattributed sponsor)': 13, 'Hacktivist / ideological': 12, 'Financially motivated': 10, Unknown: 3 };
  const ALIGN_GEN = { 'Financially motivated': 15, 'Hacktivist / ideological': 8, 'Espionage (unattributed sponsor)': 5, 'State-associated': 4, Unknown: 3 };
  function scoreActors(index, profile, opts = {}) {
    const useDesc = opts.useDesc !== false, minScore = clampInt(opts.minScore, 0, 100, 30), maxActors = clampInt(opts.maxActors, 5, 200, 25);
    const mispSectorTerms = profile.sectors.flatMap((s) => profile.sectorMispTerms[s] || []);
    const sectorTerms = [...new Set([...NPO_TERMS, ...profile.sectors.flatMap((s) => SECTOR_TERMS[s] || []), ...mispSectorTerms])];
    const descSectorTerms = sectorTerms.filter((t) => !DESC_EXCLUDED.has(t));
    const ct = countryTerms(profile);
    const { w, why, att } = behaviorWeights(profile);
    const wSum = Object.values(w).reduce((a, b) => a + b, 0);
    const exposed = new Map(profile.exposedTechniques.map((t) => [t.id, t]));
    const exposedBase = new Map(); profile.exposedTechniques.forEach((t) => { const b = techBase(t.id); if (!exposedBase.has(b) || EXPOSURE_STATUS[t.status] > EXPOSURE_STATUS[exposedBase.get(b).status]) exposedBase.set(b, t); });
    const results = [];
    for (const a of index.actors) {
      const texts = { tgt: a.target.join(' | ').toLowerCase(), vic: a.victims.join(' | ').toLowerCase(), inc: a.incident.join(' | ').toLowerCase(), desc: a.description.toLowerCase() };
      const ev = { sector: [], geo: [], behavior: [], techniques: [], type: '' };
      let sector = 0;
      const st = matchTerms([texts.tgt, texts.vic], sectorTerms);
      if (st.length) { sector = 40; ev.sector.push(`Target/victim fields: ${st.join(', ')}`); }
      else if (useDesc) { const sd = matchTerms([texts.desc], descSectorTerms); if (sd.length) { sector = 20; ev.sector.push(`Description mentions: ${sd.join(', ')}`); } }
      let geo = 0;
      const exactHit = a.victims.find((x) => ct.exact.has(norm(x)));
      const gt = exactHit ? [exactHit] : matchTerms([texts.vic, texts.tgt], ct.terms);
      if (gt.length) { geo = 20; ev.geo.push(`Suspected victims include: ${gt.join(', ')}`); }
      else if (matchTerms([texts.vic, texts.tgt], GLOBAL_TERMS).length) { geo = 8; ev.geo.push('Targeting described as global'); }
      else if (useDesc) { const gd = matchTerms([texts.desc], ct.terms); if (gd.length) { geo = 10; ev.geo.push(`Description mentions: ${gd.join(', ')}`); } }
      let bRaw = 0; const matchedGroups = [];
      if (wSum > 0) for (const [g, def] of Object.entries(BEHAVIORS)) {
        if (!w[g]) continue;
        const strong = matchTerms([texts.inc, texts.tgt], def.terms), weak = useDesc && !strong.length ? matchTerms([texts.desc], def.terms) : [];
        if (strong.length || weak.length) { const f = strong.length ? 1 : 0.6; bRaw += w[g] * f; matchedGroups.push(g); ev.behavior.push(`${def.label} (${strong.length ? 'incident/targeting fields' : 'description'}: ${(strong.length ? strong : weak).slice(0, 4).join(', ')})`); }
      }
      let behavior = wSum > 0 ? Math.min(25, 25 * bRaw / wSum * 1.5) : 0;
      // ATT&CK overlap between actor techniques and techniques the assessment marks as exposed (4.1).
      let overlapPts = 0; const overlap = [];
      if (exposed.size && a.techniques.length) {
        const seen = new Set();
        a.techniques.forEach((t) => { const hit = exposed.get(t.id) || exposedBase.get(techBase(t.id)); if (hit && !seen.has(hit.id)) { seen.add(hit.id); overlap.push({ id: hit.id, actorTechnique: t.id, status: hit.status }); overlapPts += 2 * EXPOSURE_STATUS[hit.status]; } });
        overlapPts = Math.min(10, overlapPts);
        if (overlap.length) ev.techniques.push(`Uses ${overlap.length} technique(s) your assessment marks as exposed: ${overlap.map((o) => `${o.id} (${o.status})`).join(', ')}`);
      }
      behavior = Math.min(25, behavior + overlapPts);
      const type = classify(a, texts);
      const typeScore = Math.round(ALIGN_GEN[type] + (ALIGN_HIGH[type] - ALIGN_GEN[type]) * att);
      ev.type = `${type} (${att === 1 ? 'high-attention' : att ? 'possible-attention' : 'general'} nonprofit profile)`;
      const total = Math.round(sector + geo + behavior + typeScore);
      if (total < minScore || !(sector > 0 || (behavior > 0 && geo > 0))) continue;
      results.push({ ...a, score: total, relevance: total >= 60 ? 'Strong' : total >= 40 ? 'Moderate' : 'Weak', type, breakdown: { sector, geo, behavior: round1(behavior), techniqueOverlap: round1(overlapPts), type: typeScore }, evidence: ev, matchedGroups, overlap });
    }
    results.sort((x, y) => y.score - x.score || x.name.localeCompare(y.name));
    return { actors: results.slice(0, maxActors), totalMatched: results.length, behaviorWeights: Object.fromEntries(Object.entries(w).map(([k, v]) => [k, round1(v)])), behaviorWhy: why, attention: att, sectorTerms };
  }

  function recommend(profile, scored, index) {
    const attackLoaded = index.attackCount > 0, techNames = index.techNames || new Map();
    const f = Object.fromEntries(Object.keys(FOCUS).map((k) => [k, { id: k, weight: 0, drivers: new Map(), techniques: new Map() }]));
    const add = (id, wgt, reason) => { if (!f[id] || !wgt) return; f[id].weight += wgt; f[id].drivers.set(reason, (f[id].drivers.get(reason) || 0) + wgt); };
    const addTech = (id, tid, kind) => { const m = f[id].techniques; const e = m.get(tid) || { id: tid, name: techNames.get(tid) || '', actors: 0, exposure: '' }; if (kind === 'actor') e.actors++; else e.exposure = kind; m.set(tid, e); };
    profile.paths.filter((p) => p.status !== 'Closed').forEach((p) => (PATH_FOCUS[p.id] || []).forEach((id) => add(id, p.ratio * (p.inherent / 25) * 3, `Risk path ${p.id} ${p.status.toLowerCase()}: ${p.name}`)));
    profile.incidents.forEach((inc) => (INCIDENT_FOCUS[inc] || []).forEach((id) => add(id, 2, `Prior incident: ${inc}`)));
    profile.signals.forEach((sg) => Object.entries(sg.focus).forEach(([id, v]) => add(id, v, `${sg.source}: ${sg.text}`)));
    profile.exposedTechniques.forEach((t) => {
      const ids = TECHNIQUE_FOCUS[techBase(t.id)] || []; if (!ids.length) return;
      const wgt = EXPOSURE_STATUS[t.status] * 0.8;
      ids.forEach((id) => { add(id, wgt, `Exposed in assessment: ${t.id}${techNames.get(t.id) ? ' ' + techNames.get(t.id) : ''} (${t.status}: ${t.sources.slice(0, 2).map((s) => s.source).join(', ')})`); addTech(id, t.id, t.status); });
    });
    scored.actors.forEach((a) => {
      const s = a.score / 100;
      a.matchedGroups.forEach((g) => BEHAVIOR_FOCUS[g].forEach((id) => add(id, s * 1.2, `Actor behavior: ${BEHAVIORS[g].label}`)));
      a.overlap.forEach((o) => (TECHNIQUE_FOCUS[techBase(o.id)] || []).forEach((id) => add(id, s * 1.5, `Listed actors use exposed technique ${o.id}`)));
      if (attackLoaded && a.techniques.length) {
        const hits = [];
        a.techniques.forEach((t) => { const ids = TECHNIQUE_FOCUS[techBase(t.id)] || [...new Set(t.tactics.flatMap((x) => TACTIC_FOCUS[x] || []))]; ids.forEach((id) => hits.push([id, t])); });
        hits.forEach(([id, t]) => { add(id, s * 4 / hits.length, 'ATT&CK techniques used by listed actors'); addTech(id, t.id, 'actor'); });
      }
    });
    const ws = profile.wizardActors;
    if (ws.former > 1) add('ACCESS', (ws.former - 1) / 4 * 2.5, `Worksheet: ${WIZARD_ACTORS.former} rated ${ws.former}/5`);
    if (ws.accident > 1) ['DATA', 'DEVICE', 'BACKUP'].forEach((id) => add(id, (ws.accident - 1) / 4 * 2, `Worksheet: ${WIZARD_ACTORS.accident} rated ${ws.accident}/5`));
    if (ws.aggrieved > 1) ['EXPOSURE', 'ACCESS'].forEach((id) => add(id, (ws.aggrieved - 1) / 4 * 1.5, `Worksheet: ${WIZARD_ACTORS.aggrieved} rated ${ws.aggrieved}/5`));
    if (ws.fraudster > 1) add('PAYMENT', (ws.fraudster - 1) / 4 * 2, `Worksheet: ${WIZARD_ACTORS.fraudster} rated ${ws.fraudster}/5`);
    const list = Object.values(f).filter((x) => x.weight > 0).sort((a, b) => b.weight - a.weight);
    const max = list.length ? list[0].weight : 1;
    return list.map((x) => {
      const def = FOCUS[x.id];
      const controls = def.controls.map((c) => ({ id: c, label: (CONTROLS.find((k) => k.id === c) || {}).q || c, answer: profile.controls[c] || (profile.source === 'full' ? 'Not answered' : 'Unknown') }));
      return { id: x.id, title: def.title, weight: round1(x.weight), priority: x.weight >= max * 0.6 ? 'High' : x.weight >= max * 0.3 ? 'Medium' : 'Low', d3fendTactics: def.d3fend, d3fendTechniques: def.d3t, process: def.process || '', cis: def.cis, nistCsf: def.csf, controls, tasks: def.tasks,
        drivers: [...x.drivers.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([r]) => r),
        techniques: [...x.techniques.values()].sort((a, b) => (b.exposure ? 1 : 0) - (a.exposure ? 1 : 0) || b.actors - a.actors).slice(0, 12) };
    });
  }
  function nonMispSources(profile) {
    const out = [], ws = profile.wizardActors, why = (k) => (profile.wizardActorWhy[k] ? ` Owner’s note: “${profile.wizardActorWhy[k]}”` : '');
    if (ws.former) out.push({ name: WIZARD_ACTORS.former, score: ws.former, note: 'Insider and lingering-access risk is not modeled as a named actor in MISP. See Account lifecycle and least privilege.' + why('former') });
    if (ws.aggrieved) out.push({ name: WIZARD_ACTORS.aggrieved, score: ws.aggrieved, note: 'Dispute-driven harassment, doxxing, or account abuse is rarely attributed to a named group. See Public-information exposure and Account lifecycle.' + why('aggrieved') });
    if (ws.accident) out.push({ name: WIZARD_ACTORS.accident, score: ws.accident, note: 'Accidental exposure has no adversary. See Data exposure, Device security, and Backup and recovery.' + why('accident') });
    if (ws.fraudster) out.push({ name: WIZARD_ACTORS.fraudster, score: ws.fraudster, note: 'Most payment fraud is run by unattributed criminals. Named financially motivated actors below are examples only.' + why('fraudster') });
    if (ws.opportunist) out.push({ name: WIZARD_ACTORS.opportunist, score: ws.opportunist, note: 'Most opportunistic attacks are untargeted and unattributed. Named criminal actors below are examples, not a complete list.' + why('opportunist') });
    return out.sort((a, b) => b.score - a.score);
  }

  /* ---------- Exports ---------- */
  function csvCell(v) { let s = str(v, 30000).replace(/\r?\n/g, ' '); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }
  function actorsCsv(actors) {
    const head = ['Rank', 'Actor', 'Score', 'Relevance', 'Type', 'Sector pts', 'Geography pts', 'Behavior pts', 'Technique overlap pts', 'Type pts', 'Synonyms', 'Suspected sponsor', 'ATT&CK techniques', 'Exposed techniques used', 'Sector evidence', 'Geography evidence', 'Behavior evidence', 'MISP UUID', 'References'];
    const rows = actors.map((a, i) => [i + 1, a.name, a.score, a.relevance, a.type, a.breakdown.sector, a.breakdown.geo, a.breakdown.behavior, a.breakdown.techniqueOverlap, a.breakdown.type, a.synonyms.join('; '), a.sponsor.join('; '), a.techniques.map((t) => t.id).join('; '), a.overlap.map((o) => o.id).join('; '), a.evidence.sector.join('; '), a.evidence.geo.join('; '), a.evidence.behavior.join('; '), a.uuid, a.refs.slice(0, 5).join(' ')]);
    return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
  }
  function resultsJson(state) {
    const p = state.profile;
    return {
      schema: RESULT_SCHEMA, appVersion: APP_VERSION, generated: new Date().toISOString(),
      disclaimer: 'Relevance screening based on public MISP Galaxy data. Not attribution and not evidence of targeting.',
      profile: { source: p.source, modelVersion: p.modelVersion, threatProfileUsed: p.threatProfileUsed, sectors: p.sectors, countries: p.countries, targetedAttention: p.targetedAttention, dangerPop: p.dangerPop, threatsReceived: p.threatsReceived, opposedTopics: p.opposedTopics,
        attentionLevel: state.scored.attention, incidents: p.incidents, crownJewels: p.crownJewels, wizardActorScores: p.wizardActors, internetFacing: p.internetFacing, exposedTechniques: p.exposedTechniques,
        riskPaths: p.paths.map(({ id, name, status, inherent, residual }) => ({ id, name, status, inherent, residual })), findings: p.signals.map(({ source, text }) => ({ source, text })), inputWarnings: p.warnings },
      settings: state.opts, datasets: state.index.datasets.map(({ fileName, name, type, category, version, count, sha256 }) => ({ fileName, name, type, category, version, count, sha256 })),
      behaviorWeights: state.scored.behaviorWeights,
      actors: state.scored.actors.map((a) => ({ name: a.name, mispUuids: a.uuids, score: a.score, relevance: a.relevance, type: a.type, breakdown: a.breakdown, evidence: a.evidence, exposedTechniquesUsed: a.overlap, synonyms: a.synonyms, suspectedSponsor: a.sponsor, attackTechniques: a.techniques.map((t) => ({ id: t.id, name: t.name })), references: a.refs.slice(0, 10) })),
      nonMispRiskSources: nonMispSources(p), focusAreas: state.focus
    };
  }

  return { APP_VERSION, LIMITS, SECTORS, DATASETS, REPO, FOCUS, parseAssessment, parseCluster, galaxyChecks, buildIndex, scoreActors, recommend, nonMispSources, actorsCsv, resultsJson, emptyProfile, datasetLinks, attackUrl, safeHttpUrl, clampInt, str, attentionLevel, mfaState };
})();

/* ============================== UI ============================== */
function initUI() {
  const $ = (id) => document.getElementById(id);
  const state = { profile: null, clusters: new Map(), index: null, scored: null, focus: null, opts: null };

  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) { if (v === undefined || v === null || v === false) continue; if (k === 'class') n.className = v; else n.setAttribute(k, v === true ? '' : String(v)); }
    for (const k of kids.flat()) { if (k === null || k === undefined || k === false) continue; n.append(k instanceof Node ? k : document.createTextNode(String(k))); }
    return n;
  }
  function link(href, text) { const u = Core.safeHttpUrl(href); return u ? el('a', { href: u, rel: 'noopener noreferrer', target: '_blank' }, text) : document.createTextNode(text); }
  function msg(target, kind, text) { const t = $(target); t.replaceChildren(); if (text) t.append(el('div', { class: kind }, text)); }
  function status(text) { $('status').textContent = text; }
  function pill(text, cls) { return el('span', { class: 'pill' + (cls ? ' ' + cls : '') }, text); }
  function bar(v) { const step = Math.max(0, Math.min(100, Math.round(v / 10) * 10)); return el('div', { class: 'bar', 'aria-hidden': 'true' }, el('span', { class: 'w' + step })); }
  function readFile(file, max) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('No file selected.'));
      if (file.size > max) return reject(new Error(`${file.name} is larger than ${Math.round(max / 1048576)} MB.`));
      const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(new Error(`${file.name} could not be read.`)); r.readAsArrayBuffer(file);
    });
  }
  async function sha256(buf) { try { if (!(window.crypto && crypto.subtle)) return ''; const d = await crypto.subtle.digest('SHA-256', buf); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join(''); } catch { return ''; } }
  function decode(buf) { return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^\uFEFF/, ''); }
  function parseJson(text, name) { try { return JSON.parse(text); } catch { throw new Error(`${name} is not valid JSON${/^\s*</.test(text) ? ' (it looks like an HTML page; download the raw file)' : ''}.`); } }
  function download(name, text, type) { const blob = new Blob([text], { type }); const a = el('a', { download: name }); a.href = URL.createObjectURL(blob); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1500); }
  function invalidate() { state.scored = null; state.focus = null; $('resultsPanel').hidden = true; }
  function updateReady() {
    const ok = !!state.profile && [...state.clusters.values()].some((c) => c.info.kind === 'actor');
    $('analyzeBtn').disabled = !ok;
    status(`${state.profile ? `Assessment ${state.profile.modelVersion || state.profile.source} loaded` : 'No assessment'} · ${state.clusters.size} MISP file(s) loaded`);
  }

  Core.DATASETS.forEach((d) => { const l = Core.datasetLinks(d.file); $('datasetLinks').append(el('tr', null, el('td', null, el('code', null, d.file)), el('td', null, d.need), el('td', null, d.use), el('td', null, link(l.page, 'GitHub page'), ' · ', link(l.raw, 'Raw JSON')))); });
  $('clustersLink').href = Core.REPO + '/tree/main/clusters';
  $('d3fendLink').href = 'https://d3fend.mitre.org/';

  Core.SECTORS.forEach((s, i) => $('sectorBoxes').append(el('label', null, el('input', { type: 'checkbox', 'data-sector': s, id: 'sec' + i }), ' ', s)));
  function syncEditor() {
    const p = state.profile;
    document.querySelectorAll('[data-sector]').forEach((b) => { b.checked = p.sectors.includes(b.dataset.sector); });
    $('countryInput').value = p.countries.join(', ');
    $('attentionSel').value = p.targetedAttention;
    renderProfileSummary(); renderExtraction();
  }
  function readEditor() {
    const p = state.profile;
    p.sectors = [...document.querySelectorAll('[data-sector]')].filter((b) => b.checked).map((b) => b.dataset.sector);
    p.countries = Core.str($('countryInput').value, 500).split(/[,;]/).map((x) => x.trim()).filter(Boolean).slice(0, 30);
    p.targetedAttention = ['Yes', 'No', 'Not sure'].includes($('attentionSel').value) ? $('attentionSel').value : '';
  }
  function renderProfileSummary() {
    const p = state.profile, root = $('profileSummary'); root.replaceChildren();
    const open = p.paths.filter((x) => x.status === 'Open'), reduced = p.paths.filter((x) => x.status === 'Reduced');
    const att = Core.attentionLevel(p);
    root.append(el('ul', { class: 'compact' },
      el('li', null, `Source: ${p.source === 'full' ? `Full assessment export, model ${p.modelVersion}${p.threatProfileUsed ? ' with validated threatProfile' : ''}` : 'CTI Architect export (reduced detail)'}${p.orgName ? ' · ' + p.orgName : ''}`),
      el('li', null, `Attention level used for weighting: ${att === 1 ? 'High' : att ? 'Possible' : 'General'}${p.tpAttention ? ` (wizard: ${p.tpAttention})` : ''}`),
      el('li', null, `Prior incidents: ${p.incidents.join('; ') || 'None recorded'}`),
      el('li', null, `Crown jewels: ${p.crownJewels.join('; ') || 'None marked'}`),
      el('li', null, `Risk paths: ${open.length} open, ${reduced.length} reduced, ${p.paths.length - open.length - reduced.length} closed${p.paths.length ? '' : ' (not available)'}`),
      p.exposedTechniques.length ? el('li', null, `Exposed ATT&CK techniques from the assessment: ${p.exposedTechniques.length}`) : null,
      el('li', null, `Assessment findings feeding the analysis: ${p.signals.length}`),
      p.warnings.length ? el('li', null, el('strong', null, `${p.warnings.length} input warning(s)`), ' — see the extraction details below.') : null));
  }
  function renderExtraction() {
    const p = state.profile;
    const w = $('extractWarnings'); w.replaceChildren();
    if (p.warnings.length) w.append(el('div', { class: 'warning' }, el('strong', null, 'Input warnings'), el('ul', { class: 'compact' }, p.warnings.map((x) => el('li', null, x)))));
    else w.append(el('div', { class: 'success' }, `All recognized fields passed validation against the wizard’s model ${p.modelVersion || ''} schema${p.threatProfileUsed ? ', and the threatProfile agrees with the responses' : ''}.`));
    const t = $('extractTable'); t.replaceChildren();
    t.append(el('table', null, el('thead', null, el('tr', null, ...['Field', 'Value extracted', 'How it is used'].map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', null, p.review.map((r) => el('tr', null, el('td', null, r.field), el('td', null, r.value), el('td', { class: 'small' }, r.use))))));
    const s = $('extractSignals'); s.replaceChildren();
    s.append(el('h4', null, `Findings derived from the assessment (${p.signals.length})`));
    s.append(p.signals.length ? el('ul', { class: 'compact' }, p.signals.map((x) => el('li', null, el('strong', null, x.source + ': '), x.text, ' ', ...Object.keys(x.focus).map((f) => pill(Core.FOCUS[f] ? Core.FOCUS[f].title : f))))) : el('p', { class: 'small' }, 'None.'));
    const ig = $('extractIgnored'); ig.replaceChildren();
    if (p.ignored.length) ig.append(el('h4', null, 'Intentionally not used'), el('ul', { class: 'compact small' }, p.ignored.map((x) => el('li', null, x))));
  }
  $('profileEditor').addEventListener('change', () => { if (state.profile) { readEditor(); renderProfileSummary(); invalidate(); } });

  $('assessmentFile').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    try {
      const buf = await readFile(file, Core.LIMITS.assessmentBytes);
      state.profile = Core.parseAssessment(parseJson(decode(buf), file.name));
      $('profileEditor').hidden = false; syncEditor(); invalidate(); renderDatasets();
      const p = state.profile, wn = p.warnings.length;
      msg('assessmentMsg', wn ? 'warning' : 'success', `Loaded ${file.name}${p.orgName ? ' for ' + p.orgName : ''} (model ${p.modelVersion || p.source}). ${p.review.length} fields extracted, ${p.signals.length} findings derived${p.exposedTechniques.length ? `, ${p.exposedTechniques.length} exposed ATT&CK techniques` : ''}${wn ? `, ${wn} warning(s) — review the extraction details` : ''}.`);
      if (wn) $('extractDetails').open = true;
    } catch (err) { state.profile = null; $('profileEditor').hidden = true; invalidate(); msg('assessmentMsg', 'error', 'Assessment not loaded: ' + err.message); }
    updateReady();
  });

  function renderDatasets() {
    const host = $('datasetTable'); host.replaceChildren();
    const checks = $('galaxyChecks'); checks.replaceChildren();
    if (!state.clusters.size) { host.hidden = true; return; }
    const tb = el('tbody');
    for (const c of state.clusters.values()) tb.append(el('tr', null, el('td', null, c.info.fileName), el('td', null, c.info.name), el('td', null, c.info.kind === 'actor' ? 'Actors' : c.info.kind === 'attack' ? 'ATT&CK techniques' : 'Ignored'), el('td', null, c.info.version || '—'), el('td', null, String(c.info.count)), el('td', null, el('code', { class: 'small' }, c.info.sha256 ? c.info.sha256.slice(0, 16) + '…' : 'n/a'))));
    host.append(el('table', null, el('thead', null, el('tr', null, ...['File', 'Cluster', 'Used as', 'Version', 'Records', 'SHA-256'].map((h) => el('th', { scope: 'col' }, h)))), tb));
    host.hidden = false;
    const res = Core.galaxyChecks(state.clusters.values(), state.profile);
    const probs = res.filter((x) => x.level !== 'note'), notes = res.filter((x) => x.level === 'note');
    if (probs.length) checks.append(el('div', { class: probs.some((x) => x.level === 'error') ? 'error' : 'warning' }, el('ul', { class: 'compact' }, probs.map((x) => el('li', null, x.text)))));
    if (notes.length) checks.append(el('div', { class: 'note' }, el('strong', null, 'Data coverage'), el('ul', { class: 'compact' }, notes.map((x) => el('li', null, x.text)))));
  }
  $('galaxyFiles').addEventListener('change', async (e) => {
    const files = [...e.target.files]; e.target.value = '';
    if (state.clusters.size + files.length > Core.LIMITS.maxFiles) { msg('galaxyMsg', 'error', `Load at most ${Core.LIMITS.maxFiles} files.`); return; }
    const ok = [], bad = []; status('Reading MISP files…');
    for (const f of files) {
      try {
        const buf = await readFile(f, Core.LIMITS.galaxyBytes);
        const parsed = Core.parseCluster(parseJson(decode(buf), f.name), f.name);
        parsed.info.sha256 = await sha256(buf);
        const key = parsed.info.uuid || parsed.info.type || f.name;
        if (state.clusters.has(key)) ok.push(`${f.name} replaced the previously loaded copy.`);
        state.clusters.set(key, parsed);
        ok.push(`${f.name}: ${parsed.info.count} records.`);
      } catch (err) { bad.push(err.message); }
    }
    state.index = null; invalidate(); renderDatasets(); updateReady();
    msg('galaxyMsg', bad.length ? 'error' : 'success', [...bad, ...ok].join(' '));
  });
  $('clearGalaxyBtn').addEventListener('click', () => { state.clusters.clear(); state.index = null; invalidate(); renderDatasets(); msg('galaxyMsg', 'note', 'MISP data unloaded.'); updateReady(); });

  $('analyzeBtn').addEventListener('click', () => {
    try {
      readEditor();
      const opts = { minScore: Core.clampInt($('minScore').value, 0, 100, 30), maxActors: Core.clampInt($('maxActors').value, 5, 200, 25), useDesc: $('useDesc').checked };
      $('minScore').value = opts.minScore; $('maxActors').value = opts.maxActors;
      if (!state.index) state.index = Core.buildIndex([...state.clusters.values()]);
      state.opts = opts;
      state.scored = Core.scoreActors(state.index, state.profile, opts);
      state.focus = Core.recommend(state.profile, state.scored, state.index);
      renderResults();
      msg('analyzeMsg', 'success', `Screened ${state.index.actors.length} merged actor records; ${state.scored.totalMatched} met the threshold; showing ${state.scored.actors.length}.`);
      $('resultsPanel').hidden = false; $('resH').scrollIntoView();
    } catch (err) { msg('analyzeMsg', 'error', 'Analysis failed: ' + err.message); }
  });

  function renderResults() {
    const s = state.scored, idx = state.index, p = state.profile;
    const sum = $('resultsSummary'); sum.replaceChildren();
    const card = (label, value, note) => el('div', { class: 'card' }, el('div', { class: 'small' }, label), el('div', { class: 'big' }, value), note ? el('div', { class: 'small' }, note) : null);
    sum.append(card('Actors listed', String(s.actors.length), `${s.totalMatched} met threshold of ${idx.actors.length} screened`),
      card('Strong relevance', String(s.actors.filter((a) => a.relevance === 'Strong').length)),
      card('Profile', s.attention === 1 ? 'High attention' : s.attention ? 'Possible attention' : 'General', s.attention === 1 ? 'Mission, sector, intake, or wizard profile suggests targeted interest' : s.attention ? 'Targeted interest uncertain; weighted halfway' : 'Opportunistic crime weighted highest'),
      card('Assessment findings used', String(p.signals.length), `${p.warnings.length} input warning(s)`),
      card('Exposed techniques', String(p.exposedTechniques.length), p.exposedTechniques.length ? `${s.actors.filter((a) => a.overlap.length).length} listed actor(s) use one or more` : 'Available with model 4.1 exports'),
      card('ATT&CK techniques loaded', String(idx.attackCount), idx.attackCount ? 'Technique-level mapping enabled' : 'Load mitre-attack-pattern.json and mitre-intrusion-set.json for technique mapping'));
    renderActors('');
    const nm = $('nonMisp'); nm.replaceChildren();
    const src = Core.nonMispSources(p);
    nm.append(src.length ? el('ul', { class: 'compact' }, src.map((x) => el('li', null, el('strong', null, `${x.name} (${x.score}/5): `), x.note))) : el('p', { class: 'small' }, 'No worksheet actor ratings were available.'));
    const fl = $('focusList'); fl.replaceChildren();
    if (!state.focus.length) fl.append(el('p', null, 'No focus areas could be derived. Check that risk paths or matching actors are available.'));
    state.focus.forEach((f, i) => {
      const ctl = f.controls.length ? el('ul', { class: 'compact' }, f.controls.map((c) => el('li', null, `${c.id} ${c.label} `, pill(c.answer, c.answer === 'Yes' ? 'done' : (c.answer === 'No' || c.answer === 'Not sure' || c.answer === 'Not answered') ? 'gap' : '')))) : el('p', { class: 'small' }, 'No matching wizard control.');
      fl.append(el('details', { open: i < 3 ? true : null },
        el('summary', null, `${i + 1}. ${f.title} `, pill(`${f.priority} priority`, f.priority.toLowerCase()), f.d3fendTactics.map((t) => pill('D3FEND ' + t))),
        el('div', { class: 'grid2' },
          el('div', null, el('h4', null, 'General tasks'), el('ul', { class: 'compact' }, f.tasks.map((t) => el('li', null, t))),
            el('h4', null, 'Why this ranks here'), el('ul', { class: 'compact' }, f.drivers.map((d) => el('li', null, d)))),
          el('div', null,
            el('h4', null, 'D3FEND'), f.d3fendTechniques.length ? el('p', null, `${f.d3fendTactics.join(', ')}: ${f.d3fendTechniques.join('; ')}`) : el('p', { class: 'small' }, f.process),
            el('h4', null, 'CIS Controls v8 safeguards (IG1 unless noted)'), el('ul', { class: 'compact' }, f.cis.map((c) => el('li', null, c))),
            el('h4', null, 'NIST CSF 2.0'), el('p', null, f.nistCsf.join(', ')),
            el('h4', null, 'Wizard controls and your answers'), ctl,
            f.techniques.length ? el('div', null, el('h4', null, 'Driving ATT&CK techniques'), el('ul', { class: 'compact' }, f.techniques.map((t) => el('li', null, link(Core.attackUrl(t.id), t.id), t.name ? ` ${t.name}` : '', ' — ', [t.exposure ? `exposed in assessment (${t.exposure})` : '', t.actors ? `used by ${t.actors} listed actor(s)` : ''].filter(Boolean).join('; '))))) : null))));
    });
    const mn = $('methodNotes'); mn.replaceChildren();
    mn.append(el('ul', { class: 'compact' },
      el('li', null, 'Score (0–100) = sector match (40; 20 if found only in description) + geography (20; 10 description, 8 global) + behavior similarity including ATT&CK overlap (25) + actor-type alignment (15).'),
      el('li', null, 'Model 4.1: the threatProfile is validated and cross-checked against the responses. Its MISP sector terms and country names extend matching; its exposed techniques add up to 10 behavior points per actor (gap 2, exposed 1.5, unknown 1 per technique); its behavior weights replace the mapper’s finding-based weights at half weight; its attention level is used if higher than the mapper’s.'),
      el('li', null, 'Behavior similarity also draws on prior incidents, open risk paths, and worksheet ratings above 1. Each contribution is listed in the extraction details.'),
      el('li', null, 'An actor is listed only if it meets the minimum score and has a sector match, or both a behavior and a geography match. Broad words (e.g., “education”) count only in MISP target fields, not descriptions.'),
      el('li', null, 'Records from different MISP clusters linked by “similar” relationships or sharing an exact name are merged (at most one record per cluster).'),
      el('li', null, 'Many actors have sparse or outdated targeting data; absence from this list does not mean an actor is irrelevant. Keyword matching can produce false positives — read the evidence for each actor.'),
      el('li', null, `Behavior weights used: ${Object.entries(s.behaviorWeights).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}.`)));
  }
  function renderActors(filter) {
    const host = $('actorList'); host.replaceChildren();
    const f = filter.trim().toLowerCase();
    const list = state.scored.actors.filter((a) => !f || [a.name, a.type, ...a.synonyms, ...a.sponsor, ...a.country].some((x) => x.toLowerCase().includes(f)));
    if (!list.length) { host.append(el('p', null, state.scored.actors.length ? 'No listed actor matches the filter.' : 'No actors met the threshold. Lower the minimum score, enable description matching, or check the sectors and countries in the profile.')); return; }
    list.forEach((a) => {
      const rank = state.scored.actors.indexOf(a) + 1;
      const ev = (label, items) => el('li', null, el('strong', null, label + ': '), items.length ? items.join('; ') : 'No match');
      host.append(el('details', null,
        el('summary', null, `${rank}. ${a.name} — ${a.score} `, pill(a.relevance, a.relevance === 'Strong' ? 'high' : a.relevance === 'Moderate' ? 'medium' : 'low'), pill(a.type), a.overlap.length ? pill(`${a.overlap.length} exposed technique(s)`, 'gap') : null),
        bar(a.score),
        el('p', { class: 'small' }, `Sector ${a.breakdown.sector} · Geography ${a.breakdown.geo} · Behavior ${a.breakdown.behavior} (incl. technique overlap ${a.breakdown.techniqueOverlap}) · Type ${a.breakdown.type} · Sources: ${a.clusters.join(', ')}`),
        el('ul', { class: 'compact' }, ev('Sector', a.evidence.sector), ev('Geography', a.evidence.geo), ev('Behavior', a.evidence.behavior), a.evidence.techniques.length ? ev('Technique overlap', a.evidence.techniques) : null, el('li', null, el('strong', null, 'Type: '), a.evidence.type)),
        a.synonyms.length ? el('p', null, el('strong', null, 'Also known as: '), a.synonyms.slice(0, 20).join(', ')) : null,
        a.sponsor.length || a.country.length ? el('p', null, el('strong', null, 'Suspected sponsor / origin (per MISP): '), [...a.sponsor, ...a.country].join(', ')) : null,
        a.techniques.length ? el('p', null, el('strong', null, `ATT&CK techniques (${a.techniques.length}): `), ...a.techniques.slice(0, 25).flatMap((t, i) => [i ? ', ' : '', link(Core.attackUrl(t.id), t.id)]), a.techniques.length > 25 ? ' …' : '') : null,
        a.description ? el('p', { class: 'small' }, a.description.length > 900 ? a.description.slice(0, 900) + '…' : a.description) : null,
        a.refs.length ? el('div', null, el('strong', null, 'References: '), el('ul', { class: 'compact' }, a.refs.slice(0, 6).map((r) => el('li', null, link(r, r))))) : null));
    });
  }
  $('actorFilter').addEventListener('input', (e) => { if (state.scored) renderActors(Core.str(e.target.value, 100)); });

  const stamp = () => new Date().toISOString().slice(0, 10);
  $('exportJsonBtn').addEventListener('click', () => { if (state.scored) download(`npo-threat-actors-${stamp()}.json`, JSON.stringify(Core.resultsJson(state), null, 2), 'application/json'); });
  $('exportCsvBtn').addEventListener('click', () => { if (state.scored) download(`npo-threat-actors-${stamp()}.csv`, '\uFEFF' + Core.actorsCsv(state.scored.actors), 'text/csv'); });
  $('printBtn').addEventListener('click', () => { document.querySelectorAll('#actorList details,#focusList details').forEach((d) => { d.open = true; }); window.print(); });
  updateReady();
}

if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initUI); else initUI(); }
if (typeof module !== 'undefined' && module.exports) module.exports = Core;
