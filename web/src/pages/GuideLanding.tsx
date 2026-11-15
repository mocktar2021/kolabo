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

   THE COVER IMAGE IS NOT AN EXCEPTION TO THE PARAGRAPH ABOVE, and it is
   worth a sentence because it looks like one. The covers in
   web/public/guides/covers/ are web assets: they are rendered from page 1 of
   each PDF, they are shipped by the web build, they are referenced from the
   table below, and no mail ever names one. The PDFs are the other kind of
   thing, owned by app/modules/guides/assets.py and named only in the mail it
   composes, and that is still true: nothing on this page builds a .pdf URL
   and nothing here can link to or drift from a file the backend chose.

   The one honest wrinkle is that a cover's filename carries the same ten hex
   characters as its PDF, because they were rendered as a pair and a name that
   does not match is a name nobody can audit. So a determined reader of the
   page source can work out the PDF URL without leaving an address. That costs
   nothing we were charging for: assets.py says at length that the suffix
   makes the URL unguessable rather than secret, that these are free ebooks
   whose purpose is to be passed around, and that forwarding is a feature. If
   that ever stops being true, the gate has to move to the bytes and these six
   filenames become the smallest part of the problem.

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
  /* The cover file for each language, under COVER_DIR. Per language and not
     per guide because the cover IS the title page: a French reader shown the
     English cover has been told the French edition might not exist, which is
     the same mistake the language narrowing further down exists to prevent,
     made in a picture instead of a payload.

     Required for both, by the type, so adding a guide without its two covers
     is a build failure rather than a hero with a hole in it. */
  cover: Record<GuideLanguage, string>;
};

/* Where the covers sit under the web root. One constant, so the directory is
   written once and a move is one edit. */
const COVER_DIR = "/guides/covers";

export const GUIDE_LANDINGS = [
  {
    slug: "tiktok-brands",
    ns: "tiktokBrands",
    cover: {
      fr: "tiktok-brands-fr-8faebc4902.webp",
      en: "tiktok-brands-en-99d05f7296.webp"
    }
  },
  {
    slug: "campaign-playbook",
    ns: "campaignPlaybook",
    cover: {
      fr: "campaign-playbook-fr-e3bb40f04f.webp",
      en: "campaign-playbook-en-78b0daec09.webp"
    }
  },
  {
    slug: "creator-profile",
    ns: "creatorProfile",
    cover: {
      fr: "creator-profile-fr-74e6b4f949.webp",
      en: "creator-profile-en-c68ac9adfe.webp"
    }
  }
] as const satisfies readonly GuideLandingPage[];

/* The covers are all rendered from page 1 of their PDF at one size, so the
   intrinsic dimensions are a property of the batch rather than of a file.
   They are passed to every <img> as width and height: a cover that arrives
   after the text would otherwise shove the whole hero down the screen as it
   decodes, and these readers are on mobile data where that gap is long enough
   to mis-tap. The CSS sizes the element; these only fix the ratio. */
export const COVER_W = 560;
export const COVER_H = 888;

/* THE FIVE BULLET INDICES, IN ORDER, and a constant rather than a literal
   array inside the render so the count is stated once. i18next resolves an
   index into an array with the ordinary key separator, so
   guideLanding.<ns>.bullets.2 is the third string. Asking for all five means
   a guide that ships with four renders one empty line, loudly, instead of
   quietly looking shorter than its neighbours on /guides.
   lib/guideLandingStrings.ts states the same rule from its end and explains
   why the number is five. */
const BULLET_KEYS = [0, 1, 2, 3, 4] as const;

/* The src for one guide's cover in one language. A function rather than a
   field so that the directory above cannot be spelled differently by the two
   pages that render a cover (this one and pages/GuidesIndex.tsx). */
export function guideCoverSrc(page: GuideLandingPage, language: GuideLanguage): string {
  return `${COVER_DIR}/${page.cover[language]}`;
}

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
            because the cover is decorative: see the empty alt below. */}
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
              and the glow behind it are all in theme.css, so the only thing
              that crosses the network is one WebP of 17 to 27 KB.

              ALT IS EMPTY ON PURPOSE. The cover is the guide's title page, so
              everything legible on it is the h1 two elements away. A screen
              reader announcing the title again, through an image, would read
              as a duplicate and tell nobody anything. The decorative wrapper
              carries the presentation; the image carries the artwork. */}
          <div className="gl-art gl-reveal gl-r2">
            <div className="gl-book">
              <img
                src={guideCoverSrc(page, language)}
                width={COVER_W}
                height={COVER_H}
                alt=""
              />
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
