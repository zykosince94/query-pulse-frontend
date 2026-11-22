import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ADMIN_USER, backend } from "./fake-backend";
import { renderApp } from "./render-app";

describe("documentation", () => {
  it("is public and opens on the overview", async () => {
    renderApp("/documentation");

    expect(await screen.findByRole("heading", { name: "Overview" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Sign in" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Query Pulse" })).toBeInTheDocument();
  });

  it("navigates sections and keeps the section in the URL", async () => {
    const { user, router } = renderApp("/documentation");
    await screen.findByRole("heading", { name: "Overview" });

    await user.click(screen.getByRole("link", { name: "API reference" }));

    expect(await screen.findByRole("heading", { name: "API reference" })).toBeInTheDocument();
    expect(router.state.location.search).toEqual({ section: "api" });
  });

  it("opens a section from the URL and falls back to the overview for an unknown one", async () => {
    const first = renderApp("/documentation?section=faq");
    expect(await screen.findByRole("heading", { name: "FAQ" })).toBeInTheDocument();
    first.unmount();

    renderApp("/documentation?section=not-a-section");
    expect(await screen.findByRole("heading", { name: "Overview" })).toBeInTheDocument();
  });

  it("filters sections and says when nothing matches", async () => {
    const { user } = renderApp("/documentation");
    await screen.findByRole("heading", { name: "Overview" });

    const search = screen.getByRole("searchbox", { name: "Search documentation" });
    await user.type(search, "kubernetes");
    expect(await screen.findByRole("status")).toHaveTextContent(/No sections match/);

    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(await screen.findByRole("link", { name: "API reference" })).toBeInTheDocument();
  });

  it("finds a setting by its inline code name", async () => {
    const { user } = renderApp("/documentation");
    await screen.findByRole("heading", { name: "Overview" });

    await user.type(
      screen.getByRole("searchbox", { name: "Search documentation" }),
      "QP_SESSION_SECRET",
    );

    expect(await screen.findByRole("link", { name: "Configuration" })).toBeInTheDocument();
  });

  it("builds an in-page table of contents from the rendered headings", async () => {
    renderApp("/documentation");
    await screen.findByRole("heading", { name: "Overview" });

    const toc = await screen.findByRole("navigation", { name: "On this page" });
    expect(within(toc).getByRole("link", { name: "What it does" })).toHaveAttribute(
      "href",
      "#what-it-does",
    );
  });

  it("copies a code block", async () => {
    const { user } = renderApp("/documentation");
    await screen.findByRole("heading", { name: "Overview" });

    // user-event installs its own clipboard stub; spy on the function the page actually calls.
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    const copy = screen.getAllByRole("button", { name: "Copy code" })[0];
    expect(copy).toBeDefined();
    await user.click(copy as HTMLElement);

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0]?.[0]).toContain("React app");
    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
  });

  it("opens the section menu on a narrow screen", async () => {
    const { user } = renderApp("/documentation");
    await screen.findByRole("heading", { name: "Overview" });

    await user.click(screen.getByRole("button", { name: /Browse sections/ }));

    const menu = document.getElementById("docs-mobile-nav");
    expect(menu).not.toBeNull();
    expect(within(menu as HTMLElement).getByRole("link", { name: "Security" })).toBeInTheDocument();
  });

  it("is in the dashboard navigation", async () => {
    backend.session = ADMIN_USER;
    renderApp("/");
    await screen.findByRole("heading", { name: "Workload" });

    const link = screen.getByRole("link", { name: "Documentation" });
    expect(link.getAttribute("href")).toContain("/documentation");
  });

  it("is linked from the sign-in screen", async () => {
    renderApp("/login");

    const link = await screen.findByRole("link", { name: "Read the documentation" });
    expect(link).toHaveAttribute("href", "/documentation");
  });
});
