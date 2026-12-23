export type RevenueSystemSlug =
  | "acquisition-engine"
  | "target-market-database"
  | "outbound-engine"
  | "ai-workflows";

export interface RevenueSystem {
  slug: RevenueSystemSlug;
  number: string;
  title: string;
  headline: string;
  summary: string;
  tag: string;
  deliverables: string[];
}

export interface OfferComponent {
  num: string;
  title: string;
  desc: string;
}

export interface OfferMonthlyBucket {
  title: string;
  price?: string;
  desc: string;
}

export interface ProductizedOffer {
  id: "acquisition-engine" | "full-revenue-engine";
  number: string;
  badge: string;
  name: string;
  subtitle: string;
  part1Label: string;
  part1Meta: string;
  components: OfferComponent[];
  part2Label: string;
  part2Meta: string;
  monthlyBuckets: OfferMonthlyBucket[];
  whoItFits: string;
  ctaLabel: string;
  ctaHref: string;
  buildPrice: string;
  buildTiming: string;
  monthlyPrice: string;
  monthlyTerm: string;
  handoverNote?: string;
}

export interface LiveProofItem {
  num: string;
  title: string;
  desc: string;
}

export const LIVE_PROOF_CASE_STUDY = {
  eyebrow: "Live Production Proof",
  headline: "Inspect an owned system running live today.",
  summary:
    "We built and operate the owned site, qualification funnel, traffic radar, and social tracking stack behind scottleese.com.",
  domain: "scottleese.com",
  url: "https://scottleese.com",
  highlights: [
    {
      num: "01",
      title: "Custom Site & Branded /links Hub",
      desc: "Fast owned pages replace third-party link tools. Every social click stays tracked on the client domain.",
    },
    {
      num: "02",
      title: "Qualified Booking Funnel & Recovery",
      desc: "Filters poor-fit callers before the calendar and sends plain-text drop-off notes automatically.",
    },
    {
      num: "03",
      title: "First-Party Traffic Radar",
      desc: "Strips bot hits, surfaces returning company networks, and measures real page dwell in private.",
    },
    {
      num: "04",
      title: "Cross-Channel Social Tracker",
      desc: "Tracks reach across YouTube, LinkedIn, TikTok, and Instagram with 1-click campaign links.",
    },
  ] as LiveProofItem[],
};

export const REVENUE_SYSTEMS: RevenueSystem[] = [
  {
    slug: "acquisition-engine",
    number: "01",
    title: "Autonomous Paid Acquisition Engine",
    headline: "Turn cold ad spend into qualified calls inside accounts you own.",
    summary:
      "We install your qualification funnel, ad creatives, split-pixel Meta/LinkedIn tracking, and 72-hour show-up sequence. Daily and weekly routines optimize every dollar.",
    tag: "Live in 14–21 days · 1-click human approvals",
    deliverables: [
      "Unit-economics and buyer-awareness blueprint tying LTV straight to target cost per booked call",
      "Qualification funnel built on owned Next.js or a client-owned Perspective workspace",
      "Split-pixel Meta CAPI firing strictly on qualified bookings—never blank clicks",
      "Angle-isolated static test suite, paused ABO launch, and plain-text 72-hour show-up sequence",
    ],
  },
  {
    slug: "target-market-database",
    number: "02",
    title: "Target Market Database",
    headline: "Every company that can buy from you, mapped and refreshed weekly.",
    summary:
      "Own the verified account data shared lead vendors miss. We roll up parent companies from live public filings and sync changes straight to your CRM.",
    tag: "Replaces rented vendor lists · Synced weekly to CRM",
    deliverables: [
      "Full map of your addressable market grouped cleanly under true parent companies",
      "Custom buyer signals verified from live public records with direct proof links",
      "Weekly change sync flagging new locations, hiring surges, and expansion triggers",
      "Zero personal PII stored on our servers—clean client-owned CRM delivery",
    ],
  },
  {
    slug: "outbound-engine",
    number: "03",
    title: "Owned Outbound Engine",
    headline: "Protected outreach tied to real buying signals.",
    summary:
      "Connected straight to your live target market database. We warm dedicated domains inside your accounts and route positive replies onto your sales calendar.",
    tag: "Your sending domains · Built for steady pipeline",
    deliverables: [
      "Dedicated sending domains and warmed accounts owned outright by your company",
      "Signal-timed outreach referencing real market changes instead of generic templates",
      "Reply handling and warm handoff routed directly to your team calendar",
      "Weekly message testing measured strictly by qualified meetings booked",
    ],
  },
  {
    slug: "ai-workflows",
    number: "04",
    title: "Custom AI Workflows & Agents",
    headline: "Cut hours of manual call prep, reporting, and founder content.",
    summary:
      "Purpose-built AI workflows wired to your CRM, calendar, and data. Every outgoing draft waits for your 1-click approval before anything sends.",
    tag: "Connected to your tools · 1-click approvals & team training",
    deliverables: [
      "Automatic 1-page prospect briefs delivered before every qualified sales call",
      "Voice-trained founder posts, newsletters, and follow-up drafts queued for approval",
      "Weekly executive performance decks tied to real booked calls and closed revenue",
      "Clear playbooks and team training so your operators keep building on top",
    ],
  },
];

