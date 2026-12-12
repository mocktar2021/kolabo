/* Copy for the escrow argument on the landing page, registered at runtime as
   a resource bundle the way statsStrings.ts and safetyStrings.ts are, so
   i18n.ts stays the core app's copy rather than every feature's.

   WHY THIS BLOCK EXISTS AT ALL. Escrow is the one thing on this page a
   visitor has to believe, and until now the page only named it. A brand owner
   in Cotonou who has been burned once does not need the word, they need the
   sequence: who holds the money, when it moves, and what happens if the two
   sides disagree. That sequence is the argument, so it is written out in
   four steps rather than compressed into a feature card.

   EVERY CLAIM HERE IS ONE THE PRODUCT ALREADY MAKES. The money is held and
   then released, which is what the escrow statuses in the product are. The
   contract is signed by both parties. A dispute can be opened while the money
   is still held. Payout runs over Mobile Money or card. Nothing here promises
   a timescale, a guarantee or a recovery rate, because the product does not
   offer any of those and a brand that checks would find out.

   NO FIGURES, DELIBERATELY. The trust band above this block had invented
   counters once and they were removed for good reason. The argument works on
   sequence, not on numbers we cannot stand behind.

   THE PROBLEM COLUMN DESCRIBES THE MARKET, NOT A NAMED COMPETITOR. It is the
   informal arrangement that both sides already recognise, which is why it
   lands, and naming anybody would turn an argument into a complaint.

   THE HERO IN TWO LINES. The reference sets its headline as a white line over
   a tinted one. heroL1 and heroL2 are the same words as landing.heroA, heroAccent
   and heroB, cut at the comma instead of around one word, so the page says
   nothing it did not say before.

   THE PLATFORM STRIP STANDS WHERE THE REFERENCE PUTS CLIENT LOGOS. We have no
   clients to show and will not draw any. What is true is that search filters
   by platform, so the strip says exactly that and each name is a link to the
   filtered search. It does not claim anybody is on any of them.

   French first, like the other bundles: it is the pilot default and most of
   the open markets are francophone. */
import i18n from "../i18n";

const fr = {
  heroKicker: "Recherche. Contrat. Séquestre. Paiement.",
  heroL1: "Le marketing d'influence en Afrique,",
  heroL2: "de la recherche au paiement.",
  stripLabel: "Recherche par plateforme",

  kicker: "Le séquestre, en clair",
  title: "Une collaboration tient à une seule question : qui fait confiance en premier ?",
  sub: "Tant que la réponse est « l'un de vous deux », il y a toujours quelqu'un qui prend le risque seul. Kolabo répond autrement.",

  problemTag: "Sans plateforme",
  problemTitle: "Chacun prend le risque à son tour",
  problemNote: "L'accord tient sur la parole, et la parole ne tient pas toujours.",
  p1: "La marque envoie l'argent et espère que le contenu arrivera.",
  p2: "Ou le créateur travaille d'abord et espère être payé ensuite.",
  p3: "Le brief, le prix et les délais vivent dans une conversation.",
  p4: "Si ça se passe mal, il n'y a personne pour trancher.",
  toolsNote: "Et tout cela vit ici :",

  solutionTag: "Avec Kolabo",
  solutionTitle: "L'argent attend la livraison",
  solutionNote: "Personne ne fait confiance à personne. C'est la plateforme qui tient l'argent entre les deux.",
  s1t: "La marque paie sur Kolabo",
  s1d: "La somme quitte le compte de la marque, mais elle n'arrive pas encore chez le créateur.",
  s2t: "Le créateur voit que l'argent est bloqué",
  s2d: "Il commence à travailler en sachant que la somme existe déjà et qu'elle lui est destinée.",
  s3t: "La livraison se fait sur la plateforme",
  s3d: "Le contenu est remis contre un contrat signé des deux côtés, avec ce qui avait été convenu.",
  s4t: "Kolabo verse le créateur",
  s4d: "Par Mobile Money ou par carte. En cas de désaccord, un litige s'ouvre et l'argent reste bloqué.",
  solutionCta: "Créer un compte"
};

const en = {
  heroKicker: "Search. Contract. Escrow. Payment.",
  heroL1: "Influencer marketing in Africa,",
  heroL2: "from first search to final payment.",
  stripLabel: "Search by platform",

  kicker: "Escrow, in plain words",
  title: "A collaboration comes down to one question: who trusts the other first?",
  sub: "While the answer is one of the two of you, somebody is always carrying the risk alone. Kolabo answers it differently.",

  problemTag: "Without a platform",
  problemTitle: "Each side takes the risk in turn",
  problemNote: "The deal rests on someone's word, and a word does not always hold.",
  p1: "The brand sends the money and hopes the content arrives.",
  p2: "Or the creator does the work first and hopes to be paid after.",
  p3: "The brief, the price and the deadline live in a chat thread.",
  p4: "When it goes wrong, there is nobody to settle it.",
  toolsNote: "And all of it lives here:",

  solutionTag: "With Kolabo",
  solutionTitle: "The money waits for the delivery",
  solutionNote: "Neither side has to trust the other. The platform holds the money in between.",
  s1t: "The brand pays into Kolabo",
  s1d: "The amount leaves the brand's account, but it does not reach the creator yet.",
  s2t: "The creator sees the money is held",
  s2d: "They start work knowing the amount already exists and that it is theirs.",
  s3t: "The delivery happens on the platform",
  s3d: "The content is handed over against a contract both sides signed, for what was agreed.",
  s4t: "Kolabo pays the creator",
  s4d: "By Mobile Money or by card. If the two sides disagree, a dispute opens and the money stays held.",
  solutionCta: "Create an account"
};

i18n.addResourceBundle("fr", "translation", { meridian: fr }, true, true);
i18n.addResourceBundle("en", "translation", { meridian: en }, true, true);
