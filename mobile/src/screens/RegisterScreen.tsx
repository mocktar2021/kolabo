import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { api, type RegisterResponse, type Role } from "../lib/api";
import { errorText } from "../lib/errorMessages";
import { ROLES, useAuth } from "../lib/auth";
import { COUNTRIES, countryName } from "../lib/countries";
import { googleConfigured, signInWithGoogle } from "../lib/googleSignIn";
/* FOR ITS SIDE EFFECT. See the same import in LoginScreen. */
import "../lib/googleStrings";
import { GoogleDivider, GoogleSignInButton } from "../components/GoogleSignInButton";
import { LanguageSwitch } from "../components/LanguageSwitch";
import {
  Banner,
  Card,
  ChoiceGroup,
  Field,
  Hint,
  PrimaryButton,
  Screen,
  Select,
  Subtitle,
  Title,
  type Choice,
} from "../components/ui";
import { colors, family, font, space } from "../theme";
import type { AuthScreenProps } from "../navigation/types";

/* A loose shape test, deliberately. The backend owns what counts as an
   address and says so with auth_email_invalid, so a strict pattern here would
   only turn away valid addresses nobody thought of. This exists to stop the
   obviously unsendable from costing a round trip, and to do nothing else. */
const EMAIL_SHAPE = /^\S+@\S+\.\S+$/;

