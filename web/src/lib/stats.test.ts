/* The statistics page is reading the fields the backend actually sends.

   WHY THIS EXISTS. GET /admin/stats answers four nested blocks and about forty
   field names, and every one of them crosses a seam no type checker sees: one
   side is a Python dict literal, the other a TypeScript type that merely
   claims what that dict contains. A field renamed on the Python side does not
   break the build. It renders as "undefined" beside a label, or as nothing at
   all, on the one page in the product whose entire job is to be trusted with
   numbers. A figure that is quietly absent is worse than a page that fails,
   because the page that fails gets fixed.

   So this reads the Python, the way safety.test.ts reads service.py for the
   eight report reasons and checkoutFunding.test.ts reads feexpay.py for the
   Mobile Money networks, and compares both directions.

   IT ALSO CHECKS THAT EVERY KEY THE PAGE ASKS FOR HAS WORDS. A missing i18n
   key does not throw: i18next returns the key, so the page renders the string
   "stats.moneyNote" in the middle of a sentence. Both bundles are checked, in
   both directions, because a key present in English and missing in French is
   invisible to anybody developing in English and is the first thing the
   founder sees.

   WHAT IT DOES NOT CHECK. Whether any figure is correct. That is
   backend/tests/test_admin_stats.py, which counts rows it inserted itself.
   This file checks that the two tiers are talking about the same fields, the
   same endpoint and the same words. */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { assertBackendIsThere, readAppFile } from "./backendKeys";
import { signupWindowDays } from "./stats";

const STATS_PY = readAppFile("modules/admin/stats.py");
const ADMIN_ROUTER = readAppFile("modules/admin/router.py");
const MAIN = readAppFile("main.py");

function readFile(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), "utf8");
}

const CLIENT = readFile("./stats.ts");
const STRINGS = readFile("./statsStrings.ts");
const PAGE = readFile("../pages/AdminStats.tsx");

/* Read as TEXT rather than imported, the way safety.test.ts reads
   safetyStrings.ts: importing it would run i18n.addResourceBundle as a side
   effect and make a copy test depend on the i18n singleton booting. */
const FR_BLOCK = STRINGS.slice(STRINGS.indexOf("const fr = {"), STRINGS.indexOf("const en = {"));
const EN_BLOCK = STRINGS.slice(STRINGS.indexOf("const en = {"));

const PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

function entries(block: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of block.split("\n")) {
    const match = /^\s{2}([a-zA-Z0-9_]+):\s*"((?:[^"\\]|\\.)*)"/.exec(line);
    if (match) out.set(match[1], match[2]);
  }
  return out;
}

const fr = entries(FR_BLOCK);
const en = entries(EN_BLOCK);

/* The response fields, as the Python writes them. Only keys that start a line
   inside a dict literal, which is every field of every block: the formatter
   puts one per line. Deliberately narrow so that a quoted word inside an
   expression or a docstring cannot add a phantom field. */
const responseFields = [...STATS_PY.matchAll(/^\s+"([a-z][a-z0-9_]*)":/gm)].map((m) => m[1]);

/* Every quoted key anywhere in the file, used as the SUPERSET for the reverse
   direction: amount and count are written inline inside the money buckets and
   so never start a line, but they are still real fields and the client is
   entitled to declare them. */
const everyPythonKey = new Set([...STATS_PY.matchAll(/"([a-z][a-z0-9_]*)":/g)].map((m) => m[1]));

/* Every field the client declares. Two space indent is how a type member is
   written in stats.ts and nothing else in that file matches: the one function
   body has no property at that indent. */
const clientFields = [...CLIENT.matchAll(/^ {2}([a-z][a-z0-9_]*):/gm)].map((m) => m[1]);

describe("the backend is readable", () => {
  it("is where this test thinks it is", () => {
    /* Without this every cross-tier assertion below would run over an empty
       string and report green while checking nothing at all. */
    expect(() => assertBackendIsThere()).not.toThrow();
  });

  it("still builds the response from dict literals", () => {
    expect(STATS_PY).toContain("def platform_stats(");
    /* Guards the parse above. A set that silently matched nothing would make
       both direction tests vacuously true. */
    expect(responseFields.length).toBeGreaterThanOrEqual(40);
    expect(responseFields).toContain("generated_at");
    expect(responseFields).toContain("users_total");
    expect(responseFields).toContain("orders_lapsed_unswept");
    expect(responseFields).toContain("reviews_average_stars");
  });

  it("found the fields the client declares", () => {
    expect(clientFields.length).toBeGreaterThanOrEqual(40);
    expect(clientFields).toContain("generated_at");
    expect(clientFields).toContain("commission");
  });
});

describe("the client knows every field the backend sends", () => {
  for (const field of new Set(responseFields)) {
    it(`declares ${field}`, () => {
      expect(
        CLIENT,
        `${field} is in the GET /admin/stats response and nothing in stats.ts ` +
          `mentions it, so the page cannot show it`
      ).toContain(field);
    });
  }
});

describe("the client declares no field the backend does not send", () => {
  for (const field of new Set(clientFields)) {
    it(`${field} exists in the Python`, () => {
      expect(
        everyPythonKey,
        `stats.ts declares ${field} but stats.py never writes it, so the page ` +
          `reads undefined and renders it as a figure`
      ).toContain(field);
    });
  }
});

