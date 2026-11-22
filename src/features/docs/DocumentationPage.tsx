import { Link, useSearch } from "@tanstack/react-router";
import { ArrowUpRight, BookOpen, Check, Copy, Moon, Search, Sun, X } from "lucide-react";
import { type ComponentPropsWithoutRef, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown, { type Components, type ExtraProps } from "react-markdown";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { DeveloperCredit } from "@/components/DeveloperCredit";
import { Logo } from "@/components/Logo";
import { LogoWatermark } from "@/components/LogoWatermark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTheme } from "@/features/theme/theme";
import { cn } from "@/lib/utils";
import { DOC_CONTENT, searchSections } from "./content";
import { type DocSection, type DocSlug, sectionBySlug } from "./sections";
import "./docs.css";

type Heading = { id: string; text: string; level: 2 | 3 };

// The API docs URL may be absolute (a separately hosted API). The schema sits beside it.
const OPENAPI_URL = (() => {
  if (!__API_DOCS_URL__.startsWith("http")) return "/openapi.json";
  try {
    return new URL("/openapi.json", __API_DOCS_URL__).toString();
  } catch {
    return "/openapi.json";
  }
})();

/**
 * A code block with a copy button. The copy reads the rendered text, so it includes exactly
 * what is on screen (including the language's whitespace) without a second source of truth.
 */
function CodeBlock({
  node: _node,
  children,
  ...props
}: ComponentPropsWithoutRef<"pre"> & ExtraProps) {
  const ref = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  async function copy() {
    const text = ref.current?.textContent ?? "";
    if (!text || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be unavailable (plain HTTP, permissions); the code stays selectable.
    }
  }

  return (
    <div className="docs-code">
      <div className="docs-code-toolbar">
        <Button type="button" variant="ghost" size="sm" onClick={copy}>
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? "Copied" : "Copy code"}
        </Button>
      </div>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a wide code block must be keyboard-scrollable (axe, WCAG 2.1.1) */}
      <pre ref={ref} {...props} tabIndex={0}>
        {children}
      </pre>
    </div>
  );
}

/** Wide tables scroll inside their own box instead of the page. */
function Table({ node: _node, ...props }: ComponentPropsWithoutRef<"table"> & ExtraProps) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: a wide table must be keyboard-scrollable (axe, WCAG 2.1.1)
    <div className="docs-table-wrap" tabIndex={0}>
      <table {...props} />
    </div>
  );
}

/** External links open in a new tab and say so for screen readers. */
function MarkdownLink({
  node: _node,
  href,
  children,
  ...props
}: ComponentPropsWithoutRef<"a"> & ExtraProps) {
  const external = typeof href === "string" && /^https?:\/\//.test(href);
  // The backend's own pages (Swagger, the OpenAPI schema) also get their own tab, so the
  // reader does not lose the guide.
  const newTab =
    external ||
    href === "/docs" ||
    href === "/openapi.json" ||
    (typeof href === "string" && href.startsWith("/docs/"));
  return (
    <a href={href} {...props} {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {children}
      {newTab ? <span className="sr-only"> (opens in a new tab)</span> : null}
    </a>
  );
}

/** Screenshots are large; load them only as the reader reaches them. */
function MarkdownImage({
  node: _node,
  alt,
  ...props
}: ComponentPropsWithoutRef<"img"> & ExtraProps) {
  return <img alt={alt ?? ""} {...props} loading="lazy" decoding="async" />;
}

const markdownComponents: Components = {
  a: MarkdownLink,
  pre: CodeBlock,
  table: Table,
  img: MarkdownImage,
};

function HeadingNav({ headings }: { headings: Heading[] }) {
  return (
    <ul className="mt-3 flex list-none flex-col gap-0.5 border-l pl-3">
      {headings.map((heading) => (
        <li key={heading.id} className={heading.level === 3 ? "pl-3" : undefined}>
          <a
            href={`#${heading.id}`}
            className={cn(
              "block rounded-sm py-0.5 underline-offset-2 hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              heading.level === 2
                ? "text-sm font-medium text-foreground/80"
                : "text-[0.8125rem] text-muted-foreground",
            )}
          >
            {heading.text}
          </a>
        </li>
      ))}
    </ul>
  );
}

function SectionNav({
  current,
  sections,
  query,
  onQuery,
  onNavigate,
  label = "Documentation sections",
}: {
  current: DocSlug;
  sections: DocSection[];
  query: string;
  onQuery: (value: string) => void;
  onNavigate?: () => void;
  label?: string;
}) {
  const groups = Array.from(new Set(sections.map((section) => section.group)));

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="Search documentation"
          aria-label="Search documentation"
          className="pr-9 pl-9"
        />
        {query && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute top-1/2 right-1 size-7 -translate-y-1/2"
            aria-label="Clear search"
            onClick={() => onQuery("")}
          >
            <X aria-hidden />
          </Button>
        )}
      </div>

      {sections.length === 0 ? (
        <p role="status" className="px-2 text-sm text-muted-foreground">
          No sections match “{query}”.
        </p>
      ) : (
        <nav aria-label={label} className="flex flex-col gap-4">
          {groups.map((group, groupIndex) => (
            <div
              key={group}
              className={cn(
                "flex flex-col gap-1",
                groupIndex > 0 && "border-t border-border/70 pt-4",
              )}
            >
              <p className="flex items-center gap-1.5 px-2 text-[0.7rem] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                <span className="size-1.5 shrink-0 rounded-full bg-primary/70" aria-hidden />
                {group}
              </p>
              {sections
                .filter((section) => section.group === group)
                .map((section) => {
                  const active = current === section.slug;
                  return (
                    <Link
                      key={section.slug}
                      to="/documentation"
                      search={{ section: section.slug }}
                      onClick={() => onNavigate?.()}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        active
                          ? "bg-secondary font-medium text-secondary-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      {section.title}
                    </Link>
                  );
                })}
            </div>
          ))}
        </nav>
      )}
    </div>
  );
}

