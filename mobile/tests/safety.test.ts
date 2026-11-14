/* The report sheet offers exactly the reasons the backend accepts, and the
   same ones in the same order as the web app.

   THREE WAYS THIS CAN GO WRONG AND NONE OF THEM IS VISIBLE FROM ONE FILE.

   Against the backend. REASON_CODES in trust_safety/service.py is a closed
   set and the refusal for anything outside it is report_reason_unknown. A
   reason this client offers that the backend does not know is a 400 handed to
   somebody who has just typed out what happened to them, at the moment they
   are least able to absorb a shrug. A reason the backend knows that this
   client never offers is a complaint nobody can file, invisible everywhere,
   because nothing counts the reasons that were never picked.

   Against web. This is the KOL-169 shape, and it has already happened twice:
   a flow changes on the site and the mobile twin is left on the old one.
   checkoutFunding.test.ts exists because of the second time, when every
   attempt to fund an escrow from a phone died for three weeks while web was
   fine. A brand who learns the reason list on the site and then uses the app
   should not have to find it again, and a reader who is told one thing about
   blocking on one surface and something else on the other believes whichever
   they saw first.

   Against itself. A label missing in one language renders as
   "safety.reason_fraud" on the screen where somebody is reporting fraud.

   So this file reads the Python, reads the web sources, and compares. It is
   the mobile half of web/src/lib/safety.test.ts, which does the backend
   comparison for its own client; the cross-client half lives here only,
   because one copy of a comparison is enough and this is the side that
   historically drifts.

   WHAT IT DOES NOT CHECK. Whether a report reaches an admin, or whether a
   block stops a message. Those are the backend's test_trust_safety.py,
   test_blocks.py, test_report_guards.py, test_blocks_storefront.py and
   test_report_queue.py. */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { assertBackendIsThere, readAppFile } from "./backendKeys";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "..", "..");

function read(relative: string): string {
  /* A missing file is a failure and never a skip. If web/ is not on disk the
     cross-client half of this file would quietly stop checking anything,
     which is the exact failure mode it exists to prevent. */
  try {
    return readFileSync(resolve(REPO, relative), "utf8");
  } catch {
    throw new Error(
      `${relative} could not be read. This test compares the mobile safety ` +
        `copy against web and against the backend, so it needs both trees. ` +
        `If the file moved, move this assertion with it rather than deleting it.`
    );
  }
}

const SERVICE = readAppFile("modules/trust_safety/service.py");
const ROUTER = readAppFile("modules/trust_safety/router.py");
const MAIN = readAppFile("main.py");

const MOBILE_MENU = read("mobile/src/components/SafetyMenu.tsx");
const MOBILE_THREAD = read("mobile/src/screens/MessageThreadScreen.tsx");
const WEB_MENU = read("web/src/components/SafetyMenu.tsx");
const WEB_THREAD = read("web/src/pages/Messages.tsx");
const MOBILE_LIB = read("mobile/src/lib/safety.ts");
const MOBILE_STRINGS = read("mobile/src/lib/safetyStrings.ts");
const MOBILE_SUPPORT = read("mobile/src/lib/support.ts");
const WEB_LIB = read("web/src/lib/safety.ts");
const WEB_STRINGS = read("web/src/lib/safetyStrings.ts");
const WEB_SUPPORT = read("web/src/lib/support.ts");

const PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

/* NOTHING IS IMPORTED FROM src/, and that is forced rather than chosen.
   vitest runs with environment "node" and no aliases (see
   mobile/vitest.config.ts), and src/lib/safety.ts imports src/lib/api.ts,
   which imports src/lib/config.ts, which imports expo-constants and
   react-native. Pulling a native module into a node runner is how a test
   file starts failing for a reason that has nothing to do with what it
   checks. checkoutFunding.test.ts reads source text for the same reason, and
   so does this.

   The declared list, out of the source. Both clients are parsed the same way
   below, so an order comparison between them is apples to apples. */
function declaredReasons(source: string): string[] {
  const start = source.indexOf("export const REPORT_REASONS = [");
  /* A throw rather than an expect, because this runs while the file is being
     collected, before any test exists to fail. A renamed constant should stop
     the run with a sentence that says so. */
  if (start === -1) throw new Error("REPORT_REASONS is no longer a declared array");
  const block = source.slice(start, source.indexOf("]", start));
  const found = [...block.matchAll(/"([a-z0-9_]+)"/g)].map((m) => m[1]);
  if (found.length === 0) throw new Error("REPORT_REASONS parsed as empty");
  return found;
}

const REPORT_REASONS = declaredReasons(MOBILE_LIB);

