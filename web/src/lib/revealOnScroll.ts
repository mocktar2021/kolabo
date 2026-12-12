/* The scroll reveal the landing page uses.

   Elements rise, sharpen and fade in as they enter the viewport, staggered a
   little down each section. The whole thing is one IntersectionObserver and a
   class; the animation itself lives in motion.css.

   WHY THE HIDING IS DONE FROM HERE AND NOT IN THE STYLESHEET. The hidden
   starting state is scoped to .rv-on on the html element, and this function is
   the only thing that adds it. So a browser without IntersectionObserver, a
   reader who asked for less motion, or a bundle that failed to load all end up
   with a page that is simply visible. Hiding content in CSS and revealing it
   in JavaScript gets this backwards: it makes the text depend on a script, and
   a landing page that renders blank on a flaky connection in Cotonou is worse
   than one that never animated at all.

   The stagger is computed rather than written into the markup, so a row can
   gain or lose a card without anyone remembering to renumber delays. The
   markup only says which element is a row (data-rv-group) and which section
   stays still (data-rv-skip). */

/* The stagger, measured off the reference rather than guessed. It does not
   compute a delay per child: it places three by hand, 0, 75 and 150 ms, on
   the cards of a row, and reveals a heading block as one unit. So the step is
   75 ms and the walk is short. The cap allows a fourth card at 225 ms, which
   the reference never needs and this page does (four steps, four trust
   statements). Anything later than that reads as lag, not as rhythm. */
const STEP_S = 0.075;
const MAX_DELAY_S = 0.225;

/* The reference observes with threshold 0.1 and no margin: an element starts
   moving once a tenth of it is on screen. Same here. */
const ROOT_MARGIN = "0px";
const THRESHOLD = 0.1;

/* What a reference element that sits in the hero but below the fold gets: the
   strip of logos under its buttons reveals with a 100 ms delay while the rest
   of the hero is simply there on first paint. */
const SELF_DELAY_S = 0.1;

/* THE SAFETY NET. Anything that has not been scrolled into view by now is
   shown anyway. Without this, a visitor who never scrolls, and more to the
   point a crawler that renders the page without scrolling, sees a document
   whose lower half sits at opacity zero. That is a bad trade on a site we are
   actively trying to get indexed. Eight seconds is longer than any real reader
   stares at a hero before moving, so in practice only machines ever hit it. */
const FALLBACK_MS = 8000;

export function startReveal(root: ParentNode = document): () => void {
  const noop = () => {};

  if (typeof window === "undefined") return noop;
  if (!("IntersectionObserver" in window)) return noop;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return noop;

  const sections = Array.from(root.querySelectorAll("section"));
  if (sections.length === 0) return noop;

  const targets: HTMLElement[] = [];

  const mark = (el: HTMLElement, delay: number) => {
    if (el.hasAttribute("data-rv")) return;
    el.setAttribute("data-rv", "");
    /* Whole milliseconds: 3 * 0.075 is not 0.225 in floating point, and a
       style attribute reading 0.22499999999999998s helps nobody debug. */
    const ms = Math.round(Math.min(delay, MAX_DELAY_S) * 1000);
    el.style.setProperty("--rv-d", `${ms}ms`);
    targets.push(el);
  };

  for (const section of sections) {
    /* data-rv-skip: the section is on screen at first paint and stays still,
       the way the reference's hero does. Only children that ask for it with
       data-rv-self move, and they move late, on purpose. */
    if (section.hasAttribute("data-rv-skip")) {
      section
        .querySelectorAll<HTMLElement>("[data-rv-self]")
        .forEach((el) => mark(el, SELF_DELAY_S));
      continue;
    }

    /* A section usually wraps everything in one container, and staggering a
       single child is not a stagger. Step inside it when it is there. */
    const scope =
      section.querySelector<HTMLElement>(":scope > .container") ??
      section.querySelector<HTMLElement>(":scope > .container-narrow") ??
      section;

    const children = Array.from(scope.children).filter(
      (el): el is HTMLElement => el instanceof HTMLElement,
    );

    for (const el of children) {
      /* data-rv-group: a grid of cards. The grid itself does not move; each
         card does, 75 ms after the one before it, which is the reference's
         row of three exactly. */
      if (el.hasAttribute("data-rv-group")) {
        Array.from(el.children)
          .filter((c): c is HTMLElement => c instanceof HTMLElement)
          .forEach((c, i) => mark(c, i * STEP_S));
        continue;
      }
      /* Everything else in the section is one unit, revealed when it
         arrives. No delay: the reference only staggers siblings in a row. */
      mark(el, 0);
    }
  }

  if (targets.length === 0) return noop;

  /* Only now does anything become invisible, and only because we know we can
     make it visible again. */
  document.documentElement.classList.add("rv-on");

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        el.classList.add("rv-in");
        /* One way only. An element that has arrived stays arrived, rather than
           replaying every time the reader scrolls back past it. */
        observer.unobserve(el);
        el.addEventListener(
          "animationend",
          () => el.classList.add("rv-done"),
          { once: true },
        );
      }
    },
    { rootMargin: ROOT_MARGIN, threshold: THRESHOLD },
  );

  for (const el of targets) observer.observe(el);

  const fallback = window.setTimeout(() => {
    for (const el of targets) {
      if (el.classList.contains("rv-in")) continue;
      el.classList.add("rv-in");
      observer.unobserve(el);
    }
  }, FALLBACK_MS);

  return () => {
    window.clearTimeout(fallback);
    observer.disconnect();
    document.documentElement.classList.remove("rv-on");
    for (const el of targets) {
      el.removeAttribute("data-rv");
      el.style.removeProperty("--rv-d");
      el.classList.remove("rv-in", "rv-done");
    }
  };
}
