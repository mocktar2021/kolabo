import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../lib/api";
import { isBusinessLike, useAuth } from "../lib/auth";
import {
  activeCampaigns,
  briefsToPrice,
  contractsToFund,
  contractsToSign,
  missingCreatorSteps,
  moneyLines,
  ordersToAnswer,
  type CreatorStep,
  type MoneyLine,
} from "../lib/home";
import { formatAmount } from "../lib/money";
import { MIN_LIVE_PACKAGES } from "../lib/pricing";
import type { Campaign, InvitationWithCampaign } from "../lib/campaignTypes";
import type { ContractListItem } from "../lib/contractTypes";
import type { Earnings } from "../lib/earningsTypes";
import type { OnboardingStatus } from "../lib/profileTypes";
import type { Spend } from "../lib/spendTypes";
import {
  Card,
  GhostButton,
  Hint,
  PrimaryButton,
  Screen,
  SectionTitle,
  Title,
} from "../components/ui";
import { colors, family, font, radius, space } from "../theme";
/* Side-effect import: registers the home.* copy on the i18n instance. Without
   it this screen renders the raw keys. See lib/homeStrings.ts. */
import "../lib/homeStrings";
import type { AppScreenProps } from "../navigation/types";

/* The Home tab, which now reads the account's own data instead of greeting it.

   WHAT IT USED TO BE AND WHY THAT WAS NOT ENOUGH. This screen made no API
   call at all. It said "You're signed in", named the account type, and showed
   one button. The button was the worst part: a creator was told to "Set up
   your profile" whether or not they had one, so the single most complete
   account on the platform, with an avatar, a bio in two languages and three
   active packages, was told on every launch to go and start. That is not a
   thin screen, it is a screen stating something false, and it is the first
   thing anybody sees after signing in.

   WHAT DECIDES WHAT IS ON IT. Everything here is something the reader can act
   on, or a figure about their own money. Nothing here is a menu: the four
   daily surfaces are on the tab bar and the occasional ones are behind More,
   so repeating them would make Home a worse copy of both. The rows that
   survived the cut are the ones where something stops moving until the reader
   does something, which is why each one carries a count and goes somewhere.

   THE ROLE DECIDES WHICH REQUESTS RUN, not just which cards render, and the
   state is a discriminated union so the two cannot drift: a brand's screen
   never asks for a creator's onboarding status and the compiler will not let
   the creator branch read a brand's payload. The reason is not tidiness.
   /payments/earnings answers a business with empty totals and
   /payments/spend answers a creator the same way, both deliberately (see the
   docstrings in payments/router.py), so a screen that asked for both would
   render a confident zero to half its users.

   A FAILED REQUEST IS NOT A ZERO. Each slice resolves to its payload or to
   the string "error", and a card holding "error" says so rather than
   answering the question with nothing. On the pilot networks a request that
   never completes is ordinary, and "you have earned nothing" is a far worse
   answer to a dropped connection than "this could not be loaded". The
   requests are independent, so one failure costs one card and the rest of
   the screen still works. Pull to refresh is the retry; there is no error
   banner, because four cards each saying what they could not load is more
   precise than one sentence at the top saying something went wrong. */

/* A payload, or the fact that asking for it failed. */
type Slice<T> = T | "error";

async function slice<T>(p: Promise<T>): Promise<Slice<T>> {
  try {
    return await p;
  } catch {
    return "error";
  }
}

function ok<T>(s: Slice<T> | null): T | null {
  return s === null || s === "error" ? null : s;
}

type Load =
  | {
      kind: "creator";
      status: Slice<OnboardingStatus>;
      invitations: Slice<InvitationWithCampaign[]>;
      contracts: Slice<ContractListItem[]>;
      earnings: Slice<Earnings>;
    }
  | {
      kind: "brand";
      campaigns: Slice<Campaign[]>;
      contracts: Slice<ContractListItem[]>;
      spend: Slice<Spend>;
    };

/* The checklist borrows the profile screen's own five sentences rather than
   paraphrasing them. lib/homeStrings.ts argues why at length: there is one
   go-live rule, so there is one set of words for it. */
