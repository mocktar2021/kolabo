/* Reporting and blocking one person, from wherever that person is shown.

   ONE COMPONENT FOR BOTH, AND THAT IS A STORE REQUIREMENT RATHER THAN TIDINESS.
   Apple's guideline 1.2 asks for a way to report objectionable content AND a
   way to block an abusive user, and reviewers look for both to be reachable
   from the same place rather than one of them buried in settings. So this
   opens on the report form, carries "also block this person" inside it, and
   offers a plain block for somebody who does not want to explain themselves.
   Three outcomes, one button, no dead end.

   IT RENDERS NOTHING FOR A VISITOR OR FOR YOURSELF. Both endpoints need a
   token, so an anonymous reader pressing this would meet a 401 instead of a
   sheet; and block_self is a 400 the backend raises precisely because
   somebody could otherwise aim this at their own account. A control that
   cannot succeed should not be drawn.

   THE REPORT IS SENT BEFORE THE BLOCK, and the order matters when both are
   asked for. A report is the thing a moderator reads; a block is a state the
   two accounts are in. If the block succeeded and the report failed, somebody
   would have disappeared from view with nobody told why, which is the worse
   half to lose. Sending the report first means a failure is visible while the
   person is still looking at the form they filled in.

   IT CAN REPORT A MESSAGE AS WELL AS A PERSON, and that is two optional props
   rather than a second sheet. The eight reasons, the details box, the block
   checkbox and every refusal are the same; the only thing that changes is
   what the reader is pointing at, and the title says which. reportTargetId
   defaults to the person, so a profile call site passes nothing new.

   Blocking still blocks the PERSON when the report is about a message, which
   is the only thing it could mean: the sender is who you do not want to hear
   from again.

   WHAT A FAILED BLOCK AFTER A SENT REPORT LOOKS LIKE is the one messy case,
   and it is handled rather than hidden: the sheet says the report went and
   the block did not, instead of reporting a clean success or throwing the
   whole thing away. */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { errorText } from "../lib/errorMessages";
import { SUPPORT_MAILTO } from "../lib/support";
import {
  blockUser,
  REPORT_REASONS,
  reasonKey,
  submitReport,
  type ReportReason,
  type ReportTargetType
} from "../lib/safety";
import "../lib/safetyStrings";

type Mode = "report" | "block" | "sent" | "blocked";

