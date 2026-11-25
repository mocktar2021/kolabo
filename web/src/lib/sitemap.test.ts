/* The sitemap, the share card, and the head a crawler that runs no
   JavaScript actually reads.

   WHY THIS FILE EXISTS. Three separate things have to agree and nothing
   connected them: the routes App.tsx declares, the subset of those a visitor
   can read without an account, and the list of URLs this site hands to a
   search engine. A sitemap is published to strangers, so the cost of it
   being wrong is paid outside the product: a login form indexed as a landing
   page, or a creator's page advertised and then found to be identical to
   every other one.

   PUBLIC_ROUTES IS READ OUT OF navLinks.test.ts RATHER THAN RESTATED. That
   list is maintained by hand for a reason its own header gives at length,
   and a second copy here would be a second thing to forget. Reading it as
   text is the same seam siteRoutes.test.ts, punctuation.test.ts,
   marketClaims.test.ts and currencies.test.ts already cross.

   THE EXCLUSIONS ARE ASSERTED, NOT ASSUMED. Six public routes are
   deliberately absent from the sitemap and sitemap.xml says why. Checking
   only that every listed URL is public would let somebody add /login
   tomorrow and stay green, so each exclusion is named here and fails if it
   is reversed without this file being read. */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(HERE, "..", "..");

const SITEMAP = readFileSync(resolve(WEB, "public", "sitemap.xml"), "utf8");
const INDEX = readFileSync(resolve(WEB, "index.html"), "utf8");
const DOCKERFILE = readFileSync(resolve(WEB, "Dockerfile"), "utf8");
const NAV_LINKS = readFileSync(resolve(HERE, "navLinks.test.ts"), "utf8");

const ORIGIN = "https://kolaboafrica.com";

/* The allowlist out of navLinks.test.ts, sliced from its declaration to the
   first closing bracket. It throws rather than returning nothing, because a
   parser that quietly matched zero routes would make every check below pass
   while checking nothing. */
function publicRoutes(): string[] {
  const start = NAV_LINKS.indexOf("const PUBLIC_ROUTES");
  const end = NAV_LINKS.indexOf("];", start);
  if (start === -1 || end === -1) {
    throw new Error(
      "Could not find PUBLIC_ROUTES in navLinks.test.ts. If it has been renamed or " +
        "moved, this test has to follow it rather than be deleted: it is the only thing " +
        "holding the published sitemap to the pages a visitor can actually read."
    );
  }
  const found = [...NAV_LINKS.slice(start, end).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  if (found.length === 0) throw new Error("PUBLIC_ROUTES parsed to an empty list.");
  return found;
}

const locs = () => [...SITEMAP.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const paths = () => locs().map((u) => u.slice(ORIGIN.length) || "/");

describe("the sitemap", () => {
  it("lists absolute production URLs and nothing else", () => {
    const urls = locs();
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(url.startsWith(`${ORIGIN}/`), `${url} is not an absolute kolaboafrica.com URL`).toBe(true);
    }
    expect(new Set(urls).size, "a URL is listed twice").toBe(urls.length);
  });

  it("lists only pages a visitor can read without an account", () => {
    const allowed = new Set(publicRoutes());
    for (const path of paths()) {
      expect(allowed.has(path), `${path} is in the sitemap but is not a public route`).toBe(true);
    }
  });

  it("keeps the six deliberate exclusions out", () => {
    const listed = new Set(paths());
    /* Each of these is public and each is left out for a reason sitemap.xml
       states. Named one by one so that adding any of them has to be a
       decision somebody makes here, not a line that slips in. */
    for (const path of ["/login", "/register", "/verify", "/unsubscribe"]) {
      expect(listed.has(path), `${path} is not a landing page and should not be advertised`).toBe(false);
    }
    /* The two parameterized families. A literal colon in a sitemap would be a
       route pattern published as though it were a URL. */
    for (const path of paths()) {
      expect(path.includes(":"), `${path} is a route pattern, not a URL`).toBe(false);
    }
  });

  it("is announced by robots.txt on production only", () => {
    /* THE TWO printf STRINGS, MATCHED INDIVIDUALLY AND NAMED.

       The first version of this test sliced the file from indexOf("else")
       and asserted on what followed. That is the wrong else: the first one
       in web/Dockerfile belongs to
       `if [ -f package-lock.json ]; then npm ci; else npm install; fi`, two
       stages above the robots block, so the slice started near the top of
       the file and swallowed the production branch. The assertion then
       failed on the single line it existed to protect, while the Dockerfile
       was correct from top to bottom.

       Matching each printf string names what is actually being checked, and
       the count assertion keeps a regex that matched nothing from making the
       two below vacuous. */
    const printfs = [...DOCKERFILE.matchAll(/printf '([^']*)'/g)].map((m) => m[1]);
    expect(printfs.length, "expected one printf per robots.txt branch").toBe(2);
    const [production, development] = printfs;

    expect(production).toContain("Allow: /");
    expect(production).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);

    /* A host that has just told a crawler to stay out has no business
       handing it a list of pages. */
    expect(development).toContain("Disallow: /");
    expect(development).not.toContain("Sitemap:");
  });
});

