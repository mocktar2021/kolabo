import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Layout } from "../components/Layout";
import { CreatorCard } from "../components/CreatorCard";
import { AppStoreBadge } from "../components/AppStoreBadge";
import { GooglePlayBadge } from "../components/GooglePlayBadge";
import { NeonField } from "../components/NeonField";
import { TOOL_TILES, LandingMock } from "../components/LandingAtlasArt";
import { api } from "../lib/api";
import { CATEGORIES } from "../lib/categories";
import { SOCIAL_PLATFORMS } from "../lib/socialPlatforms";
import { startReveal } from "../lib/revealOnScroll";
import "../lib/landingAtlasStrings";
import type { SearchResult } from "../lib/types";
import "../styles/filigree.css";
import "../styles/motion.css";
import "../styles/landingAtlas.css";

/* The featured grid renders only with at least this many creators. Fewer than
   four and the landing page shows a half-empty shelf: one or two lonely cards
   read as "nobody is here", which is worse than showing nothing at all. The
   same guard keeps our honesty automatic; until enough real profiles are
   seeded and searchable, the section simply stays hidden. */
const MIN_FEATURED_CREATORS = 4;

/* The bento. Each entry names which product area it shows, how wide it sits
   on the twelve column grid, and whether it carries a vignette.

   The order here is the reading order, and it is not the order of the tabs it
   replaces. Discovery opens wide because it is where a visitor starts, and
   escrow takes the full width at the bottom because it is the promise this
   whole product rests on: the money is held until the work is delivered. The
   three middle cards are equal because nothing distinguishes them.

   Sizes live in landingAtlas.css so the shape of the grid can be read in one
   place rather than reconstructed from six class names down here. */
const BENTO: { area: number; span: string; art: number | null }[] = [
  { area: 1, span: "atl-c7", art: 0 },
  { area: 2, span: "atl-c5", art: null },
  { area: 3, span: "atl-c4", art: null },
  { area: 5, span: "atl-c4", art: null },
  { area: 6, span: "atl-c4", art: null },
  { area: 4, span: "atl-c12", art: 3 }
];

