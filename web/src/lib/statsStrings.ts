/* Copy for the admin statistics page, registered at runtime as a resource
   bundle the way safetyStrings.ts and socialStrings.ts are, so i18n.ts stays
   the core app's copy rather than every feature's.

   WRITTEN FOR ONE READER. This page is read by whoever runs the business, and
   the words are chosen so a figure cannot be misread as something it is not.
   Three places where that mattered:

   NOTHING IS CALLED A TOTAL WHEN IT IS NOT ONE. The money block is per
   currency and the copy never offers a sum, because adding XOF to anything
   else produces a number that is not money.

   AN EMPTY BLOCK SAYS SO IN WORDS. A page that renders 0 XOF before the first
   escrow has ever been funded is telling the founder the marketplace moved no
   money, when what happened is that no escrow exists yet. moneyEmpty and
   notRatedYet both exist to stop that.

   THE UNSWEPT COUNT IS WRITTEN AS AN ALARM. It is not a fact about creators.
   It is the gap between a rule and the sweep that enforces it, and the only
   thing that closes the gap is running the admin jobs, so the sentence names
   that rather than describing the number.

   THE STATUS WORDS BESIDE EACH COUNT ARE NOT TRANSLATED, and rawWords says so
   out loud. They are the database's own values, and inventing a second
   vocabulary for twenty statuses across five tables is how this page comes to
   disagree with the queues it links to.

   French first, like the other bundles: it is the pilot default and three of
   the four open markets are francophone. */
import i18n from "../i18n";

const fr = {
  title: "Statistiques de la plateforme",
  sub: "Ce que fait le marché, pas ce qu'il reste à traiter. Les files d'attente répondent à une autre question et vivent sur leurs propres pages.",
  asOf: "Chiffres arrêtés au {{when}}",
  refresh: "Actualiser",
  refreshing: "Actualisation...",
  rawWords: "Les mots à côté de chaque compte sont ceux de la base de données. Ils ne sont pas traduits, pour que cette page ne puisse pas contredire les files qu'elle cite.",
  staleAfterError: "Les chiffres ci-dessous sont les derniers qui ont pu être chargés.",
  none: "Aucun",

  moneyTitle: "Argent",
  moneyNote: "Un bloc par devise. Rien n'est additionné entre devises : la somme de deux monnaies n'est pas de l'argent.",
  moneyEmpty: "Aucun séquestre n'a encore été financé, il n'y a donc pas d'argent à présenter. Ce n'est pas un zéro.",
  held: "Sous séquestre",
  released: "Versé",
  refunded: "Remboursé",
  disputed: "En litige",
  commission: "Commission Kolabo",
  commissionNote: "Prélevée uniquement au versement, elle n'est donc rattachée à aucune des autres lignes.",
  escrowCount: "{{n}} séquestre(s)",

  growthTitle: "Croissance",
  usersTotal: "Comptes créés",
  usersVerified: "{{verified}} vérifiés sur {{total}}",
  signupsLast: "Inscriptions, {{days}} derniers jours",
  creatorsDiscoverable: "Créateurs visibles dans la recherche",
  creatorsDiscoverableNote: "Ceux qui ont au moins {{threshold}} offres actives. Les autres ont un compte, pas une vitrine.",
  brandsWithCampaign: "Marques ayant créé au moins une campagne",
  byRole: "Par rôle",
  byCountry: "Par pays",

  funnelTitle: "Parcours",
  funnelNote: "Des comptes, pas des pourcentages. Deux chiffres côte à côte valent mieux qu'un taux dont on ne peut plus demander la base.",
  campaigns: "Campagnes",
  campaignsDirect: "dont commandes directes",
  campaignsOpen: "dont ouvertes au tableau",
  invitations: "Invitations envoyées",
  proposals: "Propositions",
  ordersLive: "Commandes en attente de réponse",
  contracts: "Contrats",
  escrows: "Séquestres",
  unsweptTitle: "Commandes expirées non balayées : {{n}}",
  unsweptBody: "Leur délai est écoulé mais leur ligne dit encore « soumise ». Il n'y a pas d'ordonnanceur : rien ne les clôture tant que POST /admin/jobs/run n'est pas appelé. Les créateurs les voient déjà comme expirées.",
  unsweptClear: "Aucune commande expirée en attente de balayage.",

  trustTitle: "Confiance et sécurité",
  disputes: "Litiges",
  disputesOutOf: "{{n}} litige(s) sur {{escrows}} séquestre(s)",
  byStatus: "Par statut",
  byReason: "Par motif",
  reports: "Signalements",
  reviews: "Avis",
  reviewsRevealed: "{{revealed}} publiés sur {{total}}",
  averageStars: "Note moyenne des avis publiés : {{stars}}",
  notRatedYet: "Aucun avis publié pour le moment, il n'y a donc pas encore de note moyenne.",
  blocks: "Blocages entre comptes",
  verificationDocsPending: "Pièces d'identité en attente d'examen",
  socialAwaitingReview: "Comptes sociaux en attente d'examen",
  openDisputeQueue: "Ouvrir la file des litiges",
  openReportQueue: "Ouvrir la file des signalements"
};

