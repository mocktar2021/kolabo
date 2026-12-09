/* The per-page copy, held to the things that rot without anyone noticing.

   THE POINT OF THE FEATURE IS THAT THE NINE PAGES DIFFER. Until this work
   every route reported one title, so a result for /pricing was
   indistinguishable from one for /guide. Nothing in the type system stops
   somebody pasting the same sentence into two entries next year and quietly
   putting the site back the way it was, so uniqueness is asserted rather
   than assumed.

   PER LANGUAGE, NOT GLOBALLY. The French and English titles for one page are
   supposed to differ from each other; what must never collide is two French
   titles, or two English ones.

   THE SITEMAP IS CHECKED IN BOTH DIRECTIONS. A page advertised to Google
   with no entry here falls back to the site default and looks exactly like
   the homepage in a result list, which is the bug this feature exists to
   fix. An entry for a page that is in no sitemap and on no route is copy
   nobody will ever read.

   READS navLinks.test.ts AND sitemap.xml AS TEXT, the seam siteRoutes,
   punctuation, marketClaims, currencies and sitemap tests already cross.
   PUBLIC_ROUTES is maintained by hand for reasons its own header gives, and
   a second copy here would be a second thing to forget. */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { PAGE_META, SITE, languageOf, metaFor, pathOf } from "./pageMeta";
import { COMMISSION_BPS } from "./pricing";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(HERE, "..", "..");

const NAV_LINKS = readFileSync(resolve(HERE, "navLinks.test.ts"), "utf8");
const SITEMAP = readFileSync(resolve(WEB, "public", "sitemap.xml"), "utf8");

const ORIGIN = "https://kolaboafrica.com";
const LANGS = ["fr", "en"] as const;

function publicRoutes(): string[] {
  const start = NAV_LINKS.indexOf("const PUBLIC_ROUTES");
  const end = NAV_LINKS.indexOf("];", start);
  if (start === -1 || end === -1) {
    throw new Error(
      "Could not find PUBLIC_ROUTES in navLinks.test.ts. If it moved, this test has to " +
        "follow it rather than be deleted: it is what stops a page being described to " +
        "Google that a visitor cannot actually read."
    );
  }
  const found = [...NAV_LINKS.slice(start, end).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  if (found.length === 0) throw new Error("PUBLIC_ROUTES parsed to an empty list.");
  return found;
}

const sitemapPaths = () =>
  [...SITEMAP.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].slice(ORIGIN.length) || "/");

const entries = () => Object.entries(PAGE_META);
const allMeta = () => entries().flatMap(([path, e]) => LANGS.map((l) => ({ path, lang: l, ...e[l] })));

describe("the per-page copy", () => {
  it("covers every page the sitemap advertises, and nothing a visitor cannot read", () => {
    const advertised = sitemapPaths();
    expect(advertised.length).toBeGreaterThan(0);
    for (const path of advertised) {
      expect(PAGE_META[path], `${path} is in the sitemap with no title of its own`).toBeTruthy();
    }

    const allowed = new Set(publicRoutes());
    for (const [path] of entries()) {
      expect(allowed.has(path), `${path} has copy but is not a public route`).toBe(true);
    }

    /* Both directions, so neither list can quietly grow past the other. */
    expect(entries().length).toBe(advertised.length);
  });

  it("gives every page a title no other page in that language uses", () => {
    for (const lang of LANGS) {
      const titles = entries().map(([, e]) => e[lang].title);
      expect(new Set(titles).size, `two ${lang} pages share a title`).toBe(titles.length);
    }
  });

  it("gives every page a description no other page in that language uses", () => {
    for (const lang of LANGS) {
      const descriptions = entries().map(([, e]) => e[lang].description);
      expect(new Set(descriptions).size, `two ${lang} pages share a description`).toBe(
        descriptions.length
      );
    }
  });

  it("keeps titles and descriptions inside what a result actually shows", () => {
    for (const meta of allMeta()) {
      /* Google truncates a title near 60 characters and a description near
         160. Over the line is not an error, it is an ellipsis in the middle
         of the sentence somebody needed to read. */
      expect(meta.title.length, `${meta.lang} title too long on ${meta.path}`).toBeLessThanOrEqual(60);
      expect(meta.title.length).toBeGreaterThan(10);
      expect(
        meta.description.length,
        `${meta.lang} description too long on ${meta.path}`
      ).toBeLessThanOrEqual(175);
      expect(
        meta.description.length,
        `${meta.lang} description too short on ${meta.path}`
      ).toBeGreaterThan(80);
    }
  });

  it("names the brand in every title, and never only the brand", () => {
    for (const meta of allMeta()) {
      expect(meta.title).toContain("Kolabo");
      expect(meta.title).not.toBe("Kolabo");
    }
  });
});

