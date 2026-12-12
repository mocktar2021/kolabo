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

   The stagger is computed rather than written into the markup, so a section
   can gain or lose a card without anyone remembering to renumber delays. */

/* How far down each section's children the stagger walks before it stops
   growing. Past about a second the reader has started scrolling again and the
   late items just look broken. */
const STEP_S = 0.09;
const MAX_DELAY_S = 0.9;

/* Fire a little before the element is fully on screen, so the movement is
   finishing as the reader arrives rather than starting then. */
const ROOT_MARGIN = "0px 0px -12% 0px";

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

  for (const section of sections) {
    /* A section usually wraps everything in one container, and staggering a
       single child is not a stagger. Step inside it when it is there. */
    const scope =
      section.querySelector<HTMLElement>(":scope > .container") ??
      section.querySelector<HTMLElement>(":scope > .container-narrow") ??
      section;

    const children = Array.from(scope.children).filter(
      (el): el is HTMLElement => el instanceof HTMLElement,
    );

    children.forEach((el, i) => {
      if (el.hasAttribute("data-rv")) return;
      el.setAttribute("data-rv", "");
      el.style.setProperty("--rv-d", `${Math.min(i * STEP_S, MAX_DELAY_S)}s`);
      targets.push(el);
    });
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
    { rootMargin: ROOT_MARGIN, threshold: 0.05 },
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
