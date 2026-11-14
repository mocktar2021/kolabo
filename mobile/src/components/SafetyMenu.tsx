/* Reporting and blocking one person, from wherever that person is shown.
   The phone twin of web/src/components/SafetyMenu.tsx.

   THIS IS THE ONE APPLE ACTUALLY REVIEWS. Guideline 1.2 asks for a way to
   report objectionable content AND a way to block an abusive user, and a
   reviewer opens the app and looks for both. The web page satisfies the
   policy on paper; this file is what satisfies it in the hands of the person
   deciding. So it opens on the report form, carries "also block this person"
   inside it, and offers a plain block for somebody who does not want to
   explain themselves. Three outcomes, one button, no dead end.

   IT RENDERS NOTHING FOR A VISITOR OR FOR YOURSELF. Both endpoints need a
   token, so a signed-out reader pressing this would meet a 401 instead of a
   sheet; and block_self is a 400 the backend raises precisely because
   somebody could otherwise aim this at their own account. A control that
   cannot succeed should not be drawn.

   THE REPORT IS SENT BEFORE THE BLOCK, and the order matters when both are
   asked for. A report is the thing a moderator reads; a block is a state the
   two accounts are in. If the block succeeded and the report failed,
   somebody would have disappeared from view with nobody told why, which is
   the worse half to lose. Sending the report first means a failure is visible
   while the person is still looking at the form they filled in.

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
   the block did not.

   A MODAL RATHER THAN A ROUTE, which is the one real difference from web. A
   pushed screen would put this in the back stack, so dismissing the sheet
   with the system back gesture would land the reader somewhere they did not
   ask to be, and an interrupted report would be recoverable only by starting
   again. onRequestClose handles Android's back button here, which is the same
   contract ChoiceSheet in components/ui.tsx keeps. */
import { useState } from "react";
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { errorText } from "../lib/errorMessages";
import { SUPPORT_MAILTO } from "../lib/support";
import {
  REPORT_REASONS,
  blockUser,
  reasonKey,
  submitReport,
  type ReportReason,
  type ReportTargetType,
} from "../lib/safety";
import { Banner, Field, GhostButton, PrimaryButton, SectionTitle } from "./ui";
import { colors, family, font, radius, space } from "../theme";
/* Side-effect import: registers the safety.* copy on the i18n instance.
   Without it every line below renders as a raw key, on the one screen where
   somebody is already having a bad day. */
import "../lib/safetyStrings";

type Mode = "report" | "block" | "sent" | "blocked";

