export type CatalogCategory =
  | 'All'
  | 'Healthcare'
  | 'Education & Web'
  | 'Trades & Industrial'
  | 'Fleets & Franchises'
  | 'Gov & Benefits';

export interface VerifiedColumnSpec {
  id: string;
  label: string;
  group: 'Company Structure' | 'Live Web & Tech' | 'Growth & Timing Signals';
  hint: string;
}

export interface VerticalBlueprint {
  slug: string;
  category: Exclude<CatalogCategory, 'All'>;
  badge: string;
  title: string;
  whoBuys: string;
  vitals: {
    marketScale: string;
    verifiedScope: string;
    delivery: string;
  };
  whatToolsMiss: string;
  mondayTrigger: string;
  defaultColumns: string[];
  starterPrompt: string;
}

export const CATALOG_CATEGORIES: CatalogCategory[] = [
  'All',
  'Healthcare',
  'Education & Web',
  'Trades & Industrial',
  'Fleets & Franchises',
  'Gov & Benefits',
];

export const VERIFIED_COLUMNS: VerifiedColumnSpec[] = [
  // Company Structure
  {
    id: 'parent_grouping',
    label: 'True Parent-Company Grouping',
    group: 'Company Structure',
    hint: 'Merges local sites and LLCs cleanly under one parent company.',
  },
  {
    id: 'site_count',
    label: 'Verified Location / Site Count',
    group: 'Company Structure',
    hint: 'Exact active clinic, branch, plant, or store count.',
  },
  {
    id: 'ownership_type',
    label: 'Independent vs. PE / Chain Ownership',
    group: 'Company Structure',
    hint: 'Separates family-owned operators from national chains and PE rollups.',
  },
  {
    id: 'operating_territory',
    label: 'Operating States & Service Territory',
    group: 'Company Structure',
    hint: 'Verified state footprint beyond a single HQ address.',
  },
  {
    id: 'domain_leadership',
    label: 'Verified Domain & Leadership Page',
    group: 'Company Structure',
    hint: 'Clean company website plus public team or leadership URL.',
  },
  {
    id: 'buyer_titles',
    label: 'Target Buyer Titles to Reach',
    group: 'Company Structure',
    hint: 'Mapped role titles ready for your CRM or email finder.',
  },

  // Live Web & Tech
  {
    id: 'live_software',
    label: 'Live Software / ATS Detected',
    group: 'Live Web & Tech',
    hint: 'Exact hiring, HR, LMS, or core platform detected on live pages.',
  },
  {
    id: 'active_status',
    label: 'Active vs. Closed Business Status',
    group: 'Live Web & Tech',
    hint: 'Confirms the organization is open and operating today.',
  },
  {
    id: 'commercial_focus',
    label: 'Commercial vs. Residential Focus',
    group: 'Live Web & Tech',
    hint: 'Filters out solo residential operators from true commercial firms.',
  },
  {
    id: 'hiring_volume',
    label: 'Active Open-Role Volume',
    group: 'Live Web & Tech',
    hint: 'Live count of open positions spotted on career pages.',
  },
  {
    id: 'specialty_brand_mix',
    label: 'Specialty or Brand Portfolio Mix',
    group: 'Live Web & Tech',
    hint: 'Clinical specialties, trade classes, or multi-brand franchise mix.',
  },

  // Growth & Timing Signals
  {
    id: 'metro_permits',
    label: 'Recent Major-Metro Permits',
    group: 'Growth & Timing Signals',
    hint: 'Active commercial buildout and expansion permits in major U.S. metros.',
  },
  {
    id: 'fleet_unit_count',
    label: 'Active Fleet / Unit Count',
    group: 'Growth & Timing Signals',
    hint: 'Verified commercial power units, drivers, or franchise units.',
  },
  {
    id: 'verified_headcount',
    label: 'Verified Employee Headcount',
    group: 'Growth & Timing Signals',
    hint: 'Audited employee counts rather than guessed profile ranges.',
  },
  {
    id: 'benefits_broker',
    label: 'Current Benefits Broker & Renewal Month',
    group: 'Growth & Timing Signals',
    hint: 'Active broker/advisor, plan funding type, and renewal window.',
  },
  {
    id: 'public_awards',
    label: 'Recent Federal / Public Awards',
    group: 'Growth & Timing Signals',
    hint: 'Active public-sector contracts, award value, and agency buyers.',
  },
  {
    id: 'expiring_contracts',
    label: 'Expiring Government Contracts',
    group: 'Growth & Timing Signals',
    hint: 'Upcoming contract re-compete windows in the next 6–18 months.',
  },
  {
    id: 'license_class',
    label: 'Active State License Class',
    group: 'Growth & Timing Signals',
    hint: 'Verified state trade or professional license status and class.',
  },
  {
    id: 'compliance_triggers',
    label: 'Safety & Compliance Triggers',
    group: 'Growth & Timing Signals',
    hint: 'Recent facility inspections, safety updates, or regulatory filings.',
  },
  {
    id: 'ownership_shifts',
    label: 'Recent Acquisitions & Ownership Shifts',
    group: 'Growth & Timing Signals',
    hint: 'Flags new buyouts, mergers, or new-location expansions weekly.',
  },
];

