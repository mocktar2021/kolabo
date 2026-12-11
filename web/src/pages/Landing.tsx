import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Layout } from "../components/Layout";
import { CreatorCard } from "../components/CreatorCard";
import { AppStoreBadge } from "../components/AppStoreBadge";
import { GooglePlayBadge } from "../components/GooglePlayBadge";
import { NeonField } from "../components/NeonField";
import { TOOL_TILES, FlowArt } from "../components/LandingArt";
import { api } from "../lib/api";
import { CATEGORIES } from "../lib/categories";
import { SOCIAL_PLATFORMS } from "../lib/socialPlatforms";
import { startReveal } from "../lib/revealOnScroll";
import type { SearchResult } from "../lib/types";
import "../lib/landingMeridianStrings";
import "../styles/filigree.css";
import "../styles/motion.css";
import "../styles/landingMeridian.css";

/* MERIDIAN LAYOUT.

   The page is an argument rather than a directory. It opens with a sentence
   instead of a search box, and the escrow case comes second, while a first
   time visitor is still deciding whether to believe any of this. Everything
   that was already here still is, in a different order; the one section that
   went away is the standalone band of six tool glyphs, which now sits inside
   the problem column where it is evidence rather than a digression. */

/* The featured grid renders only with at least this many creators. Fewer than
   four and the landing page shows a half empty shelf: one or two lonely cards
   read as "nobody is here", which is worse than showing nothing at all. The
   same guard keeps our honesty automatic; until enough real profiles are
   seeded and searchable, the section simply stays hidden. */
const MIN_FEATURED_CREATORS = 4;

/* How many workflow tabs the rotation cycles through. Kept as a constant
   rather than read off the tab array, which is rebuilt on every render (and
   swapped wholesale on a language change): the timer only needs to know how
   far to count, so it should not depend on a value that changes identity. */
const WF_TAB_COUNT = 6;

/* How long each workflow tab stays up. The progress hint on the active pill
   mirrors this duration in CSS (.wf-tab-timing::after in theme.css); if one
   moves, the other has to move with it. */
const WF_ROTATE_MS = 5000;

