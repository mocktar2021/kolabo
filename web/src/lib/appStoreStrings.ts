/* The app's places in the App Store and on Google Play, and the words that
   go with the two badges that link to them.

   OWNS THE appStore.* GROUP OUTRIGHT, so it carries no ordering constraint in
   main.tsx and joins nothing anybody else owns.

   ONE ADDRESS, WITH NO COUNTRY IN IT. apps.apple.com/app/... without a
   storefront segment sends each visitor to the App Store of their own
   country, which matters on a site read in Benin, Togo, Cote d'Ivoire and
   Senegal as much as in the US. The id is the listing's own, as the App Store
   reports it for Kolabo Africa by Mocktar Technologies LLC.

   THE ALT TEXT IS THE BADGE'S OWN WORDING, in each language. The badge is an
   image of words, so the words are what a screen reader should say, and
   Apple's French badge reads "Télécharger dans l'App Store". */
import i18n from "../i18n";

export const APP_STORE_ID = "6830375189";
export const APP_STORE_URL = `https://apps.apple.com/app/kolabo-africa/id${APP_STORE_ID}`;

/* The Android app's Google Play listing, by its package name. The same
   address serves every country, so it needs no storefront either. */
export const GOOGLE_PLAY_ID = "com.kolaboafrica.app";
export const GOOGLE_PLAY_URL = `https://play.google.com/store/apps/details?id=${GOOGLE_PLAY_ID}`;

export const appStore_fr = {
  alt: "Télécharger dans l'App Store",
  playAlt: "Disponible sur Google Play"
};

export const appStore_en = {
  alt: "Download on the App Store",
  playAlt: "Get it on Google Play"
};

i18n.addResourceBundle("fr", "translation", { appStore: appStore_fr }, true, true);
i18n.addResourceBundle("en", "translation", { appStore: appStore_en }, true, true);