/* THE SIGNUP WINDOWS ARE BUILT FROM A TUPLE, not written out, so their keys
   are the only ones in the response that the Python can change without
   touching a dict literal. signupWindowDays is the client's only knowledge of
   how they are spelled. */
describe("the signup windows", () => {
  const windows = (() => {
    const line = STATS_PY.split("\n").find((l) => l.startsWith("RECENT_WINDOWS"));
    expect(line, "RECENT_WINDOWS is no longer a top level assignment").toBeTruthy();
    return [...(line as string).matchAll(/\d+/g)].map((m) => Number(m[0]));
  })();

  it("found the backend's windows", () => {
    expect(windows.length).toBeGreaterThanOrEqual(2);
    expect(windows).toContain(7);
  });

  it("are all labelled by the page", () => {
    for (const days of windows) {
      expect(
        signupWindowDays(`last_${days}_days`),
        `the ${days} day window would reach the page with no label`
      ).toBe(days);
    }
  });

  it("reads nothing it was not given", () => {
    expect(signupWindowDays("users_total")).toBeNull();
    expect(signupWindowDays("last__days")).toBeNull();
    expect(signupWindowDays("")).toBeNull();
  });
});

/* THE PREFIX IS NOT IN THE ROUTER. FastAPI routers declare paths relative to
   wherever main.py mounts them, so the client path is only correct as the sum
   of two files and reading either alone proves nothing. */
describe("the endpoint", () => {
  const prefix = (() => {
    const line = MAIN.split("\n").find((l) => l.includes("admin_router") && l.includes("prefix="));
    expect(line, "main.py does not mount the admin router").toBeTruthy();
    const match = /prefix="([^"]+)"/.exec(line as string);
    expect(match, "the mount has no prefix").toBeTruthy();
    return (match as RegExpExecArray)[1];
  })();

  it("is mounted where this client expects", () => {
    expect(prefix).toBe("/admin");
  });

  it("exists on the admin router", () => {
    expect(ADMIN_ROUTER).toContain('@router.get("/stats"');
  });

  it("is behind the full admin check rather than a queue check", () => {
    /* The whole reason this page is separate: somebody working disputes reads
       the queues and must not read revenue. If the dependency ever changes,
       that decision has been reversed silently. */
    expect(ADMIN_ROUTER).toContain("get_current_admin");
  });

  it("is the path the client calls", () => {
    expect(CLIENT).toContain(`${prefix}/stats`);
  });

  it("calls nothing else", () => {
    const called = [...CLIENT.matchAll(/api<[^>]*>\(\s*["`]([^"`$]+)/g)].map((m) => m[1]);
    expect(called).toEqual([`${prefix}/stats`]);
  });
});

describe("the two languages", () => {
  it("found both bundles", () => {
    expect(fr.size).toBeGreaterThanOrEqual(40);
    expect(en.size).toBeGreaterThanOrEqual(40);
  });

  it("carry the same keys", () => {
    expect([...fr.keys()].sort()).toEqual([...en.keys()].sort());
  });

  it("ask for the same interpolation values", () => {
    const mismatched: string[] = [];
    for (const [key, french] of fr) {
      const english = en.get(key);
      if (english === undefined) continue; // the test above owns that failure
      const a = [...french.matchAll(PLACEHOLDER)].map((m) => m[1]).sort().join(",");
      const b = [...english.matchAll(PLACEHOLDER)].map((m) => m[1]).sort().join(",");
      if (a !== b) mismatched.push(`${key}: fr[${a}] vs en[${b}]`);
    }
    expect(mismatched).toEqual([]);
  });

  it("have no empty sentence", () => {
    const blank = [...fr, ...en].filter(([, text]) => text.trim() === "").map(([key]) => key);
    expect(blank).toEqual([]);
  });

  it("register both bundles under the namespace the page reads", () => {
    expect(STRINGS).toContain('i18n.addResourceBundle("fr", "translation", { stats: fr }');
    expect(STRINGS).toContain('i18n.addResourceBundle("en", "translation", { stats: en }');
  });
});

describe("every key the page asks for has words", () => {
  const asked = [...new Set([...PAGE.matchAll(/t\("stats\.([A-Za-z0-9_]+)"/g)].map((m) => m[1]))];

  it("found the page's keys", () => {
    /* The negative control. A parse that matched nothing would make the loop
       below empty and the whole describe block green. */
    expect(asked.length).toBeGreaterThanOrEqual(40);
    expect(asked).toContain("moneyEmpty");
    expect(asked).not.toContain("aKeyNobodyWrote");
  });

  for (const key of asked) {
    it(`stats.${key} is in both bundles`, () => {
      expect(fr.get(key), `stats.${key} renders as its own key in French`).toBeTruthy();
      expect(en.get(key), `stats.${key} renders as its own key in English`).toBeTruthy();
    });
  }

  it("has no copy for something the page never shows", () => {
    const unused = [...fr.keys()].filter((key) => !asked.includes(key));
    expect(unused, "written and never rendered").toEqual([]);
  });
});
