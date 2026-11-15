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

   AND IT NOW NAMES NO FILE AT ALL, which until this change was not quite
   true. The hero showed the real cover as one of six WebP files under
   web/public/guides/covers/, rendered from page 1 of each PDF, one per guide
   per language. Those are gone and GuideCover below draws the same cover out
   of a gradient, two circles and four pieces of text. The page is better for
   it on four counts, and the fourth is the one that matters here:

   It ships no image at all, where the hero used to cost a 17 to 27 KB file
   on the mobile data this audience reads it on. It is sharp at every size,
   where a 560px-wide bitmap was resampled down to 214 on a phone and drawn
   past its own resolution on any screen rendering the hero at 2x. It
   cannot go stale, because the title printed on it IS the title in the h1,
   resolved from the same key rather than re-rendered by hand and
   remembered about. And the covers were the one place a filename carrying
   a PDF's ten hex characters was written into this app, which meant a
   reader of the page source could work the PDF URL out without leaving an
   address. That was defensible (assets.py argues at length that the suffix
   makes a URL unguessable rather than secret, that these are free ebooks
   meant to be passed around, and that forwarding is a feature) but it is
   simply no longer a thing anybody has to defend.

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

/* The two languages the backend publishes a guide in, as a type. The same two
   LANGUAGES names in app/modules/guides/assets.py, and the narrowing further
   down this file is what guarantees nothing else ever reaches them. */
export type GuideLanguage = "fr" | "en";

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

/* THE FIVE BULLET INDICES, IN ORDER, and a constant rather than a literal
   array inside the render so the count is stated once. i18next resolves an
   index into an array with the ordinary key separator, so
   guideLanding.<ns>.bullets.2 is the third string. Asking for all five means
   a guide that ships with four renders one empty line, loudly, instead of
   quietly looking shorter than its neighbours on /guides.
   lib/guideLandingStrings.ts states the same rule from its end and explains
   why the number is five. */
const BULLET_KEYS = [0, 1, 2, 3, 4] as const;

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

/* THE COVER, DRAWN RATHER THAN DOWNLOADED. What goes inside .gl-book on this
   page and inside .gi-book on pages/GuidesIndex.tsx. The wrapper owns the
   tilt, the spine, the shadow and the glow behind it; this owns what is
   printed on the paper, and theme.css draws all of it.

   IT IS THE PRINTED COVER, REBUILT. The proportions, the gradient, the two
   outlined circles, the amber rule and every type size are the ones the PDF
   builder used, converted from the mm and pt of a 120 by 190 mm page into
   percentages of whatever box this lands in. theme.css carries the
   conversion and explains it. So the cover a reader is shown here is the
   cover of the file that arrives in their mail, which is the whole job: an
   invented cover would be a promise about a document nobody has read yet.

   THE WORDS ARE THE PAGE'S OWN WORDS, resolved from the same keys rather
   than copied. The title is what the h1 renders, the sentence under the rule
   is what the lead paragraph renders, and the pill is the kicker, which
   already says "Guide gratuit" in one language and "Free guide" in the
   other. A re-titled guide re-titles its cover, in both languages, with no
   second place to remember.

   IT TAKES NO LANGUAGE, and that is the point rather than an omission. The
   old covers were files chosen per language, which is why both pages had to
   narrow i18n.language before they could show one: a French reader handed
   the English title page has been told, in a picture, that the French
   edition might not exist. i18next resolves these keys in whatever language
   the page is being read in, so the cover now IS the edition on screen and
   cannot be the other one. GuideLanding still narrows, further down, because
   the request body is a different question: what the server must be asked
   for, which is not a free choice among whatever tags a browser might carry.

   ARIA-HIDDEN, WHERE THE IMAGE CARRIED AN EMPTY ALT, for exactly the reason
   that empty alt existed: every word here is already on the page, the title
   loudest of all, two elements away in an h1, and a screen reader reading
   the title page out would be reading the title twice. An empty alt hid one
   element; this is several elements of real text, so the subtree has to be
   hidden as a whole. Nothing in it is the only copy of anything. */
