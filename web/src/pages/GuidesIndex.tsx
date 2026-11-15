import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Layout } from "../components/Layout";
import { GUIDE_LANDINGS, guideKey } from "./GuideLanding";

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

   THE WHOLE CARD IS THE LINK rather than the title inside it. These three
   entries are the only thing on the page and they are read on a phone, where
   a title at 17 px is a 24 px tap target and a card is a comfortable one.
   Nothing inside a card is interactive, so there is no nested control for the
   wrapping anchor to swallow.

   UNWRAPPED, like the landing pages it leads to and for the same reason: the
   entire audience for a free ebook is people who do not have an account. */

/* Ink-coloured and undecorated, because the card around the text is what says
   this is a link. The global a:hover underline would otherwise strike the
   description as well as the title. */
const CARD: React.CSSProperties = {
  display: "block", marginTop: 16, padding: 20,
  color: "var(--ink)", textDecoration: "none"
};

export default function GuidesIndex() {
  const { t } = useTranslation();

  return (
    <Layout>
      <div className="container page" style={{ maxWidth: 640 }}>
        <h1>{t("guidesIndex.title")}</h1>
        <p className="muted" style={{ marginTop: -4, lineHeight: 1.65 }}>
          {t("guidesIndex.sub")}
        </p>

        {GUIDE_LANDINGS.map((guide) => (
          <Link key={guide.slug} className="card" style={CARD} to={`/guides/${guide.slug}`}>
            <strong style={{ fontSize: 17 }}>{t(guideKey(guide, "title"))}</strong>
            <p className="muted" style={{ margin: "6px 0 0", lineHeight: 1.6 }}>
              {t(`guidesIndex.${guide.ns}`)}
            </p>
          </Link>
        ))}

        {/* The same two calls to action the landing pages and the positioning
            pages carry, with their own existing labels, so a reader who is
            not going to spend an address on an ebook today has somewhere to
            go that is not the back button. No new copy to translate. */}
        <div style={{ display: "flex", gap: 12, marginTop: 24, flexWrap: "wrap" }}>
          <Link className="btn btn-primary" to="/register">{t("nav.signup")}</Link>
          <Link className="btn btn-ghost" to="/discover">{t("marketingNav.findCreators")}</Link>
        </div>
      </div>
    </Layout>
  );
}
