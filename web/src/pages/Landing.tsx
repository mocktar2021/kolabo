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

/* Icons for the step rows. Drawn here as plain strokes on a 24 unit grid
   rather than pulled from an icon font, which is what the reference does: a
   font is a request, and four icons are not worth one on mobile data. */
const STEP_ICONS = [
  <path key="a" d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm9 16-4.35-4.35" />,
  <path key="b" d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12ZM8.5 11h7m-7 3h4" />,
  <path key="c" d="M14 4 20 10 9 21H3v-6L14 4Zm-3 3 6 6" />,
  <path key="d" d="M4 7h16v12H4zM4 11h16M8 15h3m6-12-4 4-2-2" />
];

function StepIcon({ index }: { index: number }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {STEP_ICONS[index % STEP_ICONS.length]}
    </svg>
  );
}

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
  /* Which FAQ answer is open, if any. One at a time, all closed on arrival,
     the way the reference's accordion behaves. The answers stay in the
     document while closed, so the text is still indexed and still found by
     the browser's own find in page. */
  const [faqOpen, setFaqOpen] = useState<number | null>(null);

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
      {/* THE HERO STAYS STILL. The reference reveals nothing here: the
          headline, the copy and the buttons are simply there on first paint,
          and all the movement comes from the light behind them. data-rv-skip
          tells the reveal to leave this section alone, apart from the
          platform strip at the bottom, which arrives a beat late exactly as
          the reference's logo strip does.

          neon-host clips the glow and gives the section a stacking context.
          The NeonField is a sibling of the container rather than a child of
          it, so nothing ever treats it as content. */}
      <section className="mer-hero fil-hero neon-host" data-rv-skip="">
        <NeonField />
        <div className="container fil-over">
          <div className="mer-hero-inner">
            <p className="mer-kicker">{t("meridian.heroKicker")}</p>
            <h1 className="mer-h1">
              <span className="mer-h1-a">{t("meridian.heroL1")}</span>{" "}
              <span className="mer-h1-b">{t("meridian.heroL2")}</span>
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

          {/* Where the reference lists client logos. See stripLabel in
              landingMeridianStrings.ts for why this is the platform filter
              instead, and why it claims nothing. */}
          <div className="mer-strip" data-rv-self="">
            <p className="mer-strip-label">{t("meridian.stripLabel")}</p>
            <div className="mer-strip-row">
              {SOCIAL_PLATFORMS.map((p) => (
                <Link key={p.id} className="mer-strip-item hv-text" to={`/discover?platform=${p.id}`}>{p.label}</Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* The argument, in the reference's problem and answer slot: centred
          heading, then the two sides next to each other. Escrow written out
          as a sequence rather than named as a feature. */}
      <section className="mer-sec mer-arg mer-rule">
        <div className="container">
          <div className="mer-head">
            <p className="mer-kicker-dark">{t("meridian.kicker")}</p>
            <h2 className="mer-h2">{t("meridian.title")}</h2>
            <p className="mer-sub">{t("meridian.sub")}</p>
          </div>

          <div className="mer-arg-grid" data-rv-group="">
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
                  <span key={tile.key} className="mer-tool">
                    {tile.glyph}
                    {t(`landing.${tile.key}`)}
                  </span>
                ))}
              </div>
            </div>

            <div className="mer-col mer-col-solution">
              <span className="mer-col-glow" aria-hidden="true" />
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
              <Link className="btn btn-teal mer-cta hv-cta" to="/register">{t("meridian.solutionCta")}</Link>
            </div>
          </div>
        </div>
      </section>

      {featured.length >= MIN_FEATURED_CREATORS && (
        <section className="mer-sec mer-tint mer-rule">
          <div className="container">
            <div className="mer-head">
              <h2 className="mer-h2">{t("landing.featured")}</h2>
              <p className="mer-sub">{t("landing.featuredSub")}</p>
            </div>
            <div className="mer-featured-grid">
              {featured.map((r) => <CreatorCard key={r.user_id} r={r} />)}
            </div>
            <div className="mer-more">
              <Link className="mer-link hv-group" to="/discover">
                {t("landing.seeAll")} <span className="hv-nudge" aria-hidden="true">&rarr;</span>
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* The reference's "steps" row: icons on a shared hairline, centred,
          each step 75 ms behind the one before. */}
      <section className="mer-sec">
        <div className="container">
          <div className="mer-head">
            <h2 className="mer-h2">{t("landing.howItWorks")}</h2>
            <p className="mer-sub">{t("landing.howItWorksSub")}</p>
          </div>
          <ol className="mer-stepline mer-stepline-4" data-rv-group="">
            {steps.map((s, i) => (
              <li key={s.t} className="mer-step hv-group">
                <span className="mer-step-ic hv-icon"><StepIcon index={i} /></span>
                <span className="mer-step-n">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="mer-step-t">{s.t}</h3>
                <p className="mer-step-d">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mer-sec mer-tint mer-rule">
        <div className="container">
          <div className="mer-head">
            <h2 className="mer-h2">{t("landing.wfTitle")}</h2>
            <p className="mer-sub">{t("landing.wfSub")}</p>
          </div>
          {/* wf-tab-timing draws the progress hint on the active pill while
              the rotation is still running. The class moving to a different
              button on every tick is what restarts the CSS animation, so
              React never has to reset it by hand. The tabs and the panel are
              one reveal unit: a panel that arrives after its own tabs looks
              like it failed to load. */}
          <div className="mer-wf">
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
          </div>
        </div>
      </section>

      {/* The reference's three feature cards, over the filigree watermark. */}
      <section className="mer-sec mer-why fil-soft mer-rule">
        <div className="container fil-over">
          <div className="mer-head">
            <h2 className="mer-h2">{t("landing.whyKolabo")}</h2>
            <p className="mer-sub">{t("landing.whySub")}</p>
          </div>
          <div className="mer-why-grid" data-rv-group="">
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
          creators apply. Same step row as above, so the page has one way of
          drawing a sequence. See briefSteps for why there is no figure. */}
      <section className="mer-sec mer-tint mer-rule">
        <div className="container">
          <div className="mer-head">
            <h2 className="mer-h2">{t("landing.briefTitle")}</h2>
            <p className="mer-sub">{t("landing.briefSub")}</p>
          </div>
          <ol className="mer-stepline mer-stepline-3" data-rv-group="">
            {briefSteps.map((s, i) => (
              <li key={s.t} className="mer-step hv-group">
                <span className="mer-step-ic hv-icon"><StepIcon index={[1, 2, 0][i]} /></span>
                <span className="mer-step-n">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="mer-step-t">{s.t}</h3>
                <p className="mer-step-d">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="time-band mer-band">
        <div className="container">
          <p className="time-kicker">{t("landing.timeKicker")}</p>
          <h2>{t("landing.timeHeadline")}</h2>
          <p className="time-line">{t("landing.timeLine")}</p>
          <Link className="btn btn-teal btn-lg hv-cta" to="/register">{t("landing.timeCta")}</Link>
        </div>
      </section>

      <section className="mer-sec">
        <div className="container">
          <div className="mer-head">
            <h2 className="mer-h2">{t("landing.teamsTitle")}</h2>
            <p className="mer-sub">{t("landing.teamsSub")}</p>
          </div>
          <div className="team-grid" data-rv-group="">
            {teams.map((c) => (
              <div key={c.t} className={`team-card mer-team hv-lift ${c.tint}`}>
                <h3>{c.t}</h3>
                <p>{c.d}</p>
                <Link className="btn btn-ghost" to={c.to}>{c.b}</Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Where the reference puts three testimonials. We have none we could
          stand behind, so the slot carries the four statements about how a
          collaboration is protected: true of every collaboration, and no
          figures. The lattice runs full bleed behind it, which is why the
          container is nested rather than carried by the section itself. */}
      <section className="mer-sec mer-tint mer-rule fil-lattice">
        <div className="container fil-over">
          <div className="mer-head">
            <h2 className="mer-h2">{t("landing.trustedBy")}</h2>
          </div>
          <div className="mer-trust-grid" data-rv-group="">
            {trustStats.map((s) => (
              <div key={s.l} className="mer-trust hv-lift">
                <div className="mer-trust-v">{s.v}</div>
                <div className="mer-trust-l">{s.l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* id="faq" is where the footer's "Questions fréquentes" and "FAQ" link
          lands (SiteFooter in components/Layout.tsx). Renaming or removing
          this id breaks that link. */}
      <section id="faq" className="mer-sec mer-rule">
        <div className="container mer-narrow">
          <div className="mer-head">
            <h2 className="mer-h2">{t("landing.faq")}</h2>
          </div>
          <div className="mer-faq">
            {faqs.map((f, i) => {
              const open = faqOpen === i;
              return (
                <div className={`mer-faq-item${open ? " open" : ""}`} key={f.q}>
                  <h3 className="mer-faq-q">
                    <button
                      type="button"
                      className="hv-text"
                      aria-expanded={open}
                      aria-controls={`faq-a-${i}`}
                      id={`faq-q-${i}`}
                      onClick={() => setFaqOpen(open ? null : i)}
                    >
                      <span>{f.q}</span>
                      <svg className="mer-faq-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>
                  </h3>
                  <div className="mer-faq-a" id={`faq-a-${i}`} role="region" aria-labelledby={`faq-q-${i}`}>
                    <div><p>{f.a}</p></div>
                  </div>
                </div>
              );
            })}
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
      <section className="close-band mer-close">
        <div className="fil-hero neon-host">
          <NeonField variant="indigo" />
          <div className="container fil-over">
            <h2 className="mer-close-h">
              {t("landing.closeA")} <span className="close-accent">{t("landing.closeAccent")}</span>{t("landing.closeB")}
            </h2>
            <p className="close-sub">{t("landing.closeSub")}</p>
            <div className="mer-close-grid">
              <div className="card mer-close-card">
                <h3>{t("landing.ctaBrandTitle")}</h3>
                <p>{t("landing.ctaBrandSub")}</p>
                <Link className="btn btn-primary hv-cta" to="/discover">{t("landing.ctaBrandBtn")}</Link>
              </div>
              <div className="card mer-close-card">
                <h3>{t("landing.ctaCreatorTitle")}</h3>
                <p>{t("landing.ctaCreatorSub")}</p>
                <Link className="btn btn-teal hv-cta" to="/register?role=influencer">{t("landing.ctaCreatorBtn")}</Link>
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