export const VERIFIED_COLUMNS_BY_ID: Record<string, VerifiedColumnSpec> = Object.fromEntries(
  VERIFIED_COLUMNS.map((c) => [c.id, c]),
);

export const VERTICAL_CATALOG: VerticalBlueprint[] = [
  {
    slug: 'healthcare',
    category: 'Healthcare',
    badge: 'Multi-Location Healthcare',
    title: 'Independent medical, dental, and therapy groups',
    whoBuys: 'For healthcare SaaS, billing, compliance, ABA/therapy tools, and medical supply teams',
    vitals: {
      marketScale: '18,000+ independent multi-site groups',
      verifiedScope: 'Parent group · Site count · Ownership',
      delivery: '14 days · Synced weekly',
    },
    whatToolsMiss:
      'Generic lead exports list one 8-clinic practice 8 separate times under local LLC names and mix independent groups with national hospital chains.',
    mondayTrigger:
      'Independent group opens a new clinic location or gets acquired—synced automatically so reps focus on active fits.',
    defaultColumns: [
      'parent_grouping',
      'site_count',
      'ownership_type',
      'specialty_brand_mix',
      'domain_leadership',
    ],
    starterPrompt:
      'Independent medical, dental, or outpatient therapy groups (3–25 locations) grouped under their true parent company, excluding national hospital chains.',
  },
  {
    slug: 'tech-stack',
    category: 'Education & Web',
    badge: 'Live Web & Tech-Stack Scans',
    title: 'K-12 school districts and niche employers by live software',
    whoBuys: 'For vertical SaaS, HR/recruiting platforms, edtech, and RevOps teams',
    vitals: {
      marketScale: '13,000+ districts & niche orgs',
      verifiedScope: 'Live software · Active status · Careers link',
      delivery: '14 days · Synced weekly',
    },
    whatToolsMiss:
      'Standard databases mislabel public districts, include closed organizations, and guess outdated HR or ATS tools from stale tags.',
    mondayTrigger:
      'District switches its live career portal to a new ATS or opens a hiring surge—pushed to HubSpot or Clay every Monday.',
    defaultColumns: [
      'live_software',
      'active_status',
      'hiring_volume',
      'domain_leadership',
      'buyer_titles',
    ],
    starterPrompt:
      'U.S. K-12 school districts or niche multi-site employers with their live hiring/ATS software detected directly from career pages and verified active status.',
  },
  {
    slug: 'trades',
    category: 'Trades & Industrial',
    badge: 'Commercial Trades & Permits',
    title: 'Commercial contractors and active expansion permits',
    whoBuys: 'For construction tech, equipment suppliers, commercial insurance, and field-service SaaS',
    vitals: {
      marketScale: '45,000+ commercial operators',
      verifiedScope: 'License class · Commercial focus · Permits',
      delivery: '14 days · Synced weekly',
    },
    whatToolsMiss:
      'Standard contact tools lump solo residential handymen together with 80-truck commercial HVAC, electrical, and roofing contractors.',
    mondayTrigger:
      'Major-metro commercial facility files an expansion permit or licensed contractor opens a new branch territory.',
    defaultColumns: [
      'license_class',
      'commercial_focus',
      'metro_permits',
      'operating_territory',
      'domain_leadership',
    ],
    starterPrompt:
      'Licensed commercial HVAC, electrical, roofing, or mechanical contractors with multi-branch operations and recent commercial permits across major U.S. metros.',
  },
  {
    slug: 'fleets',
    category: 'Fleets & Franchises',
    badge: 'Regional Truck Fleets & Freight',
    title: 'Active commercial fleets and regional freight carriers',
    whoBuys: 'For telematics, fleet insurance, fuel/fintech, dispatch software, and commercial brokers',
    vitals: {
      marketScale: '30,000+ mid-size active fleets',
      verifiedScope: 'Power units · Cargo type · Safety triggers',
      delivery: '14 days · Synced weekly',
    },
    whatToolsMiss:
      'Generic lists mix single-truck owner-operators with 150-unit regional carriers and fail to show real fleet growth or compliance needs.',
    mondayTrigger:
      'Regional carrier adds new power units, opens new operating authority, or logs a compliance inspection trigger.',
    defaultColumns: [
      'fleet_unit_count',
      'operating_territory',
      'compliance_triggers',
      'ownership_shifts',
      'domain_leadership',
    ],
    starterPrompt:
      'Active regional commercial truck fleets (15–250 power units) with verified operating status, fleet size, cargo focus, and recent growth or compliance signals.',
  },
  {
    slug: 'govcon',
    category: 'Gov & Benefits',
    badge: 'Federal & Public Contractors',
    title: 'Active government contractors with live awards and renewals',
    whoBuys: 'For govtech SaaS, cybersecurity compliance, proposal firms, and defense staffing teams',
    vitals: {
      marketScale: '60,000+ active award holders',
      verifiedScope: 'Award value · Expiring dates · Industry codes',
      delivery: '14 days · Synced weekly',
    },
    whatToolsMiss:
      'Standard B2B databases cannot tell who actually won a recent contract, which awards expire next year, or which certifications are active.',
    mondayTrigger:
      'Mid-market contractor wins a new multi-year award or enters a 12-month contract renewal window.',
    defaultColumns: [
      'public_awards',
      'expiring_contracts',
      'specialty_brand_mix',
      'domain_leadership',
      'buyer_titles',
    ],
    starterPrompt:
      'Active U.S. federal contractors with verified recent contract awards, upcoming expiring contracts, active industry codes, and clean domains.',
  },
  {
    slug: 'benefits-hr',
    category: 'Gov & Benefits',
    badge: 'Mid-Market Employers (Benefits & HR)',
    title: 'Audited mid-market employers by headcount, broker, and renewal date',
    whoBuys: 'For benefits brokers, HR/payroll SaaS, PEOs, and retirement advisors',
    vitals: {
      marketScale: '85,000+ mid-market employers',
      verifiedScope: 'Audited headcount · Current broker · Renewal',
      delivery: '14 days · Synced weekly',
    },
    whatToolsMiss:
      'Lead tools guess wildly on company size and never show who currently brokers an employer’s health or retirement plan—or when it renews.',
    mondayTrigger:
      'Target employer crosses 100+ verified employees or enters its 120-day pre-renewal window.',
    defaultColumns: [
      'verified_headcount',
      'benefits_broker',
      'operating_territory',
      'domain_leadership',
      'buyer_titles',
    ],
    starterPrompt:
      'Mid-market U.S. employers (75–1,000 verified employees) with current benefits broker, plan funding type, renewal window, and verified company domains.',
  },
  {
    slug: 'industrial',
    category: 'Trades & Industrial',
    badge: 'Industrial, Cold-Storage & Manufacturing',
    title: 'Multi-site plants, warehouses, and cold-storage operators',
    whoBuys: 'For industrial SaaS, EHS compliance, automation, logistics brokers, and energy teams',
    vitals: {
      marketScale: '22,000+ multi-facility operators',
      verifiedScope: 'Facility count · Permits · Safety filings',
      delivery: '14 days · Synced weekly',
    },
    whatToolsMiss:
      'Broad directories lump corporate holding companies with single local warehouses and miss active facility expansions entirely.',
    mondayTrigger:
      'Regional manufacturer or cold-storage operator files an expansion permit or logs a facility inspection update.',
    defaultColumns: [
      'parent_grouping',
      'site_count',
      'metro_permits',
      'compliance_triggers',
      'domain_leadership',
    ],
    starterPrompt:
      'Multi-facility manufacturing, warehousing, and cold-storage operators grouped under their parent company with verified site counts and expansion permits.',
  },
  {
    slug: 'franchises',
    category: 'Fleets & Franchises',
    badge: 'Multi-Unit Franchises & Hospitality',
    title: 'Multi-unit franchisee groups and regional hospitality operators',
    whoBuys: 'For restaurant tech, POS/payments, facilities maintenance, commercial lenders, and agencies',
    vitals: {
      marketScale: '25,000+ multi-unit operator groups',
      verifiedScope: 'Unit count · Brand portfolio · New openings',
      delivery: '14 days · Synced weekly',
    },
    whatToolsMiss:
      'Standard databases confuse corporate franchisors with the actual regional franchisee groups who own 10–100 local locations and sign vendor checks.',
    mondayTrigger:
      'Regional franchisee opens new locations, acquires units from another operator, or adds a new brand.',
    defaultColumns: [
      'parent_grouping',
      'fleet_unit_count',
      'ownership_type',
      'specialty_brand_mix',
      'ownership_shifts',
    ],
    starterPrompt:
      'Multi-unit franchisee groups and regional hospitality operators (5–150 units) separated from corporate franchisors, with brand mix and new openings.',
  },
];

export function getVerticalBySlug(slug: string | null | undefined): VerticalBlueprint | undefined {
  if (!slug) return undefined;
  return VERTICAL_CATALOG.find((v) => v.slug === slug);
}