export default function Landing() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [platform, setPlatform] = useState("");
  const [q, setQ] = useState("");
  const [featured, setFeatured] = useState<SearchResult[]>([]);
  const [wfActive, setWfActive] = useState(0);
  /* True until the visitor clicks a workflow tab; see selectWfTab below. */
  const [wfAuto, setWfAuto] = useState(true);

  useEffect(() => {
    /* /discovery/featured rather than /discovery/search, and the difference
       is the whole point. Search is deterministic by design, verified first,
       then biggest audience, then oldest profile, which is exactly right when
       somebody is looking for a creator and exactly wrong when the page is
       looking for somebody to show them. Called with a limit of eight it put
       the same eight faces above the fold on every visit, forever. Same
       eligibility rule, same card, random order, so the roster gets seen.

       Silent failure by design: if discovery is down the list stays empty and
       the featured section simply does not render. The landing page must
       never show an error state for an optional proof section. */
    api<SearchResult[]>("/discovery/featured?limit=8").then(setFeatured).catch(() => undefined);
  }, []);

  /* The scroll reveal. Runs once, after the first paint, which is also why
     the featured shelf is exempt: it arrives later, so it is never observed
     and simply appears. That is the right outcome. A card that fades in
     whenever an API happens to answer reads as a glitch, not as motion. */
  useEffect(() => startReveal(), []);

  /* The footer's FAQ link points at "/#faq", and this is the half that makes
     it arrive. The answers live in the section near the bottom of this page
     and there is no FAQ page to send anybody to, so the link is an anchor,
     but react-router does not scroll to a hash on a client side navigation.
     prefers-reduced-motion gets an instant jump rather than a smooth one. */
  useEffect(() => {
    if (hash !== "#faq") return;
    const el = document.getElementById("faq");
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [hash]);

  /* The workflow section walks through its six tabs on its own, so a visitor
     who never clicks still sees that the flow does not stop at discovery.
     Two guards on that: prefers-reduced-motion stops the timer starting at
     all, and wfAuto hands control over for good on the first click. */
  useEffect(() => {
    if (!wfAuto) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setWfActive((i) => (i + 1) % WF_TAB_COUNT), WF_ROTATE_MS);
    return () => window.clearInterval(id);
  }, [wfAuto]);

  /* A click selects the tab and permanently stops the rotation: once the
     visitor has taken control, yanking the panel away from them five seconds
     into their reading is hostile. There is no path back to auto. */
  function selectWfTab(i: number) {
    setWfActive(i);
    setWfAuto(false);
  }

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (platform) qs.set("platform", platform);
    navigate(`/discover?${qs.toString()}`);
  }

  /* The escrow argument. Four risks on the left, four steps on the right, in
     the order they actually happen. Copy lives in landingMeridianStrings.ts,
     where the comment explains why every line of it is a claim the product
     already makes and why not one of them carries a figure. */
  const problems = [
    t("meridian.p1"),
    t("meridian.p2"),
    t("meridian.p3"),
    t("meridian.p4")
  ];

  const escrowSteps = [
    { t: t("meridian.s1t"), d: t("meridian.s1d") },
    { t: t("meridian.s2t"), d: t("meridian.s2d") },
    { t: t("meridian.s3t"), d: t("meridian.s3d") },
    { t: t("meridian.s4t"), d: t("meridian.s4d") }
  ];

  /* Trust band cells: four statements about how a collaboration is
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

     NOT ONE NUMBER IN THIS COPY, and no "examples" note anywhere on the page
     to excuse one either: the trust band above used to carry four invented
     counters behind exactly that excuse, and it no longer does. We do not
     know how many creators are on the platform, how fast a brief fills, or
     what a typical application looks like, and a marketing figure nobody can
     stand behind is how a brand stops believing the rest of the page. */
  const briefSteps = [
    { t: t("landing.brief1t"), d: t("landing.brief1d") },
    { t: t("landing.brief2t"), d: t("landing.brief2d") },
    { t: t("landing.brief3t"), d: t("landing.brief3d") }
  ];

  /* Workflow tabs: one per shipped product area, nothing aspirational. Six
     entries, matching WF_TAB_COUNT above. */
  const wfTabs = [
    { tab: t("landing.wf1Tab"), d: t("landing.wf1D"), chips: [t("landing.wf1C1"), t("landing.wf1C2"), t("landing.wf1C3")] },
    { tab: t("landing.wf2Tab"), d: t("landing.wf2D"), chips: [t("landing.wf2C1"), t("landing.wf2C2"), t("landing.wf2C3")] },
    { tab: t("landing.wf3Tab"), d: t("landing.wf3D"), chips: [t("landing.wf3C1"), t("landing.wf3C2"), t("landing.wf3C3")] },
    { tab: t("landing.wf4Tab"), d: t("landing.wf4D"), chips: [t("landing.wf4C1"), t("landing.wf4C2"), t("landing.wf4C3")] },
    { tab: t("landing.wf5Tab"), d: t("landing.wf5D"), chips: [t("landing.wf5C1"), t("landing.wf5C2")] },
    { tab: t("landing.wf6Tab"), d: t("landing.wf6D"), chips: [t("landing.wf6C1"), t("landing.wf6C2"), t("landing.wf6C3")] }
  ];
  const wfTints = ["wf-tint-a", "wf-tint-b", "wf-tint-c", "wf-tint-d"];

  const features = [
    { t: t("landing.f1t"), d: t("landing.f1d") },
    { t: t("landing.f2t"), d: t("landing.f2d") },
    { t: t("landing.f3t"), d: t("landing.f3d") }
  ];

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
      {/* The hero states the case and then offers the search underneath it.
          Left aligned so the filigree arcs on the right stay visible.

          neon-host clips the glow and gives the section a stacking context.
          The NeonField is a sibling of the container rather than a child of
          it, so the scroll reveal never treats it as something to animate. */}
      <section className="mer-hero fil-hero neon-host">
        <NeonField />
        <div className="container fil-over">
          <div className="mer-hero-inner">
            <p className="mer-kicker">{t("meridian.heroKicker")}</p>
            <h1 className="mer-h1">
              {t("landing.heroA")} <span className="mer-accent">{t("landing.heroAccent")}</span> {t("landing.heroB")}
            </h1>
            <p className="mer-lead">{t("landing.lead")}</p>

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
            <p className="mer-note">{t("landing.freeToSearch")}</p>
            <div className="mer-badges">
              <AppStoreBadge height={44} />
              <GooglePlayBadge height={44} />
            </div>
          </div>
        </div>
      </section>

      {/* The argument. This is the section the layout exists for: escrow
          written out as a sequence rather than named as a feature. */}
      <section className="mer-arg">
        <div className="container">
          <p className="mer-kicker-dark">{t("meridian.kicker")}</p>
          <h2 className="mer-h2">{t("meridian.title")}</h2>
          <p className="mer-sub">{t("meridian.sub")}</p>

          <div className="mer-arg-grid">
            <div className="mer-col mer-col-problem">
              <span className="mer-tag">{t("meridian.problemTag")}</span>
              <h3 className="mer-col-title">{t("meridian.problemTitle")}</h3>
              <p className="mer-col-note">{t("meridian.problemNote")}</p>
              <ul className="mer-list">
                {problems.map((p) => <li key={p}>{p}</li>)}
              </ul>
              <p className="mer-tools-note">{t("meridian.toolsNote")}</p>
              <div className="mer-tools">
                {TOOL_TILES.map((tile) => (
                  <span key={tile.key} className="mer-tool hv-icon">
                    {tile.glyph}
                    {t(`landing.${tile.key}`)}
                  </span>
                ))}
              </div>
            </div>

            <div className="mer-col mer-col-solution">
              <span className="mer-tag">{t("meridian.solutionTag")}</span>
              <h3 className="mer-col-title">{t("meridian.solutionTitle")}</h3>
              <p className="mer-col-note">{t("meridian.solutionNote")}</p>
              <ol className="mer-steps">
                {escrowSteps.map((s) => (
                  <li key={s.t}>
                    <strong>{s.t}</strong>
                    {s.d}
                  </li>
                ))}
              </ol>
              <Link className="btn btn-teal mer-cta" to="/register">{t("meridian.solutionCta")}</Link>
            </div>
          </div>
        </div>
      </section>

      <div className="fil-rule" aria-hidden="true" />

      {/* Trust band: the non numeric trust statements built above. The
          filigree lattice runs full bleed behind it, which is why the
          container is nested rather than carried by the section itself. */}
      <section className="section tb-band fil-lattice">
        <div className="container fil-over">
          <h2 style={{ textAlign: "center", marginBottom: 26 }}>{t("landing.trustedBy")}</h2>
          <div className="tb-grid">
            {trustStats.map((s) => (
              <div key={s.l} className="tb-cell">
                <div className="tb-value">{s.v}</div>
                <div className="tb-label">{s.l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {featured.length >= MIN_FEATURED_CREATORS && (
        <section className="container section">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
            <div>
              <h2 style={{ margin: 0 }}>{t("landing.featured")}</h2>
              <p className="section-sub" style={{ margin: 0 }}>{t("landing.featuredSub")}</p>
            </div>
            <Link className="btn btn-ghost" to="/discover">{t("landing.seeAll")}</Link>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 16 }}>
            {featured.map((r) => <CreatorCard key={r.user_id} r={r} />)}
          </div>
        </section>
      )}

      <section className="section" style={{ backgroundColor: "var(--surface)" }}>
        <div className="container">
          <h2>{t("landing.howItWorks")}</h2>
          <p className="section-sub">{t("landing.howItWorksSub")}</p>
          <div className="step-grid">
            {steps.map((s, i) => (
              <div key={s.t}>
                <span className="step-num">{i + 1}</span>
                <h3 style={{ fontSize: 17 }}>{s.t}</h3>
                <p className="muted" style={{ fontSize: 14.5, margin: 0 }}>{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container section">
        <h2>{t("landing.wfTitle")}</h2>
        <p className="section-sub">{t("landing.wfSub")}</p>
        {/* wf-tab-timing draws the progress hint on the active pill while the
            rotation is still running. The class moving to a different button
            on every tick is what restarts the CSS animation, so React never
            has to reset it by hand. */}
        <div className="wf-tabs" role="tablist">
          {wfTabs.map((w, i) => (
            <button
              key={w.tab}
              type="button"
              role="tab"
              aria-selected={i === wfActive}
              className={`wf-tab${i === wfActive ? " active" : ""}${i === wfActive && wfAuto ? " wf-tab-timing" : ""}`}
              onClick={() => selectWfTab(i)}
            >
              {w.tab}
            </button>
          ))}
        </div>
        <div className={`wf-panel ${wfTints[wfActive % wfTints.length]}`}>
          <div>
            <h3>{wfTabs[wfActive].tab}</h3>
            <p className="wf-desc">{wfTabs[wfActive].d}</p>
            <div className="wf-chips">
              {wfTabs[wfActive].chips.map((c) => (
                <span key={c} className="wf-chip"><span className="wf-check" aria-hidden="true">✓</span>{c}</span>
              ))}
            </div>
          </div>
          <div aria-hidden="true"><FlowArt index={wfActive} /></div>
        </div>
      </section>

      {/* The three reasons, laid over the large filigree watermark. */}
      <section className="mer-why fil-soft">
        <div className="container fil-over">
          <h2 className="mer-h2">{t("landing.whyKolabo")}</h2>
          <p className="mer-sub">{t("landing.whySub")}</p>
          <div className="mer-why-grid">
            {features.map((f) => (
              <div className="mer-card hv-lift hv-group" key={f.t}>
                <div className="mer-ic hv-icon" aria-hidden="true">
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
      <section className="container section">
        <h2>{t("landing.briefTitle")}</h2>
        <p className="section-sub">{t("landing.briefSub")}</p>
        <div className="step-grid">
          {briefSteps.map((s, i) => (
            <div key={s.t}>
              <span className="step-num">{i + 1}</span>
              <h3 style={{ fontSize: 17 }}>{s.t}</h3>
              <p className="muted" style={{ fontSize: 14.5, margin: 0 }}>{s.d}</p>
            </div>
          ))}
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

      <section className="section" style={{ backgroundColor: "var(--surface)" }}>
        <div className="container">
          <h2>{t("landing.teamsTitle")}</h2>
          <p className="section-sub">{t("landing.teamsSub")}</p>
          <div className="team-grid">
            {teams.map((c) => (
              <div key={c.t} className={`team-card hv-lift ${c.tint}`}>
                <h3>{c.t}</h3>
                <p>{c.d}</p>
                <Link className="btn btn-ghost" to={c.to}>{c.b}</Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* id="faq" is where the footer's "Questions fréquentes" and "FAQ" link
          lands (SiteFooter in components/Layout.tsx). Renaming or removing
          this id breaks that link. */}
      <section id="faq" className="section" style={{ backgroundColor: "var(--surface)" }}>
        <div className="container" style={{ maxWidth: 760 }}>
          <h2>{t("landing.faq")}</h2>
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

      {/* Closing band. The filigree sits on an inner wrapper rather than on
          .close-band itself, because theme.css styles that class with the
          background shorthand, which resets background-image. A wrapper has
          no such rule, so the drawing cannot be wiped by load order. The neon
          rides on the same wrapper for the same reason, in the indigo
          variant, so the page opens and closes on the same light without
          repeating itself exactly. */}
      <section className="close-band">
        <div className="fil-hero neon-host">
          <NeonField variant="indigo" />
          <div className="container fil-over">
            <h2>
              {t("landing.closeA")} <span className="close-accent">{t("landing.closeAccent")}</span>{t("landing.closeB")}
            </h2>
            <p className="close-sub">{t("landing.closeSub")}</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 18, maxWidth: 760, margin: "0 auto", textAlign: "left" }}>
              <div className="card hv-lift" style={{ padding: 24 }}>
                <h3 style={{ fontSize: 18, color: "var(--ink)", marginBottom: 8 }}>{t("landing.ctaBrandTitle")}</h3>
                <p style={{ color: "var(--muted)", fontSize: 14.5, margin: "0 0 18px" }}>{t("landing.ctaBrandSub")}</p>
                <Link className="btn btn-primary" to="/discover">{t("landing.ctaBrandBtn")}</Link>
              </div>
              <div className="card hv-lift" style={{ padding: 24 }}>
                <h3 style={{ fontSize: 18, color: "var(--ink)", marginBottom: 8 }}>{t("landing.ctaCreatorTitle")}</h3>
                <p style={{ color: "var(--muted)", fontSize: 14.5, margin: "0 0 18px" }}>{t("landing.ctaCreatorSub")}</p>
                <Link className="btn btn-teal" to="/register?role=influencer">{t("landing.ctaCreatorBtn")}</Link>
              </div>
            </div>
            <div className="close-chips">
              <span className="close-chip">{t("landing.closeChip1")}</span>
              <span className="close-chip">{t("landing.closeChip2")}</span>
              <span className="close-chip">{t("landing.closeChip3")}</span>
            </div>
          </div>
        </div>
      </section>
    </Layout>
  );
}
