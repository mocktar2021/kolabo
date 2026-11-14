/* The blocked accounts list, as a card in account settings. The phone twin of
   web/src/components/BlockedAccounts.tsx.

   ONLY THE ROWS THIS PERSON CREATED, and that is the server's rule rather
   than a filter here: GET /trust-safety/blocks answers with the caller's own
   blocks and nothing else. A list that also showed who had blocked THEM would
   turn this screen into a way of finding that out, which is the single thing
   a block exists to keep somebody from learning.

   UNBLOCKING IS SILENT WHEN THERE IS NOTHING TO UNDO. The endpoint answers
   204 either way, so a row already gone on another device does not produce an
   error nobody can act on. The row is dropped locally on success rather than
   reloading: the answer carries no body, and refetching to learn what the
   caller already knows is a round trip on a connection that may not have one
   to spare.

   A BLOCK WITH NO NAME IS STILL A ROW. display_name is nullable, because an
   account can be blocked before it has filled in a profile, and a blank line
   with an Unblock button beside it is something nobody can act on. */
import { useCallback, useEffect, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { mediaSrc } from "../lib/api";
import { errorText } from "../lib/errorMessages";
import { formatDate } from "../lib/dates";
import { listBlocks, reasonKey, unblockUser, type BlockedAccount } from "../lib/safety";
import { Banner, Card, GhostButton, Hint, SectionTitle } from "./ui";
import { colors, family, font, radius, space } from "../theme";
/* Side-effect import: registers the safety.* copy. The card is rendered by a
   screen that may never have opened a profile, so it cannot rely on
   SafetyMenu having been mounted first. */
import "../lib/safetyStrings";

export function BlockedAccountsCard({ token }: { token: string | null | undefined }) {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState<BlockedAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);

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
    <Card>
      <SectionTitle>{t("safety.listTitle")}</SectionTitle>
      <Hint>{t("safety.listIntro")}</Hint>
      <View style={{ height: space(2) }} />

      {error ? <Banner kind="error">{error}</Banner> : null}

      {loading ? (
        <Hint>{t("common.working")}</Hint>
      ) : rows.length === 0 ? (
        <Hint>{t("safety.listEmpty")}</Hint>
      ) : (
        <View style={{ gap: space(3) }}>
          {rows.map((row) => {
            const avatar = mediaSrc(row.avatar_url);
            return (
              <View key={row.user_id} style={styles.row}>
                {avatar ? (
                  <Image source={{ uri: avatar }} style={styles.avatar} />
                ) : (
                  <View style={[styles.avatar, styles.avatarEmpty]}>
                    <Text style={styles.avatarLetter}>
                      {(row.display_name || "?").charAt(0).toUpperCase()}
                    </Text>
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{row.display_name || t("safety.listUnknown")}</Text>
                  <Text style={styles.meta}>
                    {t("safety.listSince", { date: formatDate(row.created_at, i18n.language) })}
                  </Text>
                  {row.reason_code ? (
                    <Text style={styles.meta}>
                      {t("safety.listReason", { reason: t(reasonKey(row.reason_code)) })}
                    </Text>
                  ) : null}
                </View>
                <GhostButton
                  title={working === row.user_id ? t("safety.unblocking") : t("safety.unblock")}
                  onPress={() => void remove(row.user_id)}
                  disabled={working === row.user_id}
                />
              </View>
            );
          })}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space(3) },
  avatar: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: colors.surface2 },
  avatarEmpty: { alignItems: "center", justifyContent: "center" },
  avatarLetter: { fontFamily: family.displaySemi, fontSize: font.body, color: colors.muted },
  name: { fontFamily: family.bodySemi, fontSize: font.small, color: colors.ink },
  meta: { fontFamily: family.body, fontSize: font.tiny, color: colors.muted, marginTop: 1 },
});
