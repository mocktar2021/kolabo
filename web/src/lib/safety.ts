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

/* ---------------------------------------------------------------------------
   The admin side of the same router. Read by AdminReports.tsx and nothing
   else, and kept here rather than in a second module because these are the
   same six endpoints under the same prefix: two files would be two places to
   get the path wrong the day the router moves.
   --------------------------------------------------------------------------- */

/* The two decisions the resolve endpoint accepts. Must equal DECISIONS in
   trust_safety/service.py, which is {REVIEWED, DISMISSED}; anything else is
   refused as report_decision_unknown. safety.test.ts reads the Python and
   compares both directions.

   BOTH PRODUCE THE SAME SENTENCE FOR THE REPORTER, and that is the design
   rather than an omission. resolve_report tells the reporter their case
   closed and never what was decided, because the outcome is a fact about
   somebody else's account. An admin screen implying the reporter learns the
   difference would be promising something the backend will not send. */
export const REPORT_DECISIONS = ["reviewed", "dismissed"] as const;
export type ReportDecision = (typeof REPORT_DECISIONS)[number];

/* The three states a report can be in. Must equal OPEN, REVIEWED and
   DISMISSED in trust_safety/models.py. A fourth added there and not here
   would be a state the queue could never show. */
export const REPORT_STATUSES = ["open", "reviewed", "dismissed"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

/* One row of GET /trust-safety/reports. Mirrors ReportQueueRow in
   trust_safety/schemas.py, which is where the decision about what travels
   was made: two names, the free text, the reason and the age. No phone
   number and no address, for the reason app/core/identity.py gives. */
export type ReportQueueRow = {
  id: string;
  reporter_user_id: string;
  reporter_name: string | null;
  target_type: ReportTargetType;
  target_id: string;
  /* Null for a reported message, which has no public name, and for a target
     deleted since the report was filed. The page says which rather than
     drawing a blank line. */
  target_name: string | null;
  reason_code: string;
  details: string | null;
  status: ReportStatus;
  created_at: string;
};

export function listReports(
  token: string | null | undefined,
  status?: ReportStatus | null
): Promise<ReportQueueRow[]> {
  /* report_status, not status: the parameter is named for the column it
     filters and FastAPI reads it by name. Absent means every state. */
  const query = status ? `?report_status=${encodeURIComponent(status)}` : "";
  return api<ReportQueueRow[]>(`/trust-safety/reports${query}`, { token });
}

/* Close a case. Refused with report_already_resolved on a second press, which
   is deliberate on the backend's side: a case closed twice would overwrite
   who closed it first in the admin trail. */
export function resolveReport(
  token: string | null | undefined,
  reportId: string,
  decision: ReportDecision
): Promise<ReportOut> {
  return api<ReportOut>(`/trust-safety/reports/${reportId}/resolve`, {
    method: "POST",
    token,
    body: { decision }
  });
}

/* THE REPORTED MESSAGE ITSELF, which until now nothing could read. The queue
   shows a reported message as an id and stops, because a message has no
   public name; this is the endpoint that says what it said.

   BOUNDED AND LOGGED ON THE SERVER. Ten messages before the reported one and
   five after, not the whole conversation, and an AdminActionLog row on every
   read, because this is the one place in the product where an administrator
   reads two users' private messages. See
   backend/app/modules/trust_safety/reported_messages.py for both arguments.
   Nothing on this side can widen the window, which is deliberate. */
export type ReportedMessageLine = {
  id: string;
  sender_user_id: string;
  body: string;
  created_at: string;
  /* The one the report is about, so the page can mark it. Without it an admin
     reads sixteen messages and guesses which they were asked to look at. */
  reported: boolean;
};

export type ReportedMessage = {
  report_id: string;
  reason_code: string;
  details: string | null;
  status: ReportStatus;
  campaign_id: string;
  reported_message_id: string;
  participants: { user_id: string; display_name: string | null }[];
  messages: ReportedMessageLine[];
  /* So the page can say this is a window rather than implying the
     conversation started and ended inside it. */
  more_before: boolean;
  more_after: boolean;
};

/* Refuses with report_not_about_a_message when the case is about a person
   rather than a message: a 400 and not a 404, because the report exists and
   this is simply the wrong screen for it. */
export function readReportedMessage(
  token: string | null | undefined,
  reportId: string
): Promise<ReportedMessage> {
  return api<ReportedMessage>(`/trust-safety/reports/${reportId}/message`, { token });
}