export const PRODUCTIZED_OFFERS: ProductizedOffer[] = [
  {
    id: "acquisition-engine",
    number: "Core Offer",
    badge: "14–21 Days to Live",
    name: "Autonomous Acquisition Engine",
    subtitle:
      "You bring the offer and buyer stage. We install and run your qualification funnel, creatives, campaigns, tracking, and follow-up inside accounts you own.",
    part1Label: "Part 1 · Setup Sprint (One-Time Build)",
    part1Meta: "$7,500–$10,000 · 14–21 days",
    components: [
      {
        num: "01",
        title: "Unit-Economics & Awareness Blueprint",
        desc: "Maps your LTV, close rate, and buyer awareness stage so we pick the right funnel and target cost per booked call.",
      },
      {
        num: "02",
        title: "Owned Qualification Funnel",
        desc: "Mobile-first quiz or VSL booking funnel built on owned Next.js or client-owned Perspective. Filters poor-fit callers upfront.",
      },
      {
        num: "03",
        title: "Split-Pixel Meta CAPI & Tracking",
        desc: "Fires conversion events strictly on qualified bookings—never blank form clicks. Keeps ad algorithms focused on real buyers.",
      },
      {
        num: "04",
        title: "Angle-Isolated Creative Suite & ABO Launch",
        desc: "Fast native statics test your top buyer promises first. Launched PAUSED in clean ABO ad sets with Advantage+ noise turned off.",
      },
      {
        num: "05",
        title: "72-Hour Show-Up Sequence",
        desc: "72-hour rolling calendar cap, 5-minute 'Reply Yes' plain-text confirmation, and proof drips that stop the moment someone books.",
      },
      {
        num: "06",
        title: "Traffic Radar & Closed-Won Attribution",
        desc: "Joins hidden ad IDs, First-Party Traffic Radar, show rates, and closed revenue so we optimize on Cost-per-Show and MER.",
      },
    ],
    part2Label: "Part 2 · Ongoing Autonomous Ops",
    part2Meta: "$3,500–$5,000/mo · 90-day minimum",
    monthlyBuckets: [
      {
        title: "Daily 8:00 AM Ad Guardrail",
        desc: "Checks every ad against your 2x target CPA ceiling and flags winners. Suggests pauses for your 1-click approval—never raises spend alone.",
      },
      {
        title: "Weekly Funnel A/B Tests",
        desc: "Finds your sharpest drop-off step every Monday, runs a 50/50 split test, and ships statistically proven winners across your funnel.",
      },
      {
        title: "Bi-Weekly Creative & Friday Briefs",
        desc: "Tests fresh angles every two weeks with zero AI-avatar slop. Instant lead alerts plus a clean Friday report tied to booked calls.",
      },
    ],
    whoItFits:
      "B2B advisors, fractional execs, boutique consulting or recruiting firms, and $1M–$25M founders wanting predictable sales calls inside accounts they own.",
    ctaLabel: "Check Fit for Core Engine",
    ctaHref: "/start?offer=acquisition-engine",
    buildPrice: "$7.5k–$10k",
    buildTiming: "14–21 days",
    monthlyPrice: "$3.5k–$5k/mo",
    monthlyTerm: "90-day minimum",
  },
  {
    id: "full-revenue-engine",
    number: "Expansion Tier",
    badge: "90-Day Pilot · Custom Data Included",
    name: "Full B2B Revenue Engine",
    subtitle:
      "Adds a custom Target Market Database, Owned Outbound Engine, and Custom AI Workflows on top of paid acquisition for scaling B2B sales teams.",
    part1Label: "Part 1 · 90-Day Build Pilot",
    part1Meta: "$15,000–$25,000 · Custom market data included",
    components: [
      {
        num: "01",
        title: "Autonomous Acquisition Engine Included",
        desc: "Every component of our Core Offer adapted for a multi-rep B2B team, including full conversion site, Traffic Radar, and paid ads.",
      },
      {
        num: "02",
        title: "Custom Target Market Database",
        desc: "Every ideal account in your market mapped from public filings, rolled up by parent company, and synced weekly to your CRM.",
      },
      {
        num: "03",
        title: "Owned Outbound Engine",
        desc: "Protected sending domains, signal-timed outreach, and warm reply routing straight into your sales reps' calendars.",
      },
      {
        num: "04",
        title: "Custom AI Workflows & Agents",
        desc: "Automated pre-call account briefs, voice-trained founder drafts, and weekly revenue summaries—all with 1-click approvals.",
      },
    ],
    part2Label: "Part 2 · After Day 90 (Your Choice)",
    part2Meta: "Ongoing partner or clean team handover",
    monthlyBuckets: [
      {
        title: "Ongoing Growth Partner",
        price: "$8k–$10k/mo",
        desc: "We keep enriching your market database weekly, running daily ad guardrails and funnel tests, and shipping new AI workflows.",
      },
      {
        title: "Clean Team Handover",
        price: "$7,500 one-time",
        desc: "Prefer to run everything in-house after Day 90? You keep 100% of the code, accounts, and data, plus playbooks and team training.",
      },
    ],
    whoItFits:
      "B2B sales teams ($2M–$25M+) ready to replace rented agencies and stale lead databases with owned inbound, outbound, and AI systems.",
    ctaLabel: "Scope Full Revenue Engine",
    ctaHref: "/start?offer=full-revenue-engine",
    buildPrice: "$15k–$25k",
    buildTiming: "90-day pilot",
    monthlyPrice: "$8k–$10k/mo",
    monthlyTerm: "or $7,500 handover",
    handoverNote: "or $7,500 one-time team handover",
  },
];

