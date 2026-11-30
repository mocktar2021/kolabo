import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Layout } from "../components/Layout";
import { GUIDE_LANDINGS, GuideCover, guideKey } from "./GuideLanding";
import { INFLUENCEURS_AU_BENIN } from "../content/influenceursAuBenin";

/* The articles, one entry each. A list rather than a table import because
   there is one today; the slug is read off the article itself so the link
   cannot disagree with the route. */
const ARTICLES = [{ article: INFLUENCEURS_AU_BENIN, ns: "influenceursAuBenin" }];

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
   any appeal that three documents exist. It is the landing pages' own cover,
   the same GuideCover component at the same tilt and under the same glow, so
   this page reads as the shelf and each landing page as one book taken off
   it. There is still no image on either page: the covers are drawn, which
   pages/GuideLanding.tsx argues at the top and theme.css carries out.

   THE COVER FOLLOWS THE READER'S LANGUAGE and this page does nothing to make
   that happen. The cover is the title page, and a French reader shown the
   English one has been told, in a picture, that the French edition might not
   exist. That used to need a narrowed language here to pick between two
   files; the cover now resolves its own words through i18next, so it is in
   the language the rest of the card is in by construction.

   THE WHOLE CARD IS THE LINK rather than the title inside it. These three
   entries are the only thing on the page and they are read on a phone, where
   a title at 17 px is a 24 px tap target and a card is a comfortable one.
   Nothing inside a card is interactive, so there is no nested control for the
   wrapping anchor to swallow.

   UNWRAPPED, like the landing pages it leads to and for the same reason: the
   entire audience for a free ebook is people who do not have an account. */

export default function GuidesIndex() {
  const { t } = useTranslation();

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
              {/* HIDDEN FROM A SCREEN READER, as on the landing page and for
                  the reason given there: the title printed on the cover is
                  the next thing inside this very link, so announcing the
                  artwork would read the guide's name out twice in one
                  control.

                  NOTHING TO DEFER ANY MORE. These three used to be lazy
                  images, because on a phone this is one column and two of the
                  three files were bytes a reader on mobile data might never
                  need. A drawn cover is markup that is already here, so there
                  is no request to put off and no height to reserve: the ratio
                  is on the element. */}
              <div className="gi-art">
                <div className="gi-book">
                  <GuideCover page={guide} />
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

        {/* THE ARTICLES, under the ebooks. Plain cards with no cover: an
            article is not a book taken off the shelf, and a drawn cover would
            promise a download that is not there. The title is the article's
            own, in French in both languages, because the article is. */}
        <h2 style={{ fontSize: 22, marginTop: 44 }}>{t("guidesIndex.articlesTitle")}</h2>
        <p className="muted" style={{ marginTop: -4, lineHeight: 1.65, maxWidth: "44em" }}>
          {t("guidesIndex.articlesSub")}
        </p>
        <div className="gi-grid">
          {ARTICLES.map(({ article, ns }) => (
            <Link key={article.slug} className="card gi-card" to={`/guides/${article.slug}`}>
              <span className="gi-title" lang={article.lang}>{article.title}</span>
              <p className="gi-desc">{t(`guidesIndex.${ns}`)}</p>
              <span className="gi-go">{t("guidesIndex.articleCta")}</span>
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
