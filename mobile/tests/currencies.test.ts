/* The currencies the pricing forms offer are the currencies the open markets
   use, and they are declared once.

   THE MOBILE HALF OF web/src/lib/currencies.test.ts, and a deliberate
   duplicate for the reason punctuation.test.ts gives about itself: the two
   packages share no module, and a guard that only one app runs is worse than
   no guard, because it reads as though both are covered. That was literally
   the situation here. Web was cut to ["XOF"] in PR #219 and held there by its
   copy of this file; mobile kept ["XOF", "XAF", "GHS", "NGN"] in five
   separate files for a month, and nothing anywhere noticed.

   THE VALUE CHECK RUNS IN BOTH DIRECTIONS.

   Too many: a currency in a picker is a promise that money can move in it.
   XAF, GHS and NGN sit outside the XOF area the payment provider's BCEAO
   licence covers, so a brand pricing a brief in naira on the phone produced a
   collaboration nobody could be paid for.

   Too few: the day Ghana opens, country_config.py changes and this package
   does not, and every pricing form silently refuses to let a Ghanaian brand
   price anything in cedis. That direction is quieter and lasts longer,
   because nothing looks broken to anybody who is not Ghanaian.

   AND THE SECOND TEST IS THE ONE WEB DOES NOT HAVE, which is the actual
   subject of KOL-132. Holding the value right in one module is no use if a
   sixth file declares its own list tomorrow: that is precisely how these five
   drifted, each one correct on the day it was written and none of them
   connected to anything. So the list has to be right AND alone, and only the
   second half of that survives somebody adding a screen.

   READ AS TEXT, NOT IMPORTED, because the authority is Python and this is a
   vitest suite in the mobile package. tests/errorMessages.test.ts and
   tests/notificationBodies.test.ts already read backend/app/**.py the same
   way, and actions/checkout has the whole tree on disk in CI.

   IT THROWS RATHER THAN SKIPS when the table cannot be read. A guard that
   quietly does nothing is worse than no guard, because it reads as though it
   is covering something.

   THE REAL FIX IS AN ENDPOINT. GET /payments/config already reports the
   enabled countries; the currency per country belongs in that payload, and
   then both clients read it and both lists go away. Until then the list is a
   mirror and this is what notices when it drifts. */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { CURRENCIES } from "../src/lib/currencies";

const HERE = dirname(fileURLToPath(import.meta.url));
/* mobile/tests up to the repository root, then into the country table. One
   level shallower than the web copy, which sits in web/src/lib. */
const CONFIG = resolve(HERE, "..", "..", "backend", "app", "core", "country_config.py");
const SRC = resolve(HERE, "..", "src");

/* Every row of COUNTRY_CONFIG, in the file's own order:
     "BJ": {"name": "Benin", "currency": "XOF", "language": "fr", "enabled": True},
   The regex names the two fields this test cares about and ignores the rest,
   so adding a key to those dicts does not break it. */
const ROW = /"currency":\s*"([A-Z]{3})"[^}]*"enabled":\s*(True|False)/g;

function backendOpenCurrencies(): string[] {
  const source = readFileSync(CONFIG, "utf8");
  const open: string[] = [];
  let seen = 0;
  for (const match of source.matchAll(ROW)) {
    seen += 1;
    if (match[2] === "True" && !open.includes(match[1])) open.push(match[1]);
  }
  if (seen === 0) {
    throw new Error(
      `Could not read any country row out of ${CONFIG}. If COUNTRY_CONFIG has been ` +
        "reshaped or moved, this test has to follow it rather than be deleted: it is " +
        "the only thing holding the mobile pricing forms' currency list to the markets " +
        "where money can actually move."
    );
  }
  return open;
}

/* Every TypeScript source under mobile/src. The same walk
   tests/punctuation.test.ts does, for the same reason: the question is about
   the tree rather than about any one file somebody remembered to list. */
function sourceFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = resolve(dir, entry);
    if (statSync(full).isDirectory()) found.push(...sourceFiles(full));
    else if (/\.tsx?$/.test(entry)) found.push(full);
  }
  return found;
}

describe("the currencies the pricing forms offer", () => {
  it("are exactly the currencies of the open markets", () => {
    /* Sorted on both sides: this is about which currencies, not about the
       order they appear in a picker. */
    expect([...CURRENCIES].sort()).toEqual([...backendOpenCurrencies()].sort());
  });

  it("offers at least one, because every form defaults to CURRENCIES[0]", () => {
    /* ApplyForm, PackagesSection, CampaignEditForm, CampaignNewScreen and
       InvitationsScreen all seed their state from CURRENCIES[0]. An empty list
       would make that undefined and post a price with no currency at all. */
    expect(CURRENCIES.length).toBeGreaterThan(0);
  });

  it("are declared in exactly one module", () => {
    // The walk is non-vacuous: mobile/src is not an empty tree.
    const files = sourceFiles(SRC);
    expect(files.length).toBeGreaterThan(50);

    const owner = resolve(SRC, "lib", "currencies.ts");
    const offenders = files
      .filter((file) => file !== owner)
      .filter((file) => /const\s+CURRENCIES\s*=\s*\[/.test(readFileSync(file, "utf8")))
      .map((file) => file.slice(SRC.length + 1));

    /* Named in the failure rather than counted, so a sixth copy says where it
       is. The five this replaced were ApplyForm, PackagesSection,
       CampaignEditForm, CampaignNewScreen and InvitationsScreen. */
    expect(offenders).toEqual([]);
  });
});
