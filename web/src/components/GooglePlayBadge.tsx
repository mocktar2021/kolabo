/* Google's "Get it on Google Play" badge, linking to Kolabo Africa.

   THE ARTWORK IS GOOGLE'S AND IS USED AS SUPPLIED, the same rule as the App
   Store badge beside it: Google's badge guidelines allow it only unaltered.
   The two PNGs under public/badges are Google's own digital badges, English
   ("Get it on") and French ("Disponible sur"), chosen by the site language.

   SAME HEIGHT AS THE APP STORE BADGE. Google asks that its badge be no
   smaller than any other store badge shown with it, and Apple asks the same
   of its own, so the two share one height and the widths follow from it.
   These PNGs carry no transparent padding, so a height here is the height
   of the visible badge, exactly as for Apple's SVG. */
import { useTranslation } from "react-i18next";
import { GOOGLE_PLAY_URL } from "../lib/appStoreStrings";

export function GooglePlayBadge({ height = 40 }: { height?: number }) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage || i18n.language || "fr").startsWith("en") ? "en" : "fr";
  return (
    <a
      href={GOOGLE_PLAY_URL}
      target="_blank"
      rel="noopener noreferrer"
      style={{ display: "inline-block", lineHeight: 0, margin: height / 4 }}
    >
      <img
        src={`/badges/google-play-${lang}.png`}
        alt={t("appStore.playAlt")}
        height={height}
        style={{ height, width: "auto", display: "block" }}
      />
    </a>
  );
}
