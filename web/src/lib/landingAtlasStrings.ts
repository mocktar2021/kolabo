/* Copy that only the Atlas landing layout uses, registered at runtime as its
   own resource bundle the way statsStrings.ts is, so marketingStrings.ts stays
   the copy both landing layouts share.

   ONE STRING, AND IT IS A PLAIN FACT. The template this layout follows puts a
   small pill above the headline with a slogan in it. Ours says what the
   product is for and who it serves, and nothing that would need a figure,
   a client name or a date to stand behind it. Everything else on the Atlas
   page reuses the landing.* keys from marketingStrings.ts.

   French first, like the other bundles: it is the pilot default and three of
   the four open markets are francophone. */
import i18n from "../i18n";

const fr = {
  heroPill: "Créateurs et marques, sur une seule plateforme"
};

const en: typeof fr = {
  heroPill: "Creators and brands, on one platform"
};

i18n.addResourceBundle("fr", "translation", { atlas: fr }, true, true);
i18n.addResourceBundle("en", "translation", { atlas: en }, true, true);