const STEP_KEY: Record<CreatorStep, string> = {
  bio: "profile.checkBio",
  categories: "profile.checkCategories",
  packages: "profile.checkPricing",
  birthDate: "profile.checkBirthDate",
  party: "profile.checkPartyDetails",
};

/* A label, a count and somewhere to go. The count is rendered beside the
   label rather than interpolated into it, which is what lets one sentence be
   correct at every number in both languages. */
function CountRow({
  label,
  n,
  onPress,
}: {
  label: string;
  n: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface }]}
    >
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowCount}>{n}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
}

/* One total, as one line per currency.

   NEVER ONE LINE WITH A SUM IN IT. The statement endpoints answer with a map
   of currency to amount and the currencies are separate balances, which is
   the rule earn.currencyRule and spend.currencyRule already state in words on
   their own screens. At pilot volume there is exactly one currency, which is
   why a shortcut here would look right for months. */
function Money({
  label,
  lines,
  locale,
}: {
  label: string;
  lines: MoneyLine[];
  locale: string;
}) {
  if (lines.length === 0) return null;
  return (
    <View style={styles.money}>
      <Text style={styles.moneyLabel}>{label}</Text>
      {lines.map((line) => (
        <Text key={line.currency} style={styles.moneyValue}>
          {formatAmount(line.amount, line.currency, locale)}
        </Text>
      ))}
    </View>
  );
}

