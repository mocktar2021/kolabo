/* Jobs that stalled because one party blocked the other.

   THE PROMISE THIS KEEPS. Section 3 of the block and report specification
   said blocking during a live contract would raise a flag, so an admin sees
   "a party blocked the other while contract X was live" rather than finding a
   stalled job three weeks later. The block series shipped without it, and
   both clients' confirmations were deliberately written not to promise it.
   This is the screen that makes it true.

   IT RENDERS NOTHING WHEN THERE IS NOTHING, not an empty state. On a good
   week this is every week, and an "all clear" card at the top of the dispute
   queue is a line an admin reads past until they stop seeing the page. A
   heading that only appears when something is wrong is a heading that still
   means something when it does.

   NO BUTTONS, DELIBERATELY. What a row needs is somebody writing to both
   parties to help them close the job out, which is support work and not a
   decision this screen could record. Giving it an action would also make the
   product imply contact that nobody has committed to making, which is why
   neither client's block confirmation mentions this queue at all.

   It sits on the dispute page because that is already the page about money
   Kolabo is holding, and these rows are exactly that money with the
   conversation switched off. */
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "../lib/api";
import { errorText } from "../lib/errorMessages";
import { useAuth } from "../lib/auth";
import { parseApiDate } from "../lib/orders";
import { reasonKey } from "../lib/safety";
/* For the reason label, so a reason reads the same word here, in the report
   queue, and in the sheet the person picked it from. */
import "../lib/safetyStrings";

/* One row of GET /admin/blocked-live-escrows. Local to this component rather
   than in lib/types.ts, for the reason AdminDisputes.tsx gives about its own
   queue row: it is a triage projection read by exactly one screen, not a
   resource, and it dies with the screen. */
type BlockedEscrowRow = {
  escrow_id: string;
  contract_id: string;
  campaign_id: string;
  escrow_status: string;
  amount: number;
  currency: string;
  business_user_id: string;
  business_name: string | null;
  creator_user_id: string;
  creator_name: string | null;
  blocked_by: "business" | "creator" | "both";
  blocked_at: string;
  reason_code: string | null;
};

const SIDE_KEY: Record<string, string> = {
  business: "admin.blockedByBusiness",
  creator: "admin.blockedByCreator",
  both: "admin.blockedByBoth"
};

export function BlockedLiveEscrows() {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [rows, setRows] = useState<BlockedEscrowRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRows(await api<BlockedEscrowRow[]>("/admin/blocked-live-escrows", { token }));
    } catch (e) {
      setError(errorText(e, t));
    }
  }, [token, t]);

  useEffect(() => {
    void load();
  }, [load]);

  /* The same four lines AdminDisputes.tsx and AdminReports.tsx both carry.
     Three copies is where a shared helper starts to be worth the extra file;
     left duplicated here rather than refactoring two working pages inside a
     feature change, and worth doing on the fourth. */
  function age(iso: string): string {
    const hours = Math.floor((Date.now() - parseApiDate(iso)) / 3600000);
    return hours >= 24
      ? t("admin.ageDays", { n: Math.floor(hours / 24) })
      : t("admin.ageHours", { n: Math.max(hours, 0) });
  }

  /* An error is worth saying even with no rows: "nothing is stuck" and "we
     could not find out" are not the same answer, and only one of them means
     the admin can stop looking. */
  if (error) {
    return <div className="alert alert-error" style={{ marginTop: 12 }}>{error}</div>;
  }
  if (rows.length === 0) return null;

  return (
    <div style={{ marginTop: 12, marginBottom: 20 }}>
      <h2 style={{ marginBottom: 4, fontSize: 20 }}>{t("admin.blockedTitle")}</h2>
      <p className="muted" style={{ marginTop: 0 }}>{t("admin.blockedSub")}</p>

      {rows.map((row) => (
        <div key={row.escrow_id} className="card" style={{ marginTop: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <strong>{t(SIDE_KEY[row.blocked_by] ?? "admin.blockedByBoth")}</strong>
            <span className="muted" style={{ fontSize: 13 }}>
              {t(row.escrow_status === "disputed" ? "admin.blockedDisputed" : "admin.blockedHeld")}
            </span>
          </div>

          <div className="muted" style={{ fontSize: 14, marginTop: 6 }}>
            {`${t("admin.brand")}: ${row.business_name || t("admin.unnamed")}`}
            {` · ${t("admin.creator")}: ${row.creator_name || t("admin.unnamed")}`}
          </div>

          <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
            {`${row.amount} ${row.currency}`}
            {` · ${t("admin.blockedAgo", { age: age(row.blocked_at) })}`}
          </div>

          {row.reason_code && (
            <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
              {t("admin.blockedReason", { reason: t(reasonKey(row.reason_code)) })}
            </div>
          )}

          {/* The contract id, because it is what an admin searches with and
              the only handle that ties this row to the rest of the job. */}
          <div className="muted" style={{ fontSize: 12, marginTop: 4, wordBreak: "break-all" }}>
            {t("admin.blockedContract", { id: row.contract_id })}
          </div>
        </div>
      ))}
    </div>
  );
}
