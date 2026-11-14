/* The report queue an admin works from.

   THIS IS THE PIECE THAT MAKES THE POLICY REAL RATHER THAN NOMINAL. Reports
   have been reaching the database since Epic H and an admin could read them
   only by calling the API by hand, which means the reporting tool the stores
   require had no human on the other end of it. Section 8 of
   claude/kolabo-block-report-spec-1112.md says exactly that.

   ADMIN IDENTITY IS AN ORDINARY LOGIN, as on AdminDisputes.tsx: the same
   bearer token every other screen sends, belonging to an account whose
   is_admin is set. The API refuses anybody else with a 403, surfaced below.
   See backend/app/modules/auth/admins.py.

   WHAT THIS PAGE DOES NOT DO, stated so nobody reads an absence as a bug:

   It does not open the reported campaign: no endpoint lets an admin read
   somebody else's brief.

   IT DOES NOW SHOW A REPORTED MESSAGE, which it could not when it was
   written. GET /trust-safety/reports/{id}/message returns the reported line
   with ten messages before it and five after, and the window is the server's
   decision rather than this page's. Every read writes an AdminActionLog row,
   because an administrator reading two users' private messages is the
   clearest thing in this product worth an access trail. The note above the
   thread says both, so an admin knows what they are looking at and what is
   being recorded.

   Nothing in either client can file a message report yet, so the button is
   rare rather than dead: the backend has accepted message targets since Epic
   H, and the reader exists before the report control on purpose, so the
   content is readable the day the first one arrives.

   It does not act on the report beyond closing it. Suspending or warning an
   account is not built anywhere, and a button here would imply it was.

   NEWEST FIRST, which is the opposite of the dispute queue and deliberate.
   Frozen money is somebody waiting, so arrival order is the fair order there.
   A report is a signal about behaviour, and the ones worth seeing first are
   the ones still happening. The server decides the order; this page renders
   what it is given. */
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Layout } from "../components/Layout";
import { errorText } from "../lib/errorMessages";
import { useAuth } from "../lib/auth";
import { parseApiDate } from "../lib/orders";
import {
  REPORT_STATUSES,
  listReports,
  readReportedMessage,
  reasonKey,
  resolveReport,
  type ReportDecision,
  type ReportQueueRow,
  type ReportStatus,
  type ReportedMessage
} from "../lib/safety";
/* For the eight reason labels. The same words the person who filed the report
   chose from, rather than a second admin-only vocabulary: an admin and a
   reporter disagreeing about what "fake engagement" means is a worse problem
   than a slightly terse label. */
import "../lib/safetyStrings";

type Filter = ReportStatus | "all";

const FILTERS: Filter[] = ["open", ...REPORT_STATUSES.filter((s) => s !== "open"), "all"];

const FILTER_KEY: Record<Filter, string> = {
  open: "admin.filterOpen",
  reviewed: "admin.filterReviewed",
  dismissed: "admin.filterDismissed",
  all: "admin.filterAll"
};

const STATUS_KEY: Record<ReportStatus, string> = {
  open: "admin.statusOpen",
  reviewed: "admin.statusReviewed",
  dismissed: "admin.statusDismissed"
};

const TARGET_KEY: Record<string, string> = {
  user: "admin.targetUser",
  campaign: "admin.targetCampaign",
  message: "admin.targetMessage"
};

