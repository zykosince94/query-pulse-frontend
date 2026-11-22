import { expect, test } from "@playwright/test";

const ADMIN_USERNAME = process.env.E2E_ADMIN_USERNAME ?? "admin";
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "admin-demo-password";

test("documentation is public and navigable", async ({ page }) => {
  await page.goto("/documentation");

  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();

  await page.getByRole("link", { name: "API reference", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "API reference", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\?section=api$/);

  // The API section links to the backend's Swagger UI, which the dev proxy serves.
  await expect(page.locator('a[href="/docs"]').first()).toBeVisible();
  const swagger = await page.request.get("/docs");
  expect(swagger.ok()).toBeTruthy();
});

test("the dashboard links to the public guide", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Username").fill(ADMIN_USERNAME);
  await page.getByLabel("Password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Workload", exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Documentation" }).click();

  await expect(page).toHaveURL("/documentation");
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
});

test("the guide works at 375px without horizontal page scroll", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/documentation");
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();

  await page.getByRole("button", { name: /Browse sections/ }).click();
  await page.getByRole("link", { name: "Self-hosting", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Self-hosting", exact: true })).toBeVisible();

  const overflows = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(overflows).toBe(false);
});
