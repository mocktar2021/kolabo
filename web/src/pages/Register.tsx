import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PasswordInput } from "../components/PasswordInput";
import { Layout } from "../components/Layout";
import { TurnstileWidget } from "../components/TurnstileWidget";
import { GoogleDivider, GoogleSignInButton } from "../components/GoogleSignInButton";
import { api, type RegisterResponse } from "../lib/api";
import { errorText } from "../lib/errorMessages";
import { COUNTRIES } from "../lib/countries";
import { ROLES, useAuth, type Role } from "../lib/auth";
import { googleConfigured, signInWithGoogle } from "../lib/googleSignIn";

export default function Register() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { login } = useAuth();
  const [params] = useSearchParams();
  const initialRole = (params.get("role") as Role) || "influencer";
  /* Referral attribution is best-effort: the code rides along silently and
     the backend ignores anything it does not recognise, so a stale or
     mistyped link never blocks a registration. */
  const referralCode = params.get("ref");

  const [role, setRole] = useState<Role>(ROLES.includes(initialRole) ? initialRole : "influencer");
  /* EMPTY, AND THIS USED TO BE "BJ". That default was the whole of a bug that
     nobody could see from either side.

     users.country_code is THE MARKET: it is the only country discovery filters
     on (see backend/app/modules/auth/market.py). A creator who never touched
     this field was filed in Benin without choosing it. They then set their
     city on their profile and were shown "Abidjan, CI" back, because
     InfluencerProfile.location is free text they can edit. A brand filtering
     by Cote d'Ivoire did not find them, and until this branch there was no
     code path in the product that could move the market country, so it was
     permanent.

     The role above keeps its default on purpose: the segment control SHOWS
     which one is selected, so a person who leaves it alone has seen the
     answer. A collapsed droplist shows one option and hides the fact that it
     is a choice at all.

     NO GEOLOCATION GUESS EITHER. An IP lookup would be the same mistake with
     better manners: it would still be the product answering, and it would be
     wrong for every creator on a VPN or a roaming SIM, which in these markets
     is not an edge case. */
  const [country, setCountry] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /* The Turnstile token, and the counter that redraws the widget.

     The token is single use and expires after five minutes, so every attempt
     spends it: `challenge` is cleared and `challengeRound` bumped in the
     finally below, which makes the widget draw a fresh one for the next try.
     Submission is never gated on having one. See components/TurnstileWidget. */
  const [challenge, setChallenge] = useState<string | null>(null);
  const [challengeRound, setChallengeRound] = useState(0);

  const roleLabel: Record<Role, { t: string; d: string }> = {
    influencer: { t: t("auth.roleInfluencer"), d: t("auth.roleInfluencerD") },
    business: { t: t("auth.roleBusiness"), d: t("auth.roleBusinessD") },
    agency: { t: t("auth.roleAgency"), d: t("auth.roleAgencyD") }
  };

  /* THE SAME REGISTRATION, WITHOUT THE PASSWORD AND WITHOUT THE CODE.
     POST /auth/google creates the account and returns a token in one call, so
     there is no /verify step to send anybody to: Google has just proved the
     mailbox that an OTP would have proved, and the backend marks the row
     verified from birth rather than sending a code nothing would read.

     THE TWO ANSWERS RIDE ALONG ON THE FIRST CALL, which is why this screen
     never shows the second step the login screen has to. Role and country are
     already on this form, so sending them saves a round trip and a question
     the person has just answered. auth_google_profile_required is therefore
     not reachable from here, and is not handled: if it ever were, it would
     mean these two fields had stopped being sent, and a silent recovery would
     hide that.

     Attribution rides along too. A creator who brought somebody in should not
     lose the credit because that person tapped the Google button instead of
     filling in the form. */
  async function onGoogle(credential: string) {
    setError(null);
    setBusy(true);
    try {
      const res = await signInWithGoogle(
        credential,
        { role, country_code: country },
        referralCode
      );
      login(res.access_token, res.role);
      navigate("/dashboard");
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api<RegisterResponse>("/auth/register", {
        method: "POST",
        body: {
          email,
          password,
          country_code: country,
          role,
          ...(referralCode ? { referral_code: referralCode } : {})
        },
        challenge
      });
      localStorage.setItem("kolabo_role", role);
      navigate(`/verify?email=${encodeURIComponent(email)}`);
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy(false);
      // Spent either way: a token is good for one verification.
      setChallenge(null);
      setChallengeRound((n) => n + 1);
    }
  }

  return (
    <Layout>
      <div className="auth-wrap">
        <div className="container-narrow auth-card">
          <div className="auth-head">
            <h1>{t("auth.registerTitle")}</h1>
            <p className="muted">{t("auth.registerSub")}</p>
            {referralCode && <p className="hint">{t("auth.referredHint")}</p>}
          </div>
          <div className="card">
            {error && <div className="alert alert-error">{error}</div>}
            <form onSubmit={onSubmit}>
              <div className="field">
                <span className="label">{t("auth.role")}</span>
                <div className="segment">
                  {ROLES.map((r) => (
                    <div
                      key={r}
                      className={`segment-option ${role === r ? "selected" : ""}`}
                      onClick={() => setRole(r)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setRole(r); }}
                    >
                      <div className="t">{roleLabel[r].t}</div>
                      <div className="d">{roleLabel[r].d}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="field">
                <label className="label" htmlFor="country">{t("auth.country")}</label>
                <select id="country" className="select" value={country} required
                  onChange={(e) => setCountry(e.target.value)}>
                  {/* THE FIELD'S OWN LABEL AS THE EMPTY OPTION, which is what
                      ProfileSetup and Onboarding already do for their location
                      pickers, so this needs no new string in either language.
                      With `required` beside it the browser refuses the submit
                      in the reader's own language, which no copy of ours would
                      match. */}
                  <option value="">{t("auth.country")}</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="email">{t("auth.email")}</label>
                <input id="email" className="input" type="email" autoComplete="email" inputMode="email"
                  value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className="field">
                <label className="label" htmlFor="password">{t("auth.password")}</label>
                <PasswordInput id="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required />
                <div className="hint">8+ characters.</div>
              </div>
              <TurnstileWidget onToken={setChallenge} resetSignal={challengeRound} />
              <button className="btn btn-primary btn-block btn-lg" disabled={busy} type="submit">
                {busy ? t("auth.working") : t("auth.submitRegister")}
              </button>
            </form>
            {/* UNDER THE FORM RATHER THAN OVER IT, which is the opposite of
                where a sign in button usually goes and is deliberate. The role
                and the country this button sends are collected in the fields
                above it, so a button at the top of the card would sign people
                up as whatever the defaults happen to say. Both draw nothing at
                all when VITE_GOOGLE_CLIENT_ID is unset.

                AND THE BUTTON WAITS FOR THE COUNTRY, now that there is no
                default to fall back on. `required` on the select guards the
                form submit; nothing guards this path, because it does not go
                through the form at all. A button that posted country_code: ""
                would be refused by the backend as an unavailable country,
                which is a true sentence about the wrong thing: the person did
                not choose a closed market, they have not chosen yet. The hint
                below says the button uses the answers above, which is also why
                it is still drawn while the button is not. */}
            <GoogleDivider />
            {country && <GoogleSignInButton onCredential={onGoogle} text="signup_with" />}
            {googleConfigured() && (
              <div className="hint" style={{ textAlign: "center" }}>{t("auth.googleUsesAbove")}</div>
            )}
          </div>
          <p className="text-center muted" style={{ marginTop: 18 }}>
            {t("auth.haveAccount")} <Link to="/login">{t("auth.loginLink")}</Link>
          </p>
        </div>
      </div>
    </Layout>
  );
}
