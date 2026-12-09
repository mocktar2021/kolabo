/* The statistics page, and the first screen on the admin surface that is not
   a queue.

   WHY IT IS SEPARATE FROM THE QUEUES. AdminDisputes and AdminReports answer
   "what needs doing today". This answers "is the marketplace working", and it
   is the one thing on the admin surface that somebody hired to work disputes
   has no business reading: revenue, signup rates and country mix are the
   founder's numbers. That split is why GET /admin/stats sits behind the full
   admin check rather than beside the queue endpoints, and why this is its own
   route rather than a tab on either of them.

   IT IS NOT YET REACHABLE FROM THE NAV, and that is a stated gap rather than
   an oversight. The admin entries live in components/Layout.tsx and the third
   one belongs there gated on the full admin check, which arrives with the
   moderator split. Until then the route is typed or bookmarked.

   WHAT THIS PAGE WILL NOT DO, stated so nobody reads an absence as a bug.

   IT COMPUTES NOTHING. Every figure on screen is a field of the response. The
   backend returns counts and their denominators and never a ratio, and a
   division added here would put the arithmetic in the client where nobody
   checking the numbers would look for it. Where a ratio is the natural
   question the page prints both numbers in one sentence, which is what
   disputesOutOf and reviewsRevealed are.

   IT NEVER PRINTS A ZERO IT WAS NOT GIVEN. Three cases earn words instead of
   a digit: no escrow has ever been funded, no review has been revealed, and a
   breakdown map that came back empty. A page showing 0 XOF before the first
   payment tells the founder the marketplace moved no money, when what
   happened is that the question does not apply yet.

   IT PRINTS THE SERVER'S TIMESTAMP, not the browser's. generated_at is
   stamped once inside platform_stats so all four blocks are as of one moment,
   and the time this component rendered is a different, less useful fact.

   IT KEEPS THE LAST GOOD FIGURES ON A FAILED REFRESH. An operator who presses
   refresh and gets a 500 is better served by the previous numbers with the
   error above them than by an empty page, so nothing is cleared on error.

   THE STATUS WORDS ARE NOT TRANSLATED. They are database values and the note
   under the heading says so. Twenty statuses across five tables would be
   twenty pairs of strings whose only job is to drift from the queues this
   page links to. */
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Layout } from "../components/Layout";
import { errorText } from "../lib/errorMessages";
import { useAuth } from "../lib/auth";
import { parseApiDate } from "../lib/orders";
import {
  platformStats,
  signupWindowDays,
  type MoneyBlock,
  type MoneyBucket,
  type PlatformStats
} from "../lib/stats";
/* Side effect import, like AdminReports.tsx does with safetyStrings: it
   registers both language bundles and exports nothing. */
import "../lib/statsStrings";

/* One labelled number, with room for the sentence that says what it is out of
   or what it does not mean. The note is where every honest qualification on
   this page ends up, so it is part of the row rather than an afterthought
   somewhere below the section. */
function Figure({ label, value, note }: { label: string; value: string; note?: string | null }) {
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
        <span style={{ fontSize: 14 }}>{label}</span>
        <strong style={{ fontSize: 18, whiteSpace: "nowrap" }}>{value}</strong>
      </div>
      {note && <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{note}</div>}
    </div>
  );
}

/* A by_status or by_country map. Largest first, because the shape of the
   distribution is the question and alphabetical order hides it, and the raw
   key as its own label for the reason in the file header.

   An empty map says so in words. The Python returns only the statuses
   actually present, so {} means nothing has reached any state, which is a
   different fact from every state being zero. */
