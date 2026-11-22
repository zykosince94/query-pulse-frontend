import type { Page } from "@playwright/test";

export type DemoEngine = "postgres" | "mongodb";

const DEMO_SOURCES = {
  postgres: {
    name: "Demo shop (PostgreSQL)",
    engine: "postgres",
    host: "demo-postgres",
    port: 5432,
    database: "shop",
    username: "querypulse_monitor",
    password: "monitor",
    tls_mode: "disable",
  },
  mongodb: {
    name: "Demo shop (MongoDB)",
    engine: "mongodb",
    host: "mongo",
    port: 27017,
    database: "shop",
    username: "",
    password: "",
    tls_mode: "disable",
  },
} as const;

type ListedSource = {
  id: number;
  engine: string;
  host: string;
  database: string;
};

/**
 * Register the demo source for an engine and return its id. The source name is fixed, so
 * parallel workers can race on creation; a `409` means another worker won and the source is
 * read back instead of failing the test.
 */
export async function ensureDemoSource(page: Page, engine: DemoEngine): Promise<number> {
  const wanted = DEMO_SOURCES[engine];

  async function find(): Promise<ListedSource | undefined> {
    const sources = (await (await page.request.get("/api/sources")).json()) as ListedSource[];
    return sources.find(
      (source) =>
        source.engine === wanted.engine &&
        source.host === wanted.host &&
        source.database === wanted.database,
    );
  }

  const existing = await find();
  if (existing) return existing.id;

  const created = await page.request.post("/api/sources", { data: wanted });
  if (created.status() === 201) {
    return ((await created.json()) as { id: number }).id;
  }
  if (created.status() === 409) {
    const raced = await find();
    if (raced) return raced.id;
  }

  throw new Error(
    `Could not register the ${engine} demo source: ${created.status()} ${await created.text()}`,
  );
}