export function GuideCover({ page }: { page: GuideLandingPage }) {
  const { t } = useTranslation();
  return (
    <div className="gc" aria-hidden="true">
      {/* The two outlined circles, which hang off the top right and the
          bottom left corners and are cut off by the cover's own overflow.
          Empty elements rather than the cover's ::before and ::after, which
          are free: a pseudo-element of the element that IS the query
          container is a corner of the container query spec, and two circles
          are not worth standing on it. theme.css positions both. */}
      <span className="gc-ring gc-ring-top" />
      <span className="gc-ring gc-ring-bottom" />
      <div className="gc-page">
        <div className="gc-head">
          {/* The wordmark, with the amber full stop the brand mark carries
              (components/Logo.tsx paints the same amber node). Not the Logo
              component: that is a 48px chevron with a wordmark beside it at
              an absolute size, and this is a printed cover whose every
              dimension is a fraction of the paper. */}
          <span className="gc-wordmark">
            Kolabo<span className="gc-stop">.</span>
          </span>
          <span className="gc-pill">{t("guideLanding.kicker")}</span>
        </div>
        <div className="gc-body">
          <p className="gc-title">{t(guideKey(page, "title"))}</p>
          <span className="gc-rule" />
          <p className="gc-sub">{t(guideKey(page, "body1"))}</p>
        </div>
        <div className="gc-foot">
          <span>{t("guideLanding.coverFrom")}</span>
          {/* The site, as a reader would type it. A literal because it is the
              address of this site rather than a sentence to translate, which
              is how components/Layout.tsx writes the brand in its footer. */}
          <span>kolaboafrica.com</span>
        </div>
      </div>
    </div>
  );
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
  const language: GuideLanguage = i18n.language.startsWith("en") ? "en" : "fr";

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
      <div className="container page">
        {/* THE HERO: WHAT IT IS ON THE LEFT, WHAT IT LOOKS LIKE ON THE RIGHT.
            Two columns above 860px, one below, and below 860 the cover is
            lifted above the copy by CSS `order` so a reader scrolling a phone
            meets the thing before the ask. The document order is copy first
            because the cover is decorative: see the aria-hidden on it. */}
        <div className="gl-hero">
          <div className="gl-copy">
            <span className="gl-kicker gl-reveal gl-r1">{t("guideLanding.kicker")}</span>
            <h1 className="gl-reveal gl-r2">{t(key("title"))}</h1>
            <p className="gl-lead gl-reveal gl-r3">{t(key("body1"))}</p>

            {/* The five things the ebook itself promises, taken from its own
                contents list. This is the part that was missing: the old page
                described the guide twice and never once said what a reader
                would be able to do afterwards. */}
            <ul className="gl-bullets gl-reveal gl-r4">
              {BULLET_KEYS.map((index) => (
                <li key={index}>
                  <span className="gl-tick" aria-hidden="true">✓</span>
                  <span>{t(key(`bullets.${index}`))}</span>
                </li>
              ))}
            </ul>

            {/* Who it was written for, which is the sentence that lets the
                wrong reader leave without spending an address. */}
            <p className="gl-audience gl-reveal gl-r4">{t(key("body2"))}</p>

            <div className="card gl-form gl-reveal gl-r5">
              {sent ? (
                /* NOT "we have emailed you". The API answers the same thing
                   for an address it mailed and an address on the suppression
                   list, on purpose, so this page does not know which happened
                   and must not claim to. See lib/guideLandingStrings.ts.

                   The card is the only thing that swaps: the kicker, the
                   title, the bullets and the cover are all outside it, so the
                   confirmation arrives on a page that still shows what was
                   asked for rather than on an empty box. */
                <div className="alert alert-success" style={{ marginBottom: 0 }}>
                  <strong>{t("guideLanding.sentTitle")}</strong>{" "}
                  {t("guideLanding.sent")}
                </div>
              ) : (
                <>
                  {error && <div className="alert alert-error">{error}</div>}
                  {/* Which edition is about to be sent, and where the switch
                      is. The form sends the language this page is being read
                      in. */}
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
                  {/* THE THREE FACTS, UNDER THE BUTTON AND NOT IN A CORNER:
                      it is free and it is a PDF that reads on a phone, then
                      what the address is for, what may arrive later, and that
                      stopping it is one click. Both sentences already existed
                      and neither is rewritten here; `free` has moved down
                      from under the title, where it was the second thing on
                      the page and answered a question nobody had asked yet.
                      Under the field is where somebody about to type an
                      address wants it. */}
                  <div className="gl-trust">
                    <p>{t("guideLanding.free")}</p>
                    <p>
                      {t("guideLanding.consent")}{" "}
                      <Link to="/legal/privacy">{t("guideLanding.privacy")}</Link>
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* THE COVER, PRESENTED AS A BOOK. The tilt, the spine, the shadow
              and the glow behind it are all in theme.css, and so is the cover
              itself now, so nothing at all crosses the network for this. It
              holds its own box before a single byte of CSS-painted artwork
              exists: the aspect ratio is on the element, where the intrinsic
              width and height of an <img> used to be, so the hero cannot
              shove itself down the screen late and mis-aim a tap. */}
          <div className="gl-art gl-reveal gl-r2">
            <div className="gl-book">
              <GuideCover page={page} />
            </div>
          </div>
        </div>

        {/* The same two calls to action the positioning pages carry, with
            their own existing labels, so a reader who came for an ebook and
            is now curious has somewhere to go that is not the back button.
            No new copy to translate. */}
        <div className="gl-cta">
          <Link className="btn btn-primary" to="/register">{t("nav.signup")}</Link>
          <Link className="btn btn-ghost" to="/discover">{t("marketingNav.findCreators")}</Link>
        </div>
      </div>
    </Layout>
  );
}
