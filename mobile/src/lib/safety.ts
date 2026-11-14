/* Blocking and reporting on the phone, as the two screens that use them see
   it. The twin of web/src/lib/safety.ts, minus its admin half: there is no
   report queue on mobile, because an admin works from a desk and a moderation
   screen is the one part of this feature a reviewer never looks for in an app.

   THE REASON CODES ARE COPIED FROM THE BACKEND AND CHECKED AGAINST IT, AND
   AGAINST WEB. REASON_CODES in trust_safety/service.py is the real list: a
   code offered here that the backend does not know is refused with
   report_reason_unknown after somebody has typed out a complaint, and a code
   the backend knows that this file never offers is a reason nobody can pick.
   On top of that, the two clients must offer the SAME reasons in the SAME
   order, because a brand who learns the list on the site and then uses the
   app should not have to find it again. mobile/tests/safety.test.ts reads the
   Python and the web file and compares all three.

   ONE TOKEN RULE DIFFERENT FROM WEB, worth knowing before copying a call
   site across: the mobile api helper sends a token only when one is passed
   (lib/api.ts), with no fallback to the stored session the way web's does. So
   every function here takes the token and the caller reads it from useAuth. */
import { api } from "./api";

/* The eight reasons, in the order a person reads them rather than the order
   the Python set happens to iterate: the three about a number first, because
   that is what a brand doubts about a creator, then the four about conduct,
   then other. IDENTICAL TO WEB'S ORDER, and the test fails if it drifts. */
export const REPORT_REASONS = [
  "fake_followers",
  "fake_engagement",
  "fraud",
  "impersonation",
  "harassment",
  "spam",
  "inappropriate_content",
  "other",
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

/* What can be reported. The backend derives TARGET_TYPES from its model map,
   so these three are the whole list. Only "user" is reachable from the app
   today; the other two are typed here because the request shape carries them
   and a caller passing a bare string could pass anything. */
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

/* The i18n key for a reason's label. One function so a screen cannot assemble
   the key itself and drift from safetyStrings.ts. */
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
      /* An empty box is NO details rather than an empty string. The column is
         nullable and an admin reading "" learns nothing that null does not
         already tell them. */
      details: input.details && input.details.trim() ? input.details.trim() : null,
    },
  });
}

/* Block somebody. reason carries over from the report when the two were done
   together, so the pair can be read side by side later; a plain block sends
   no body at all, which is what the endpoint expects.

   ALWAYS SUCCEEDS ON A SECOND PRESS, by design on the server, which matters
   more here than on web: a block button on a dropping connection is going to
   be tapped twice, and a 409 on a safety control is the worst place to argue
   about it. */
export function blockUser(
  token: string | null | undefined,
  userId: string,
  reason?: ReportReason | null
): Promise<BlockedAccount> {
  return api<BlockedAccount>(`/trust-safety/blocks/${userId}`, {
    method: "POST",
    token,
    body: reason ? { reason_code: reason } : undefined,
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