const en = {
  title: "Platform statistics",
  sub: "What the marketplace is doing, not what is left to handle. The queues answer a different question and live on their own pages.",
  asOf: "Figures as of {{when}}",
  refresh: "Refresh",
  refreshing: "Refreshing...",
  rawWords: "The words beside each count are the database's own. They are not translated, so this page cannot disagree with the queues it links to.",
  staleAfterError: "The figures below are the last ones that loaded.",
  none: "None",

  moneyTitle: "Money",
  moneyNote: "One block per currency. Nothing is added across currencies, because the sum of two currencies is not money.",
  moneyEmpty: "No escrow has been funded yet, so there is no money to show. This is not a zero.",
  held: "Held in escrow",
  released: "Released",
  refunded: "Refunded",
  disputed: "In dispute",
  commission: "Kolabo commission",
  commissionNote: "Charged on release only, so it does not belong to any of the other lines.",
  escrowCount: "{{n}} escrow(s)",

  growthTitle: "Growth",
  usersTotal: "Accounts created",
  usersVerified: "{{verified}} verified of {{total}}",
  signupsLast: "Signups, last {{days}} days",
  creatorsDiscoverable: "Creators visible in search",
  creatorsDiscoverableNote: "The ones with at least {{threshold}} active packages. The rest have an account, not a storefront.",
  brandsWithCampaign: "Brands that have created at least one campaign",
  byRole: "By role",
  byCountry: "By country",

  funnelTitle: "Funnel",
  funnelNote: "Counts, not percentages. Two figures side by side beat a rate whose denominator you can no longer ask for.",
  campaigns: "Campaigns",
  campaignsDirect: "of which direct orders",
  campaignsOpen: "of which open to the board",
  invitations: "Invitations sent",
  proposals: "Proposals",
  ordersLive: "Orders awaiting an answer",
  contracts: "Contracts",
  escrows: "Escrows",
  unsweptTitle: "Lapsed orders not swept: {{n}}",
  unsweptBody: "Their window has closed but their row still says submitted. There is no scheduler: nothing closes them until POST /admin/jobs/run is called. Creators already see them as expired.",
  unsweptClear: "No lapsed order is waiting to be swept.",

  trustTitle: "Trust and safety",
  disputes: "Disputes",
  disputesOutOf: "{{n}} dispute(s) across {{escrows}} escrow(s)",
  byStatus: "By status",
  byReason: "By reason",
  reports: "Reports",
  reviews: "Reviews",
  reviewsRevealed: "{{revealed}} revealed of {{total}}",
  averageStars: "Average stars across revealed reviews: {{stars}}",
  notRatedYet: "No review has been revealed yet, so there is no average to show.",
  blocks: "Blocks between accounts",
  verificationDocsPending: "Identity documents awaiting review",
  socialAwaitingReview: "Social accounts awaiting review",
  openDisputeQueue: "Open the dispute queue",
  openReportQueue: "Open the report queue"
};

i18n.addResourceBundle("fr", "translation", { stats: fr }, true, true);
i18n.addResourceBundle("en", "translation", { stats: en }, true, true);