function Breakdown({ title, rows, emptyLabel }: { title: string; rows: Record<string, number>; emptyLabel: string }) {
  const entries = Object.entries(rows).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return (
    <div style={{ marginTop: 12, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
      <h4 style={{ margin: "0 0 6px", fontSize: 13 }}>{title}</h4>
      {entries.length === 0 ? (
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>{emptyLabel}</p>
      ) : (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {entries.map(([key, count]) => (
            <span key={key} className="muted" style={{ fontSize: 13 }}>
              <code>{key}</code> {count}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AdminStatsPage() {
  const { t, i18n } = useTranslation();
  const { token } = useAuth();
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const locale = i18n.language;
  /* A bare currency code rather than a symbol, which is what the rest of the
     product does with XOF: see the money helper in MarketingPage.tsx and the
     package price on PublicProfile.tsx. */
  const money = (amount: number, currency: string) =>
    `${amount.toLocaleString(locale)} ${currency}`;
  const bucket = (b: MoneyBucket, currency: string) => money(b.amount, currency);
  const count = (n: number) => n.toLocaleString(locale);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStats(await platformStats(token));
    } catch (e) {
      /* Deliberately does not clear stats. See the file header. */
      setError(errorText(e, t));
    } finally {
      setLoading(false);
    }
  }, [token, t]);

  useEffect(() => {
    void load();
  }, [load]);

  function moneyCard(block: MoneyBlock) {
    return (
      <div key={block.currency} className="card" style={{ marginTop: 12 }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>{block.currency}</h3>
        <Figure
          label={t("stats.held")}
          value={bucket(block.held, block.currency)}
          note={t("stats.escrowCount", { n: count(block.held.count) })}
        />
        <Figure
          label={t("stats.released")}
          value={bucket(block.released, block.currency)}
          note={t("stats.escrowCount", { n: count(block.released.count) })}
        />
        <Figure
          label={t("stats.refunded")}
          value={bucket(block.refunded, block.currency)}
          note={t("stats.escrowCount", { n: count(block.refunded.count) })}
        />
        <Figure
          label={t("stats.disputed")}
          value={bucket(block.disputed, block.currency)}
          note={t("stats.escrowCount", { n: count(block.disputed.count) })}
        />
        <Figure
          label={t("stats.commission")}
          value={money(block.commission, block.currency)}
          note={t("stats.commissionNote")}
        />
      </div>
    );
  }

  return (
    <Layout>
      <div className="container page" style={{ maxWidth: 860 }}>
        <h1 style={{ marginBottom: 4 }}>{t("stats.title")}</h1>
        <p className="muted" style={{ marginTop: 0 }}>{t("stats.sub")}</p>
        <p className="muted" style={{ fontSize: 13 }}>{t("stats.rawWords")}</p>

        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", margin: "12px 0" }}>
          <button className="btn btn-primary" disabled={loading} onClick={() => void load()}>
            {loading ? t("stats.refreshing") : t("stats.refresh")}
          </button>
          {stats && (
            <span className="muted" style={{ fontSize: 13 }}>
              {t("stats.asOf", { when: new Date(parseApiDate(stats.generated_at)).toLocaleString(locale) })}
            </span>
          )}
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {error && stats && (
          <p className="muted" style={{ fontSize: 13 }}>{t("stats.staleAfterError")}</p>
        )}

        {!stats ? (
          loading ? <p className="muted">{t("discover.loading")}</p> : null
        ) : (
          <>
            <h2 style={{ marginTop: 24, marginBottom: 4 }}>{t("stats.moneyTitle")}</h2>
            <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>{t("stats.moneyNote")}</p>
            {stats.money.length === 0 ? (
              <p className="muted">{t("stats.moneyEmpty")}</p>
            ) : (
              stats.money.map(moneyCard)
            )}

            <h2 style={{ marginTop: 24, marginBottom: 4 }}>{t("stats.growthTitle")}</h2>
            <div className="card" style={{ marginTop: 12 }}>
              <Figure
                label={t("stats.usersTotal")}
                value={count(stats.growth.users_total)}
                note={t("stats.usersVerified", {
                  verified: count(stats.growth.users_verified),
                  total: count(stats.growth.users_total)
                })}
              />
              {/* Over the keys the server sent rather than a list written here,
                  so a window added to RECENT_WINDOWS appears instead of being
                  silently dropped. signupWindowDays owns the one piece of
                  knowledge about how the key is spelled. */}
              {Object.entries(stats.growth.signups).map(([window, n]) => {
                const days = signupWindowDays(window);
                return (
                  <Figure
                    key={window}
                    label={days === null ? window : t("stats.signupsLast", { days })}
                    value={count(n)}
                  />
                );
              })}
              <Figure
                label={t("stats.creatorsDiscoverable")}
                value={count(stats.growth.creators_discoverable)}
                note={t("stats.creatorsDiscoverableNote", {
                  threshold: count(stats.growth.creators_discoverable_threshold)
                })}
              />
              <Figure
                label={t("stats.brandsWithCampaign")}
                value={count(stats.growth.brands_with_a_campaign)}
              />
              <Breakdown
                title={t("stats.byRole")}
                rows={stats.growth.users_by_role}
                emptyLabel={t("stats.none")}
              />
              <Breakdown
                title={t("stats.byCountry")}
                rows={stats.growth.users_by_country}
                emptyLabel={t("stats.none")}
              />
            </div>

            <h2 style={{ marginTop: 24, marginBottom: 4 }}>{t("stats.funnelTitle")}</h2>
            <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>{t("stats.funnelNote")}</p>

            {/* THE ALARM, ABOVE THE FUNNEL RATHER THAN INSIDE IT. It is not a
                statistic about creators: it counts orders the rule says are
                over while the database still says they are live, and only
                running the jobs closes that gap. A reader scanning the funnel
                would file it beside the other counts and do nothing. */}
            {stats.funnel.orders_lapsed_unswept > 0 ? (
              <div className="alert alert-error" style={{ marginTop: 12 }}>
                <strong>{t("stats.unsweptTitle", { n: count(stats.funnel.orders_lapsed_unswept) })}</strong>
                <p style={{ margin: "6px 0 0", fontSize: 14 }}>{t("stats.unsweptBody")}</p>
              </div>
            ) : (
              <p className="muted" style={{ fontSize: 13 }}>{t("stats.unsweptClear")}</p>
            )}

            <div className="card" style={{ marginTop: 12 }}>
              <Figure
                label={t("stats.campaigns")}
                value={count(stats.funnel.campaigns_total)}
              />
              <Figure
                label={t("stats.campaignsDirect")}
                value={count(stats.funnel.campaigns_direct_orders)}
              />
              <Figure
                label={t("stats.campaignsOpen")}
                value={count(stats.funnel.campaigns_open_to_the_board)}
              />
              <Breakdown
                title={t("stats.byStatus")}
                rows={stats.funnel.campaigns_by_status}
                emptyLabel={t("stats.none")}
              />
            </div>

            <div className="card" style={{ marginTop: 12 }}>
              <Figure
                label={t("stats.invitations")}
                value={count(stats.funnel.invitations_total)}
              />
              <Figure
                label={t("stats.proposals")}
                value={count(stats.funnel.proposals_total)}
              />
              <Figure
                label={t("stats.ordersLive")}
                value={count(stats.funnel.orders_awaiting_an_answer)}
              />
              <Breakdown
                title={t("stats.byStatus")}
                rows={stats.funnel.proposals_by_status}
                emptyLabel={t("stats.none")}
              />
            </div>

            <div className="card" style={{ marginTop: 12 }}>
              <Figure label={t("stats.contracts")} value={count(stats.funnel.contracts_total)} />
              <Breakdown
                title={t("stats.byStatus")}
                rows={stats.funnel.contracts_by_status}
                emptyLabel={t("stats.none")}
              />
            </div>

            <div className="card" style={{ marginTop: 12 }}>
              <Figure label={t("stats.escrows")} value={count(stats.funnel.escrows_total)} />
              <Breakdown
                title={t("stats.byStatus")}
                rows={stats.funnel.escrows_by_status}
                emptyLabel={t("stats.none")}
              />
            </div>

            <h2 style={{ marginTop: 24, marginBottom: 4 }}>{t("stats.trustTitle")}</h2>

            <div className="card" style={{ marginTop: 12 }}>
              {/* The denominator travels in the sentence rather than sitting in
                  another section, which is why the Python repeats
                  escrows_total in the trust block. */}
              <Figure
                label={t("stats.disputes")}
                value={count(stats.trust.disputes_total)}
                note={t("stats.disputesOutOf", {
                  n: count(stats.trust.disputes_total),
                  escrows: count(stats.trust.escrows_total)
                })}
              />
              <Breakdown
                title={t("stats.byStatus")}
                rows={stats.trust.disputes_by_status}
                emptyLabel={t("stats.none")}
              />
              <Breakdown
                title={t("stats.byReason")}
                rows={stats.trust.disputes_by_reason}
                emptyLabel={t("stats.none")}
              />
              <Link className="btn btn-ghost" style={{ marginTop: 10 }} to="/admin/disputes">
                {t("stats.openDisputeQueue")}
              </Link>
            </div>

            <div className="card" style={{ marginTop: 12 }}>
              <Figure label={t("stats.reports")} value={count(stats.trust.reports_total)} />
              <Breakdown
                title={t("stats.byStatus")}
                rows={stats.trust.reports_by_status}
                emptyLabel={t("stats.none")}
              />
              <Link className="btn btn-ghost" style={{ marginTop: 10 }} to="/admin/reports">
                {t("stats.openReportQueue")}
              </Link>
            </div>

            <div className="card" style={{ marginTop: 12 }}>
              <Figure
                label={t("stats.reviews")}
                value={count(stats.trust.reviews_total)}
                note={t("stats.reviewsRevealed", {
                  revealed: count(stats.trust.reviews_revealed),
                  total: count(stats.trust.reviews_total)
                })}
              />
              {/* Null is not zero. An average over nothing would read as the
                  platform's creators being rated badly rather than not yet
                  rated at all, so it gets a sentence instead of a number. */}
              <p className="muted" style={{ fontSize: 13, marginTop: 8, marginBottom: 0 }}>
                {stats.trust.reviews_average_stars === null
                  ? t("stats.notRatedYet")
                  : t("stats.averageStars", {
                      stars: stats.trust.reviews_average_stars.toLocaleString(locale)
                    })}
              </p>
            </div>

            <div className="card" style={{ marginTop: 12 }}>
              <Figure label={t("stats.blocks")} value={count(stats.trust.blocks_total)} />
              <Figure
                label={t("stats.verificationDocsPending")}
                value={count(stats.trust.verification_documents_pending)}
              />
              <Figure
                label={t("stats.socialAwaitingReview")}
                value={count(stats.trust.social_accounts_awaiting_review)}
              />
            </div>
          </>
        )}
      </div>
    </Layout>
  );
}
