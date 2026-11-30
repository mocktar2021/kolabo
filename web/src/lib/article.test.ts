/* The first article, /guides/influenceurs-au-benin.

   WHAT THIS HOLDS. The route a search result will point at, the FAQ that is
   published to Google as structured data, and the one figure in the copy
   that has to follow the money rather than a sentence. It runs in node with
   no DOM, like the rest of this suite, so it reads the outline and the
   schema builder rather than rendering the page. */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { INFLUENCEURS_AU_BENIN } from "../content/influenceursAuBenin";
import { faqSchema } from "../pages/ArticlePage";
import { PAGE_META } from "./pageMeta";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = readFileSync(resolve(HERE, "..", "App.tsx"), "utf8");
const SITEMAP = readFileSync(resolve(HERE, "..", "..", "public", "sitemap.xml"), "utf8");
const PATH = `/guides/${INFLUENCEURS_AU_BENIN.slug}`;

describe("the Benin article", () => {
  it("is routed, advertised and titled at the same path", () => {
    expect(APP).toContain(`<Route path="${PATH}"`);
    /* Above the ebook route, so the next reader sees the order that matches
       behaviour, even though v6 ranks a static path first regardless. */
    expect(APP.indexOf(`<Route path="${PATH}"`)).toBeLessThan(APP.indexOf('<Route path="/guides/:slug"'));
    expect(SITEMAP).toContain(`<loc>https://kolaboafrica.com${PATH}</loc>`);
    expect(PAGE_META[PATH]).toBeTruthy();
  });

  it("publishes every FAQ question, with its answer, as FAQPage data", () => {
    const schema = faqSchema(INFLUENCEURS_AU_BENIN) as {
      mainEntity: { name: string; acceptedAnswer: { text: string } }[];
    } | null;
    expect(schema).not.toBeNull();
    const questions = INFLUENCEURS_AU_BENIN.blocks.filter((b) => b.kind === "h3");
    expect(schema!.mainEntity.length).toBe(questions.length);
    for (const q of schema!.mainEntity) {
      expect(q.name.endsWith("?")).toBe(true);
      expect(q.acceptedAnswer.text.length).toBeGreaterThan(40);
      /* Structured data is plain text: markup left in would be shown raw. */
      expect(q.acceptedAnswer.text).not.toMatch(/\*\*|\]\(/);
    }
  });

  it("never types the commission rate", () => {
    const text = JSON.stringify(INFLUENCEURS_AU_BENIN.blocks);
    expect(text).toContain("{commission}");
    expect(text).not.toMatch(/\d+ ?% est prélevée/);
  });

  it("links inside the product with relative paths", () => {
    const text = JSON.stringify(INFLUENCEURS_AU_BENIN.blocks);
    expect(text).not.toContain("https://kolaboafrica.com");
  });
});
