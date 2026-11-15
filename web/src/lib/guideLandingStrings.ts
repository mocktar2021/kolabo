/* THE GUIDE LANDING PAGES AND THE UNSUBSCRIBE PAGE, AND ONLY THEIR WORDS.
   The outline lives in pages/GuideLanding.tsx and pages/Unsubscribe.tsx,
   exactly as the user guide keeps its outline in pages/Guide.tsx and its
   sentences in lib/guideStrings.ts. Owns the guideLanding.* group outright,
   including the unsub.* section nested inside it, so it carries no ordering
   constraint in main.tsx.

   WHY THE UNSUBSCRIBE COPY IS IN THIS FILE AND NOT ITS OWN. It is the other
   end of the same mechanism: the only thing that ever links to /unsubscribe
   is a mail sent by the form on these landing pages, and the promise made
   under that form ("every message carries a link to stop") is kept by that
   page. Two files would let one of them be rewritten without the other, and
   the pair is a single undertaking to a reader.

   WRITTEN AGAINST THE CODE, NOT AGAINST THE BRIEF, which is the rule
   guideStrings.ts is held to and the reason several of these sentences are
   narrower than a marketing page would write them:

   THE CONFIRMATION DOES NOT SAY A MAIL WAS SENT, and that is the most
   considered sentence in this file. POST /guides/request answers exactly the
   same body for an address that was mailed and for an address on the
   suppression list, and that identical answer is the whole security property
   of the endpoint rather than an implementation detail: two answers would
   turn a public form into a way of checking whether a stranger is on our
   marketing list, one address at a time. So the client genuinely does not
   know whether anything was sent, and copy that implied it did would leak
   through the interface what the API refuses to leak. The same discipline the
   password reset flow follows on the login screen, for the same reason, and
   its wording ("if that address is registered") is the precedent.

   NO STATISTIC ABOUT KOLABO ANYWHERE. Not a creator count, not a campaign
   count, not a number of brands. There is no figure in this product's copy
   that the product cannot stand behind, and a landing page is exactly where
   the first invented one would appear.

   NO COUNTRY LIST EITHER, even though a guide about West Africa invites one.
   The markets a reader can actually transact in are the ones money can move
   to, which is lib/countries.ts and the payment gateway, and a list typed
   into marketing copy goes stale the day a market opens or closes. The
   guides' own subject is the region, which is what these sentences say.

   THE FILE FORMAT IS STATED BECAUSE IT IS A PROMISE THAT CAN BE KEPT. It is
   a PDF, it is free, and it reads on a phone, which is the whole of what
   somebody wants to know before typing an address. The mail that follows
   says the same three things, in app/modules/guides/service.py.

   THE LANGUAGE NOTE IS NOT DECORATION. The form sends the language this page
   is being read in, and the backend refuses anything it does not publish
   rather than quietly substituting the other one: a reader who asked for
   English and received French would assume the English does not exist. So
   the page says which edition is about to be sent and where the switch is,
   because the only way to change it is the FR/EN control in the header.

   THE BULLETS ARE THE EBOOK'S OWN CONTENTS LIST, NOT A COPYWRITER'S. Each
   guide ships with a "what you will learn" list in its source front matter
   (ebooks/kol174, kol175, kol176), and the five bullets per guide below are
   five of those entries, shortened to fit a line and nothing more. That is a
   rule rather than a preference: a landing page promising something the PDF
   does not deliver is the one marketing lie a reader finds out about, and
   they find out after spending the address. Shortening may drop a clause; it
   may not add a claim. Five rather than all seven or ten because the list is
   read standing up on a phone, and the sixth bullet is the one nobody reads.

   FIVE PER GUIDE, ALWAYS, which is what lets pages/GuideLanding.tsx render
   them from a fixed list of keys instead of counting. A guide with four good
   bullets and one weak one should have the weak one rewritten from its own
   contents list, not dropped: a page with four and a page with five side by
   side on /guides look like one of them is unfinished.

   NO EM DASH AND NO EN DASH, like every other bundle: punctuation.test.ts
   walks web/src and reads the string literals.

   APOSTROPHES ARE PLAIN ASCII, matching lib/guideStrings.ts, which is the
   file this one is written beside. lib/notFoundStrings.ts uses the curly form
   and says so; this directory has both conventions and the one thing that
   matters is that a file does not mix them. */