function DocsHeader() {
  const theme = useTheme();
  return (
    <header className="border-b bg-card print:hidden">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-3 px-4 py-3 md:px-6">
        <Link
          to="/documentation"
          search={{}}
          className="flex items-center gap-2 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span className="grid size-9 place-items-center rounded-lg bg-primary/15 text-primary ring-1 ring-primary/30">
            <Logo className="size-5" />
          </span>
          <span className="text-sm font-bold tracking-[0.18em] text-foreground">QUERY PULSE</span>
          <span className="hidden text-sm text-muted-foreground sm:inline">Documentation</span>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={theme.toggleMode}
            aria-label={theme.mode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme.mode === "dark" ? <Sun aria-hidden /> : <Moon aria-hidden />}
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/">
              Open Query Pulse
              <ArrowUpRight aria-hidden />
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

export function DocumentationPage() {
  const search = useSearch({ from: "/documentation" });
  const section = sectionBySlug(search.section);
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const filtered = useMemo(() => searchSections(query), [query]);
  const markdown = useMemo(
    () =>
      DOC_CONTENT[section.slug]
        .replaceAll("{{API_DOCS_URL}}", __API_DOCS_URL__)
        .replaceAll("{{OPENAPI_URL}}", OPENAPI_URL)
        .replaceAll("{{VERSION}}", __APP_VERSION__),
    [section.slug],
  );
  const articleRef = useRef<HTMLElement>(null);
  const [headings, setHeadings] = useState<Heading[]>([]);

  useEffect(() => {
    const previous = document.title;
    document.title = `${section.title} · Query Pulse documentation`;
    return () => {
      document.title = previous;
    };
  }, [section.title]);

  useEffect(() => {
    // The slug is the trigger: a new section starts at the top of the page.
    if (!section.slug) return;
    window.scrollTo(0, 0);
  }, [section.slug]);

  useEffect(() => {
    if (!markdown) {
      setHeadings([]);
      return;
    }
    const article = articleRef.current;
    if (!article) {
      setHeadings([]);
      return;
    }
    const found = Array.from(article.querySelectorAll<HTMLHeadingElement>("h2, h3"))
      .map((heading) => ({
        id: heading.id,
        text: heading.textContent ?? "",
        level: heading.tagName === "H2" ? (2 as const) : (3 as const),
      }))
      .filter((heading) => heading.id && heading.text);
    setHeadings(found);
  }, [markdown]);

  return (
    <div className="min-h-svh">
      <a
        href="#docs-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-3 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <DocsHeader />

      <div className="mx-auto flex w-full max-w-7xl gap-8 px-4 py-8 md:px-6">
        <aside className="hidden w-60 shrink-0 md:block print:hidden">
          <div className="sticky top-6">
            <SectionNav
              current={section.slug}
              sections={filtered}
              query={query}
              onQuery={setQuery}
            />
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <div className="mb-6 md:hidden print:hidden">
            <Button
              type="button"
              variant="outline"
              className="w-full justify-between"
              onClick={() => setMobileOpen((open) => !open)}
              aria-expanded={mobileOpen}
              aria-controls="docs-mobile-nav"
            >
              <span className="flex items-center gap-2">
                <BookOpen aria-hidden />
                Browse sections
              </span>
              <span className="truncate pl-3 text-muted-foreground">{section.title}</span>
            </Button>
            {mobileOpen && (
              <div id="docs-mobile-nav" className="mt-3 rounded-lg border bg-card p-4">
                <SectionNav
                  current={section.slug}
                  sections={filtered}
                  query={query}
                  onQuery={setQuery}
                  onNavigate={() => setMobileOpen(false)}
                  label="Documentation sections (mobile)"
                />
              </div>
            )}
          </div>

          {headings.length > 0 && (
            <details className="mb-8 rounded-lg border bg-card p-4 xl:hidden print:hidden">
              <summary className="cursor-pointer text-sm font-semibold">On this page</summary>
              <HeadingNav headings={headings} />
            </details>
          )}

          <article id="docs-content" ref={articleRef} className="docs-prose max-w-3xl">
            <span className="mb-3 inline-flex w-fit items-center rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[0.7rem] font-semibold tracking-[0.16em] text-primary uppercase">
              {section.group}
            </span>
            <h1>{section.title}</h1>
            <p className="docs-lead">{section.description}</p>
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[rehypeSlug]}
              components={markdownComponents}
            >
              {markdown}
            </ReactMarkdown>
          </article>

          <div className="mt-12 flex max-w-3xl flex-wrap items-center justify-between gap-3 border-t pt-6 text-sm print:hidden">
            <p className="text-muted-foreground">Query Pulse {__APP_VERSION__}</p>
            <Button asChild variant="outline" size="sm">
              <Link to="/">
                Open the app
                <ArrowUpRight aria-hidden />
              </Link>
            </Button>
          </div>

          <footer className="mt-10 max-w-3xl border-t pt-6 print:hidden">
            <DeveloperCredit />
          </footer>
        </main>

        {headings.length > 0 && (
          <aside className="hidden w-52 shrink-0 xl:block print:hidden">
            <nav aria-label="On this page" className="sticky top-6">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                On this page
              </p>
              <HeadingNav headings={headings} />
            </nav>
          </aside>
        )}
      </div>
      {/* The same faint logo the dashboard places behind every page. */}
      <LogoWatermark className="fixed -right-24 -bottom-28 -z-10 size-[44rem] opacity-[0.035] print:hidden" />
    </div>
  );
}
