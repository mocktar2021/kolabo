import i18n from "../i18n";

/* The market an account sells in, on the account screen.

   REGISTERED AT RUNTIME, like googleStrings.ts beside it and for the reason
   that file gives: src/strings.ts is 60 KB and a four key change lands in it
   invisibly. The consequence is the same one, so it is worth repeating rather
   than cross-referencing: the screen that uses these keys must import this
   module FOR ITS SIDE EFFECT, or it renders the raw key at the reader. ONE
   MODULE DOES: screens/AccountScreen.tsx.

   SOMEBODY ELSE'S GROUP. `acct` is strings.ts's, so this adds keys to it
   rather than owning a namespace of its own, and addResourceBundle is called
   deep and overwrite. i18n.ts folds strings.ts in at init before any screen
   can import this file, so both groups exist before this module runs.

   THE SENTENCES ARE WEB'S, WORD FOR WORD, from web/src/lib/accountStrings.ts,
   where they are account.countryTitle, countryWhy, countrySave and
   countrySaved. The same row on the same account has to read the same whether
   somebody opened it in a browser or on a phone.

   WHY THE COPY EXISTS AT ALL, which is the part worth keeping. There are two
   country fields in front of a creator and nothing said which was which. This
   one is users.country_code, the market, and the ONLY country
   discovery.search_influencers filters on. The other is the city on the
   creator profile, stored as free text "City, CC", which reaches no search.
   Both were drawn under the word Pays, so a creator who was missing from a
   brand's results corrected the one that changes nothing and stayed missing.
   countryWhy is one sentence doing three jobs: what this field decides, what
   it is not, and why it asks for a proof.

   NO PROOF VARIANT, unlike emailWhyProof and phoneWhyProof in
   googleStrings.ts. Those exist because the original sentences named the
   password specifically, so an account that has never had one needed its own
   wording. "Une preuve que c'est bien vous" is true of both doors, so one
   sentence serves and ProofField decides which door it shows.

   NO LABEL FOR THE SELECT ITSELF. It reuses auth.country, which the register
   screen already draws, so this bundle adds four keys rather than five.

   French first, like the other bundles. */

const fr = {
  acct: {
    countryTitle: "Votre pays",
    countryWhy:
      "C'est votre marché, le pays sur lequel les marques vous filtrent quand elles cherchent un créateur. Ce n'est pas la ville indiquée sur votre profil, qui n'entre dans aucune recherche. Le modifier demande une preuve que c'est bien vous.",
    countrySave: "Enregistrer le pays",
    countrySaved: "Pays mis à jour. C'est désormais celui sur lequel les marques vous trouvent.",
  },
};

const en = {
  acct: {
    countryTitle: "Your country",
    countryWhy:
      "This is your market, the country brands filter on when they search for a creator. It is not the city on your profile, which reaches no search at all. Changing it costs proof that it is you.",
    countrySave: "Save the country",
    countrySaved: "Country updated. This is the one brands find you in now.",
  },
};

i18n.addResourceBundle("fr", "translation", fr, true, true);
i18n.addResourceBundle("en", "translation", en, true, true);
