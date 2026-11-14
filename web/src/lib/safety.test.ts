/* The report sheet offers exactly the reasons the backend accepts.

   WHY THIS EXISTS. REASON_CODES in backend/app/modules/trust_safety/service.py
   is a closed set, and the refusal for anything outside it is
   report_reason_unknown. So the two failures are not symmetric but they are
   both silent:

     a reason this client offers and the backend does not know is a 400 handed
     to somebody who has just typed out what happened to them, at the moment
     they are least able to absorb a shrug;

     a reason the backend knows and this client never offers is a complaint
     nobody can file, invisible in every direction, because nothing anywhere
     counts the reasons that were never picked.

   No type checker sees across that seam: one side of it is Python. So this
   reads the Python, the same way checkoutFunding.test.ts reads feexpay.py for
   the Mobile Money networks, and the same way errorMessages.test.ts reads
   every AppError code.

   IT ALSO PINS THE ENDPOINTS. The six paths in safety.ts are strings, and the
   router that answers them is Python with its prefix set in a third file. A
   moved route is a 404 on a safety control, which is the one place in the
   product where a dead button is worse than a missing feature. The paths are
   rebuilt here from main.py and router.py and compared with what the client
   actually calls.

   WHAT IT DOES NOT CHECK. Whether a report reaches an admin, or whether a
   block stops a message. Those are backend/tests/test_trust_safety.py,
   test_blocks.py, test_report_guards.py and test_blocks_storefront.py. This
   file checks that the client and the server are talking about the same eight
   reasons and the same six URLs. */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { assertBackendIsThere, readAppFile } from "./backendKeys";
import { REPORT_DECISIONS, REPORT_REASONS, REPORT_STATUSES, reasonKey } from "./safety";

const SERVICE = readAppFile("modules/trust_safety/service.py");
const ROUTER = readAppFile("modules/trust_safety/router.py");
const MODELS = readAppFile("modules/trust_safety/models.py");
const MAIN = readAppFile("main.py");

function readSibling(name: string): string {
  return readFileSync(fileURLToPath(new URL(name, import.meta.url)), "utf8");
}

const CLIENT = readSibling("./safety.ts");
const STRINGS = readSibling("./safetyStrings.ts");

/* The copy bundle is read as TEXT rather than imported, the way
   checkoutFunding.test.ts reads paymentStrings.ts: importing it would run
   i18n.addResourceBundle as a side effect and make a copy test depend on the
   i18n singleton booting. The keys are what is under test and they are
   visible in the source. */
const FR = STRINGS.slice(STRINGS.indexOf("const fr = {"), STRINGS.indexOf("const en = {"));
const EN = STRINGS.slice(STRINGS.indexOf("const en = {"));

const PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

/* key: "sentence" pairs out of one bundle. Single line per key, which is how
   both halves of this file are written and what the assertions below rely on;
   a key whose value is wrapped onto a second line would simply not be found,
   and the symmetry test would say so. */
function entries(block: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of block.split("\n")) {
    const match = /^\s{2}([a-zA-Z0-9_]+):\s*"((?:[^"\\]|\\.)*)"/.exec(line);
    if (match) out.set(match[1], match[2]);
  }
  return out;
}

const fr = entries(FR);
const en = entries(EN);

describe("the backend is readable", () => {
  it("is where this test thinks it is", () => {
    /* Without this, every cross-tier assertion below would pass over an empty
       set and report green while checking nothing at all. */
    expect(() => assertBackendIsThere()).not.toThrow();
  });

  it("still keeps its reason codes in a set literal", () => {
    expect(SERVICE).toContain("REASON_CODES = {");
  });
});

/* The Python set, parsed from the literal. Deliberately narrow: it reads only
   between the opening brace and the first closing one, so a comment below it
   mentioning a code cannot add a phantom entry. */
const backendReasons = (() => {
  const start = SERVICE.indexOf("REASON_CODES = {");
  const block = SERVICE.slice(start, SERVICE.indexOf("}", start));
  return [...block.matchAll(/"([a-z0-9_]+)"/g)].map((m) => m[1]);
})();

describe("the reasons agree with the backend", () => {
  it("found the backend's list", () => {
    /* Guards the parse. One that silently matched nothing would make both
       direction tests below vacuously true. */
    expect(backendReasons.length).toBeGreaterThanOrEqual(8);
    expect(backendReasons).toContain("fake_followers");
    expect(backendReasons).toContain("other");
  });

  it("offers nothing the backend would refuse", () => {
    for (const reason of REPORT_REASONS) {
      expect(
        backendReasons,
        `${reason} is offered in the sheet but REASON_CODES does not have it, ` +
          `so picking it returns report_reason_unknown`
      ).toContain(reason);
    }
  });

  it("offers every reason the backend accepts", () => {
    for (const reason of backendReasons) {
      expect(
        REPORT_REASONS as readonly string[],
        `${reason} is accepted by the backend but no one can pick it in the sheet`
      ).toContain(reason);
    }
  });

  it("offers each reason once", () => {
    expect(new Set(REPORT_REASONS).size).toBe(REPORT_REASONS.length);
  });
});

describe("every reason has words", () => {
  for (const reason of REPORT_REASONS) {
    const key = reasonKey(reason);

    it(`${reason} has a French label`, () => {
      expect(key).toBe(`safety.reason_${reason}`);
      expect(fr.get(`reason_${reason}`), `${key} is missing from the French bundle`).toBeTruthy();
    });

    it(`${reason} has an English label`, () => {
      expect(en.get(`reason_${reason}`), `${key} is missing from the English bundle`).toBeTruthy();
    });

    it(`${reason} is never shown as its own code`, () => {
      /* A label that is just the database value is a sheet written for the
         schema. Underscores are the tell. */
      expect(fr.get(`reason_${reason}`)).not.toContain("_");
      expect(en.get(`reason_${reason}`)).not.toContain("_");
    });
  }

  it("has no label for a reason that cannot be picked", () => {
    const offered = new Set<string>(REPORT_REASONS);
    for (const key of fr.keys()) {
      if (!key.startsWith("reason_")) continue;
      expect(offered, `${key} is translated but no one can pick it`).toContain(
        key.slice("reason_".length)
      );
    }
  });
});