/* The key the app builds for a reason label. Asserted against the source
   rather than called, for the import reason above, so a change to the
   function has to be a change here too. */
function reasonKey(reason: string): string {
  return `safety.reason_${reason}`;
}

/* key: "sentence" pairs out of one bundle, read as TEXT rather than imported:
   importing safetyStrings would run i18n.addResourceBundle as a side effect
   and make a copy test depend on the i18n singleton booting. One line per
   key, which is how both halves are written; a key wrapped onto a second line
   would simply not be found and the symmetry test would say so. */
function entries(block: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of block.split("\n")) {
    const match = /^\s{2}([a-zA-Z0-9_]+):\s*"((?:[^"\\]|\\.)*)"/.exec(line);
    if (match) out.set(match[1], match[2]);
  }
  return out;
}

function bundles(source: string): { fr: Map<string, string>; en: Map<string, string> } {
  const frBlock = source.slice(source.indexOf("const fr = {"), source.indexOf("const en = {"));
  const enBlock = source.slice(source.indexOf("const en = {"));
  return { fr: entries(frBlock), en: entries(enBlock) };
}

const mobile = bundles(MOBILE_STRINGS);
const web = bundles(WEB_STRINGS);

/* Everything from the import line down. The header comment above it is
   deliberately different on the two sides: each explains itself to a reader
   of that package. Everything below it is copy and must be identical.

   LINE ENDINGS ARE NORMALISED FIRST, because this test is about words and not
   about bytes. The repository stores LF and CI checks out LF, but a Windows
   clone with core.autocrlf set gets CRLF, and a file written into the tree by
   hand rather than by git can be LF beside it. Comparing raw would then fail
   on a machine where the copy is perfectly identical, and a test that cries
   wolf on one developer's laptop is a test that gets deleted. */
function sharedPart(source: string): string {
  const marker = 'import i18n from "../i18n";';
  const at = source.indexOf(marker);
  expect(at, "the copy bundle no longer starts with the i18n import").toBeGreaterThan(-1);
  return source.slice(at).replace(/\r\n/g, "\n");
}

describe("the backend is readable", () => {
  it("is where this test thinks it is", () => {
    expect(() => assertBackendIsThere()).not.toThrow();
  });

  it("still keeps its reason codes in a set literal", () => {
    expect(SERVICE).toContain("REASON_CODES = {");
  });

  it("and the app still builds a label key the way this file assumes", () => {
    /* reasonKey is re-implemented above instead of imported, so the one line
       it mirrors has to be pinned or the mirror can go stale silently. */
    expect(MOBILE_LIB).toContain("return `safety.reason_${reason}`;");
  });
});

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
        REPORT_REASONS,
        `${reason} is accepted by the backend but no one can pick it in the app`
      ).toContain(reason);
    }
  });

  it("offers each reason once", () => {
    expect(new Set(REPORT_REASONS).size).toBe(REPORT_REASONS.length);
  });
});

describe("the two clients offer the same reasons", () => {
  /* Read out of the web source rather than imported: vitest here runs with
     mobile/ as its root and web/ is a separate package with its own tsconfig
     and its own react. Reading the text is what checkoutFunding.test.ts does
     with web/src/lib/checkout.ts for the same reason. */
  const webReasons = declaredReasons(WEB_LIB);

  it("found web's list", () => {
    expect(webReasons.length).toBeGreaterThanOrEqual(8);
  });

  it("in the same order", () => {
    /* ORDER AND NOT ONLY MEMBERSHIP. The order is a decision written down in
       both files: the three reasons about a follower number first, because
       that is what a brand doubts about a creator, then conduct, then other.
       Somebody who learned the list on one surface reads the other by
       position. */
    expect(REPORT_REASONS).toEqual(webReasons);
  });
});

describe("every reason has words", () => {
  for (const reason of REPORT_REASONS) {
    const key = reasonKey(reason);

    it(`${reason} has a French label`, () => {
      expect(key).toBe(`safety.reason_${reason}`);
      expect(mobile.fr.get(`reason_${reason}`), `${key} is missing from the French bundle`).toBeTruthy();
    });

    it(`${reason} has an English label`, () => {
      expect(mobile.en.get(`reason_${reason}`), `${key} is missing from the English bundle`).toBeTruthy();
    });

    it(`${reason} is never shown as its own code`, () => {
      /* A label that is just the database value is a sheet written for the
         schema. Underscores are the tell. */
      expect(mobile.fr.get(`reason_${reason}`)).not.toContain("_");
      expect(mobile.en.get(`reason_${reason}`)).not.toContain("_");
    });
  }

  it("has no label for a reason that cannot be picked", () => {
    const offered = new Set(REPORT_REASONS);
    for (const key of mobile.fr.keys()) {
      if (!key.startsWith("reason_")) continue;
      expect(offered, `${key} is translated but no one can pick it`).toContain(
        key.slice("reason_".length)
      );
    }
  });
});