export default function Landing() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [platform, setPlatform] = useState("");
  const [q, setQ] = useState("");
  const [featured, setFeatured] = useState<SearchResult[]>([]);

  useEffect(() => {
    /* /discovery/featured rather than /discovery/search, and the difference is
       the whole point. Search is DETERMINISTIC by design, verified first, then
       biggest audience, then oldest profile, which is exactly right when
       somebody is looking for a creator and exactly wrong when the page is
       looking for somebody to show them. Called with a limit of eight it put
       the same eight faces above the fold on every visit, forever: the
       ninth-ranked creator was invisible to every brand that never scrolled
       and never searched, and the top eight collected every impression the
       platform had to give. On a pilot roster that is not a ranking, it is a
       lottery nobody can re-enter. Same eligibility rule, same card, random
       order, so the roster actually gets seen.

       Silent failure by design: if discovery is down the list stays empty and
       the featured section simply does not render. The landing page must never
       show an error state for an optional proof section. */
    api<SearchResult[]>("/discovery/featured?limit=8").then(setFeatured).catch(() => undefined);
  }, []);

  /* The scroll reveal. Runs once, after the first paint, which is also why the
     featured shelf is exempt: it arrives later, so it is never observed and
     simply appears. That is the right outcome. A card that fades in whenever
     an API happens to answer reads as a glitch, not as motion. */
  useEffect(() => startReveal(), []);

  /* The footer's FAQ link points at "/#faq", and this is the half that makes
     it arrive. The answers live in the section near the bottom of this page
     and there is no FAQ page to send anybody to, so the link is an anchor,
     but react-router does not scroll to a hash on a client-side navigation,
     which would land the visitor at the top of the landing page with the FAQ
     several sections below the fold. That is the same "nothing happened" the
     wrong link produced, so the section scrolls itself into view.

     prefers-reduced-motion gets an instant jump rather than a smooth one: a
     page that scrolls itself for several hundred milliseconds is exactly the
     unrequested movement that setting asks us to stop. */
  useEffect(() => {
    if (hash !== "#faq") return;
    const el = document.getElementById("faq");
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [hash]);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (platform) qs.set("platform", platform);
    navigate(`/discover?${qs.toString()}`);
  }

  /* Trust strip cells: four statements about how a collaboration is
     protected. No figures here, and none waiting to be filled in later. */
  const trustStats = [
    { v: t("landing.tb1v"), l: t("landing.tb1l") },
    { v: t("landing.tb2v"), l: t("landing.tb2l") },
    { v: t("landing.tb3v"), l: t("landing.tb3l") },
    { v: t("landing.tb4v"), l: t("landing.tb4l") }
  ];

  const steps = [
    { t: t("landing.step1t"), d: t("landing.step1d") },
    { t: t("landing.step2t"), d: t("landing.step2d") },
    { t: t("landing.step3t"), d: t("landing.step3d") },
    { t: t("landing.step4t"), d: t("landing.step4d") }
  ];

  /* The market running the other way, for brands: post a brief and let
     creators come to you, instead of contacting them one at a time.

     NOT ONE NUMBER IN THIS COPY, and no "exemples" note anywhere on the page
     to excuse one either: the trust strip above used to carry four invented
     counters behind exactly that excuse, and it no longer does. We do not
     know how many creators are on the platform, how fast a brief fills, or
     what a typical application looks like, and a marketing figure nobody can
     stand behind is how a brand stops believing the rest of the page.

     The copy also has to be honest about the soft filter, because a brand
     that thinks it set a hard one declines off-target applications unread:
     targeting ranks who sees the brief first, it stops nobody applying. */
  const briefSteps = [
    { t: t("landing.brief1t"), d: t("landing.brief1d") },
    { t: t("landing.brief2t"), d: t("landing.brief2d") },
    { t: t("landing.brief3t"), d: t("landing.brief3d") }
  ];

  /* One entry per shipped product area, nothing aspirational. These are the
     same six the rotating panel carried, with the same strings; only their
     presentation changed. Indexed from 1 so BENTO above can name an area the
     way the translation keys do. */
  const areas: Record<number, { title: string; body: string; ticks: string[] }> = {
    1: { title: t("landing.wf1Tab"), body: t("landing.wf1D"), ticks: [t("landing.wf1C1"), t("landing.wf1C2"), t("landing.wf1C3")] },
    2: { title: t("landing.wf2Tab"), body: t("landing.wf2D"), ticks: [t("landing.wf2C1"), t("landing.wf2C2"), t("landing.wf2C3")] },
    3: { title: t("landing.wf3Tab"), body: t("landing.wf3D"), ticks: [t("landing.wf3C1"), t("landing.wf3C2"), t("landing.wf3C3")] },
    4: { title: t("landing.wf4Tab"), body: t("landing.wf4D"), ticks: [t("landing.wf4C1"), t("landing.wf4C2"), t("landing.wf4C3")] },
    5: { title: t("landing.wf5Tab"), body: t("landing.wf5D"), ticks: [t("landing.wf5C1"), t("landing.wf5C2")] },
    6: { title: t("landing.wf6Tab"), body: t("landing.wf6D"), ticks: [t("landing.wf6C1"), t("landing.wf6C2"), t("landing.wf6C3")] }
  };

  const teams = [
    { t: t("landing.team1t"), d: t("landing.team1d"), b: t("landing.team1b"), to: "/discover", tint: "wf-tint-a" },
    { t: t("landing.team2t"), d: t("landing.team2d"), b: t("landing.team2b"), to: "/register?role=agency", tint: "wf-tint-b" },
    { t: t("landing.team3t"), d: t("landing.team3d"), b: t("landing.team3b"), to: "/discover", tint: "wf-tint-c" },
    { t: t("landing.team4t"), d: t("landing.team4d"), b: t("landing.team4b"), to: "/register", tint: "wf-tint-d" }
  ];

  const faqs = [
    { q: t("landing.faq1q"), a: t("landing.faq1a") },
    { q: t("landing.faq2q"), a: t("landing.faq2a") },
    { q: t("landing.faq3q"), a: t("landing.faq3a") },
    { q: t("landing.faq4q"), a: t("landing.faq4a") }
  ];

  return (
    <Layout>
      {/* The hero carries the filigree, so it sets background-color and never
          the background shorthand, which would reset the background-image the
          filigree lives in. Same rule on every fil- section below.

          neon-host clips the glow and gives the section a stacking context.
          The NeonField is a sibling of the container, not a child of it, so
          the scroll reveal never picks it up as something to animate. */}
      <section className="atl-hero fil-hero neon-host">
        <NeonField />
        {/* The moving light: one bright point travelling round the ring's
            hairline, a second, indigo one going the other way round the inner
            strand, and a shaft of light pulsing up from the bottom of the
            hero. Decoration only, so it is hidden from assistive technology,
            and it sits outside the container so the scroll reveal never
            treats it as content. All of it is CSS in landingAtlas.css. */}
        <div className="atl-halo" aria-hidden="true">
          <div className="atl-orbit">
            <span className="atl-comet atl-comet-glow" />
            <span className="atl-comet" />
            <span className="atl-comet atl-comet-in" />
          </div>
          <span className="atl-shaft" />
        </div>
        <div className="container fil-over">
          {/* The template's pill above the headline, carrying a plain
              statement instead of a slogan. It is the first child of the
              container on purpose: the reveal staggers children in order, so
              the pill leads and the headline follows it in. */}
          <p className="atl-pill">
            <span className="atl-pill-dot" aria-hidden="true" />
            {t("atlas.heroPill")}
          </p>
          <h1 className="atl-h1">
            {t("landing.heroA")} <span className="accent">{t("landing.heroAccent")}</span> {t("landing.heroB")}
          </h1>
          <p className="atl-lead">{t("landing.lead")}</p>

          {/* The object of the hero. Search is free and needs no account, so
              it goes first and it goes big; the signup doors are at the very
              bottom of the page, after there is a reason to walk through
              one. */}
          <form className="search-bar" onSubmit={onSearch}>
            <select value={platform} onChange={(e) => setPlatform(e.target.value)} aria-label={t("landing.platform")}>
              <option value="">{t("landing.allPlatforms")}</option>
              {SOCIAL_PLATFORMS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("landing.searchPlaceholder")} />
            <button className="btn btn-primary" type="submit">{t("landing.searchCreators")}</button>
          </form>

          <div className="chip-row">
            {CATEGORIES.slice(0, 8).map((c) => (
              <Link key={c} className="chip" to={`/discover?category=${c}`}>{t(`cat.${c}`)}</Link>
            ))}
          </div>

          <p className="atl-free">{t("landing.freeToSearch")}</p>

          <div className="atl-badges">
            <AppStoreBadge height={44} />
            <GooglePlayBadge height={44} />
          </div>

          {/* Where a template of this shape puts a row of client logos. We do
              not have client logos, and borrowing somebody else's is how a
              page starts lying on its first screen, so the space carries the
              four promises about how a collaboration is protected instead. */}
          <div className="atl-strip">
            <p className="atl-strip-label">{t("landing.trustedBy")}</p>
            <div className="atl-strip-grid">
              {trustStats.map((s) => (
                <div key={s.l} className="atl-strip-cell">
                  <div className="atl-strip-v">{s.v}</div>
                  <div className="atl-strip-l">{s.l}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="fil-rule" aria-hidden="true" />

      {featured.length >= MIN_FEATURED_CREATORS && (
        <section className="atl-section">
          <div className="container">
            <div className="atl-head-row">
              <div>
                <h2 className="atl-h2">{t("landing.featured")}</h2>
                <p className="atl-sub" style={{ margin: 0 }}>{t("landing.featuredSub")}</p>
              </div>
              <Link className="btn btn-ghost" to="/discover">{t("landing.seeAll")}</Link>
            </div>
            <div className="atl-creators">
              {featured.map((r) => <CreatorCard key={r.user_id} r={r} />)}
            </div>
          </div>
        </section>
      )}

      {/* The bento. Six product areas, all on screen at once, nothing
          rotating. The two vignettes are decorative and hidden from assistive
          technology: the card's own heading and ticks already say everything
          the drawing illustrates. */}
      <section className="atl-section">
        <div className="container">
          <h2 className="atl-h2">{t("landing.wfTitle")}</h2>
          <p className="atl-sub">{t("landing.wfSub")}</p>
          <div className="atl-bento">
            {BENTO.map((cell) => {
              const a = areas[cell.area];
              return (
                <article key={cell.area} className={`atl-card ${cell.span}`}>
                  <h3>{a.title}</h3>
                  <p>{a.body}</p>
                  <div className="atl-ticks">
                    {a.ticks.map((c) => (
                      <span key={c} className="atl-tick"><i aria-hidden="true">✓</i>{c}</span>
                    ))}
                  </div>
                  {cell.art !== null && (
                    <div className="atl-art" aria-hidden="true">
                      <LandingMock which={cell.art} />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="atl-section atl-section-tint fil-soft">
        <div className="container fil-over">
          <h2 className="atl-h2">{t("landing.howItWorks")}</h2>
          <p className="atl-sub">{t("landing.howItWorksSub")}</p>
          <div className="atl-steps">
            {steps.map((s, i) => (
              <div className="atl-step" key={s.t}>
                <span className="atl-step-num">{i + 1}</span>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="atl-section">
        <div className="container">
          <h2 className="atl-h2">{t("landing.whyKolabo")}</h2>
          <p className="atl-sub">{t("landing.whySub")}</p>
          <div className="feature-grid">
            {[
              { t: t("landing.f1t"), d: t("landing.f1d") },
              { t: t("landing.f2t"), d: t("landing.f2d") },
              { t: t("landing.f3t"), d: t("landing.f3d") }
            ].map((f) => (
              <div className="feature hv-group" key={f.t}>
                <div className="ic hv-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                </div>
                <h3>{f.t}</h3>
                <p>{f.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* The other direction of the market, for brands: post a brief and let
          creators apply, instead of finding every one of them yourself. See
          briefSteps above for why there is not a single figure in this copy. */}
      <section className="atl-section atl-section-tint">
        <div className="container">
          <h2 className="atl-h2">{t("landing.briefTitle")}</h2>
          <p className="atl-sub">{t("landing.briefSub")}</p>
          <div className="atl-steps">
            {briefSteps.map((s, i) => (
              <div className="atl-step" key={s.t}>
                <span className="atl-step-num">{i + 1}</span>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Tool tiles: deliberately generic glyphs rather than third party
          logos, because what is being replaced here are habits more than SaaS
          products. The filigree sits on the inner wrapper rather than on the
          band itself: .tools-band in theme.css uses the background shorthand,
          which would reset the lattice's background-image. */}
      <section className="section tools-band">
        <div className="fil-lattice">
          <div className="container tools-grid fil-over">
            <div>
              <h2 className="atl-h2">{t("landing.toolsTitle")}</h2>
              <p className="atl-sub" style={{ marginBottom: 0 }}>{t("landing.toolsBody")}</p>
            </div>
            <div className="tool-tiles" aria-hidden="true">
              {TOOL_TILES.map((tile) => (
                <span key={tile.key} className="tool-tile hv-icon">
                  {tile.glyph}
                  <span className="tool-tile-label">{t(`landing.${tile.key}`)}</span>
                </span>
              ))}
              <span className="tool-tile tool-hub">{t("landing.toolsHub")}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="time-band">
        <div className="container">
          <p className="time-kicker">{t("landing.timeKicker")}</p>
          <h2>{t("landing.timeHeadline")}</h2>
          <p className="time-line">{t("landing.timeLine")}</p>
          <Link className="btn btn-teal btn-lg" to="/register">{t("landing.timeCta")}</Link>
        </div>
      </section>

      <section className="atl-section">
        <div className="container">
          <h2 className="atl-h2">{t("landing.teamsTitle")}</h2>
          <p className="atl-sub">{t("landing.teamsSub")}</p>
          <div className="team-grid">
            {teams.map((c) => (
              <div key={c.t} className={`team-card ${c.tint}`}>
                <h3>{c.t}</h3>
                <p>{c.d}</p>
                <Link className="btn btn-ghost" to={c.to}>{c.b}</Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* id="faq" is where the footer's "Questions fréquentes" and "FAQ" link
          lands (SiteFooter in components/Layout.tsx). That link used to point
          at /pricing, which answers one of the four questions below and none
          of the other three. Renaming or removing this id breaks it again. */}
      <section id="faq" className="atl-section atl-section-tint">
        <div className="container" style={{ maxWidth: 760 }}>
          <h2 className="atl-h2">{t("landing.faq")}</h2>
          <div style={{ marginTop: 14 }}>
            {faqs.map((f) => (
              <div className="faq-item" key={f.q}>
                <h4>{f.q}</h4>
                <p>{f.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Closing band: one dark door out, with the same two audience cards as
          before. Brands go straight to the catalogue, creators to registration
          with the same role hint the old call to action used.

          The neon here is the indigo variant, the hero's two colours swapped,
          so the page opens and closes on the same light without repeating
          itself exactly. */}
      <section className="atl-close fil-hero neon-host">
        <NeonField variant="indigo" />
        <div className="container fil-over">
          <h2 className="atl-h2">
            {t("landing.closeA")} <span className="atl-close-accent">{t("landing.closeAccent")}</span>{t("landing.closeB")}
          </h2>
          <p className="atl-close-sub">{t("landing.closeSub")}</p>
          <div className="atl-doors">
            <div className="atl-door">
              <h3>{t("landing.ctaBrandTitle")}</h3>
              <p>{t("landing.ctaBrandSub")}</p>
              <Link className="btn btn-primary" to="/discover">{t("landing.ctaBrandBtn")}</Link>
            </div>
            <div className="atl-door">
              <h3>{t("landing.ctaCreatorTitle")}</h3>
              <p>{t("landing.ctaCreatorSub")}</p>
              <Link className="btn btn-teal" to="/register?role=influencer">{t("landing.ctaCreatorBtn")}</Link>
            </div>
          </div>
          <div className="close-chips">
            <span className="close-chip">{t("landing.closeChip1")}</span>
            <span className="close-chip">{t("landing.closeChip2")}</span>
            <span className="close-chip">{t("landing.closeChip3")}</span>
          </div>
        </div>
      </section>
    </Layout>
  );
}