describe("the claims inside that copy", () => {
  /* The same rule marketClaims.test.ts applies to the public bundles, and it
     matters more here: a description is read by somebody who has not reached
     the site yet, so a stale country list is the first thing they learn.

     Spellings are listed rather than accent-folded. Folding needs a regex of
     combining marks, and an escape inside a regex is exactly what went wrong
     on the previous branch. */
  const OPEN = {
    BJ: ["Bénin", "Benin"],
    TG: ["Togo"],
    CI: ["Côte d'Ivoire", "Cote d'Ivoire"],
    SN: ["Sénégal", "Senegal"],
  };
  const CLOSED = ["Ghana", "Cameroun", "Cameroon", "Nigeria"];

  /* PAGES WHOSE SUBJECT IS ONE COUNTRY. An article about working with
     creators in Benin names Benin because that is its topic, not because it
     is stating where Kolabo operates, so it is exempt from the all-or-none
     rule below by path. Only a named article belongs here; the closed-market
     check after it still applies to every page. */
  const SUBJECT_IS_ONE_MARKET = new Set(["/guides/influenceurs-au-benin"]);

  it("names all four open markets or none of them", () => {
    for (const meta of allMeta()) {
      if (SUBJECT_IS_ONE_MARKET.has(meta.path)) continue;
      const named = Object.values(OPEN).filter((spellings) =>
        spellings.some((s) => meta.description.includes(s))
      );
      if (named.length === 0) continue;
      expect(
        named.length,
        `${meta.lang} description on ${meta.path} names some open markets but not all four`
      ).toBe(4);
    }
  });

  it("never names a market the gateway cannot pay", () => {
    for (const meta of allMeta()) {
      for (const closed of CLOSED) {
        expect(
          meta.description.includes(closed),
          `${meta.path} offers ${closed}, which is not an open market`
        ).toBe(false);
      }
    }
  });

  it("quotes the commission rate the money is actually calculated with", () => {
    /* A rate in a description is a price quoted to somebody who has not
       reached the page that would correct it, so it has to be tied to the
       real number rather than to another sentence.

       THE FIRST VERSION OF THIS SEARCHED web/src/lib FOR THE LITERAL "15%"
       AND FAILED, correctly and for an instructive reason: the rate is not
       written as a string anywhere. pricing.ts holds COMMISSION_BPS = 1500,
       mirroring settings.commission_bps, and the pricing page interpolates
       from it. A string search would only ever have proved that two
       sentences agreed with each other. This compares the figure a searcher
       reads against the constant the money is calculated with, so moving the
       rate to 12.5% fails the description that still says 15. */
    const quoted = new Set(
      allMeta().flatMap((m) => [...m.description.matchAll(/(\d+(?:[.,]\d+)?)%/g)].map((x) => x[1]))
    );
    expect(quoted.size, "expected a commission figure somewhere in the copy").toBeGreaterThan(0);

    const actual = COMMISSION_BPS / 100;
    for (const figure of quoted) {
      expect(
        Number(figure.replace(",", ".")),
        `the copy quotes ${figure}% where the commission is ${actual}%`
      ).toBe(actual);
    }
  });

  it("writes no em dash or en dash", () => {
    /* Built from char codes rather than written down. Spelling them as
       unicode escapes is how an earlier version of this rule ended up
       containing the characters it forbids. */
    const dashes = [0x2014, 0x2013].map((code) => String.fromCharCode(code));
    for (const meta of allMeta()) {
      for (const dash of dashes) {
        expect(meta.title.includes(dash), `dash in title: ${meta.title}`).toBe(false);
        expect(meta.description.includes(dash), `dash in: ${meta.description}`).toBe(false);
      }
    }
  });
});

describe("metaFor", () => {
  it("answers an exact route with that route's copy", () => {
    expect(metaFor("/pricing", "fr")).toEqual(PAGE_META["/pricing"].fr);
    expect(metaFor("/pricing", "en")).toEqual(PAGE_META["/pricing"].en);
  });

  it("ignores the query string and the hash, which is what the canonical is for", () => {
    /* /discover?category=fashion is /discover with a filter. Treating it as
       its own page is the duplicate-content problem the canonical solves. */
    expect(metaFor("/discover?category=fashion", "fr")).toEqual(PAGE_META["/discover"].fr);
    expect(metaFor("/#faq", "fr")).toEqual(PAGE_META["/"].fr);
    expect(pathOf("/discover?category=fashion")).toBe("/discover");
    expect(pathOf("")).toBe("/");
  });

  it("gives the two parameterized families a real answer rather than the default", () => {
    const profile = metaFor("/u/c7cafb0c-096b-4327-9f52-4c4605557ec9", "fr");
    expect(profile).not.toEqual(SITE.fr);
    expect(profile.title).not.toBe(SITE.fr.title);

    const guide = metaFor("/guides/some-slug", "en");
    expect(guide).not.toEqual(SITE.en);

    /* One segment only. /u/x/y is not a profile. */
    expect(metaFor("/u/x/y", "fr")).toEqual(SITE.fr);
  });

  it("falls back to the site copy for the signed-in screens", () => {
    /* App routes are in no sitemap, have no inbound links and answer a
       crawler 401, so they are not search surfaces. A sensible tab title for
       each is worth doing and is not this change. */
    expect(metaFor("/dashboard", "fr")).toEqual(SITE.fr);
    expect(metaFor("/contracts/42", "en")).toEqual(SITE.en);
    expect(metaFor("/nothing-here-at-all", "fr")).toEqual(SITE.fr);
  });

  it("treats anything that is not English as French", () => {
    /* i18next can report a regional tag, and French is what the site opens
       in. An unknown language must not produce an empty head. */
    expect(languageOf("en-GB")).toBe("en");
    expect(languageOf("EN")).toBe("en");
    expect(languageOf("fr-BJ")).toBe("fr");
    expect(languageOf(undefined)).toBe("fr");
    expect(languageOf("wo")).toBe("fr");
    expect(metaFor("/pricing", "en-US")).toEqual(PAGE_META["/pricing"].en);
  });
});
