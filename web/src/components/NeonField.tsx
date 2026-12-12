/* The coloured light behind a dark section.

   Three empty spans; motion.css does all the work. They carry no content on
   purpose: this is decoration, it says nothing a reader needs, so it is hidden
   from assistive technology and takes no pointer events.

   The section this sits in needs the neon-host class, which gives it a
   stacking context and clips the glow, and the content beside it needs
   fil-over so it paints above. Both already exist in the stylesheets.

   The teal variant leads with teal on the left and answers with indigo on the
   right. The indigo variant swaps them. Nothing else differs, so a page can
   use one at the top and the other at the bottom and still look like one
   thing. */

export type NeonVariant = "teal" | "indigo";

export function NeonField({ variant = "teal" }: { variant?: NeonVariant }) {
  return (
    <div
      className={variant === "indigo" ? "neon-wrap neon-indigo" : "neon-wrap"}
      aria-hidden="true"
    >
      <span className="neon-a" />
      <span className="neon-b" />
      <span className="neon-ring" />
    </div>
  );
}