export function SafetyMenu({
  targetUserId,
  name,
  token,
  viewerId,
  reportTargetType = "user",
  reportTargetId,
  trigger = "button",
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
  /* "quiet" for under a message bubble, where a full width button next to
     somebody's words reads as an accusation and is a tap target somebody
     reaches for by accident while scrolling. */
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
        details,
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
        <Pressable accessibilityRole="button" onPress={start} hitSlop={6} style={styles.quietRow}>
          <Text style={styles.quiet}>{t("safety.reportThis")}</Text>
        </Pressable>
      ) : (
        <GhostButton title={t("safety.open")} onPress={start} />
      )}

      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled">
              {mode === "report" ? (
                <>
                  <SectionTitle>
                    {aboutAMessage ? t("safety.sheetTitleMessage") : t("safety.sheetTitle", { name })}
                  </SectionTitle>
                  <Text style={styles.body}>{t("safety.sheetIntro")}</Text>

                  <Text style={styles.label}>{t("safety.reasonLabel")}</Text>
                  {/* Vertical rows rather than ChoiceGroup, which is the usual
                      picker here and is a wrapped row of pills. Three short
                      dispute reasons fit that shape; eight labels like
                      "Arnaque ou tentative d'escroquerie" do not, and a ragged
                      grid is the wrong thing to hand somebody who is upset.
                      The row, the checkmark and the selected border are
                      ChoiceSheet's, so it still reads as this app. */}
                  <View style={styles.reasons}>
                    {REPORT_REASONS.map((r) => {
                      const selected = r === reason;
                      return (
                        <Pressable
                          key={r}
                          accessibilityRole="radio"
                          accessibilityState={{ selected }}
                          onPress={() => setReason(r)}
                          style={({ pressed }) => [
                            styles.reasonRow,
                            selected && styles.reasonRowSelected,
                            pressed && { backgroundColor: colors.surface },
                          ]}
                        >
                          <Text style={[styles.reasonLabel, selected && styles.reasonLabelSelected]}>
                            {t(reasonKey(r))}
                          </Text>
                          {selected ? (
                            <Ionicons name="checkmark" size={18} color={colors.indigo} />
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>

                  {/* multiline plus numberOfLines and no style of its own,
                      which is what RaiseDisputeForm does: Field spreads the
                      caller's props AFTER its own, so a style passed here
                      would replace the input's border and padding rather than
                      add to them. */}
                  <Field
                    label={t("safety.detailsLabel")}
                    placeholder={t("safety.detailsPlaceholder")}
                    value={details}
                    onChangeText={setDetails}
                    multiline
                    numberOfLines={4}
                    maxLength={2000}
                  />

                  {/* A row rather than a switch: the explanation under it is
                      two lines, and a switch puts the label and its meaning on
                      opposite sides of the screen. */}
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: alsoBlock }}
                    onPress={() => setAlsoBlock((v) => !v)}
                    style={styles.checkRow}
                  >
                    <View style={[styles.box, alsoBlock && styles.boxOn]}>
                      {alsoBlock ? <Ionicons name="checkmark" size={14} color={colors.white} /> : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.checkLabel}>{t("safety.alsoBlock")}</Text>
                      <Text style={styles.hint}>{t("safety.alsoBlockHint")}</Text>
                    </View>
                  </Pressable>

                  {error ? <Banner kind="error">{error}</Banner> : null}

                  <View style={{ height: space(3) }} />
                  <PrimaryButton
                    title={t("safety.submit")}
                    onPress={() => void send()}
                    loading={busy}
                    disabled={busy}
                  />
                  <View style={{ height: space(2) }} />
                  <GhostButton title={t("safety.cancel")} onPress={close} disabled={busy} />

                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setError(null);
                      setMode("block");
                    }}
                    disabled={busy}
                    style={styles.quietRow}
                  >
                    <Text style={styles.quiet}>{t("safety.blockOnly")}</Text>
                  </Pressable>
                </>
              ) : null}

              {mode === "block" ? (
                <>
                  <SectionTitle>{t("safety.blockTitle", { name })}</SectionTitle>
                  <Text style={styles.body}>{t("safety.blockWhat")}</Text>
                  <Text style={styles.body}>{t("safety.blockWhatNot")}</Text>
                  <Text style={styles.hint}>{t("safety.blockLive")}</Text>
                  <Pressable
                    accessibilityRole="link"
                    onPress={() => void Linking.openURL(SUPPORT_MAILTO)}
                    style={styles.quietRow}
                  >
                    <Text style={styles.link}>{t("safety.blockSupport")}</Text>
                  </Pressable>

                  {error ? <Banner kind="error">{error}</Banner> : null}

                  <View style={{ height: space(3) }} />
                  <PrimaryButton
                    title={t("safety.blockConfirm")}
                    onPress={() => void justBlock()}
                    loading={busy}
                    disabled={busy}
                  />
                  <View style={{ height: space(2) }} />
                  <GhostButton title={t("safety.cancel")} onPress={close} disabled={busy} />
                </>
              ) : null}

              {mode === "sent" ? (
                <>
                  <SectionTitle>{t("safety.sentTitle")}</SectionTitle>
                  <Text style={styles.body}>{t("safety.sentBody")}</Text>
                  {alsoBlock && !blockFailed ? (
                    <Text style={styles.body}>{t("safety.sentBlocked")}</Text>
                  ) : null}
                  {blockFailed ? <Banner kind="error">{t("safety.sentBlockFailed")}</Banner> : null}
                  <View style={{ height: space(3) }} />
                  <PrimaryButton title={t("safety.close")} onPress={close} />
                </>
              ) : null}

              {mode === "blocked" ? (
                <>
                  <SectionTitle>{t("safety.blockedTitle")}</SectionTitle>
                  <Text style={styles.body}>{t("safety.blockedBody", { name })}</Text>
                  <View style={{ height: space(3) }} />
                  <PrimaryButton title={t("safety.close")} onPress={close} />
                </>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(21,24,36,0.45)",
    justifyContent: "center",
    padding: space(4),
  },
  sheet: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space(4),
    maxHeight: "86%",
  },
  body: {
    fontFamily: family.body,
    fontSize: font.small,
    color: colors.ink,
    lineHeight: 20,
    marginBottom: space(2),
  },
  hint: { fontFamily: family.body, fontSize: font.tiny, color: colors.muted, lineHeight: 18 },
  label: {
    fontFamily: family.bodySemi,
    fontSize: font.small,
    color: colors.ink,
    marginBottom: space(1.5),
  },
  reasons: { gap: space(1), marginBottom: space(3) },
  reasonRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space(2),
    paddingVertical: space(2.5),
    paddingHorizontal: space(3),
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
  },
  reasonRowSelected: { borderColor: colors.indigo, backgroundColor: colors.surface2 },
  reasonLabel: { flexShrink: 1, fontFamily: family.body, fontSize: font.small, color: colors.ink },
  reasonLabelSelected: { fontFamily: family.bodySemi },
  checkRow: { flexDirection: "row", alignItems: "flex-start", gap: space(2.5), marginBottom: space(2) },
  box: {
    width: 22,
    height: 22,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  boxOn: { backgroundColor: colors.indigo, borderColor: colors.indigo },
  checkLabel: { fontFamily: family.bodySemi, fontSize: font.small, color: colors.ink },
  quietRow: { paddingVertical: space(2.5) },
  quiet: {
    fontFamily: family.body,
    fontSize: font.tiny,
    color: colors.muted,
    textDecorationLine: "underline",
  },
  link: {
    fontFamily: family.bodySemi,
    fontSize: font.small,
    color: colors.indigo,
    textDecorationLine: "underline",
  },
});