describe("the head a social crawler reads", () => {
  it("carries a description and a large summary card", () => {
    for (const tag of [
      'name="description"',
      'property="og:title"',
      'property="og:description"',
      'property="og:image"',
      'property="og:type"',
      'name="twitter:card"',
    ]) {
      expect(INDEX, `index.html is missing ${tag}`).toContain(tag);
    }
    expect(INDEX).toContain('content="summary_large_image"');
  });

  it("points og:image at an absolute URL, because a relative one is not resolved", () => {
    expect(INDEX).toContain(`content="${ORIGIN}/og-image.jpg"`);
  });

  it("has no og:url or canonical, because one head serves every route", () => {
    /* Either tag, written into a head that nginx returns for /, /pricing and
       every creator profile alike, claims the whole site is the homepage.
       They belong with per-page metadata. */
    expect(INDEX).not.toContain('property="og:url"');
    expect(INDEX).not.toContain('rel="canonical"');
  });

  it("ships the card image the tags promise", () => {
    /* The one check in this file that fails on a missing FILE rather than a
       missing line. og-image.jpg is binary and was added through the GitHub
       web interface rather than by the API the rest of this branch was
       pushed with, so this is what notices if that step was skipped. A card
       whose image 404s is a card that does not render. */
    const image = resolve(WEB, "public", "og-image.jpg");
    expect(existsSync(image), "web/public/og-image.jpg is missing").toBe(true);
    /* Facebook's documented floor is 200x200 and the file has to actually be
       one; a zero byte placeholder would satisfy existsSync. */
    expect(statSync(image).size).toBeGreaterThan(10_000);
  });

  it("declares the card's dimensions, so a slow client can lay it out early", () => {
    expect(INDEX).toContain('property="og:image:width" content="1200"');
    expect(INDEX).toContain('property="og:image:height" content="630"');
  });

  it("writes no em dash or en dash into any meta content", () => {
    /* The house rule, scoped to the attributes a reader sees. The favicon
       comment above them has carried an em dash since it was written, so a
       whole-file check would fail on prose nobody reads.

       THE TWO CHARACTERS ARE BUILT FROM CHAR CODES RATHER THAN WRITTEN
       DOWN, and that is not fussiness. The first version of this test
       spelled them inside a regex as unicode escapes; the encoding on the
       way into the commit turned those escapes back into the real
       characters, and punctuation.test.ts duly reported an em dash and an en
       dash inside the one test whose job is to forbid them. A char code
       cannot be decoded into the thing it describes. */
    const dashes = [0x2014, 0x2013].map((code) => String.fromCharCode(code));
    const contents = [...INDEX.matchAll(/content="([^"]*)"/g)].map((m) => m[1]);
    expect(contents.length).toBeGreaterThan(5);
    for (const value of contents) {
      for (const dash of dashes) {
        expect(value.includes(dash), `dash in: ${value}`).toBe(false);
      }
    }
  });
});