export default function RegisterScreen({ navigation, route }: AuthScreenProps<"Register">) {
  const { t, i18n } = useTranslation();
  const { login } = useAuth();
  const preset = route.params?.role;
  const [role, setRole] = useState<Role>(
    preset === "business" || preset === "agency" || preset === "influencer" ? preset : "influencer"
  );
  /* EMPTY, AND IT USED TO BE "BJ". A default on this field is not a
     convenience, it is a guess the product then treats as an answer:
     users.country_code is the ONLY country discovery.search_influencers
     filters on, and until the account screen below it existed there was no
     way to change it. A creator in Dakar who did not open the dropdown was
     registered as Benin and then invisible to every brand searching Senegal,
     with nothing on screen saying why.

     Benin is also the most plausible wrong answer rather than the least, since
     it is where most of the early creators are, so the mistake looked like
     data instead of looking like a bug. */
  const [country, setCountry] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /* Built from ROLES in lib/auth now, which is the same closed set the Google
     panel on the login screen offers and the same one the backend checks
     against. The labels stay written out; see the note on the twin of this
     block in LoginScreen. */
  const roleOptions: Choice[] = useMemo(() => {
    const label: Record<Role, { t: string; d: string }> = {
      influencer: { t: t("auth.roleInfluencer"), d: t("auth.roleInfluencerD") },
      business: { t: t("auth.roleBusiness"), d: t("auth.roleBusinessD") },
      agency: { t: t("auth.roleAgency"), d: t("auth.roleAgencyD") },
    };
    return ROLES.map((r) => ({ value: r, label: label[r].t, description: label[r].d }));
  }, [t]);
  /* The empty entry first, carrying the field's own label, which is the
     pattern the web select uses and the reason this change adds no string to
     either bundle. It stays in the list after a choice is made: re-selecting
     it clears the answer and disables submit again, which is honest, rather
     than trapping somebody who opened the dropdown by accident. */
  const countryOptions: Choice[] = [
    { value: "", label: t("auth.country") },
    ...COUNTRIES.map((c) => ({ value: c.code, label: countryName(c, i18n.language) })),
  ];

  /* country is part of this now. On web the select is marked required and the
     browser enforces it; a React Native form has no such thing, so the gate is
     the button. */
  const canSubmit = EMAIL_SHAPE.test(email.trim()) && password.length >= 8 && country !== "";

  async function onSubmit() {
    if (!canSubmit) return;
    setError(null);
    setBusy(true);
    try {
      await api<RegisterResponse>("/auth/register", {
        method: "POST",
        body: { email: email.trim(), password, country_code: country, role },
      });
      navigation.navigate("VerifyOtp", { email: email.trim() });
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  }

  /* THE SAME REGISTRATION, WITHOUT THE PASSWORD AND WITHOUT THE CODE.
     POST /auth/google creates the account and returns a token in one call, so
     there is no VerifyOtp screen to send anybody to: Google has just proved
     the mailbox an OTP would have proved, and the backend marks the row
     verified from birth rather than sending a code nothing would read.

     THE TWO ANSWERS RIDE ALONG ON THE FIRST CALL, which is why this screen
     never shows the second step the login screen has to. Role and country are
     already on this form, so sending them saves a round trip and a question
     the person has just answered. auth_google_profile_required is therefore
     not reachable from here and is deliberately not handled: if it ever were,
     it would mean these two fields had stopped being sent, and a silent
     recovery would hide that.

     THE EARLY RETURN IS NOT BELT AND BRACES. Now that country starts empty,
     this path is the one that could post country_code: "" and create exactly
     the account the change above exists to prevent. The button below is
     disabled while the field is empty, and this guards the case where it is
     pressed anyway.

     NO REFERRAL CODE, and that is not an omission of this change. This form
     has never collected one: web reads it from a ?ref query parameter and the
     phone has no equivalent entry point yet. signInWithGoogle takes one so the
     two clients keep the same seam, and the day a referral deep link reaches
     the app it passes through here.

     busy is NOT cleared on the success path: login() flips the root navigator
     and this screen unmounts. */
  async function onGoogle(credential: string) {
    if (!country) return;
    setError(null);
    setBusy(true);
    try {
      const res = await signInWithGoogle(credential, { role, country_code: country });
      await login(res.access_token, res.role);
    } catch (err) {
      setError(errorText(err, t));
      setBusy(false);
    }
  }

  return (
    <Screen>
      {/* THE LANGUAGE CONTROL, ABOVE THE TITLE AND OUT AT THE EDGE, which is
          where web keeps its own: in the header bar, right of the logo, on
          every page a signed out visitor can reach. A person who cannot read
          this screen has to be able to change it without reading it, so it
          comes before the words rather than after the form.

          Compact rather than the account screen's card, because this screen
          has one job and a titled settings card would be a second thing to
          read. Same component either way, so the choice cannot behave
          differently in the two places. See components/LanguageSwitch.tsx. */}
      <View style={{ alignItems: "flex-end", marginBottom: space(3) }}>
        <LanguageSwitch />
      </View>
      <Title>{t("auth.registerTitle")}</Title>
      <Subtitle>{t("auth.registerSub")}</Subtitle>
      <Card>
        {error ? <Banner kind="error">{error}</Banner> : null}

        <View style={{ marginBottom: space(4) }}>
          <Text style={{ fontSize: font.small, fontFamily: family.bodySemi, color: colors.ink, marginBottom: space(1.5) }}>
            {t("auth.role")}
          </Text>
          <ChoiceGroup options={roleOptions} value={role} onChange={(v) => setRole(v as Role)} />
        </View>

        {/* A dropdown, not a chip grid. The markets as chips ate half the
            screen and pushed the form below the fold, and that was with seven
            of them; lib/countries.ts holds the four that can be paid. */}
        <Select label={t("auth.country")} value={country} options={countryOptions} onChange={setCountry} />

        <Field
          label={t("auth.email")}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          hint={t("auth.emailHint")}
        />
        <Field
          label={t("auth.password")}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          hint={t("auth.passwordHint")}
        />
        <PrimaryButton
          title={busy ? t("common.working") : t("auth.submitRegister")}
          onPress={onSubmit}
          loading={busy}
          disabled={!canSubmit}
        />

        {/* UNDER THE FORM RATHER THAN OVER IT, which is the opposite of where a
            sign in button usually goes and is deliberate. The role and the
            country this button sends are collected in the fields above it, so
            a button at the top of the card would sign people up as whatever
            the defaults happen to say. All three of these draw nothing at all
            when no Google web client id is configured.

            DISABLED UNTIL A COUNTRY IS CHOSEN, for the same reason the submit
            button is: this path posts country_code on the first call. Web hides
            its button instead. Disabling is steadier on a phone, where a
            control that appears and disappears under a thumb is worse than one
            that is visibly not ready yet. */}
        <GoogleDivider />
        <GoogleSignInButton onCredential={(credential) => void onGoogle(credential)} disabled={busy || !country} />
        {googleConfigured() ? <Hint>{t("auth.googleUsesAbove")}</Hint> : null}
      </Card>
      <View style={{ marginTop: space(4), alignItems: "center" }}>
        <Text style={{ fontFamily: family.body, color: colors.muted, fontSize: font.small }}>
          {t("auth.haveAccount")}{" "}
          <Text style={{ color: colors.teal600, fontFamily: family.bodySemi }} onPress={() => navigation.navigate("Login")}>
            {t("auth.loginLink")}
          </Text>
        </Text>
      </View>
    </Screen>
  );
}
