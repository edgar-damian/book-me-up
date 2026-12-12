import { render, screen } from "@testing-library/react";
import { createRoutesStub, matchRoutes, type RouteObject } from "react-router";
import { describe, expect, it } from "vitest";
import routes from "~/routes";
import Home from "~/routes/home";
import { expectHeadingOutline } from "./helpers";

// Pages not built yet.
const PLACEHOLDERS = [
  "/#about",
  "/#contact",
  "/#privacy",
  "/#terms",
];

function renderLanding() {
  const Stub = createRoutesStub([{ path: "/", Component: Home }]);
  render(<Stub initialEntries={["/"]} />);
}

/** A route in app/routes.ts, and a matching id when the link targets a section of this page. */
function resolves(href: string) {
  if (!href) return false;
  const url = new URL(href, "http://localhost/");
  if (!matchRoutes(routes as RouteObject[], url.pathname)) return false;
  if (url.pathname !== "/" || !url.hash) return true;
  return document.getElementById(url.hash.slice(1)) !== null;
}

describe("landing page", () => {
  it("sends every sign-up CTA to the sign-up page", () => {
    renderLanding();
    const ctas = [
      ...screen.getAllByRole("link", { name: "Create my booking link" }),
      ...screen.getAllByRole("link", { name: "Sign up" }),
    ];
    for (const cta of ctas) expect(cta).toHaveAttribute("href", "/signup");
  });

  it("has no link to the waitlist", () => {
    renderLanding();
    expect(document.querySelector('a[href="/waitlist"]')).toBeNull();
  });

  it("links to the search page", () => {
    renderLanding();
    const links = screen.getAllByRole("link", { name: "Search" });
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(link).toHaveAttribute("href", "/search");
  });

  it("sends every Log in link to the login page", () => {
    renderLanding();
    const links = screen.getAllByRole("link", { name: "Log in" });
    for (const link of links) expect(link).toHaveAttribute("href", "/login");
  });

  it("links only to routes that exist and to sections on the page", () => {
    renderLanding();
    const dead = [...document.querySelectorAll("a")]
      .map((a) => a.getAttribute("href") ?? "")
      .filter((href) => !PLACEHOLDERS.includes(href) && !resolves(href));
    expect(dead).toEqual([]);
  });

  it("has one h1 and no skipped heading levels", () => {
    renderLanding();
    expectHeadingOutline();
  });
});
