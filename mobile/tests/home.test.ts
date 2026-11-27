/* The Home tab's arithmetic, and the keys it renders.

   Home is counts and totals derived from four payloads, and a count derived
   in a render function is a count nothing can check. lib/home.ts exists so
   these rules can be stated as examples, and every example below is a row
   that would otherwise be wrong on somebody's first screen after signing in.

   The last block does not test arithmetic at all. It reads
   screens/DashboardScreen.tsx as TEXT and holds every translation key in it
   against the two files that declare keys, because a mistyped key does not
   fail a build or a type check: it renders "home.rowOrdres" at the reader, in
   both languages, forever. The same seam as tests/currencies.test.ts and the
   web suite's sitemap test. */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CREATOR_STEPS,
  activeCampaigns,
  briefsToPrice,
  contractsToFund,
  contractsToSign,
  missingCreatorSteps,
  moneyLines,
  ordersToAnswer,
} from "../src/lib/home";
import { MIN_LIVE_PACKAGES } from "../src/lib/pricing";
import type { Campaign, InvitationWithCampaign } from "../src/lib/campaignTypes";
import type { ContractListItem } from "../src/lib/contractTypes";
import type { OnboardingStatus } from "../src/lib/profileTypes";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

/* Factories set only the fields the function under test reads, and say so by
   casting. The alternative is forty irrelevant fields per fixture, which is
   how a test stops being readable as a statement about the rule. */
function status(over: Partial<OnboardingStatus> = {}): OnboardingStatus {
  return {
    has_bio: true,
    has_categories: true,
    has_pricing: true,
    has_packages: true,
    has_social: true,
    has_birth_date: true,
    has_party_details: true,
    active_package_count: MIN_LIVE_PACKAGES,
    is_live: true,
    ...over,
  };
}

/* A naive UTC timestamp, the shape the API serialises and lib/dates parses.
   Built by slicing the Z off an ISO string, so the value really is UTC and
   the test cannot pass or fail on the runner's time zone. */
function apiTime(offsetMs: number): string {
  return new Date(Date.now() + offsetMs).toISOString().slice(0, 19);
}

function order(over: { expires_at?: string | null; status?: string } = {}): InvitationWithCampaign {
  return {
    id: "inv",
    campaign_id: "camp",
    influencer_user_id: "creator",
    status: "invited",
    business_company_name: null,
    campaign: { id: "camp", is_direct: true } as unknown as Campaign,
    proposal: {
      id: "prop",
      status: over.status ?? "submitted",
      expires_at: over.expires_at === undefined ? apiTime(3600_000) : over.expires_at,
    } as unknown as InvitationWithCampaign["proposal"],
    proposal_history: [],
  };
}

function brief(over: Partial<InvitationWithCampaign> = {}): InvitationWithCampaign {
  return {
    id: "inv",
    campaign_id: "camp",
    influencer_user_id: "creator",
    status: "invited",
    business_company_name: null,
    campaign: { id: "camp", is_direct: false } as unknown as Campaign,
    proposal: null,
    proposal_history: [],
    ...over,
  };
}

function contract(over: Partial<ContractListItem> = {}): ContractListItem {
  return {
    status: "signed",
    business_signed: true,
    influencer_signed: true,
    fully_signed: true,
    escrow_status: null,
    campaign_id: "camp",
    ...over,
  } as unknown as ContractListItem;
}

describe("what is left before a creator is findable", () => {
  it("asks for nothing of a complete profile", () => {
    expect(missingCreatorSteps(status())).toEqual([]);
  });

  it("asks for all five of a fresh one, in the order to do them", () => {
    const fresh = status({
      has_bio: false,
      has_categories: false,
      has_birth_date: false,
      has_party_details: false,
      active_package_count: 0,
    });
    expect(missingCreatorSteps(fresh)).toEqual(CREATOR_STEPS);
  });

  /* The payload carries has_packages, which is true of a creator with one
     package, and the rule is MIN_LIVE_PACKAGES. Reading the boolean would
     pass a creator who is not findable and tell them they were. */
  it("counts packages against the threshold, not the has_packages flag", () => {
    const one = status({ has_packages: true, active_package_count: 1 });
    expect(missingCreatorSteps(one)).toEqual(["packages"]);
    const enough = status({ active_package_count: MIN_LIVE_PACKAGES });
    expect(missingCreatorSteps(enough)).toEqual([]);
  });

  /* Connecting a social account is not part of the live rule, so a checklist
     titled "what is left" must not demand it. */
  it("never demands a connected social account", () => {
    expect(missingCreatorSteps(status({ has_social: false }))).toEqual([]);
  });
});