describe("the two languages", () => {
  it("found both bundles", () => {
    expect(mobile.fr.size).toBeGreaterThanOrEqual(30);
    expect(mobile.en.size).toBeGreaterThanOrEqual(30);
  });

  it("carry the same keys", () => {
    expect([...mobile.fr.keys()].sort()).toEqual([...mobile.en.keys()].sort());
  });

  it("ask for the same interpolation values", () => {
    const mismatched: string[] = [];
    for (const [key, french] of mobile.fr) {
      const english = mobile.en.get(key);
      if (english === undefined) continue; // the test above owns that failure
      const a = [...french.matchAll(PLACEHOLDER)].map((m) => m[1]).sort().join(",");
      const b = [...english.matchAll(PLACEHOLDER)].map((m) => m[1]).sort().join(",");
      if (a !== b) mismatched.push(`${key}: fr[${a}] vs en[${b}]`);
    }
    expect(mismatched).toEqual([]);
  });

  it("have no empty sentence", () => {
    const blank = [...mobile.fr, ...mobile.en]
      .filter(([, text]) => text.trim() === "")
      .map(([key]) => key);
    expect(blank).toEqual([]);
  });

  it("register both bundles under the namespace reasonKey uses", () => {
    expect(MOBILE_STRINGS).toContain('i18n.addResourceBundle("fr", "translation", { safety: fr }');
    expect(MOBILE_STRINGS).toContain('i18n.addResourceBundle("en", "translation", { safety: en }');
  });
});

describe("the two clients say the same thing", () => {
  it("carry the same keys", () => {
    expect([...mobile.fr.keys()].sort()).toEqual([...web.fr.keys()].sort());
    expect([...mobile.en.keys()].sort()).toEqual([...web.en.keys()].sort());
  });

  it("word for word, in both languages", () => {
    /* IDENTICAL AND NOT MERELY EQUIVALENT. These are the sentences a reader
       meets at the worst moment they will have on Kolabo. A block that
       "stops new contact" on the phone and "stops this person starting
       anything new with you" on the site reads as two different promises
       about the same button.

       If a platform ever genuinely needs its own wording, add a key for it
       rather than editing a shared one, and list it as an exemption here with
       the reason. */
    const differing: string[] = [];
    for (const [language, a, b] of [
      ["fr", mobile.fr, web.fr],
      ["en", mobile.en, web.en],
    ] as const) {
      for (const [key, text] of a) {
        const other = b.get(key);
        if (other === undefined) continue; // the test above owns that failure
        if (other !== text) differing.push(`${language}.${key}`);
      }
    }
    expect(differing).toEqual([]);
  });

  it("from the same source text, so a diff on one is a diff on both", () => {
    /* Stronger than the key and sentence comparisons above, and cheaper to
       keep true: the whole file below the import line is the same bytes. The
       header comment above it differs on purpose, because each explains
       itself to a reader of that package. */
    expect(sharedPart(MOBILE_STRINGS)).toBe(sharedPart(WEB_STRINGS));
  });
});

describe("the support address", () => {
  /* ONE FACT, TWO FILES, which is what web/src/lib/support.ts was written to
     prevent. Its own header records hello@kolaboafrica.com being published
     everywhere with no mailbox behind it. There is no module the two apps
     share, so the copy is pinned here instead. */
  function address(source: string): string {
    const match = /SUPPORT_EMAIL = "([^"]+)"/.exec(source);
    expect(match, "SUPPORT_EMAIL is no longer a quoted literal").toBeTruthy();
    return (match as RegExpExecArray)[1];
  }

  it("is the same on both clients", () => {
    expect(address(MOBILE_SUPPORT)).toBe(address(WEB_SUPPORT));
  });

  it("is a real address and not a placeholder", () => {
    expect(address(MOBILE_SUPPORT)).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/);
  });

  it("builds the href from the address rather than writing the scheme twice", () => {
    expect(MOBILE_SUPPORT).toContain("mailto:${SUPPORT_EMAIL}");
  });
});

/* THE PREFIX IS NOT IN THE ROUTER. FastAPI routers declare paths relative to
   wherever main.py mounts them, so a client path is only correct as the sum
   of two files, and reading either alone proves nothing. */
