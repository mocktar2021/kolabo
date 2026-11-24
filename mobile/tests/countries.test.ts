/* The mobile market list, held against the web one.

   WHY THIS EXISTS. web/src/lib/countries.ts was cut from seven markets to
   four on 23 October. This app kept all seven for a month, because nothing
   connected the two files and the only thing that said they were related was
   a sentence in a docstring saying "mirrored from web/src/lib/countries.ts".
   A mirror nothing checks is a copy.

   WHAT IT COST. backend/app/modules/auth/service.py refuses a registration
   whose country is not enabled, so Ghana, Cameroon and Nigeria on the mobile
   signup screen were three options out of seven that could not produce an
   account, on the first screen of the app, for the whole of the launch.

   THE SEAM IS A FILE READ, like tests/errorMessages.test.ts reading
   backend/app/**.py and tests/notificationBodies.test.ts beside it. The two
   packages share no module and never will: web is Vite and mobile is Expo,
   with separate package.json files and separate node_modules. Reading the
   other package's source as text is the only honest way to compare them, and
   actions/checkout has already put the whole tree on disk in CI.

   WHAT IT DOES NOT CHECK, deliberately: the names. Web stores one name per
   country and mobile stores an English and a French one, because the mobile
   pickers are localized and the web droplist is not. That divergence is
   recorded in components/profile/PartyDetailsSection.tsx and is not a drift
   to fix here. Only the set of codes has to agree. */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { CITIES, COUNTRIES, countryName, dialFor, joinLocation, splitLocation } from "../src/lib/countries";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = readFileSync(resolve(HERE, "../../web/src/lib/countries.ts"), "utf8");

/* The codes in web's COUNTRIES array, and only that array. The slice stops at
   the first "];" after the declaration, so neither CITIES below it nor the
   KNOWN_COUNTRY_CODES list beside it can leak into the match. Both of those
   do carry closed markets, on purpose, which is exactly why this has to be
   the narrow read rather than every two letter string in the file. */
function webOpenCodes(): string[] {
  const start = WEB.indexOf("export const COUNTRIES");
  expect(start, "web/src/lib/countries.ts no longer declares COUNTRIES").toBeGreaterThan(-1);
  const block = WEB.slice(start, WEB.indexOf("];", start));
  return [...block.matchAll(/code:\s*"([A-Z]{2})"/g)].map((m) => m[1]);
}

/* Never payable through the current gateway: GHS, XAF and NGN sit outside the
   XOF area its BCEAO licence covers. Named rather than derived, so that a
   mistake in the parser above cannot make this pass by matching nothing. */
const CLOSED = ["GH", "CM", "NG"];

describe("the markets this app offers", () => {
  it("offers exactly what the web app offers, in the same order", () => {
    expect(COUNTRIES.map((c) => c.code)).toEqual(webOpenCodes());
  });

  it("offers no market the gateway cannot pay", () => {
    for (const code of CLOSED) {
      expect(COUNTRIES.map((c) => c.code), `${code} cannot complete a signup`).not.toContain(code);
    }
  });

  it("gives every market it offers a dial code and a city list", () => {
    // A country in the picker with no cities drops the creator into free text
    // on profile setup, and one with no dial prefix shows a bare keypad.
    expect(COUNTRIES.length).toBeGreaterThan(0);
    for (const c of COUNTRIES) {
      expect(dialFor(c.code), `${c.code} has no dial prefix`).toMatch(/^\+\d+$/);
      expect(CITIES[c.code]?.length ?? 0, `${c.code} has no cities`).toBeGreaterThan(0);
    }
  });
});

describe("a profile saved while a market was open", () => {
  /* The reason COUNTRIES was not simply trimmed. Closing a market must not
     corrupt the rows created while it was open. */
  it("still parses a location in a market that has since closed", () => {
    expect(splitLocation("Accra, GH")).toEqual({ city: "Accra", country: "GH" });
  });

  it("still names a closed market rather than showing its code", () => {
    expect(countryName("GH", "en")).toBe("Ghana");
    expect(countryName("CM", "fr")).toBe("Cameroun");
  });

  it("still knows a closed market's dial prefix", () => {
    expect(dialFor("NG")).toBe("+234");
  });

  it("round trips an open market the same way it always did", () => {
    expect(splitLocation(joinLocation("Cotonou", "BJ"))).toEqual({ city: "Cotonou", country: "BJ" });
  });

  it("puts an unparseable value in the city field rather than losing it", () => {
    expect(splitLocation("Nowhere, ZZ")).toEqual({ city: "Nowhere, ZZ", country: "" });
  });
});
