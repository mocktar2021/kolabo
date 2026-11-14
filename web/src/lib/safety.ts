/* Blocking and reporting, as the two screens that use them see it.

   ONE PLACE THAT KNOWS THE ENDPOINTS, because there are six of them across
   two features and they are reached from a profile, a settings tab and later
   an admin queue. A component that writes its own fetch is a component that
   gets the path right today and wrong the day the router moves.

   THE REASON CODES ARE COPIED FROM THE BACKEND AND CHECKED AGAINST IT.
   REASON_CODES in trust_safety/service.py is the real list: a code this file
   offers that the backend does not know is refused with report_reason_unknown
   after somebody has typed out a complaint, and a code the backend knows that
   this file never offers is a reason nobody can pick. Neither failure is
   visible by reading one side, so safety.test.ts reads the Python and
   compares both directions, the way checkoutFunding.test.ts does for the
   Mobile Money networks. */
import { api } from "./api";

/* The eight reasons, in the order a person reads them rather than the order
   the Python set happens to iterate: the three about a number first, because
   that is what a brand doubts about a creator, then the four about conduct,
   then other. The set has no order, so choosing one here costs nothing and
   choosing none would leave the list at the mercy of a dict. */
export const REPORT_REASONS = [
  "fake_followers",
  "fake_engagement",
  "fraud",
  "impersonation",
  "harassment",
  "spam",
  "inappropriate_content",
  "other"
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

/* What can be reported. The backend derives TARGET_TYPES from its model map,
   so these three are the whole list and a fourth would arrive with its own
   screen. Only "user" is reachable from the UI today; the other two are typed
   here because the request shape carries them and a caller that passed a
   string could pass anything. */
export type ReportTargetType = "user" | "campaign" | "message";

/* One row of GET /trust-safety/blocks. Only accounts the caller blocked
   themselves: somebody who blocked THEM never appears, which is the privacy
   line of the whole feature and is enforced server side. */
export type BlockedAccount = {
  user_id: string;
  display_name: string | null;
  avatar_url: string | null;
  reason_code: string | null;
  created_at: string;
};

export type ReportOut = {
  id: string;
  target_type: string;
  target_id: string;
  reason_code: string;
  status: string;
};

/* The i18n key for a reason's label. One function so a component cannot
   assemble the key itself and drift from safetyStrings.ts. */
export function reasonKey(reason: string): string {
  return `safety.reason_${reason}`;
}

export function submitReport(
  token: string | null | undefined,
  input: { targetType: ReportTargetType; targetId: string; reason: ReportReason; details?: string }
): Promise<ReportOut> {
  return api<ReportOut>("/trust-safety/reports", {
    method: "POST",
    token,
    body: {
      target_type: input.targetType,
      target_id: input.targetId,
      reason_code: input.reason,
      /* An empty textarea is NO details rather than an empty string. The
         column is nullable and an admin reading "" learns nothing that null
         does not already tell them. */
      details: input.details && input.details.trim() ? input.details.trim() : null
    }
  });
}

/* Block somebody. reason carries over from the report when the two were done
   together, so the pair can be read side by side later; a plain block sends
   no body at all, which is what the endpoint expects.

   ALWAYS SUCCEEDS ON A SECOND PRESS. The endpoint is idempotent by design, so
   a caller never has to decide what to do about a 409 that cannot arrive. */
export function blockUser(
  token: string | null | undefined,
  userId: string,
  reason?: ReportReason | null
): Promise<BlockedAccount> {
  return api<BlockedAccount>(`/trust-safety/blocks/${userId}`, {
    method: "POST",
    token,
    body: reason ? { reason_code: reason } : undefined
  });
}

/* Undo your own block, and only your own. Silent when there was nothing to
   undo, so a list that is already stale does not produce an error nobody can
   act on. Answers 204, which the api helper returns as null. */
export function unblockUser(token: string | null | undefined, userId: string): Promise<null> {
  return api<null>(`/trust-safety/blocks/${userId}`, { method: "DELETE", token });
}

export function listBlocks(token: string | null | undefined): Promise<BlockedAccount[]> {
  return api<BlockedAccount[]>("/trust-safety/blocks", { token });
}
