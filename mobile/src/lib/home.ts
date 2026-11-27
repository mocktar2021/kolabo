/* What the Home tab says, worked out away from the screen.

   WHY THIS IS A MODULE AND NOT TWENTY LINES INSIDE THE SCREEN. Every figure
   on Home is a count or a total derived from a list the app already fetches
   for some other screen, and a count derived in a render function is a count
   nothing can test. Each function here takes a payload and returns a number
   or a list, so tests/home.test.ts can state the rules as examples: an order
   whose clock has run out is not waiting for anybody, a contract the other
   side has not signed is not mine to sign, two currencies are two lines.

   NOTHING HERE FETCHES. The screen owns the requests, because which requests
   to make depends on the role and because a failed request is a question
   about what to render rather than about what the numbers mean.

   NOTHING HERE SUMS ACROSS CURRENCIES, and that is the one rule in this file
   worth stating twice. The statement endpoints answer with maps of currency
   to amount (see lib/earningsTypes and lib/spendTypes), and adding XOF to
   anything else produces a number that is not money. moneyLines keeps them
   apart; the screen renders one row per currency. At pilot volume there is
   exactly one, which is precisely why a shortcut here would never be caught
   before the second market opened. */
import { campaignIsCompleted, type CompletableContract } from "./lifecycle";
import { isOrderAwaitingAnswer } from "./orders";
import { MIN_LIVE_PACKAGES } from "./pricing";
import type { Campaign, InvitationWithCampaign } from "./campaignTypes";
import type { ContractListItem } from "./contractTypes";
import type { OnboardingStatus } from "./profileTypes";

/* An ending a contract itself reached, repeated from lib/lifecycle rather
   than imported because lifecycle keeps its set private and the question here
   is narrower: not "is this job over" but "can either party still be asked to
   act on it". A cancelled contract needs no signature and no money. */
const DEAD_CONTRACT_STATUSES = new Set(["cancelled", "void"]);

function alive(c: ContractListItem): boolean {
  return !DEAD_CONTRACT_STATUSES.has(c.status);
}

/* The steps between a new creator and a storefront a brand can find and buy
   from, in the order a creator should take them: say who you are, say what
   you cover, price it, then the two things a contract cannot be generated
   without.

   has_social IS DELIBERATELY NOT HERE. Connecting Instagram or TikTok is
   optional: the backend's live rule does not ask for it (see the discovery
   and profile rules behind GET /profiles/{id}/onboarding-status), and putting
   it on a checklist titled "what is left" would state a requirement that does
   not exist. A creator who wants the follower numbers on their card finds
   that on the profile screen, where it is offered rather than demanded.

   PACKAGES ARE COUNTED, NOT ASKED ABOUT. The payload carries has_packages,
   which is true of a creator with one, and the rule is three. Reading the
   count against MIN_LIVE_PACKAGES is what lets the row say how far along they
   are instead of just failing them. */
export type CreatorStep = "bio" | "categories" | "packages" | "birthDate" | "party";

export const CREATOR_STEPS: CreatorStep[] = [
  "bio",
  "categories",
  "packages",
  "birthDate",
  "party",
];

export function missingCreatorSteps(status: OnboardingStatus): CreatorStep[] {
  const done: Record<CreatorStep, boolean> = {
    bio: status.has_bio,
    categories: status.has_categories,
    packages: status.active_package_count >= MIN_LIVE_PACKAGES,
    birthDate: status.has_birth_date,
    party: status.has_party_details,
  };
  return CREATOR_STEPS.filter((step) => !done[step]);
}

/* One currency's worth of money, and the only shape the screen renders a
   total in. Zero is dropped rather than shown: "0 XOF" beside "45 000 XOF"
   reads as a second market the creator is somehow owed nothing in, and a
   total that is genuinely zero in every currency is an empty list, which the
   card already has a sentence for. Largest first so the currency somebody
   actually trades in leads, with the code as a tiebreak so the order is
   stable between renders. */
export type MoneyLine = { currency: string; amount: number };

export function moneyLines(totals: Record<string, number> | null | undefined): MoneyLine[] {
  if (!totals) return [];
  return Object.entries(totals)
    .filter(([, amount]) => typeof amount === "number" && amount > 0)
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => b.amount - a.amount || a.currency.localeCompare(b.currency));
}

/* Direct orders still on the clock with the creator's answer outstanding.
   The rule itself lives in lib/orders beside the clock arithmetic it needs. */
export function ordersToAnswer(invitations: InvitationWithCampaign[]): number {
  return invitations.filter(isOrderAwaitingAnswer).length;
}

/* Briefs a creator was invited to and has not priced.

   NOT THE SAME QUESTION AS AN ORDER, and the difference is who is waiting. An
   order carries a price the buyer already named and a 48 hour window, so it
   is a yes or no on a clock. A brief carries no price and no clock: the brand
   is waiting on a number only the creator can supply, and the invitation sits
   there until they do. Counting the two together would put a row on screen
   that no single screen answers. */
export function briefsToPrice(invitations: InvitationWithCampaign[]): number {
  return invitations.filter(
    (inv) => inv.status === "invited" && !inv.proposal && !inv.campaign.is_direct
  ).length;
}

/* Contracts this side has not signed.

   A contract carries one flag per party, so which flag to read depends on who
   is asking, which is why the caller passes its own side rather than this
   guessing from the ids. Reading the wrong flag would tell a brand to sign
   something it has already signed, every time, for as long as the creator sat
   on it. */
export function contractsToSign(contracts: ContractListItem[], brand: boolean): number {
  return contracts.filter(
    (c) => alive(c) && (brand ? !c.business_signed : !c.influencer_signed)
  ).length;
}

/* Fully signed, and no escrow exists yet.

   BUYER SIDE ONLY, because only the buyer can act: POST /payments/escrow/fund
   takes the business user's token. A creator shown this row would be reading
   a number they can do nothing about, which is worse than not knowing. The
   screen never calls this for a creator and the name says buyer nowhere, so
   the caller carries that; see the brand branch in DashboardScreen. */
export function contractsToFund(contracts: ContractListItem[]): number {
  return contracts.filter((c) => alive(c) && c.fully_signed && c.escrow_status === null).length;
}

/* Campaigns still running, by the same derived rule the campaign list uses,
   so Home and that list can never disagree about what "active" counts. */
export function activeCampaigns(
  campaigns: Campaign[],
  contracts: CompletableContract[]
): number {
  return campaigns.filter((c) => !campaignIsCompleted(c, contracts)).length;
}
