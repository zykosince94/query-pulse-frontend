/**
 * The documentation table of contents. Kept apart from the Markdown bodies so the router can
 * validate `/documentation?section=…` without loading the whole guide upfront.
 */

export const DOC_SECTIONS = [
  {
    slug: "overview",
    title: "Overview",
    description: "What Query Pulse answers, who it is for, and what it does not do.",
    group: "Start here",
  },
  {
    slug: "getting-started",
    title: "Getting started",
    description: "Start the demo stack, sign in, and add your first source.",
    group: "Start here",
  },
  {
    slug: "demo-walkthrough",
    title: "Demo walkthrough",
    description: "A guided tour of the planted problems P1–P4 and M1–M3.",
    group: "Start here",
  },
  {
    slug: "user-guide",
    title: "User guide",
    description: "Every screen: workload, plans, findings, sources, settings and the AI assistant.",
    group: "Using Query Pulse",
  },
  {
    slug: "concepts",
    title: "Concepts",
    description: "Deltas, fingerprints, query shapes, plans, rules and evidence.",
    group: "Using Query Pulse",
  },
  {
    slug: "faq",
    title: "FAQ",
    description: "Short answers to the questions people ask first.",
    group: "Using Query Pulse",
  },
  {
    slug: "api",
    title: "API reference",
    description: "Conventions, access rules and endpoint groups, with the Swagger UI.",
    group: "Reference",
  },
  {
    slug: "configuration",
    title: "Configuration",
    description: "Every backend and frontend setting, with defaults and required values.",
    group: "Reference",
  },
  {
    slug: "architecture",
    title: "Architecture",
    description: "The two processes, the data model and the decisions behind them.",
    group: "Reference",
  },
  {
    slug: "deployment",
    title: "Self-hosting",
    description: "Deploy the API, collector and frontend behind TLS on your own host.",
    group: "Operations",
  },
  {
    slug: "security",
    title: "Security",
    description: "Read-only access, secrets, sessions, AI guardrails and accepted risks.",
    group: "Operations",
  },
  {
    slug: "troubleshooting",
    title: "Troubleshooting",
    description: "Common errors and the fix for each.",
    group: "Operations",
  },
  {
    slug: "about",
    title: "About and license",
    description: "Version, author, source links and license.",
    group: "About",
  },
] as const;

export type DocSection = (typeof DOC_SECTIONS)[number];
export type DocSlug = DocSection["slug"];

const SLUGS: ReadonlySet<string> = new Set(DOC_SECTIONS.map((section) => section.slug));

export function isDocSlug(value: unknown): value is DocSlug {
  return typeof value === "string" && SLUGS.has(value);
}

export type DocsSearch = { section?: DocSlug };

/**
 * URL search is state: return every key, and fall back to the first section for anything that
 * isn't a known slug. An invalid value never throws and never leaves the guide blank.
 */
export function validateDocsSearch(search: Record<string, unknown>): DocsSearch {
  return { section: isDocSlug(search.section) ? search.section : undefined };
}

export function sectionBySlug(slug: DocSlug | undefined): DocSection {
  return DOC_SECTIONS.find((section) => section.slug === slug) ?? DOC_SECTIONS[0];
}
