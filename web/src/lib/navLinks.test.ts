/* Every link in the chrome, held against the routes the router declares, and
   the signed-out menu held against what a visitor can actually read.

   WHY THIS FILE EXISTS. siteRoutes.test.ts checks the shape of the router:
   that a catch-all exists, that it is last, that the paths printed in
   somebody else's inbox are still declared. Nothing checked the other
   direction, so nothing noticed that a link pointed somewhere useless. Two
   different failures live in that gap and the second one shipped.

   THE FIRST IS A LINK TO A ROUTE THAT IS NOT THERE. components/Layout.tsx
   carries the header, the features menu, the account menu and the footer, so
   it holds most of the internal links in the product and every one of them is
   on every screen. Renaming a route in App.tsx drops each of them on the
   catch-all, silently, because a Link to an undeclared path is not an error:
   it is a page that renders NotFound.

   THE SECOND IS THE ONE THAT WAS LIVE. The features menu renders inside
   MarketingNav, which the header mounts only while somebody is signed out, so
   every reader of that menu has no account by construction. Three of its six
   items pointed at /campaigns, /contracts and /messages, which are app
   screens: each sent the visitor to the login form. Those three paths are
   declared routes and they resolve, so a route check alone would have passed
   them. What was wrong is that they cannot be read without an account, and
   the menu exists to be read by people who do not have one.

   SO THE ALLOWLIST IS THE POINT OF THIS FILE, not the route check. It is
   written out by hand rather than derived, because what makes a page readable
   without an account is not visible in App.tsx: /campaigns carries no wrapper
   there and still redirects, since the gate is inside the page and the API
   answers 401 to a request with no token. A list that cannot be derived has
   to be maintained, so it is kept short, in route order, and anything missing
   from it fails rather than passes.

   ASSERTS ON SOURCE TEXT, like siteRoutes.test.ts, punctuation.test.ts,
   spendHonesty.test.ts and marketClaims.test.ts. App owns its own
   BrowserRouter and this package's vitest runs in node with no jsdom, so
   there is no history to drive and nothing to render. */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (p: string) => readFileSync(resolve(HERE, p), "utf8");

const APP = read("../App.tsx");
const LAYOUT = read("../components/Layout.tsx");

/* The same reader siteRoutes.test.ts uses, for the same reason. */
function declaredRoutes(): string[] {
  const found: string[] = [];
  const re = /<Route path="([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(APP)) !== null) found.push(m[1]);
  return found;
}

/* Both spellings Layout uses: `to="/x"` written straight into the JSX, and
   `to: "/x"` inside the menu tables that a map renders. Dynamic targets
   (to={it.to}, to={`/u/${id}`}) are not matched on purpose: there is no
   literal to check, and the tables they read from are.

   RETURNS A SET, which is the detail the first version of the menu test
   below got wrong. Two entries pointing at the same page are one target
   here, so the length of this is never a count of the menu. */
function linkTargets(source: string): string[] {
  const found = new Set<string>();
  const re = /\bto[=:]\s*"([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) found.add(m[1]);
  return [...found];
}

/* A link may carry a query string or a hash and still be the same route:
   /discover?category=fashion is /discover, and /#faq is the landing page. */
const pathOf = (target: string) => target.split(/[?#]/)[0] || "/";

/* WHAT A PERSON WITH NO ACCOUNT CAN READ. In route order, and deliberately
   not derived from App.tsx: see the header of this file. Every path here is
   also asserted to be a declared route, so a rename cannot leave a stale
   entry sitting in the list looking authoritative. */
const PUBLIC_ROUTES = [
  "/",
  "/login",
  "/register",
  "/verify",
  "/discover",
  "/u/:userId",
  "/for-brands",
  "/for-creators",
  "/pricing",
  "/guide",
  "/guides",
  "/guides/influenceurs-au-benin",
  "/guides/:slug",
  "/unsubscribe",
  "/legal/privacy",
  "/legal/terms",
];

/* The features menu only, sliced out of the file. The account menu below it
   is a different table with the same shape and the opposite audience: those
   items are supposed to need an account. */
function featuresMenuSource(): string {
  const start = LAYOUT.indexOf("function FeaturesMenu");
  expect(start).toBeGreaterThan(-1);
  const after = LAYOUT.indexOf("\nfunction ", start + 1);
  return LAYOUT.slice(start, after === -1 ? undefined : after);
}

describe("the links in the chrome", () => {
  it("every literal target in Layout is a declared route", () => {
    const routes = new Set(declaredRoutes());
    const internal = linkTargets(LAYOUT).filter((t) => t.startsWith("/"));
    // Worth asserting: a regex that quietly matched nothing would make every
    // other expectation in this file vacuously true. 28 today.
    expect(internal.length).toBeGreaterThan(15);
    for (const target of internal) {
      expect(routes.has(pathOf(target)), `${target} is not a declared route`).toBe(true);
    }
  });

  it("keeps the public allowlist honest", () => {
    const routes = new Set(declaredRoutes());
    for (const path of PUBLIC_ROUTES) {
      expect(routes.has(path), `${path} is allowlisted but not declared`).toBe(true);
    }
  });
});

describe("the menu a signed-out visitor reads", () => {
  it("renders only while signed out, which is why the rule below applies", () => {
    // If this ever moves into the app nav the audience changes and so does
    // the rule, so the assertion names where it lives.
    expect(LAYOUT).toMatch(/function MarketingNav[\s\S]*?<FeaturesMenu \/>/);
  });

  it("points every item at a page readable without an account", () => {
    const allowed = new Set(PUBLIC_ROUTES);
    const targets = linkTargets(featuresMenuSource()).filter((t) => t.startsWith("/"));
    /* NON-VACUITY ONLY, AND DELIBERATELY NOT A COUNT OF THE MENU. The six
       items carry three distinct targets, because two point at /discover and
       three at /for-brands, and linkTargets returns a set.

       The first version of this line asserted more than three, which is the
       mistake worth leaving written down: the broken menu's six items carried
       five distinct paths, so that bound was GREEN ON THE BUG AND RED ON THE
       FIX. A guard that passes before the repair and fails after it is worse
       than no guard, and this one was written with the real count of three
       already measured and on screen. The two assertions below are the
       check; this line only stops the loop being vacuous. */
    expect(targets.length).toBeGreaterThan(0);
    /* The three that were actually wrong, named rather than inferred. Without
       this, widening PUBLIC_ROUTES would be enough to make the loop below
       pass again, which is the easiest way to "fix" a red test and the one
       that puts the login wall straight back. */
    for (const walled of ["/campaigns", "/contracts", "/messages"]) {
      expect(targets, `${walled} is behind the login form`).not.toContain(walled);
    }
    for (const target of targets) {
      expect(allowed.has(pathOf(target)), `${target} needs an account`).toBe(true);
    }
  });
});