export default function DashboardScreen({ navigation }: AppScreenProps<"Dashboard">) {
  const { t, i18n } = useTranslation();
  const { token, role, userId } = useAuth();
  const brand = isBusinessLike(role);

  const [data, setData] = useState<Load | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    if (brand) {
      const [campaigns, contracts, spend] = await Promise.all([
        slice(api<Campaign[]>("/campaigns/mine", { token })),
        slice(api<ContractListItem[]>("/contracts/mine", { token })),
        slice(api<Spend>("/payments/spend", { token })),
      ]);
      setData({ kind: "brand", campaigns, contracts, spend });
      return;
    }
    /* The path id is decoration: profiles/router.py takes the owner from the
       token and never reads it (see that file's note on why an id it does not
       consult cannot be spoofed). It is still the caller's own id rather than
       a placeholder, because a URL that says something untrue in a log is a
       small cost with no upside. With no id decodable from the token there is
       nothing honest to send, so the card says it could not load. */
    const status: Promise<Slice<OnboardingStatus>> = userId
      ? slice(api<OnboardingStatus>(`/profiles/${userId}/onboarding-status`, { token }))
      : Promise.resolve("error");
    const [statusRes, invitations, contracts, earnings] = await Promise.all([
      status,
      slice(api<InvitationWithCampaign[]>("/campaigns/invitations/mine", { token })),
      slice(api<ContractListItem[]>("/contracts/mine", { token })),
      slice(api<Earnings>("/payments/earnings", { token })),
    ]);
    setData({ kind: "creator", status: statusRes, invitations, contracts, earnings });
  }, [token, userId, brand]);

  /* Reload on focus, so a package added on the profile screen or an order
     answered on the invitations screen is reflected when the reader comes
     back to Home rather than on the next cold start. */
  useEffect(() => navigation.addListener("focus", () => void load()), [navigation, load]);
  useEffect(() => {
    void load();
  }, [load]);

  const locale = i18n.language;
  const roleLabel =
    role === "business"
      ? t("dash.roleBusiness")
      : role === "agency"
        ? t("dash.roleAgency")
        : t("dash.roleInfluencer");

  const contracts = data ? ok(data.contracts) : null;
  const toSign = contracts ? contractsToSign(contracts, brand) : 0;

  const creator = data && data.kind === "creator" ? data : null;
  const buyer = data && data.kind === "brand" ? data : null;

  const invitations = creator ? ok(creator.invitations) : null;
  const toAnswer = invitations ? ordersToAnswer(invitations) : 0;
  const toPrice = invitations ? briefsToPrice(invitations) : 0;
  const toFund = buyer && contracts ? contractsToFund(contracts) : 0;

  const waiting = toAnswer + toPrice + toSign + toFund;

  const status = creator ? ok(creator.status) : null;
  const steps = status ? missingCreatorSteps(status) : [];

  const earnings = creator ? ok(creator.earnings) : null;
  const spend = buyer ? ok(buyer.spend) : null;
  const campaigns = buyer ? ok(buyer.campaigns) : null;

  return (
    <Screen
      loading={data === null}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        void load().finally(() => setRefreshing(false));
      }}
    >
      <Title>{t("dash.title")}</Title>

      <Card>
        <View style={styles.roleRow}>
          <Text style={styles.roleLabel}>{t("dash.roleLabel")}</Text>
          <Text style={styles.roleValue}>{roleLabel}</Text>
        </View>
      </Card>

      <SectionTitle>{t("home.needsYou")}</SectionTitle>
      <Card>
        {waiting === 0 ? (
          <Hint>{t("home.allClear")}</Hint>
        ) : (
          <View style={styles.rows}>
            {toAnswer > 0 ? (
              <CountRow
                label={t("home.rowOrders")}
                n={toAnswer}
                onPress={() => navigation.navigate("Invitations")}
              />
            ) : null}
            {toPrice > 0 ? (
              <CountRow
                label={t("home.rowBriefs")}
                n={toPrice}
                onPress={() => navigation.navigate("Invitations")}
              />
            ) : null}
            {toSign > 0 ? (
              <CountRow
                label={t("home.rowSign")}
                n={toSign}
                onPress={() => navigation.navigate("Contracts")}
              />
            ) : null}
            {toFund > 0 ? (
              <CountRow
                label={t("home.rowFund")}
                n={toFund}
                onPress={() => navigation.navigate("Contracts")}
              />
            ) : null}
          </View>
        )}
      </Card>

      {creator ? (
        <>
          <SectionTitle>{t("profile.title")}</SectionTitle>
          <Card>
            {creator.status === "error" ? (
              <Hint>{t("home.unavailable")}</Hint>
            ) : steps.length === 0 ? (
              <>
                <Text style={styles.verdict}>{t("profile.live")}</Text>
                <Text style={styles.meta}>
                  {t("home.packsActive", { n: status ? status.active_package_count : 0 })}
                </Text>
                <View style={styles.action}>
                  <GhostButton
                    title={t("profile.title")}
                    onPress={() => navigation.navigate("CreatorProfile")}
                  />
                </View>
              </>
            ) : (
              <>
                <Text style={styles.verdict}>{t("profile.notLive")}</Text>
                <View style={styles.rows}>
                  {steps.map((step) => (
                    <View key={step} style={styles.step}>
                      <Ionicons name="ellipse-outline" size={16} color={colors.muted} />
                      <Text style={styles.stepLabel}>{t(STEP_KEY[step])}</Text>
                      {step === "packages" && status ? (
                        <Text style={styles.stepCount}>
                          {status.active_package_count} / {MIN_LIVE_PACKAGES}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
                <View style={styles.action}>
                  <PrimaryButton
                    title={t("dash.setupProfile")}
                    onPress={() => navigation.navigate("CreatorProfile")}
                  />
                </View>
              </>
            )}
          </Card>

          <SectionTitle>{t("earn.title")}</SectionTitle>
          <Card>
            {creator.earnings === "error" ? (
              <Hint>{t("home.unavailable")}</Hint>
            ) : (
              <>
                <Money
                  label={t("earn.earned")}
                  lines={moneyLines(earnings ? earnings.earned : null)}
                  locale={locale}
                />
                <Money
                  label={t("earn.pending")}
                  lines={moneyLines(earnings ? earnings.pending : null)}
                  locale={locale}
                />
                {moneyLines(earnings ? earnings.earned : null).length === 0 &&
                moneyLines(earnings ? earnings.pending : null).length === 0 ? (
                  <Hint>{t("home.noMoney")}</Hint>
                ) : null}
                <View style={styles.action}>
                  <GhostButton
                    title={t("earn.title")}
                    onPress={() => navigation.navigate("Earnings")}
                  />
                </View>
              </>
            )}
          </Card>

          <SectionTitle>{t("home.shortcuts")}</SectionTitle>
          <Card>
            <View style={styles.rows}>
              <GhostButton
                title={t("board.title")}
                onPress={() => navigation.navigate("Board")}
              />
              <GhostButton
                title={t("contract.listTitle")}
                onPress={() => navigation.navigate("Contracts")}
              />
            </View>
          </Card>
        </>
      ) : null}

      {buyer ? (
        <>
          <SectionTitle>{t("campaign.listTitle")}</SectionTitle>
          <Card>
            {buyer.campaigns === "error" ? (
              <Hint>{t("home.unavailable")}</Hint>
            ) : (
              <>
                <Text style={styles.meta}>
                  {t("home.campaignsRunning", {
                    n: campaigns && contracts ? activeCampaigns(campaigns, contracts) : 0,
                  })}
                </Text>
                <View style={styles.action}>
                  <PrimaryButton
                    title={t("campaign.new")}
                    onPress={() => navigation.navigate("CampaignNew")}
                  />
                </View>
                <View style={styles.action}>
                  <GhostButton
                    title={t("campaign.listTitle")}
                    onPress={() => navigation.navigate("Campaigns")}
                  />
                </View>
              </>
            )}
          </Card>

          <SectionTitle>{t("spend.title")}</SectionTitle>
          <Card>
            {buyer.spend === "error" ? (
              <Hint>{t("home.unavailable")}</Hint>
            ) : (
              <>
                <Money
                  label={t("spend.spent")}
                  lines={moneyLines(spend ? spend.spent : null)}
                  locale={locale}
                />
                <Money
                  label={t("spend.pending")}
                  lines={moneyLines(spend ? spend.pending : null)}
                  locale={locale}
                />
                {moneyLines(spend ? spend.spent : null).length === 0 &&
                moneyLines(spend ? spend.pending : null).length === 0 ? (
                  <Hint>{t("home.noMoney")}</Hint>
                ) : null}
                <View style={styles.action}>
                  <GhostButton
                    title={t("spend.title")}
                    onPress={() => navigation.navigate("Spend")}
                  />
                </View>
              </>
            )}
          </Card>

          <SectionTitle>{t("home.shortcuts")}</SectionTitle>
          <Card>
            <View style={styles.rows}>
              <GhostButton
                title={t("discover.title")}
                onPress={() => navigation.navigate("Discover")}
              />
              <GhostButton
                title={t("biz.title")}
                onPress={() => navigation.navigate("BusinessProfile")}
              />
            </View>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  roleRow: { flexDirection: "row", justifyContent: "space-between" },
  roleLabel: { color: colors.muted, fontSize: font.small, fontFamily: family.body },
  roleValue: { color: colors.ink, fontSize: font.small, fontFamily: family.bodySemi },
  rows: { gap: space(2) },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: space(3),
    paddingVertical: space(3),
  },
  rowLabel: { flex: 1, fontSize: font.body, fontFamily: family.bodySemi, color: colors.ink },
  rowCount: { fontSize: font.body, fontFamily: family.bodyBold, color: colors.indigo },
  verdict: { fontSize: font.body, fontFamily: family.bodySemi, color: colors.ink },
  meta: { fontSize: font.small, fontFamily: family.body, color: colors.muted, marginTop: space(1) },
  step: { flexDirection: "row", alignItems: "center", gap: space(2) },
  stepLabel: { flex: 1, fontSize: font.small, fontFamily: family.body, color: colors.ink },
  stepCount: { fontSize: font.small, fontFamily: family.bodySemi, color: colors.muted },
  money: { marginBottom: space(2) },
  moneyLabel: { fontSize: font.tiny, fontFamily: family.body, color: colors.muted },
  moneyValue: { fontSize: font.body, fontFamily: family.bodyBold, color: colors.ink },
  action: { marginTop: space(3) },
});
