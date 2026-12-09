/* Apple's "Download on the App Store" badge, linking to Kolabo Africa.

   THE ARTWORK IS APPLE'S AND IS USED AS SUPPLIED. Apple's marketing
   guidelines allow the badge only unaltered: no recolouring, no redrawing, no
   other words set inside it. So the two files under public/badges are Apple's
   own black badges, the English one as developer.apple.com serves it and the
   French one from Apple's localised set, and this component only chooses
   between them and sets a height. The guidelines also ask for a localised
   badge where the page is localised, which is why the French site gets the
   French badge rather than the English one.

   HEIGHT, NOT WIDTH. The two badges have the same height and different widths
   (the French wording is longer), so sizing by height keeps them identical in
   weight and lets the width follow. Apple's minimum on screen is 40 px, which
   is the default here. The margin is the clear space Apple asks for around
   the badge, a quarter of its height.

   A PLAIN ANCHOR, NOT A react-router Link, because it leaves the site, and
   rel="noopener" because it opens a new tab. */
import { useTranslation } from "react-i18next";
import { APP_STORE_URL } from "../lib/appStoreStrings";

export function AppStoreBadge({ height = 40 }: { height?: number }) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage || i18n.language || "fr").startsWith("en") ? "en" : "fr";
  return (
    <a
      href={APP_STORE_URL}
      target="_blank"
      rel="noopener noreferrer"
      style={{ display: "inline-block", lineHeight: 0, margin: height / 4 }}
    >
      <img
        src={`/badges/app-store-${lang}.svg`}
        alt={t("appStore.alt")}
        height={height}
        style={{ height, width: "auto", display: "block" }}
      />
    </a>
  );
}
