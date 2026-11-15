import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Layout } from "../components/Layout";
import { TurnstileWidget } from "../components/TurnstileWidget";
import { api } from "../lib/api";
import { errorText } from "../lib/errorMessages";
import NotFound from "./NotFound";

/* ONE PAGE FOR ALL THREE EBOOKS, at /guides/:slug.

   WHY NOT THREE PAGES. Nothing differs between them but a title and two
   sentences. The form, the challenge, the language note, the consent line and
   every failure path are identical, and three copies of a form that posts an
   address and sends mail is three places for the Turnstile reset or the
   consent wording to be fixed in two of them. Same arrangement the three
   positioning pages reached in MarketingPage.tsx: a declared table here, the
   sentences in lib/guideLandingStrings.ts.

   THE SLUG IS A PUBLIC, PERMANENT IDENTIFIER and it is the same string the
   API stores on every request row (app/modules/guides/assets.py says so at
   length). Renaming one orphans the rows that named it, so the table below is
   append-only in practice.

   THE WEB APP DOES NOT KNOW THE FILENAMES, deliberately. Only the mail
   composed on the server names a PDF, so this page cannot link to one, cannot
   leak one, and cannot drift from one. That keeps the parity surface between
   the two packages at exactly one assertion, in
   backend/tests/test_guides.py, which opens web/public/guides/ and fails if a
   catalogued file is not there.

   THE PDF AND THIS PAGE SHARE A PATH PREFIX AND THAT IS FINE. The mail links
   to /guides/<unguessable>.pdf, which is a real file in web/public/, and this
   route is /guides/<slug>, which is not. nginx resolves the first with
   `try_files $uri $uri/ /index.html` before the fallback is reached, so the
   file wins where a file exists and react-router gets everything else. A slug
   that ever collided with a filename would be served the PDF; the slugs below
   carry no extension and the filenames all do.

   AN UNKNOWN SLUG RENDERS NotFound RATHER THAN AN EMPTY FORM. A form that
   posts a slug the API has never heard of can only ever answer
   guide_not_found, so sending somebody to fill it in first would be a wasted
   address and a refusal they did not cause. The catch-all page already
   explains itself and offers a way out.

   ONE FIELD, AND THAT IS A DECISION RATHER THAN A FIRST VERSION. The ticket
   asks for an address and nothing a human has to type beside it. A name field
   is the thing that always gets added and never gets used, and every extra
   box on a lead form is somebody deciding not to bother. slug, language and
   source are sent by the page, not asked of the reader. */

export type GuideLandingPage = {
  slug: string;
  /* The i18n sub-group inside guideLanding, so a key stays greppable from
     either end: "tiktokBrands" plus "title" is guideLanding.tiktokBrands.title
     in lib/guideLandingStrings.ts. Camel case rather than the slug itself
     because a hyphen cannot be a bare key in that object literal. */
  ns: string;
};

export const GUIDE_LANDINGS = [
  { slug: "tiktok-brands", ns: "tiktokBrands" },
  { slug: "campaign-playbook", ns: "campaignPlaybook" },
  { slug: "creator-profile", ns: "creatorProfile" }
] as const satisfies readonly GuideLandingPage[];

/* THE THREE SLUGS AS A TYPE, which is what makes a link to a guide checkable
   rather than hopeful. `satisfies` above keeps the table validated against
   GuideLandingPage while `as const` keeps each slug its own literal, so this
   union is the table and cannot drift from it. pages/MarketingPage.tsx
   declares its guide blocks with it: a mistyped slug in one of those outlines
   is a build failure instead of a link that renders NotFound, which is the
   kind of mistake nobody on this side ever sees. */
export type GuideSlug = (typeof GUIDE_LANDINGS)[number]["slug"];

/* The table entry for a slug, or undefined for a slug this app does not
   publish. The component below uses it to choose between a form and NotFound;
   pages/MarketingPage.tsx uses it to label a link with the guide's own title.
   Exported rather than inlined so that "which guides exist" is answered in
   one place, here. */
export function findGuideLanding(slug: string): GuideLandingPage | undefined {
  return GUIDE_LANDINGS.find((candidate) => candidate.slug === slug);
}

/* The i18n key holding one of a guide's own sentences. The guideLanding.*
   prefix is written once, here, and the three pages that name a guide
   (this one, pages/GuidesIndex.tsx and the guide blocks on the positioning
   pages) all go through it, so a guide is titled identically everywhere it
   appears and identically to the mail subject the server composes from
   app/modules/guides/assets.py. */
export function guideKey(page: GuideLandingPage, name: string): string {
  return `guideLanding.${page.ns}.${name}`;
}

/* What the request row records as the page that produced the address. Free
   text the backend stores and never renders, bounded to 64 characters there.
   The slug is already its own column, so what this adds is the SURFACE: the
   day the same guide is offered from a footer, an in-app card or a partner
   site, "which page produced this address" is the first question anybody asks
   of a marketing list and it cannot be reconstructed afterwards. */
