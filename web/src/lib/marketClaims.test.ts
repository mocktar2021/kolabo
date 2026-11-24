/* The public copy's claims about markets and about money, held to the code.

   WHY THIS FILE EXISTS. Three bundles say, in their own docstrings, that
   nothing connects a sentence on a public page to the list in
   lib/countries.ts. That was true, and it cost the same sentence twice:

     marketingStrings.faq3a named a two country pilot for weeks after four
     markets were open, and was rewritten so it could not go stale again.

     sitePageStrings.where1 and pricingPage.pay2 then said the same thing on
     /for-brands and /pricing, in both languages, because that file was
     written afterwards and nobody was told. It understated the footprint by
     half and named Ghana, Cameroon and Nigeria as next, which sit outside the
     gateway's BCEAO licence and are a second gateway rather than a config
     change (docs/PAYMENTS_FEDAPAY.md).

   A comment could not stop that, and did not. This connects them.

   THE SECOND HALF IS THE FEE CLAIM KOL-153 WAS ABOUT. On 31 October a brand
   funded a 500 XOF escrow and 509 left their Mobile Money wallet: FeexPay
   adds its collection fee on top of the requested amount and charges it to
   the payer. spendHonesty.test.ts was written for that sentence and reads
   spendStrings, guideStrings, paymentStrings and Checkout. sitePageStrings was
   not on the list, so the claim that the provider's fees are ours and not the
   brand's went up on the two pages a brand reads before deciding. That
   omission is why this file reads several bundles rather than one.

   COMMENTS ARE STRIPPED BEFORE EVERY SEARCH, and that is load-bearing rather
   than tidy. The docstring of every file this reads now quotes the sentence it
   fixed, including this one, so a search over raw source would fail on the
   commentary that documents the fix. spendHonesty.test.ts records the same
   trap from the other direction: its needle passed only because a quote
   happened to wrap. A guard that fires on its own explanation is not a guard.
   Only block comments are stripped, deliberately: nothing here uses line
   comments, and stripping those would eat the "https://" inside a string.

   TYPOGRAPHIC APOSTROPHES ARE FOLDED to the straight one before every search.
   Every apostrophe in all three bundles is U+0027 today, and the needles below
   are written that way, so one curly apostrophe typed into "Cote d'Ivoire" or
   "l'operateur" would make a true sentence read as a missing one. A guard that
   fails on correct copy gets deleted by the next person in a hurry.

   ASSERTS ON SOURCE TEXT, the pattern siteRoutes.test.ts, punctuation.test.ts
   and spendHonesty.test.ts already use for claims a render cannot reach.

   WHEN A MARKET OPENS, this test fails, and that is the point: the commit that
   opens it already has to touch countries.ts, country_config.py, the seed and
   the payments config, and now has to say so in the copy as well. That is the
   fifth place core/country_config.py's own list should have named. */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { COUNTRIES } from "./countries";

const HERE = dirname(fileURLToPath(import.meta.url));

/* Block comments out, whitespace collapsed. The second half is the near miss
   spendHonesty.test.ts records: a guard that depends on where a line breaks
   is not a guard. */
const copy = (p: string) =>
  readFileSync(resolve(HERE, p), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/[’ʼ´]/g, "'")
    .replace(/\s+/g, " ");

/* Every bundle whose sentences a visitor can read without an account, plus
   the guide, which an app-store reviewer opens cold with no session. */
const BUNDLES: Record<string, string> = {
  marketingStrings: copy("./marketingStrings.ts"),
  sitePageStrings: copy("./sitePageStrings.ts"),
  guideStrings: copy("./guideStrings.ts"),
};

/* The open markets, by the names the copy actually uses, in both languages.
   Keyed on the code in countries.ts so that the day one is added or removed,
   a missing entry here is a failure rather than a silence. */
const NAMES: Record<string, readonly string[]> = {
  BJ: ["Benin", "Bénin"],
  TG: ["Togo"],
  CI: ["Cote d'Ivoire", "Côte d'Ivoire"],
  SN: ["Senegal", "Sénégal"],
};

/* Not payable, and so not to be named as next. GHS, XAF and NGN sit outside
   the XOF area the gateway's licence covers, which makes each of these a
   second gateway. Naming one in public copy today can only be a roadmap
   commitment, and it is not ours to publish. */
const CLOSED = ["Ghana", "Cameroun", "Cameroon", "Nigeria"];

describe("the open markets are the markets the copy names", () => {
  it("has a name on file for every country countries.ts offers", () => {
    // Keeps the table above honest the day a market opens or closes.
    expect(COUNTRIES.map((c) => c.code).sort()).toEqual(Object.keys(NAMES).sort());
  });

  for (const [name, text] of Object.entries(BUNDLES)) {
    it(`${name} names all four open markets, or none of them`, () => {
      const named = Object.entries(NAMES).filter(([, forms]) =>
        forms.some((form) => text.includes(form))
      );
      // A bundle may say nothing at all about the footprint. What it may not
      // do is name some of the open markets and leave the others out, which is
      // exactly how "Benin and Togo" outlived two more countries opening.
      if (named.length === 0) return;
      expect(named.map(([code]) => code).sort()).toEqual(Object.keys(NAMES).sort());
    });

    it(`${name} names no market that cannot be paid`, () => {
      for (const closed of CLOSED) {
        expect(text).not.toContain(closed);
      }
    });

    it(`${name} does not describe a pilot`, () => {
      // The operative phrase of the sentence that went stale twice, in both
      // languages, rather than the whole sentence, so that a reworded version
      // of the same claim is caught as well.
      expect(text).not.toContain("pilote démarre");
      expect(text).not.toContain("pilot starts");
    });
  }
});

describe("what the brand is told about the operator's fee", () => {
  const SITE = BUNDLES.sitePageStrings;

  it("never tells a brand the provider's fees are not theirs", () => {
    // forBrands.fee2 carried both of these. The payer carries the collection
    // fee: 500 requested, 509 gone from the wallet.
    expect(SITE).not.toContain("pas à la vôtre");
    expect(SITE).not.toContain("not yours");
  });

  it("never promises a brand there is no markup at checkout", () => {
    expect(SITE).not.toContain("majoration à la commande");
    expect(SITE).not.toContain("no markup at checkout");
  });

  it("says the operator adds a fee, in both languages", () => {
    // The same positive assertion spendHonesty makes about the statement
    // screen. One language carrying it is half the users told the truth.
    expect(SITE).toContain("opérateur Mobile Money");
    expect(SITE).toContain("Mobile Money operator");
  });

  it("says that fee is the operator's and not Kolabo's", () => {
    // Without this the disclosure creates the suspicion it exists to prevent.
    expect(SITE).toContain("non à Kolabo");
    expect(SITE).toContain("not to Kolabo");
  });

  it("keeps the claim that is true: the commission is not on what the brand pays", () => {
    // A fix that quietly dropped this would leave brands thinking we take a
    // cut from both sides.
    expect(SITE).toContain("jamais sur ce que vous payez");
    expect(SITE).toContain("never out of what you pay");
  });
});