import i18n from "../i18n";

const fr = {
  /* The form, and the words around it. Shared by all three landing pages:
     only the title, the two sentences and the five bullets change per guide. */
  /* The kicker over the title. Two words, because it is read as a label and
     not as a sentence, and it says the one thing that decides whether the
     rest of the page gets read at all. The longer version of the same promise
     is `free` below, under the form, where somebody about to type an address
     wants the detail. */
  kicker: "Guide gratuit",
  /* The byline at the foot of the drawn cover, beside the site address. The
     only words on that cover written for it: the title and the sentence
     under the rule are this guide's own, the pill is `kicker` above, and the
     wordmark is a wordmark. It is a credit on a title page, so it is two
     words and names the publisher, and it is printed on the artwork in
     pages/GuideLanding.tsx. */
  coverFrom: "Par Kolabo",
  free: "Guide gratuit. Un fichier PDF, lisible sur téléphone.",
  languageNote: "Vous lisez cette page en français, et c'est la version française du guide qui vous sera envoyée. Pour l'anglais, choisissez EN en haut de la page.",
  emailLabel: "Votre adresse e-mail",
  submit: "Recevoir le guide",
  working: "Envoi en cours",
  /* One field and nothing else, so this is the only place the page explains
     what the address is for. It has to carry three facts and no more: what
     arrives now, what may arrive later, and how to stop it. */
  consent: "Nous vous envoyons le lien du guide, puis de temps en temps des nouvelles de Kolabo. Chaque message contient un lien pour vous désinscrire en un clic.",
  privacy: "Politique de confidentialité",
  /* See the note at the top of this file: the page does not know whether a
     mail went out, so it does not say that one did. */
  sentTitle: "C'est noté.",
  sent: "Si cette adresse reçoit nos e-mails, le lien y arrive dans un instant. Regardez vos courriers indésirables s'il se fait attendre.",

  tiktokBrands: {
    title: "TikTok pour les marques en Afrique de l'Ouest",
    body1: "Comment une marque travaille sur TikTok dans la région : ce qui s'y regarde, ce qu'un créateur local sait produire, et ce qu'il faut préparer avant de lancer.",
    body2: "Écrit pour une marque qui n'a jamais commandé de contenu TikTok et qui veut savoir quoi demander, et à qui.",
    bullets: [
      "Quels outils TikTok pour les marques fonctionnent dans ces quatre pays, et lesquels non",
      "Comment rédiger un brief à partir duquel un créateur peut réellement tourner",
      "Comment fixer un prix juste en FCFA quand aucun barème public n'existe",
      "Comment reconnaître une audience achetée avec un simple profil public",
      "Comment fonctionnent le contrat, le séquestre et le versement Mobile Money sur Kolabo"
    ]
  },

  campaignPlaybook: {
    title: "Réussir une campagne d'influence en Afrique de l'Ouest",
    body1: "Le déroulé complet d'une campagne, du brief au paiement : fixer un objectif, choisir les créateurs, écrire noir sur blanc ce qui est attendu, puis vérifier le travail livré.",
    body2: "Les points où une campagne déraille le plus souvent sont traités un par un : un brief trop vague, un prix négocié à l'oral, un délai que personne n'a écrit.",
    bullets: [
      "Fixer un objectif que vous pourrez vérifier, au lieu d'un objectif qui fait plaisir",
      "Écrire un brief qu'un créateur peut chiffrer sans vous rappeler trois fois",
      "Construire un budget en francs CFA quand aucun barème public n'existe",
      "Mettre par écrit les sept points à régler avant que quiconque commence",
      "Mesurer le résultat avec les chiffres dont vous disposez vraiment"
    ]
  },

  creatorProfile: {
    title: "Le profil qu'une marque réserve",
    body1: "Ce qu'une marque regarde vraiment sur un profil de créateur, et comment présenter votre audience, vos contenus et vos tarifs pour être retenu.",
    body2: "Écrit pour un créateur qui reçoit peu de propositions et qui veut comprendre ce qui manque à son profil.",
    bullets: [
      "Ce qu'une marque voit exactement en ouvrant votre vitrine, et dans quel ordre",
      "Les trois conditions qui décident si vous apparaissez dans la recherche",
      "Comment écrire un titre et une bio que les filtres des marques retrouvent",
      "Comment construire vos trois premières offres, avec le prix plancher qui s'applique",
      "Ce que connecter un compte Facebook ou TikTok prouve, et ce qu'il ne prouve pas"
    ]
  },

  unsub: {
    title: "Désinscription",
    working: "Un instant",
    /* THE SAME SENTENCE WHATEVER HAPPENED, which is the page's whole job. See
       pages/Unsubscribe.tsx: the endpoint answers identically for a good
       token, a wrong one and an address that was never on the list, because
       "that address was not on our list" answers a question the asker is not
       entitled to ask. The conditional opening is what lets one sentence be
       true in all three cases. */
    done: "Si cette adresse était inscrite à nos messages marketing, elle en est retirée.",
    scope: "Les messages qui portent sur un contrat, un paiement ou votre compte Kolabo ne sont pas concernés : ceux-là continuent d'arriver tant que vous avez un compte.",
    /* No address to send, so nothing was called. Worth its own sentence
       rather than folded into the one above: somebody who believes they have
       unsubscribed and has not is somebody who will report the next message
       as spam. */
    broken: "Ce lien de désinscription est incomplet. Rouvrez-le depuis le message que vous avez reçu, en cliquant le lien en entier.",
    home: "Aller à l'accueil"
  }
};

