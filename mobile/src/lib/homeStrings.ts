import i18n from "../i18n";

/* Copy for the Home tab, which until now had three sentences and a button.

   REGISTERED AT RUNTIME, like paymentStrings.ts, packageStrings.ts and
   parityStrings.ts, and for the same reason: src/strings.ts is 60 KB and a
   ten-key change lands in it invisibly. The consequence is the thing to
   remember, so it is stated here as it is there: DashboardScreen must import
   this module FOR ITS SIDE EFFECT or it renders the raw keys at the reader.

   DELIBERATELY SHORT, BECAUSE MOST OF THE SCREEN'S WORDS ALREADY EXIST. Home
   is a set of pointers at screens that are already named and already
   translated, so it borrows their names rather than inventing synonyms:
   profile.title, biz.title, earn.title, spend.title, contract.listTitle,
   board.title, discover.title, invitation.title, campaign.new. Two labels for
   one destination is how an app starts calling the same screen two things.

   THE CREATOR CHECKLIST BORROWS THE PROFILE SCREEN'S OWN WORDING, which is
   the part worth defending. profile.checkBio, profile.checkCategories,
   profile.checkPricing, profile.checkBirthDate and profile.checkPartyDetails
   are the five rows the profile screen's Go live panel already shows, and
   profile.live and profile.notLive are its two verdicts. Home asking the same
   question in different words would read as a second, slightly different
   rule, and a creator who satisfied one list and not the other would have no
   way to tell which was true. There is exactly one rule, so there is exactly
   one set of sentences for it.

   ONE SNAG INHERITED WITH THEM, and it is not introduced here.
   profile.checkPricing spells the threshold out as a word ("Trois packs
   actifs" / "Three active packages") while MIN_LIVE_PACKAGES in lib/pricing.ts
   is the number the rule actually runs on. Home renders the count beside that
   row as "{{n}} / {{min}}" from the constant, so the figure stays true if the
   rule moves, but the sentence would not. Fixing that means interpolating
   {{min}} into profile.checkPricing in strings.ts, in the group that owns it,
   and it is a separate change from this one.

   French first, like the other runtime bundles: three of the four open
   markets are francophone and French is the pilot default. */

const fr = {
  /* Heading for the one card that is about the reader rather than about the
     product: things that stop moving until they do something. */
  needsYou: "Ce qui vous attend",
  allClear: "Rien ne vous attend. Tout est à jour.",

  /* Four rows, each a label with its own count rendered beside it rather than
     interpolated into the sentence. That is not a style choice: "1 contrats à
     signer" is wrong in French and in English, and a label with a figure next
     to it is right at every count without a plural rule per language. */
  rowOrders: "Commandes à répondre",
  rowBriefs: "Briefs à chiffrer",
  rowSign: "Contrats à signer",
  rowFund: "Contrats à financer",

  /* Counts that do sit inside a sentence, phrased so the number can be
     anything. "Packs actifs : 1" reads correctly; "1 packs actifs" does not. */
  packsActive: "Packs actifs : {{n}}",
  campaignsRunning: "Campagnes en cours : {{n}}",

  /* Said in place of a figure when that one request failed, so a card never
     answers "zero" to a question it could not ask. A creator told they have
     earned nothing when the earnings call timed out would be reading a
     falsehood, and on these networks a timed-out call is ordinary. */
  unavailable: "Impossible de charger cette partie pour l'instant.",
  noMoney: "Aucun montant pour l'instant.",

  shortcuts: "Raccourcis",
};

const en = {
  needsYou: "Waiting for you",
  allClear: "Nothing is waiting for you. You are up to date.",

  rowOrders: "Orders to answer",
  rowBriefs: "Briefs to price",
  rowSign: "Contracts to sign",
  rowFund: "Contracts to fund",

  packsActive: "Active packages: {{n}}",
  campaignsRunning: "Campaigns running: {{n}}",

  unavailable: "This part could not be loaded right now.",
  noMoney: "No amounts yet.",

  shortcuts: "Shortcuts",
};

i18n.addResourceBundle("fr", "translation", { home: fr }, true, true);
i18n.addResourceBundle("en", "translation", { home: en }, true, true);