export const ENGAGEMENT_LADDER = {
  core: {
    step: "Core Offer",
    badge: "Most Popular · 14–21 Days",
    title: "Autonomous Acquisition Engine",
    price: "$7,500–$10,000",
    timing: "14–21 days",
    monthlyNote: "Ongoing Autonomous Ops: $3,500–$5,000/mo (90-day minimum)",
    summary:
      "We install and run your complete paid acquisition loop—qualification funnel, ad creatives, split-pixel Meta/LinkedIn campaigns, 72-hour show-up follow-up, and autonomous routines—inside accounts you own.",
    deliverables: [
      "Unit-economics and buyer-awareness blueprint before spending a dollar on ads",
      "Qualification funnel (owned Next.js or client-owned Perspective) with split-pixel Meta CAPI",
      "Angle-isolated native static suite, paused ABO launch (Advantage+ off), and 72-hour show-up emails",
      "Daily 2x tCPA ad guardrail, weekly stat-sig funnel A/B test, bi-weekly fresh creatives, and Friday reports",
    ],
  },
  expansion: {
    step: "Expansion Tier",
    badge: "90-Day Pilot · Custom Data Included",
    title: "Full B2B Revenue Engine",
    price: "$15,000–$25,000",
    timing: "90-day pilot",
    creditNote: "typical build $20k · minus $2,500 assessment credit",
    monthlyNote: "After Day 90: $8,000–$10,000/mo Partner or $7,500 Handover",
    summary:
      "Adds a custom Target Market Database, Owned Outbound Engine, and Custom AI Workflows on top of paid acquisition inside accounts your company controls from Day 1.",
    deliverables: [
      "Full Autonomous Acquisition Engine + custom editorial site and First-Party Traffic Radar",
      "Custom Target Market Database built from public filings and synced weekly to your CRM",
      "Owned Outbound Engine with protected domains, signal-timed outreach, and calendar routing",
      "Custom AI Workflows (pre-call briefs, founder content, weekly reports) with 1-click approvals",
    ],
  },
  assessment: {
    step: "Optional Starting Step for Expansion Tier",
    title: "Revenue Assessment & 90-Day Blueprint",
    price: "$2,500",
    timing: "7–10 business days",
    creditNote: "100% credited toward Full B2B Revenue Engine",
    summary:
      "Larger B2B team unsure which systems move revenue first? We audit your funnel, ads, market coverage, and outbound, then deliver verified buyer proof and a fixed 90-day plan.",
    deliverables: [
      "Audit of your single biggest acquisition and conversion leak quantified in dollars",
      "Verified proof of missed buyers inside your addressable market",
      "Prioritized 90-day build plan ranking the fastest path to qualified calls",
      "100% of your $2,500 fee credited toward Expansion Tier within 30 days",
    ],
  },
  partner: {
    step: "Expansion Tier · After Day 90 Option A",
    title: "Ongoing Growth Partner",
    price: "$8,000–$10,000",
    unit: "/month",
    summary:
      "Keep us running weekly market enrichment, daily ad guardrails, funnel A/B tests, outbound tuning, and fresh AI workflows.",
  },
  handover: {
    step: "Expansion Tier · After Day 90 Option B",
    title: "Clean Team Handover",
    price: "$7,500",
    unit: "one-time",
    summary:
      "Take the keys after Day 90. You keep 100% of what we built, plus plain-English playbooks and team training.",
  },
};