describe("money stays in its own currency", () => {
  it("gives one line per currency, largest first", () => {
    expect(moneyLines({ XOF: 45000, GHS: 900000 })).toEqual([
      { currency: "GHS", amount: 900000 },
      { currency: "XOF", amount: 45000 },
    ]);
  });

  it("drops a zero rather than showing a currency nobody trades in", () => {
    expect(moneyLines({ XOF: 45000, GHS: 0 })).toEqual([{ currency: "XOF", amount: 45000 }]);
  });

  it("answers an empty list for nothing at all", () => {
    expect(moneyLines({})).toEqual([]);
    expect(moneyLines(null)).toEqual([]);
    expect(moneyLines(undefined)).toEqual([]);
  });

  /* The rule this file exists to defend. Two currencies are two lines, and
     no code path anywhere turns them into one number. */
  it("never adds two currencies together", () => {
    const lines = moneyLines({ XOF: 1, XAF: 1 });
    expect(lines).toHaveLength(2);
    expect(lines.some((l) => l.amount === 2)).toBe(false);
  });

  it("orders two equal amounts by currency so the list does not jump", () => {
    expect(moneyLines({ XOF: 500, GHS: 500 }).map((l) => l.currency)).toEqual(["GHS", "XOF"]);
  });
});

describe("orders waiting on the creator", () => {
  it("counts a live order", () => {
    expect(ordersToAnswer([order()])).toBe(1);
  });

  /* Nothing rewrites a lapsed proposal's status until the expiry sweep runs,
     so without the clock check a dead order sits on Home indefinitely. */
  it("does not count one whose window has closed", () => {
    expect(ordersToAnswer([order({ expires_at: apiTime(-3600_000) })])).toBe(0);
  });

  /* A creator's own counter-offer is not something they owe an answer to. */
  it("does not count a version the creator themselves sent", () => {
    expect(ordersToAnswer([order({ status: "superseded" })])).toBe(0);
    expect(ordersToAnswer([order({ status: "accepted" })])).toBe(0);
  });

  it("does not count a brief's proposal as an order", () => {
    expect(ordersToAnswer([order({ expires_at: null })])).toBe(0);
  });
});

describe("briefs waiting on a price", () => {
  it("counts an invitation with no proposal on it", () => {
    expect(briefsToPrice([brief()])).toBe(1);
  });

  it("stops counting it once the creator has priced it", () => {
    const priced = brief({
      proposal: { id: "p" } as unknown as InvitationWithCampaign["proposal"],
    });
    expect(briefsToPrice([priced])).toBe(0);
  });

  it("does not count an order, which is a yes or no rather than a price", () => {
    expect(briefsToPrice([order({ expires_at: null })])).toBe(0);
  });

  it("does not count an invitation that was answered or withdrawn", () => {
    expect(briefsToPrice([brief({ status: "declined" })])).toBe(0);
    expect(briefsToPrice([brief({ status: "withdrawn" })])).toBe(0);
  });
});

describe("contracts waiting on a signature", () => {
  /* One flag per party, so reading the wrong one tells a brand to sign what
     it has already signed for as long as the other side sits on it. */
  it("reads the asker's own flag", () => {
    const rows = [contract({ business_signed: false, influencer_signed: true, fully_signed: false })];
    expect(contractsToSign(rows, true)).toBe(1);
    expect(contractsToSign(rows, false)).toBe(0);
  });

  it("asks nothing of a contract nobody can act on", () => {
    const dead = [contract({ status: "cancelled", business_signed: false, fully_signed: false })];
    expect(contractsToSign(dead, true)).toBe(0);
  });
});

describe("contracts waiting on money", () => {
  it("counts a fully signed contract with no escrow", () => {
    expect(contractsToFund([contract()])).toBe(1);
  });

  it("stops counting it the moment an escrow exists", () => {
    expect(contractsToFund([contract({ escrow_status: "held" })])).toBe(0);
    expect(contractsToFund([contract({ escrow_status: "released" })])).toBe(0);
  });

  it("does not ask for money on a contract that is not fully signed", () => {
    expect(contractsToFund([contract({ fully_signed: false })])).toBe(0);
  });

  it("does not ask for money on a cancelled contract", () => {
    expect(contractsToFund([contract({ status: "cancelled" })])).toBe(0);
  });
});

describe("campaigns still running", () => {
  /* Agrees with the campaign list by construction: both go through
     campaignIsCompleted in lib/lifecycle. A campaign with no contracts is
     never complete, which is what makes a published brief nobody has bid on
     still count as running. */
  it("counts a brief with nothing under it yet", () => {
    const camps = [{ id: "camp", status: "published" } as unknown as Campaign];
    expect(activeCampaigns(camps, [])).toBe(1);
  });

  it("stops counting one whose money has settled", () => {
    const camps = [{ id: "camp", status: "published" } as unknown as Campaign];
    const done = [{ campaign_id: "camp", status: "signed", escrow_status: "released" }];
    expect(activeCampaigns(camps, done)).toBe(0);
  });

  it("stops counting one the brand called off", () => {
    const camps = [{ id: "camp", status: "cancelled" } as unknown as Campaign];
    expect(activeCampaigns(camps, [])).toBe(0);
  });
});

