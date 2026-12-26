/**
 * SOC in a Box - Grouped Application Registry
 * Organized by KC2600 Non-Profit Security ISAC Pillars
 */
const SYSTEM_APPS = {
    "Threat Intelligence": [
        {
            id: 'stix-viz',
            title: 'STIX Visualizer',
            url: 'https://tools.kc2600.com/timesavers/soc_in_a_box/tools/stix-viz/index.html',
            icon: '🕸️'
        },
        {
            id: 'attack',
            title: 'MITRE ATT&CK Navigator',
            url: 'https://tools.kc2600.com/threat-intel/attack/index.html',
            icon: '🎯'
        },
        {
            id: 'cti-assistant',
            title: 'CTI Assistant',
            url: 'https://tools.kc2600.com/threat-intel/cti_assistant/index.html',
            icon: '🧠'
        },
        {
            id: 'cti-project-bridge',
            title: 'CTI Project Bridge',
            url: 'https://tools.kc2600.com/threat-intel/CTI_Project_Bridge/index.html',
            icon: '🌉'
        },
        {
            id: 'cti-requirements',
            title: 'CTI Requirements',
            url: 'https://tools.kc2600.com/threat-intel/cti_requirements/index.html',
            icon: '📋'
        },
        {
            id: 'cti-workbench-wizard',
            title: 'CTI Workbench Wizard',
            url: 'https://tools.kc2600.com/threat-intel/cti_workbench_wizard/index.html',
            icon: '🧙'
        },
        {
            id: 'cyber-kill-chain-planner',
            title: 'Cyber Kill Chain Planner',
            url: 'https://tools.kc2600.com/threat-intel/cyber_kill_chain_planner/index.html',
            icon: '⛓️'
        },
        {
            id: 'fileioc',
            title: 'FileIoC Extractor',
            url: 'https://tools.kc2600.com/threat-intel/fileioc/index.html',
            icon: '🔬'
        },
        {
            id: 'ip-enrichment',
            title: 'IP Enrichment',
            url: 'https://tools.kc2600.com/threat-intel/ip_enrichment/index.html',
            icon: '🌐'
        },
        {
            id: 'stix-palette',
            title: 'STIX Palette',
            url: 'https://tools.kc2600.com/threat-intel/stix_palette/index.html',
            icon: '🎨'
        }
    ],
    "Incident Response": [
        {
            id: 'fema-ics',
            title: 'FEMA ICS Forms',
            url: 'https://tools.kc2600.com/timesavers/soc_in_a_box/tools/ics-forms/index.html',
            icon: '📝'
        },
        {
            id: 'deepbluejs',
            title: 'DeepBlueJS Triage',
            url: 'https://tools.kc2600.com/response/DeepBlueJS/index.html',
            icon: '🟦'
        },
        {
            id: 'email',
            title: 'Email Header Analyzer',
            url: 'https://tools.kc2600.com/response/email/index.html',
            icon: '✉️'
        },
        {
            id: 'fema-ics-app',
            title: 'FEMA ICS Planner',
            url: 'https://tools.kc2600.com/response/fema_ics/index.html',
            icon: '🏛️'
        },
        {
            id: 'fema-tabletop',
            title: 'FEMA Tabletop',
            url: 'https://tools.kc2600.com/response/fema_tabletop/index.html',
            icon: '🎲'
        },
        {
            id: 'incident-investigation-workbench',
            title: 'Incident Investigation Workbench',
            url: 'https://tools.kc2600.com/response/incident-investigation-workbench/index.html',
            icon: '🕵️'
        },
        {
            id: 'logsculpt',
            title: 'LogSculpt',
            url: 'https://tools.kc2600.com/response/logsculpt/index.html',
            icon: '📜'
        },
        {
            id: 'datamap-sculpt',
            title: 'DataMap Sculpt',
            url: 'https://tools.kc2600.com/response/datamap_sculpt/index.html',
            icon: '🗺️'
        },
        {
            id: 'nist-ir',
            title: 'NIST IR Guide',
            url: 'https://tools.kc2600.com/response/nist_ir/index.html',
            icon: '📘'
        },
        {
            id: 'packet-viewer',
            title: 'Packet Viewer',
            url: 'https://tools.kc2600.com/response/packet_viewer/index.html',
            icon: '📦'
        },
        {
            id: 'postmortem',
            title: 'Postmortem & RCA',
            url: 'https://tools.kc2600.com/response/postmortem/index.html',
            icon: '🩹'
        },
        {
            id: 'yara-sigma-edit',
            title: 'YARA / Sigma Editor',
            url: 'https://tools.kc2600.com/response/yara_sigma_edit/index.html',
            icon: '🛡️'
        }
    ],
    "Risk & Compliance": [
        {
            id: 'audit-buddy',
            title: 'Audit Buddy',
            url: 'https://tools.kc2600.com/risk-compliance/audit_buddy/index.html',
            icon: '✅'
        },
        {
            id: 'bsc',
            title: 'Balanced Scorecard',
            url: 'https://tools.kc2600.com/risk-compliance/bsc/index.html',
            icon: '📊'
        },
        {
            id: 'jvat',
            title: 'JVAT Risk Scoring',
            url: 'https://tools.kc2600.com/risk-compliance/jvat/index.html',
            icon: '⚖️'
        },
        {
            id: 'npo-riskassessment',
            title: 'NPO Risk Assessment',
            url: 'https://tools.kc2600.com/risk-compliance/npo_riskassessment/index.html',
            icon: '🎗️'
        },
        {
            id: 'pentest-scope-planner',
            title: 'Pentest Scope Planner',
            url: 'https://tools.kc2600.com/timesavers/pentest-scope-planner/index.html',
            icon: '🎯'
        },
        {
            id: 'persona-conflict-map',
            title: 'Persona Conflict Map',
            url: 'https://tools.kc2600.com/risk-compliance/persona_conflict_map/index.html',
            icon: '🎭'
        },
        {
            id: 'policy-wizard',
            title: 'Policy Wizard',
            url: 'https://tools.kc2600.com/risk-compliance/policy_wizard/index.html',
            icon: '📜'
        },
        {
            id: 'risk-register',
            title: 'Risk Register',
            url: 'https://tools.kc2600.com/risk-compliance/risk_register/index.html',
            icon: '📒'
        },
        {
            id: 'sbom',
            title: 'SBOM Inspector',
            url: 'https://tools.kc2600.com/risk-compliance/sbom/index.html',
            icon: '🧱'
        },
        {
            id: 'stig-scap-buddy',
            title: 'STIG / SCAP Buddy',
            url: 'https://tools.kc2600.com/risk-compliance/stig_scap_buddy/index.html',
            icon: '🔒'
        }
    ],
    "Governance & Project Management": [
        {
            id: 'checklist',
            title: 'Checklist',
            url: 'https://tools.kc2600.com/pm-ops/checklist/index.html',
            icon: '☑️'
        },
        {
            id: 'leader-dashboard',
            title: 'Leader Dashboard',
            url: 'https://tools.kc2600.com/pm-ops/leader_dashboard/index.html',
            icon: '📡'
        },
        {
            id: 'offline-org-manager',
            title: 'Offline Org Manager',
            url: 'https://tools.kc2600.com/pm-ops/offline_org_manager/index.html',
            icon: '👥'
        },
        {
            id: 'project-buddy',
            title: 'Project Buddy',
            url: 'https://tools.kc2600.com/pm-ops/project_buddy/index.html',
            icon: '🗂️'
        },
        {
            id: 'project-cost-calc',
            title: 'Project Cost Calc',
            url: 'https://tools.kc2600.com/pm-ops/project_cost_calc/index.html',
            icon: '💵'
        },
        {
            id: 'project-portfolio-eval',
            title: 'Project Portfolio Eval',
            url: 'https://tools.kc2600.com/pm-ops/project_portfolio_eval/index.html',
            icon: '📈'
        },
        {
            id: 'raci-matrix',
            title: 'RACI Matrix',
            url: 'https://tools.kc2600.com/pm-ops/RACI_matrix/index.html',
            icon: '🧮'
        },
        {
            id: 'wbs-assistant',
            title: 'WBS Assistant',
            url: 'https://tools.kc2600.com/pm-ops/WBS_assistant/index.html',
            icon: '🌿'
        },
        {
            id: 'wbs-gantt',
            title: 'WBS Gantt',
            url: 'https://tools.kc2600.com/pm-ops/WBS_gantt/index.html',
            icon: '📅'
        },
        {
            id: 'wbs-precidence',
            title: 'WBS Precedence',
            url: 'https://tools.kc2600.com/pm-ops/WBS_precidence/index.html',
            icon: '🔀'
        },
        {
            id: 'worklog-tracker',
            title: 'Worklog Tracker',
            url: 'https://tools.kc2600.com/pm-ops/worklog-tracker/index.html',
            icon: '⏱️'
        }
    ],
    "Network & Operations": [
        {
            id: 'gis',
            title: 'GIS Mapping',
            url: 'https://tools.kc2600.com/timesavers/gis/index.html',
            icon: '🌍'
        },
        {
            id: 'network-map',
            title: 'Network Map',
            url: 'https://tools.kc2600.com/timesavers/network_map/index.html',
            icon: '🖧'
        },
        {
            id: 'sentinelflow',
            title: 'SentinelFlow',
            url: 'https://tools.kc2600.com/timesavers/sentinelflow/index.html',
            icon: '🔄'
        },
        {
            id: 'soc-automation-matrix',
            title: 'SOC Automation Matrix',
            url: 'https://tools.kc2600.com/timesavers/soc_automation_matrix/index.html',
            icon: '⚙️'
        },
        {
            id: 'soc-in-a-box',
            title: 'SOC in a Box',
            url: 'https://tools.kc2600.com/labs-general/soc_in_a_box/index.html',
            icon: '🖥️'
        },
        {
            id: 'ssdp',
            title: 'SSDP Manual & Wizard',
            url: 'https://tools.kc2600.com/timesavers/ssdp/index.html',
            icon: '📐'
        }
    ],
    "Community & Media": [
        {
            id: 'con-scroller',
            title: 'Con Scroller',
            url: 'https://tools.kc2600.com/timesavers/con_scroller/index.html',
            icon: '📺'
        },
        {
            id: 'media',
            title: 'Media Player',
            url: 'https://tools.kc2600.com/labs-general/media/index.html',
            icon: '🎬'
        },
        {
            id: 'media-recorder',
            title: 'Media Recorder',
            url: 'https://tools.kc2600.com/labs-general/media_recorder/index.html',
            icon: '🎙️'
        },
        {
            id: 'scorm-editor',
            title: 'SCORM Editor',
            url: 'https://tools.kc2600.com/labs-general/scorm_editor/index.html',
            icon: '✏️'
        },
        {
            id: 'scorm-player',
            title: 'SCORM Player',
            url: 'https://tools.kc2600.com/labs-general/scorm_player/index.html',
            icon: '▶️'
        }
    ],
    "Utilities": [
        {
            id: 'notepad',
            title: 'Notepad',
            url: 'internal:notepad',
            icon: '🗒️'
        },
        {
            id: 'biblio-buddy',
            title: 'Biblio Buddy',
            url: 'https://tools.kc2600.com/labs-general/biblio_buddy/index.html',
            icon: '📚'
        },
        {
            id: 'browser-storage',
            title: 'Browser Storage',
            url: 'https://tools.kc2600.com/labs-general/browser_storage/index.html',
            icon: '💾'
        },
        {
            id: 'feep',
            title: 'Feep',
            url: 'https://tools.kc2600.com/timesavers/feep/index.html',
            icon: '🔧'
        },
        {
            id: 'framescope',
            title: 'FrameScope',
            url: 'https://tools.kc2600.com/labs-general/framescope/index.html',
            icon: '🖼️'
        },
        {
            id: 'inkpad',
            title: 'Inkpad',
            url: 'https://tools.kc2600.com/labs-general/inkpad/index.html',
            icon: '✒️'
        },
        {
            id: 'prompt-buddy',
            title: 'Prompt Buddy',
            url: 'https://tools.kc2600.com/labs-general/prompt_buddy/index.html',
            icon: '💬'
        },
        {
            id: 'solitare',
            title: 'Solitaire',
            url: 'https://tools.kc2600.com/timesavers/solitare/index.html',
            icon: '🃏'
        },
        {
            id: 'time-date',
            title: 'Time & Date',
            url: 'https://tools.kc2600.com/labs-general/time_date/index.html',
            icon: '🕒'
        },
        {
            id: 'zettle',
            title: 'Zettle',
            url: 'https://tools.kc2600.com/labs-general/zettle/index.html',
            icon: '🗂️'
        }
    ]
};
