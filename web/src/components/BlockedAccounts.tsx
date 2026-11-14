/* The blocked accounts list, for the account settings tab.

   ONLY THE ROWS THIS PERSON CREATED, and that is the server's rule rather
   than a filter here: GET /trust-safety/blocks answers with the caller's own
   blocks and nothing else. A list that also showed who had blocked THEM would
   turn this screen into a way of finding that out, which is the single thing
   a block exists to keep somebody from learning.

   UNBLOCKING IS SILENT WHEN THERE IS NOTHING TO UNDO. The endpoint answers
   204 either way, so a row that is already gone on another device does not
   produce an error nobody can act on. The row is dropped locally on success
   rather than reloading the list: the answer carries no body, and refetching
   to learn what the caller already knows is a round trip for nothing.

   A BLOCK WITH NO NAME IS STILL A ROW. display_name is nullable, because an
   account can be blocked before it has filled in a profile, and a blank line
   with an Unblock button beside it is something nobody can act on. */
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { mediaSrc } from "../lib/api";
import { errorText } from "../lib/errorMessages";
import { useAuth } from "../lib/auth";
import { parseApiDate } from "../lib/orders";
import { listBlocks, reasonKey, unblockUser, type BlockedAccount } from "../lib/safety";
import "../lib/safetyStrings";

export function BlockedAccounts() {
  const { t, i18n } = useTranslation();
  const { token } = useAuth();
  const [rows, setRows] = useState<BlockedAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);

  const locale = i18n.language === "fr" ? "fr-FR" : "en-US";

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await listBlocks(token));
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setLoading(false);
    }
  }, [token, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function remove(userId: string) {
    setWorking(userId);
    setError(null);
    try {
      await unblockUser(token, userId);
      setRows((current) => current.filter((row) => row.user_id !== userId));
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setWorking(null);
    }
  }

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <h3 style={{ marginTop: 0 }}>{t("safety.listTitle")}</h3>
      <p className="muted" style={{ fontSize: 13 }}>{t("safety.listIntro")}</p>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <p className="muted">{t("discover.loading")}</p>
      ) : rows.length === 0 ? (
        <p className="muted" style={{ fontSize: 14 }}>{t("safety.listEmpty")}</p>
      ) : (
        <div style={{ display: "grid", gap: 10 }}>
          {rows.map((row) => {
            const since = new Date(parseApiDate(row.created_at))
              .toLocaleDateString(locale, { year: "numeric", month: "long", day: "numeric" });
            return (
              <div
                key={row.user_id}
                style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}
              >
                <div
                  style={{ width: 40, height: 40, borderRadius: "50%", overflow: "hidden", background: "var(--surface-2, #eee)", flexShrink: 0 }}
                >
                  {row.avatar_url && (
                    <img src={mediaSrc(row.avatar_url)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                  )}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 600 }}>{row.display_name || t("safety.listUnknown")}</div>
                  <div className="muted" style={{ fontSize: 13 }}>{t("safety.listSince", { date: since })}</div>
                  {row.reason_code && (
                    <div className="muted" style={{ fontSize: 13 }}>
                      {t("safety.listReason", { reason: t(reasonKey(row.reason_code)) })}
                    </div>
                  )}
                </div>
                <button
                  className="btn btn-ghost"
                  onClick={() => remove(row.user_id)}
                  disabled={working === row.user_id}
                >
                  {working === row.user_id ? t("safety.unblocking") : t("safety.unblock")}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
