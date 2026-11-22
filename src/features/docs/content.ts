import about from "./content/about.md?raw";
import api from "./content/api.md?raw";
import architecture from "./content/architecture.md?raw";
import concepts from "./content/concepts.md?raw";
import configuration from "./content/configuration.md?raw";
import demoWalkthrough from "./content/demo-walkthrough.md?raw";
import deployment from "./content/deployment.md?raw";
import faq from "./content/faq.md?raw";
import gettingStarted from "./content/getting-started.md?raw";
import overview from "./content/overview.md?raw";
import security from "./content/security.md?raw";
import troubleshooting from "./content/troubleshooting.md?raw";
import userGuide from "./content/user-guide.md?raw";
import { DOC_SECTIONS, type DocSection, type DocSlug } from "./sections";

/** The Markdown body of every section, keyed by slug so a missing file is a type error. */
export const DOC_CONTENT: Record<DocSlug, string> = {
  overview,
  "getting-started": gettingStarted,
  "demo-walkthrough": demoWalkthrough,
  "user-guide": userGuide,
  concepts,
  faq,
  api,
  configuration,
  architecture,
  deployment,
  security,
  troubleshooting,
  about,
};

/** Strip the Markdown scaffolding for a simple, forgiving client-side search. */
function plainText(markdown: string): string {
  return (
    markdown
      .replace(/```[\s\S]*?```/g, " ")
      // Keep inline code (it holds setting names and rule ids); drop only the backticks.
      .replace(/`/g, "")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/[#>*~|]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase()
  );
}

const SEARCH_TEXT: Record<DocSlug, string> = DOC_SECTIONS.reduce(
  (index, section) => {
    index[section.slug] = plainText(DOC_CONTENT[section.slug]);
    return index;
  },
  {} as Record<DocSlug, string>,
);

/** Sections matching a query in their title, description or body. Empty query returns all. */
export function searchSections(query: string): DocSection[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...DOC_SECTIONS];
  return DOC_SECTIONS.filter((section) =>
    `${section.title} ${section.description} ${SEARCH_TEXT[section.slug]}`
      .toLowerCase()
      .includes(needle),
  );
}