describe("the two languages", () => {
  it("found both bundles", () => {
    expect(fr.size).toBeGreaterThanOrEqual(30);
    expect(en.size).toBeGreaterThanOrEqual(30);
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

  it("register both bundles under the namespace reasonKey uses", () => {
    expect(STRINGS).toContain('i18n.addResourceBundle("fr", "translation", { safety: fr }');
    expect(STRINGS).toContain('i18n.addResourceBundle("en", "translation", { safety: en }');
  });
});

/* THE PREFIX IS NOT IN THE ROUTER. FastAPI routers declare paths relative to
   wherever main.py mounts them, so a client path is only correct as the sum of
   two files, and reading either alone proves nothing. */
describe("the endpoints", () => {
  const prefix = (() => {
    const line = MAIN.split("\n").find((l) => l.includes("trust_safety_router") && l.includes("prefix="));
    expect(line, "main.py does not mount the trust safety router").toBeTruthy();
    const match = /prefix="([^"]+)"/.exec(line as string);
    expect(match, "the mount has no prefix").toBeTruthy();
    return (match as RegExpExecArray)[1];
  })();

  it("are mounted where this client expects", () => {
    expect(prefix).toBe("/trust-safety");
  });

  /* Each route this client uses, as the router spells it. A path with a
     parameter is compared up to the parameter, because the client builds the
     rest with a template literal. */
  for (const [method, path] of [
    ["post", "/reports"],
    ["get", "/reports"],
    ["get", "/reports/{report_id}/message"],
    ["post", "/reports/{report_id}/resolve"],
    ["post", "/blocks/{user_id}"],
    ["delete", "/blocks/{user_id}"],
    ["get", "/blocks"]
  ] as const) {
    it(`${method.toUpperCase()} ${path} exists on the router`, () => {
      expect(ROUTER).toContain(`@router.${method}("${path}"`);
    });

    it(`the client calls ${prefix}${path}`, () => {
      const stem = path.includes("{") ? path.slice(0, path.indexOf("{")) : path;
      /* A template literal for the parameterised ones, a plain string for the
         rest. Either way the stem is what has to match. */
      expect(CLIENT, `no call site for ${prefix}${path}`).toContain(`${prefix}${stem}`);
    });
  }

  it("calls nothing outside the trust safety router", () => {
    const called = [...CLIENT.matchAll(/api<[^>]*>\(\s*[`"]([^`"$]+)/g)].map((m) => m[1]);
    expect(called.length).toBeGreaterThanOrEqual(7);
    for (const path of called) {
      expect(path.startsWith(prefix), `${path} is not under ${prefix}`).toBe(true);
    }
  });
});

/* THE WORDS THE ADMIN PAGE SENDS AND SHOWS. Both sets are module level string
   constants in the Python, so both can go stale silently: a decision the
   backend stopped accepting is a 400 on a button an admin presses while
   working through a queue, and a status the backend started using is a row
   the queue can never display. */
describe("the report vocabulary agrees with the backend", () => {
  /* models.py holds the three statuses as its only module level string
     constants, and DECISIONS in service.py names two of them by constant
     rather than by value, so both have to be read through here. */
  const constants = new Map(
    [...MODELS.matchAll(/^([A-Z_]+) = "([a-z_]+)"$/gm)].map((m) => [m[1], m[2]])
  );

  it("found the status constants", () => {
    expect(constants.get("OPEN")).toBe("open");
    expect(constants.get("REVIEWED")).toBe("reviewed");
    expect(constants.get("DISMISSED")).toBe("dismissed");
    /* Exactly three, so the set comparison below is a real claim: a fourth
       state added to models.py has to arrive here too. */
    expect(constants.size).toBe(3);
  });

  it("knows every state a report can be in", () => {
    expect([...REPORT_STATUSES].sort()).toEqual([...constants.values()].sort());
  });

  const backendDecisions = (() => {
    const line = SERVICE.split("\n").find((l) => l.startsWith("DECISIONS"));
    expect(line, "DECISIONS is no longer a top level assignment").toBeTruthy();
    return [...(line as string).matchAll(/models\.([A-Z_]+)/g)].map(
      (m) => constants.get(m[1]) as string
    );
  })();

  it("found the backend's decisions", () => {
    expect(backendDecisions).toHaveLength(2);
    expect(backendDecisions).not.toContain(undefined);
  });

  it("sends nothing the resolve endpoint would refuse", () => {
    for (const decision of REPORT_DECISIONS) {
      expect(
        backendDecisions,
        `${decision} is a button on the admin page but DECISIONS does not have it, ` +
          `so pressing it returns report_decision_unknown`
      ).toContain(decision);
    }
  });

  it("offers every decision the endpoint accepts", () => {
    for (const decision of backendDecisions) {
      expect(
        [...REPORT_DECISIONS] as string[],
        `${decision} is accepted by the backend but no button sends it`
      ).toContain(decision);
    }
  });

  it("never offers open as a decision", () => {
    /* The obvious mistake, since the three statuses and the two decisions
       overlap: resolving a report to "open" would be accepted by nothing and
       would read, on the button, as a way of reopening a case. There is no
       such endpoint. */
    expect([...REPORT_DECISIONS] as string[]).not.toContain("open");
  });
});