export function SafetyMenu({
  targetUserId,
  name,
  token,
  viewerId,
  reportTargetType = "user",
  reportTargetId,
  trigger = "button"
}: {
  /* Who gets BLOCKED, always a person, even when the report is about one of
     their messages. */
  targetUserId: string;
  name: string;
  token: string | null | undefined;
  /* The signed-in reader, or null. Used only to refuse drawing the control on
     your own page; everything else about identity is the server's business. */
  viewerId: string | null | undefined;
  /* What gets REPORTED. Defaults to the person, so nothing on a profile has
     to say so. */
  reportTargetType?: ReportTargetType;
  reportTargetId?: string;
  /* "quiet" for inside a message bubble, where a bordered button next to
     somebody's words reads as an accusation and would be pressed by accident
     on a phone-sized screen. */
  trigger?: "button" | "quiet";
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("report");
  const [reason, setReason] = useState<ReportReason>(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [blockFailed, setBlockFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!token || !viewerId || viewerId === targetUserId) return null;

  const aboutAMessage = reportTargetType === "message";

  function start() {
    setMode("report");
    setReason(REPORT_REASONS[0]);
    setDetails("");
    setAlsoBlock(false);
    setBlockFailed(false);
    setError(null);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setBusy(false);
  }

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await submitReport(token, {
        targetType: reportTargetType,
        targetId: reportTargetId ?? targetUserId,
        reason,
        details
      });
    } catch (e) {
      setError(errorText(e, t));
      setBusy(false);
      return;
    }
    if (alsoBlock) {
      try {
        await blockUser(token, targetUserId, reason);
      } catch {
        /* The report is already filed, so this is not a failure of the whole
           action. Say which half landed rather than claiming both did. */
        setBlockFailed(true);
      }
    }
    setBusy(false);
    setMode("sent");
  }

  async function justBlock() {
    setBusy(true);
    setError(null);
    try {
      await blockUser(token, targetUserId, null);
      setMode("blocked");
    } catch (e) {
      setError(errorText(e, t));
    }
    setBusy(false);
  }

  return (
    <>
      {trigger === "quiet" ? (
        <button
          className="btn btn-ghost"
          style={{ padding: 0, background: "none", border: "none", textDecoration: "underline", fontSize: 12 }}
          onClick={start}
        >
          {t("safety.reportThis")}
        </button>
      ) : (
        <button className="btn btn-ghost" onClick={start}>{t("safety.open")}</button>
      )}
      {open && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(21,24,36,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 20 }}
          onClick={close}
        >
          <div className="card" style={{ maxWidth: 520, width: "100%", maxHeight: "90vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
            {mode === "report" && (
              <>
                <h3 style={{ marginTop: 0 }}>
                  {aboutAMessage ? t("safety.sheetTitleMessage") : t("safety.sheetTitle", { name })}
                </h3>
                <p className="muted" style={{ fontSize: 14 }}>{t("safety.sheetIntro")}</p>

                <span className="label">{t("safety.reasonLabel")}</span>
                <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
                  {REPORT_REASONS.map((r) => (
                    <label key={r} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
                      <input
                        type="radio"
                        name="safety-reason"
                        checked={reason === r}
                        onChange={() => setReason(r)}
                      />
                      {t(reasonKey(r))}
                    </label>
                  ))}
                </div>

                <div style={{ marginTop: 14 }}>
                  <label className="label" htmlFor="safety-details">{t("safety.detailsLabel")}</label>
                  <textarea
                    id="safety-details"
                    className="input"
                    rows={3}
                    maxLength={2000}
                    value={details}
                    placeholder={t("safety.detailsPlaceholder")}
                    onChange={(e) => setDetails(e.target.value)}
                  />
                </div>

                <label style={{ display: "flex", alignItems: "flex-start", gap: 8, marginTop: 14, fontSize: 14 }}>
                  <input type="checkbox" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} />
                  <span>
                    {t("safety.alsoBlock")}
                    <span className="muted" style={{ display: "block", fontSize: 13 }}>{t("safety.alsoBlockHint")}</span>
                  </span>
                </label>

                {error && <div className="alert alert-error" style={{ marginTop: 12 }}>{error}</div>}

                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 18, flexWrap: "wrap" }}>
                  <button className="btn btn-ghost" onClick={close} disabled={busy}>{t("safety.cancel")}</button>
                  <button className="btn btn-primary" onClick={send} disabled={busy}>{t("safety.submit")}</button>
                </div>

                <div style={{ marginTop: 14 }}>
                  <button
                    className="btn btn-ghost"
                    style={{ padding: 0, background: "none", textDecoration: "underline", fontSize: 13 }}
                    onClick={() => { setError(null); setMode("block"); }}
                    disabled={busy}
                  >
                    {t("safety.blockOnly")}
                  </button>
                </div>
              </>
            )}

            {mode === "block" && (
              <>
                <h3 style={{ marginTop: 0 }}>{t("safety.blockTitle", { name })}</h3>
                <p style={{ fontSize: 14 }}>{t("safety.blockWhat")}</p>
                <p style={{ fontSize: 14 }}>{t("safety.blockWhatNot")}</p>
                <p className="muted" style={{ fontSize: 14 }}>
                  {t("safety.blockLive")}{" "}
                  <a href={SUPPORT_MAILTO}>{t("safety.blockSupport")}</a>
                </p>
                {error && <div className="alert alert-error">{error}</div>}
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 18 }}>
                  <button className="btn btn-ghost" onClick={close} disabled={busy}>{t("safety.cancel")}</button>
                  <button className="btn btn-primary" onClick={justBlock} disabled={busy}>{t("safety.blockConfirm")}</button>
                </div>
              </>
            )}

            {mode === "sent" && (
              <>
                <h3 style={{ marginTop: 0 }}>{t("safety.sentTitle")}</h3>
                <p style={{ fontSize: 14 }}>{t("safety.sentBody")}</p>
                {alsoBlock && !blockFailed && <p style={{ fontSize: 14 }}>{t("safety.sentBlocked")}</p>}
                {blockFailed && <div className="alert alert-error">{t("safety.sentBlockFailed")}</div>}
                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 18 }}>
                  <button className="btn btn-primary" onClick={close}>{t("safety.close")}</button>
                </div>
              </>
            )}

            {mode === "blocked" && (
              <>
                <h3 style={{ marginTop: 0 }}>{t("safety.blockedTitle")}</h3>
                <p style={{ fontSize: 14 }}>{t("safety.blockedBody", { name })}</p>
                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 18 }}>
                  <button className="btn btn-primary" onClick={close}>{t("safety.close")}</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