describe("the copy the screen asks for exists, in both languages", () => {
  const screen = readFileSync(join(ROOT, "src/screens/DashboardScreen.tsx"), "utf8");
  const homeStrings = readFileSync(join(ROOT, "src/lib/homeStrings.ts"), "utf8");
  const strings = readFileSync(join(ROOT, "src/strings.ts"), "utf8");

  /* Every declaration of one top-level group in strings.ts, found by counting
     braces so a one-line group (common) and a deeply nested one (profile)
     read the same.

     THE GROUP APPEARS TWICE, once per language, and both blocks are returned
     deliberately. A key present in English and missing in French renders its
     own name at exactly the readers the pilot is for, and a check that looked
     anywhere in the file would pass on the English half alone. Asserting the
     count is 2 is also what stops a renamed group from silently turning every
     key in it into a vacuous pass. */
  function groupBlocks(text: string, group: string): string[] {
    const out: string[] = [];
    const marker = new RegExp(`^  ${group}: \\{`, "gm");
    let m: RegExpExecArray | null;
    while ((m = marker.exec(text)) !== null) {
      let depth = 0;
      let i = m.index + m[0].length - 1;
      const start = i;
      for (; i < text.length; i += 1) {
        if (text[i] === "{") depth += 1;
        else if (text[i] === "}") {
          depth -= 1;
          if (depth === 0) break;
        }
      }
      out.push(text.slice(start, i + 1));
    }
    return out;
  }

  function homeBlocks(text: string): string[] {
    return [
      text.slice(text.indexOf("const fr"), text.indexOf("const en")),
      text.slice(text.indexOf("const en")),
    ];
  }

  /* Every "group.key" string literal in the screen, which catches both the
     t("x.y") calls and the STEP_KEY table the checklist indexes into. A path
     or a url cannot match: the quotes anchor the pattern, and both of those
     carry a slash or a leading dot. */
  const keys = Array.from(
    new Set(
      (screen.match(/"[a-z][A-Za-z]*\.[A-Za-z_][A-Za-z0-9_]*"/g) ?? []).map((m) => m.slice(1, -1))
    )
  );

  it("asks for a believable number of keys", () => {
    /* A pattern that quietly matched nothing would make every assertion below
       vacuously true, which is the one way this block could lie. */
    expect(keys.length).toBeGreaterThan(15);
  });

  it("catches a key that is not there", () => {
    /* The negative control for the matcher itself. Without it, a groupBlocks
       that returned empty strings would report a clean bill of health. */
    const blocks = groupBlocks(strings, "earn");
    expect(blocks).toHaveLength(2);
    for (const block of blocks) {
      expect(new RegExp("(^|[{,\\s])thisKeyDoesNotExist:", "m").test(block)).toBe(false);
      expect(new RegExp("(^|[{,\\s])earned:", "m").test(block)).toBe(true);
    }
  });

  it("finds every key in both languages", () => {
    const problems: string[] = [];
    for (const key of keys) {
      const [group, name] = key.split(".");
      const blocks =
        group === "home" ? homeBlocks(homeStrings) : groupBlocks(strings, group);
      if (blocks.length !== 2) {
        problems.push(`${key}: ${blocks.length} language blocks for "${group}", expected 2`);
        continue;
      }
      const declared = new RegExp(`(^|[{,\\s])${name}:`, "m");
      blocks.forEach((block, idx) => {
        if (!declared.test(block)) problems.push(`${key}: missing from language block ${idx + 1}`);
      });
    }
    expect(problems).toEqual([]);
  });

  it("borrows the profile screen's own checklist wording", () => {
    /* If these five move or get renamed, Home must follow rather than grow a
       second set of sentences for one rule. */
    for (const name of [
      "checkBio",
      "checkCategories",
      "checkPricing",
      "checkBirthDate",
      "checkPartyDetails",
    ]) {
      expect(screen, `the checklist should use profile.${name}`).toContain(`profile.${name}`);
    }
  });

  it("imports the runtime bundle for its side effect", () => {
    /* Without this line every home.* key renders as its own name. */
    expect(screen).toContain('import "../lib/homeStrings"');
  });
});

describe("the home bundle says the same things in both languages", () => {
  const text = readFileSync(join(ROOT, "src/lib/homeStrings.ts"), "utf8");

  function keysOf(block: string): string[] {
    return (block.match(/^  ([a-zA-Z]+):/gm) ?? []).map((m) => m.trim().replace(":", ""));
  }

  const fr = keysOf(text.slice(text.indexOf("const fr"), text.indexOf("const en")));
  const en = keysOf(text.slice(text.indexOf("const en")));

  it("declares both blocks", () => {
    expect(fr.length).toBeGreaterThan(5);
  });

  it("has no key in one language and not the other", () => {
    expect(fr.filter((k) => !en.includes(k))).toEqual([]);
    expect(en.filter((k) => !fr.includes(k))).toEqual([]);
  });

  it("registers both languages", () => {
    expect(text).toContain('i18n.addResourceBundle("fr", "translation", { home: fr }, true, true)');
    expect(text).toContain('i18n.addResourceBundle("en", "translation", { home: en }, true, true)');
  });
});
