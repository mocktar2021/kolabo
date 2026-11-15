import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Layout } from "../components/Layout";
import {
  COVER_H,
  COVER_W,
  GUIDE_LANDINGS,
  guideCoverSrc,
  guideKey,
  type GuideLanguage
} from "./GuideLanding";

/* THE INDEX OF THE THREE EBOOKS, at /guides.

   WHY IT EXISTS. The three landing pages shipped with nothing pointing at
   them. There was no index, the footer did not mention them, neither
   positioning page did, and /guides itself matched the catch-all and rendered
   NotFound. Every one of them was reachable only by typing its slug, which
   made the ads and the social posts the single way in: a visitor already on
   the site, or an app-store reviewer reading the footer, could not get to a
   free ebook at all. This page is the one place that lists them.

   ONE JOB, AND THE PAGE IS SHORT BECAUSE OF IT. A title, a line saying what
   these are, three entries, and the two calls to action the sibling pages
   already carry. Each entry is a title, one sentence of description and a
   link, because the landing page one click away carries the form, the
   language note, the consent line and two more sentences. Anything this page
   said about a guide would be read twice in two clicks, and the second
   reading is the one with the form under it.

   THE TABLE IS GuideLanding'S, NOT A SECOND ONE. GUIDE_LANDINGS is imported
   rather than retyped here, so a fourth guide appears on this page by being
   added to that table and nowhere else. A list of slugs typed into this file
   would be a list that can disagree with the routes it links to, and the
   failure would be a link to a page that renders NotFound: invisible to us
   and the whole of the experience to a reader.

   THE ORDER IS THE TABLE'S ORDER, which is the order the guides were
   written and not a judgement about which matters most. Two of the three are
   for brands and one is for creators, and the positioning pages carry the
   pair that fits them (see pages/MarketingPage.tsx), so this page does not
   have to sort for an audience it cannot identify.

   TITLES COME FROM THE LANDING PAGES' OWN COPY, through guideKey, so a guide
   is named identically here, on its landing page and in the mail subject the
   server composes from app/modules/guides/assets.py. The one line under each
   title is this page's own, in lib/guidesIndexStrings.ts.

   THREE COVERS, BECAUSE A LIST OF THREE TITLES IS NOT A LIBRARY. The page
   shipped as three text cards, which told a visitor accurately and without
   any appeal that three documents exist. The covers are the same WebP files
   the landing pages show, at the same tilt and under the same glow, so this
   page reads as the shelf and each landing page as one book taken off it. The
   cover is the only image on either page: see theme.css, which paints the
   rest, and the note in pages/GuideLanding.tsx about why a web asset may be
   named here when a PDF may not.

   THE COVER FOLLOWS THE READER'S LANGUAGE, because the cover is the title
   page and a French reader shown the English one has been told, in a picture,
   that the French edition might not exist. The narrowing is the landing
   page's narrowing, imported rather than rewritten: lib/language.ts stores
   two values and this is the second place that must not widen them.

   THE WHOLE CARD IS THE LINK rather than the title inside it. These three
   entries are the only thing on the page and they are read on a phone, where
   a title at 17 px is a 24 px tap target and a card is a comfortable one.
   Nothing inside a card is interactive, so there is no nested control for the
   wrapping anchor to swallow.

   UNWRAPPED, like the landing pages it leads to and for the same reason: the
   entire audience for a free ebook is people who do not have an account. */

export default function GuidesIndex() {
  const { t, i18n } = useTranslation();
  /* The landing page explains this narrowing at length. Same two values,
     same reason, and the type is imported so widening it is a build failure
     in both places at once rather than a silently English cover here. */
  const language: GuideLanguage = i18n.language.startsWith("en") ? "en" : "fr";

  return (
    <Layout>
      <div className="container page">
        <h1>{t("guidesIndex.title")}</h1>
        <p className="muted" style={{ marginTop: -4, lineHeight: 1.65, maxWidth: "44em" }}>
          {t("guidesIndex.sub")}
        </p>

        <div className="gi-grid">
          {GUIDE_LANDINGS.map((guide) => (
            <Link key={guide.slug} className="card gi-card" to={`/guides/${guide.slug}`}>
              {/* ALT IS EMPTY, as on the landing page: the cover is a title
                  page and the title is the next thing in this very link, so
                  an image announcing it again would be read twice. The width
                  and height are the intrinsic ones, which hold the row's
                  height before the file arrives.

                  LAZY, UNLIKE THE LANDING PAGE'S. On a phone this is one
                  column and only the first card is above the fold, so two of
                  these three files are bytes a reader on mobile data may
                  never need. The hero cover on a landing page is the opposite
                  case and is loaded eagerly. */}
              <div className="gi-art">
                <div className="gi-book">
                  <img
                    src={guideCoverSrc(guide, language)}
                    width={COVER_W}
                    height={COVER_H}
                    loading="lazy"
                    decoding="async"
                    alt=""
                  />
                </div>
              </div>
              <span className="gi-title">{t(guideKey(guide, "title"))}</span>
              <p className="gi-desc">{t(`guidesIndex.${guide.ns}`)}</p>
              {/* The affordance, because the whole card is a link and nothing
                  else in it looks like one on a phone, where there is no
                  hover to lift it. Its wording is argued in
                  lib/guidesIndexStrings.ts. */}
              <span className="gi-go">{t("guidesIndex.cta")}</span>
            </Link>
          ))}
        </div>

        {/* The same two calls to action the landing pages and the positioning
            pages carry, with their own existing labels, so a reader who is
            not going to spend an address on an ebook today has somewhere to
            go that is not the back button. No new copy to translate. */}
        <div className="gl-cta">
          <Link className="btn btn-primary" to="/register">{t("nav.signup")}</Link>
          <Link className="btn btn-ghost" to="/discover">{t("marketingNav.findCreators")}</Link>
        </div>
      </div>
    </Layout>
  );
}