const en = {
  kicker: "Free guide",
  coverFrom: "From Kolabo",
  free: "A free guide. One PDF file, and it reads on a phone.",
  languageNote: "You are reading this page in English, so the English edition is the one you will be sent. For French, choose FR at the top of the page.",
  emailLabel: "Your email address",
  submit: "Send me the guide",
  working: "Sending",
  consent: "We send you the link to the guide, then news from Kolabo from time to time. Every message carries a one click link to stop them.",
  privacy: "Privacy policy",
  sentTitle: "Got it.",
  sent: "If this address receives our emails, the link is on its way. Look in your spam folder if it takes a while.",

  tiktokBrands: {
    title: "TikTok for Brands in West Africa",
    body1: "How a brand works on TikTok in this region: what gets watched, what a local creator can actually produce, and what to prepare before launching.",
    body2: "Written for a brand that has never commissioned TikTok content and wants to know what to ask for, and who to ask.",
    bullets: [
      "Which TikTok brand tools work in these four countries, and which do not",
      "How to write a brief a creator can actually shoot from",
      "How to arrive at a fair price in XOF when no public rate card exists",
      "How to spot a bought audience from a public profile alone",
      "How a contract, an escrow and a Mobile Money payout work on Kolabo"
    ]
  },

  campaignPlaybook: {
    title: "How to Run an Outstanding Influencer Campaign",
    body1: "A campaign from brief to payment: setting one objective, choosing the creators, writing down exactly what is expected, then checking the work that comes back.",
    body2: "It takes the places a campaign usually comes apart one at a time: a vague brief, a price agreed out loud, a deadline nobody wrote down.",
    bullets: [
      "How to set one objective you can actually check, instead of three you cannot",
      "How to write a brief a creator can price without ringing you back",
      "How to build a budget in CFA francs when no public rate card exists",
      "The seven things to agree in writing before anyone starts work",
      "How to tell afterwards whether it worked, from numbers you already have"
    ]
  },

  creatorProfile: {
    title: "The Profile a Brand Will Book",
    body1: "What a brand really looks at on a creator profile, and how to present your audience, your work and your rates so that you get booked.",
    body2: "Written for a creator who gets few offers and wants to understand what their profile is missing.",
    bullets: [
      "Exactly what a brand sees when it opens your storefront, and in what order",
      "The three things that decide whether you appear in search at all",
      "How to write a headline and a bio a brand's filters can actually find",
      "How to build your first three packages, with the price floor that applies",
      "What connecting a Facebook or TikTok account proves, and what it does not"
    ]
  },

  unsub: {
    title: "Unsubscribe",
    working: "One moment",
    done: "If this address was on our marketing list, it has been taken off.",
    scope: "Messages about a contract, a payment or your Kolabo account are not affected: those keep arriving for as long as you have an account.",
    broken: "This unsubscribe link is incomplete. Open it again from the message you received, following the whole link.",
    home: "Go to the home page"
  }
};

i18n.addResourceBundle("fr", "translation", { guideLanding: fr }, true, true);
i18n.addResourceBundle("en", "translation", { guideLanding: en }, true, true);