describe("the endpoints", () => {
  const prefix = (() => {
    const line = MAIN.split("\n").find(
      (l) => l.includes("trust_safety_router") && l.includes("prefix=")
    );
    expect(line, "main.py does not mount the trust safety router").toBeTruthy();
    const match = /prefix="([^"]+)"/.exec(line as string);
    expect(match, "the mount has no prefix").toBeTruthy();
    return (match as RegExpExecArray)[1];
  })();

  it("are mounted where this client expects", () => {
    expect(prefix).toBe("/trust-safety");
  });

  /* The four routes the app uses. The two admin ones are web only: there is
     no report queue in the app, because an admin works from a desk. */
  for (const [method, path] of [
    ["post", "/reports"],
    ["post", "/blocks/{user_id}"],
    ["delete", "/blocks/{user_id}"],
    ["get", "/blocks"],
  ] as const) {
    it(`${method.toUpperCase()} ${path} exists on the router`, () => {
      expect(ROUTER).toContain(`@router.${method}("${path}"`);
    });

    it(`the app calls ${prefix}${path}`, () => {
      const stem = path.includes("{") ? path.slice(0, path.indexOf("{")) : path;
      expect(MOBILE_LIB, `no call site for ${prefix}${path}`).toContain(`${prefix}${stem}`);
    });
  }

  it("calls nothing outside the trust safety router", () => {
    const called = [...MOBILE_LIB.matchAll(/api<[^>]*>\(\s*[`"]([^`"$]+)/g)].map((m) => m[1]);
    expect(called.length).toBeGreaterThanOrEqual(4);
    for (const path of called) {
      expect(path.startsWith(prefix), `${path} is not under ${prefix}`).toBe(true);
    }
  });

  it("asks for no admin endpoint", () => {
    /* The app has no moderation screen and should not grow one by accident:
       GET /reports and the resolve route are admin gated, and a call to
       either from a phone is a 403 on a screen nobody meant to build. */
    expect(MOBILE_LIB).not.toContain("/resolve");
    expect(MOBILE_LIB).not.toContain("report_status");
  });
});

/* REPORTING THE CONTENT WHERE THE CONTENT IS, on both clients.

   Guideline 1.2 asks for a mechanism to report objectionable content. A
   control on a profile satisfies that on paper; a control on the message
   itself is what a person reaches for when a message is the problem, and it
   is the reading a reviewer applies. So both clients carry it, and the point
   of this block is that they keep carrying it TOGETHER.

   This is the KOL-169 shape for the third time. The funding path and the
   reason list have both already diverged between web and mobile because a
   change landed on one and not the other, and a safety control that exists
   on the site and not in the app is the version of that failure that gets
   noticed by a reviewer rather than by a test.

   Read as source text, like everything else here: there is no simulator in
   CI, and what would break is a prop that stopped being passed, which is
   visible in the source and nowhere else. */
describe("a message can be reported from the thread", () => {
  for (const [label, menu] of [
    ["mobile", MOBILE_MENU],
    ["web", WEB_MENU],
  ] as const) {
    it(`${label} can aim a report at something other than a person`, () => {
      expect(menu, "the menu no longer takes a report target").toContain("reportTargetType");
      expect(menu).toContain("reportTargetId");
    });

    it(`${label} still defaults to reporting the person`, () => {
      /* A profile call site passes neither prop. If the default went away,
         every existing report would start sending an undefined target and the
         backend would refuse it as a missing field. */
      expect(menu).toMatch(/reportTargetType\s*=\s*"user"/);
      expect(menu).toMatch(/reportTargetId\s*\?\?\s*targetUserId/);
    });

    it(`${label} blocks the person even when the report is about a message`, () => {
      /* The sender is who you do not want to hear from again. A block aimed
         at a message id would be refused, and silently, since the block half
         of the combined action swallows its own failure by design. */
      expect(menu).toMatch(/blockUser\(token,\s*targetUserId/);
    });
  }

  for (const [label, thread] of [
    ["mobile", MOBILE_THREAD],
    ["web", WEB_THREAD],
  ] as const) {
    it(`${label} puts the control on the thread`, () => {
      expect(thread, "the thread screen does not render SafetyMenu").toContain("<SafetyMenu");
      expect(thread).toContain('reportTargetType="message"');
    });

    it(`${label} reports the message that was tapped`, () => {
      /* Not the thread, not the last message. The id of the one on screen. */
      expect(thread).toMatch(/reportTargetId=\{m\.id\}/);
    });

    it(`${label} offers it only on messages somebody else sent`, () => {
      /* report_self is a 400 for users and reporting your own message is
         nothing a person means. The source guards on `mine`. */
      expect(thread).toMatch(/!mine/);
    });
  }
});