export default function AdminReportsPage() {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [rows, setRows] = useState<ReportQueueRow[]>([]);
  const [filter, setFilter] = useState<Filter>("open");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  /* The one open thread, keyed by report id. One at a time: two private
     conversations on screen at once is more of somebody's messages than a
     moderator needs in view to make one decision. */
  const [thread, setThread] = useState<ReportedMessage | null>(null);
  const [reading, setReading] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await listReports(token, filter === "all" ? null : filter));
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setLoading(false);
    }
  }, [token, t, filter]);

  useEffect(() => {
    void load();
    /* A reload can remove the row the open thread belongs to, and a
       conversation hanging under a row that is gone is somebody's messages on
       screen for no reason. */
    setThread(null);
  }, [load]);

  function age(createdAt: string): string {
    const hours = Math.floor((Date.now() - parseApiDate(createdAt)) / 3600000);
    return hours >= 24
      ? t("admin.ageDays", { n: Math.floor(hours / 24) })
      : t("admin.ageHours", { n: Math.max(hours, 0) });
  }

  async function openMessage(reportId: string) {
    if (thread?.report_id === reportId) {
      setThread(null);
      return;
    }
    setReading(reportId);
    setError(null);
    try {
      setThread(await readReportedMessage(token, reportId));
    } catch (e) {
      setError(errorText(e, t));
      setThread(null);
    } finally {
      setReading(null);
    }
  }

  async function decide(reportId: string, decision: ReportDecision) {
    setWorking(reportId);
    setError(null);
    try {
      await resolveReport(token, reportId, decision);
      /* Reload rather than patch the row in place. On the default filter the
         case leaves the queue, which is the feedback an admin wants, and a
         second admin working the same queue sees a list that is actually
         current rather than one this browser edited. */
      await load();
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setWorking(null);
    }
  }

  return (
    <Layout>
      <div className="container page" style={{ maxWidth: 860 }}>
        <h1 style={{ marginBottom: 4 }}>{t("admin.reportsTitle")}</h1>
        <p className="muted" style={{ marginTop: 0 }}>{t("admin.reportsSub")}</p>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}>
          {FILTERS.map((f) => (
            <button
              key={f}
              className={f === filter ? "btn btn-primary" : "btn btn-ghost"}
              onClick={() => setFilter(f)}
              aria-pressed={f === filter}
            >
              {t(FILTER_KEY[f])}
            </button>
          ))}
        </div>

        {error && <div className="alert alert-error" style={{ marginTop: 12 }}>{error}</div>}

        {loading ? (
          <p className="muted">{t("discover.loading")}</p>
        ) : rows.length === 0 ? (
          <p className="muted">{t(filter === "open" ? "admin.reportsEmpty" : "admin.reportsEmptyFiltered")}</p>
        ) : (
          rows.map((row) => (
            <div key={row.id} className="card" style={{ marginTop: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <strong>{t(reasonKey(row.reason_code))}</strong>
                <span className="muted" style={{ fontSize: 13 }}>{t(STATUS_KEY[row.status])}</span>
              </div>

              <div style={{ fontSize: 14, marginTop: 6 }}>
                {`${t(TARGET_KEY[row.target_type] ?? "admin.targetUser")}: `}
                <strong>{row.target_name || t("admin.unnamed")}</strong>
              </div>
              {/* The id, always, because it is the only handle that survives a
                  deleted account and the only thing an admin can search a
                  database with. Small and selectable rather than hidden. */}
              <div className="muted" style={{ fontSize: 12, wordBreak: "break-all" }}>{row.target_id}</div>
              {row.target_name === null && (
                <div className="muted" style={{ fontSize: 13 }}>{t("admin.targetGone")}</div>
              )}
              {row.target_type === "user" && (
                <a className="btn btn-ghost" style={{ marginTop: 8 }} href={`/u/${row.target_id}`} target="_blank" rel="noreferrer">
                  {t("admin.openProfile")}
                </a>
              )}

              <div className="muted" style={{ fontSize: 13, marginTop: 8 }}>
                {t("admin.reportedBy", { name: row.reporter_name || t("admin.unnamed") })}
                {` · ${t("admin.reportedAgo", { age: age(row.created_at) })}`}
              </div>

              <div style={{ marginTop: 10, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
                <h4 style={{ margin: "0 0 4px", fontSize: 14 }}>{t("admin.detailsTitle")}</h4>
                {row.details ? (
                  <p style={{ whiteSpace: "pre-wrap", margin: 0, fontSize: 14 }}>{row.details}</p>
                ) : (
                  <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t("admin.noDetails")}</p>
                )}
              </div>

              {row.target_type === "message" && (
                <div style={{ marginTop: 10 }}>
                  <button
                    className="btn btn-ghost"
                    disabled={reading === row.id}
                    onClick={() => void openMessage(row.id)}
                  >
                    {thread?.report_id === row.id ? t("admin.hideMessage") : t("admin.readMessage")}
                  </button>
                </div>
              )}

              {thread?.report_id === row.id && (
                <div style={{ marginTop: 10, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
                  {/* Said before the messages rather than after: what an admin
                      is about to read is bounded, and the fact that reading it
                      is recorded belongs before the reading. */}
                  <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>{t("admin.messageWindowNote")}</p>
                  <p className="muted" style={{ fontSize: 13 }}>
                    {t("admin.messageBetween", {
                      a: thread.participants[0]?.display_name || t("admin.unnamed"),
                      b: thread.participants[1]?.display_name || t("admin.unnamed")
                    })}
                  </p>

                  {thread.more_before && (
                    <p className="muted" style={{ fontSize: 12 }}>{t("admin.messageMoreBefore")}</p>
                  )}

                  {thread.messages.map((line) => (
                    <div
                      key={line.id}
                      style={{
                        padding: "8px 10px",
                        marginTop: 6,
                        borderRadius: 8,
                        /* The reported line is the one the admin was asked to
                           look at. Everything else is context and reads as
                           context. */
                        background: line.reported ? "var(--surface-2, #eef1f8)" : "transparent",
                        borderLeft: line.reported ? "3px solid var(--line)" : "3px solid transparent"
                      }}
                    >
                      <div className="muted" style={{ fontSize: 12 }}>
                        {(thread.participants.find((p) => p.user_id === line.sender_user_id)?.display_name ||
                          t("admin.unnamed")) +
                          " \u00b7 " +
                          new Date(parseApiDate(line.created_at)).toLocaleString()}
                        {line.reported ? ` \u00b7 ${t("admin.targetMessage")}` : ""}
                      </div>
                      <p style={{ whiteSpace: "pre-wrap", margin: "2px 0 0", fontSize: 14 }}>{line.body}</p>
                    </div>
                  ))}

                  {thread.more_after && (
                    <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>{t("admin.messageMoreAfter")}</p>
                  )}
                </div>
              )}

              {row.status === "open" && (
                <>
                  <p className="muted" style={{ fontSize: 13, margin: "12px 0 8px" }}>{t("admin.reportDecisionHint")}</p>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      className="btn btn-primary"
                      disabled={working === row.id}
                      onClick={() => decide(row.id, "reviewed")}
                    >
                      {working === row.id ? t("admin.resolving") : t("admin.markReviewed")}
                    </button>
                    <button
                      className="btn btn-ghost"
                      disabled={working === row.id}
                      onClick={() => decide(row.id, "dismissed")}
                    >
                      {t("admin.dismissReport")}
                    </button>
                  </div>
                </>
              )}
            </div>
          ))
        )}
      </div>
    </Layout>
  );
}
