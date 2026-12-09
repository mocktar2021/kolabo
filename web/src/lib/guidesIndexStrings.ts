/* THE WORDS ON /guides, THE INDEX OF THE THREE EBOOKS, AND ONLY ITS WORDS.
   The outline lives in pages/GuidesIndex.tsx, exactly as the landing pages
   keep theirs in pages/GuideLanding.tsx and their sentences in
   lib/guideLandingStrings.ts. Owns the guidesIndex.* group outright, so it
   carries no ordering constraint in main.tsx.

   WHY THIS PAGE EXISTS AT ALL. The three landing pages shipped with nothing
   linking to them: no index, no footer entry, no mention on a positioning
   page. Each one was reachable only by typing its slug, which means the ads
   and the social posts that were meant to point at them were the only way in
   and a visitor who arrived anywhere else on the site could not find them.
   This group is the copy for the one page whose whole job is to send somebody
   one click further.

   NO GUIDE TITLE IS WRITTEN IN THIS FILE, deliberately. Each guide already
   has its title in both languages in lib/guideLandingStrings.ts, which is
   also the string the mail subject uses on the server
   (app/modules/guides/assets.py), and a second copy here is a second place
   for a renamed guide to be renamed in one of two. The page renders
   guideLanding.<ns>.title for the link and the sentence below from this file,
   so what lives here is the one line of description and nothing else.

   ONE LINE PER GUIDE, AND IT DESCRIBES THE CONTENTS. Not what the guide will
   do for the reader, not how many people have read it. A landing page follows
   immediately and carries two sentences of its own, so anything more than
   "here is what is in it" is said twice in two clicks.

   NO STATISTIC ABOUT KOLABO, like every other bundle on these pages: no
   creator count, no campaign count, no download count. There is no figure in
   this product's copy that the product cannot stand behind.

   THE FOUR MARKETS ARE NAMED IN ONE DESCRIPTION AND NOWHERE ELSE, which is
   the one place this file departs from the rule lib/guideLandingStrings.ts
   states at length. That rule is about Kolabo's footprint, which belongs in
   lib/countries.ts and the payment gateway rather than in marketing copy that
   goes stale the day a market opens. This is a different fact: the TikTok
   guide is written about four named markets, its own cover page names them,
   and which brand tools work where is the whole subject of the thing. A
   reader deciding whether to spend an address on it needs to know whether it
   is about their country. The other two descriptions name no country, because
   neither guide is about a particular one.

   NO EM DASH AND NO EN DASH, like every other bundle: punctuation.test.ts
   walks web/src and reads the string literals.

   APOSTROPHES ARE PLAIN ASCII AND A FRENCH COLON TAKES AN ORDINARY SPACE,
   both matching lib/guideLandingStrings.ts, which is the file this one is
   written beside. lib/sitePageStrings.ts uses a no-break space before its
   colons and says so; the directory has both conventions and the one thing
   that matters is that a file does not mix them. */
import i18n from "../i18n";

const fr = {
  title: "Guides gratuits",
  /* The line at the foot of each card. It is the card's affordance, so it has
     to be a verb, and it has to be the verb the next page actually offers:
     clicking does not open a PDF, it opens a page with one field on it that
     sends you one. "Ouvrir le guide" would be a small lie told three times.
     Not "Guide gratuit" either, which this page has already said in its own
     title and again in the line under it. */
  cta: "Recevoir ce guide",
  /* What the page is, in one line, and it has to carry the three facts
     somebody wants before clicking: how many, what format, and what happens
     on the page they are about to open. */
  sub: "Trois guides gratuits, chacun un fichier PDF lisible sur téléphone. Ouvrez celui qui vous concerne, laissez votre adresse e-mail, et le lien vous est envoyé.",

  tiktokBrands: "Quels outils TikTok pour les marques fonctionnent au Bénin, au Togo, en Côte d'Ivoire et au Sénégal, lesquels n'y sont pas accessibles, et comment fixer un prix et briefer un créateur sur place.",
  campaignPlaybook: "Une première campagne d'influence du début à la fin, de l'objectif que vous fixez jusqu'au moment où vous mesurez ce qu'elle a donné.",
  creatorProfile: "Ce qu'une marque voit en ouvrant votre vitrine, champ par champ, et comment en faire un profil qui donne envie de vous réserver.",

  /* THE ARTICLES, below the ebooks. Read on the page, no address asked, so
     the affordance is "Lire", not "Recevoir". */
  articlesTitle: "Articles",
  articlesSub: "À lire directement sur le site, sans laisser d'adresse.",
  articleCta: "Lire l'article",
  influenceursAuBenin: "Tarifs observés en XOF, grille de vérification, modèle de brief à copier et mesure des résultats pour travailler avec un influenceur au Bénin."
};

const en = {
  title: "Free guides",
  cta: "Get this guide",
  sub: "Three free guides, each one PDF file that reads on a phone. Open the one that applies to you, leave your email address, and the link is sent to you.",

  tiktokBrands: "Which TikTok brand tools work in Benin, Togo, Cote d'Ivoire and Senegal, which ones do not, and how to price and brief a creator there.",
  campaignPlaybook: "A first influencer campaign from end to end, from the objective you set to the moment you measure what it did.",
  creatorProfile: "What a brand sees when it opens your storefront, field by field, and how to make one worth booking.",

  articlesTitle: "Articles",
  articlesSub: "Read them right here on the site, with no address to leave.",
  articleCta: "Read the article",
  influenceursAuBenin: "Written in French: observed rates in XOF, a vetting checklist, a brief to copy and how to measure results when working with an influencer in Benin."
};

i18n.addResourceBundle("fr", "translation", { guidesIndex: fr }, true, true);
i18n.addResourceBundle("en", "translation", { guidesIndex: en }, true, true);
