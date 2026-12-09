/* The platform statistics the admin portal reads, as one request.

   WHY THIS IS A MODULE RATHER THAN A FETCH INSIDE THE PAGE. The response has
   four blocks and around forty field names agreed with Python, and no type
   checker sees across that seam. Keeping the shape in one file lets
   stats.test.ts read this file and backend/app/modules/admin/stats.py side by
   side and name the field that drifted, the way safety.test.ts does for the
   eight report reasons.

   ONE ENDPOINT, ONE MOMENT. platform_stats stamps generated_at once and
   answers every block from it, so the page prints that rather than the time it
   happened to render. Four endpoints answering four seconds apart can
   disagree about how many escrows exist and a reader cannot tell that from a
   rounding error.

   NO DERIVED FIGURES HERE EITHER. The backend returns counts and their
   denominators and never a ratio. This file does not add one: a helper called
   disputeRate would put the division in the client, where nobody checking the
   numbers would think to look for it. The page is free to print two figures
   side by side and let a reader divide with both in view. */
import { api } from "./api";

/* An amount and the number of escrows it came from. Both travel because
   120000 XOF held is a different fact depending on whether it is one escrow
   or thirty. */
export type MoneyBucket = {
  amount: number;
  count: number;
};

/* One currency's money. Four statuses and the commission, and deliberately no
   total: adding XOF to anything else produces a number that is not money,
   which is the first of the three rules at the top of the Python.

   commission sits beside the four rather than inside released because it is
   only ever charged on a release. A commission figure under "held" would say
   the platform had earned something it has not. */
export type MoneyBlock = {
  currency: string;
  held: MoneyBucket;
  released: MoneyBucket;
  refunded: MoneyBucket;
  disputed: MoneyBucket;
  commission: number;
};

/* Who signed up and how many of them are accounts somebody can actually
   transact with. creators_discoverable carries its own threshold so the page
   can say what "discoverable" meant at the moment it was counted rather than
   repeating a digit that has to agree with MIN_LIVE_PACKAGES. */
export type GrowthBlock = {
  users_total: number;
  users_by_role: Record<string, number>;
  users_by_country: Record<string, number>;
  users_verified: number;
  signups: Record<string, number>;
  creators_discoverable: number;
  creators_discoverable_threshold: number;
  brands_with_a_campaign: number;
};

/* Where work gets to, stage by stage. Every by_status map holds only the
   statuses actually present: the Python does not invent a zero for a state
   nobody reached, and this client cannot tell an invented zero from a real
   one anyway. */
export type FunnelBlock = {
  campaigns_total: number;
  campaigns_by_status: Record<string, number>;
  campaigns_direct_orders: number;
  campaigns_open_to_the_board: number;
  invitations_total: number;
  proposals_total: number;
  proposals_by_status: Record<string, number>;
  orders_awaiting_an_answer: number;
  /* NOT A STATISTIC. Direct orders whose window has closed while their row
     still says submitted, which can only be non-zero when the admin job
     runner has not been called recently enough, because there is no
     scheduler. The page renders it as an alarm. */
  orders_lapsed_unswept: number;
  contracts_total: number;
  contracts_by_status: Record<string, number>;
  escrows_total: number;
  escrows_by_status: Record<string, number>;
};

/* Disputes, reports and reviews, each beside the number it is out of.
   escrows_total repeats the funnel block's figure on purpose: it is the
   denominator for every dispute count here, and a reader who has to scroll to
   find what a count is out of will guess instead.

   reviews_average_stars is null rather than zero when nothing has been
   revealed. An average of no reviews is not a zero star rating, and the page
   has to say which. */
export type TrustBlock = {
  disputes_total: number;
  disputes_by_status: Record<string, number>;
  disputes_by_reason: Record<string, number>;
  escrows_total: number;
  reports_total: number;
  reports_by_status: Record<string, number>;
  reviews_total: number;
  reviews_revealed: number;
  reviews_average_stars: number | null;
  blocks_total: number;
  verification_documents_pending: number;
  social_accounts_awaiting_review: number;
};

export type PlatformStats = {
  generated_at: string;
  money: MoneyBlock[];
  growth: GrowthBlock;
  funnel: FunnelBlock;
  trust: TrustBlock;
};

/* "last_7_days" to 7. The key's shape is an f-string in the Python built from
   RECENT_WINDOWS, so this is the one place in the client that knows it, and a
   third window added there labels itself on the page instead of vanishing.
   Null for anything that does not parse, which the page prints raw rather
   than hiding. */
export function signupWindowDays(window: string): number | null {
  const match = /^last_(\d+)_days$/.exec(window);
  return match ? Number(match[1]) : null;
}

/* Every block, behind the full admin check rather than the one the queues
   use. admin/service.dashboard_summary answers "what needs doing today" and a
   person hired to work disputes reads it; this answers "is the marketplace
   working" and they have no business reading it. See the docstring on
   GET /admin/stats. */
export function platformStats(token: string | null | undefined): Promise<PlatformStats> {
  return api<PlatformStats>("/admin/stats", { token });
}