function sourceFor(slug: string): string {
  return `web:/guides/${slug}`;
}

export default function GuideLanding() {
  const { slug = "" } = useParams();
  const { t, i18n } = useTranslation();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  /* The Turnstile token, and the counter that redraws the widget. The token
     is single use and expires after five minutes, so every attempt spends it:
     `challenge` is cleared and `challengeRound` bumped in the finally below,
     which makes the widget draw a fresh one for the next try. Submission is
     never gated on having one. See components/TurnstileWidget. */
  const [challenge, setChallenge] = useState<string | null>(null);
  const [challengeRound, setChallengeRound] = useState(0);

  const page = findGuideLanding(slug);
  if (!page) return <NotFound />;

  /* NARROWED TO THE TWO THE BACKEND PUBLISHES, and not passed through raw.
     app/modules/guides/assets.py refuses any other value with
     guide_language_unknown rather than quietly serving French to somebody who
     asked for English, which is the right behaviour and would be triggered by
     US rather than by the reader if a regional tag ("en-GB") ever reached it.
     Nothing in this app sets one today: lib/language.ts stores "fr" or "en"
     and the header switch writes the same two. This is the guard that keeps
     that true from here on. */
  const language = i18n.language.startsWith("en") ? "en" : "fr";

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || !page) return;
    setBusy(true);
    setError(null);
    try {
      await api("/guides/request", {
        method: "POST",
        body: {
          email: email.trim(),
          slug: page.slug,
          language,
          source: sourceFor(page.slug)
        },
        challenge
      });
      setSent(true);
    } catch (err) {
      /* Five refusals are possible and every one of them has a sentence in
         both languages (lib/errorMessages.ts): the ceiling, the browser
         check, a bad address, and the two that mean this page is pointing at
         something the API does not publish. The screen does not branch on
         which: it shows the one the server named. */
      setError(errorText(err, t));
    } finally {
      setBusy(false);
      // Spent either way: a token is good for one verification.
      setChallenge(null);
      setChallengeRound((n) => n + 1);
    }
  }

  const key = (name: string) => guideKey(page, name);

  return (
    <Layout>
      <div className="container page" style={{ maxWidth: 640 }}>
        <h1>{t(key("title"))}</h1>
        <p className="muted" style={{ marginTop: -4 }}>{t("guideLanding.free")}</p>
        <p style={{ lineHeight: 1.65 }}>{t(key("body1"))}</p>
        <p style={{ lineHeight: 1.65 }}>{t(key("body2"))}</p>

        <div className="card">
          {sent ? (
            /* NOT "we have emailed you". The API answers the same thing for
               an address it mailed and an address on the suppression list, on
               purpose, so this page does not know which happened and must not
               claim to. See lib/guideLandingStrings.ts. */
            <div className="alert alert-success" style={{ marginBottom: 0 }}>
              <strong>{t("guideLanding.sentTitle")}</strong>{" "}
              {t("guideLanding.sent")}
            </div>
          ) : (
            <>
              {error && <div className="alert alert-error">{error}</div>}
              {/* Which edition is about to be sent, and where the switch is.
                  The form sends the language this page is being read in. */}
              <p className="muted" style={{ fontSize: 13.5, marginTop: 0 }}>
                {t("guideLanding.languageNote")}
              </p>
              <form onSubmit={onSubmit}>
                <div className="field">
                  <label className="label" htmlFor="guide-email">
                    {t("guideLanding.emailLabel")}
                  </label>
                  <input
                    id="guide-email"
                    className="input"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <TurnstileWidget onToken={setChallenge} resetSignal={challengeRound} />
                <button
                  className="btn btn-primary btn-block btn-lg"
                  type="submit"
                  disabled={busy || !email.trim()}
                >
                  {busy ? t("guideLanding.working") : t("guideLanding.submit")}
                </button>
              </form>
              {/* The only place this page says what the address is for, which
                  is why it is under the button rather than in a corner: what
                  arrives now, what may arrive later, and how to stop it. */}
              <p className="muted" style={{ fontSize: 13, marginBottom: 0 }}>
                {t("guideLanding.consent")}{" "}
                <Link to="/legal/privacy">{t("guideLanding.privacy")}</Link>
              </p>
            </>
          )}
        </div>

        {/* The same two calls to action the positioning pages carry, with
            their own existing labels, so a reader who came for an ebook and
            is now curious has somewhere to go that is not the back button.
            No new copy to translate. */}
        <div style={{ display: "flex", gap: 12, marginTop: 24, flexWrap: "wrap" }}>
          <Link className="btn btn-primary" to="/register">{t("nav.signup")}</Link>
          <Link className="btn btn-ghost" to="/discover">{t("marketingNav.findCreators")}</Link>
        </div>
      </div>
    </Layout>
  );
}
