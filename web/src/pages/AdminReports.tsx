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

   It does not show the reported message. A reported message has no public
   name and there is no admin view of a conversation, so the row carries its
   id and nothing more. Nothing in either client can file a message report
   today, so the case is possible rather than common; an admin thread reader
   is the next thing this screen needs.

   It does not open the reported campaign either, for the same reason: no
   endpoint lets an admin read somebody else's brief.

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
  reasonKey,
  resolveReport,
  type ReportDecision,
  type ReportQueueRow,
  type ReportStatus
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
  }, [load]);

  function age(createdAt: string): string {
    const hours = Math.floor((Date.now() - parseApiDate(createdAt)) / 3600000);
    return hours >= 24
      ? t("admin.ageDays", { n: Math.floor(hours / 24) })
      : t("admin.ageHours", { n: Math.max(hours, 0) });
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
