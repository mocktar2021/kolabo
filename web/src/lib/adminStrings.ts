/* Admin strings, registered as a resource bundle like every other section of
   the app. Bilingual for the same reason the rest is: the pilot desk is in
   Cotonou and the operator reads French. */
import i18n from "../i18n";

const fr = {
  disputesTitle: "File des litiges",
  disputesSub:
    "Les cas dont la fenêtre de réponse est close viennent en premier, du plus ancien au plus récent.",
  empty: "Aucun litige à traiter.",
  brand: "Marque",
  creator: "Créateur",
  unnamed: "Sans nom",
  messages: "{{n}} message(s)",
  openedAgo: "Ouvert il y a {{age}}",
  ageDays: "{{n}} j",
  ageHours: "{{n}} h",
  openCase: "Ouvrir le cas",
  closeCase: "Fermer",
  resolveTitle: "Trancher",
  released: "Libéré au créateur",
  refunded: "Remboursé à la marque",
  /* The remainder is the whole safety mechanism made visible. The server
     refuses a split that does not add up exactly, so the form shows what is
     still unallocated instead of letting somebody discover it as a 400. */
  remainder: "Reste à répartir : {{n}} {{currency}}",
  balanced: "Les deux montants couvrent exactement le séquestre.",
  fullRelease: "Tout libérer",
  fullRefund: "Tout rembourser",
  note: "Note de décision",
  notePlaceholder: "Ce qui a été décidé et pourquoi. Les deux parties la liront.",
  submit: "Enregistrer la décision",
  /* Said next to the figures because the split changes the fee. */
  commission: "Commission ({{pct}} %) : {{n}} {{currency}}",
  netToCreator: "Le créateur reçoit {{n}} {{currency}}",

  /* ---- The report queue ---- */
  reportsTitle: "File des signalements",
  reportsSub: "Les plus récents en premier. Chaque ligne indique qui a été signalé, par qui, pourquoi, et depuis combien de temps.",
  reportsEmpty: "Aucun signalement à traiter.",
  reportsEmptyFiltered: "Aucun signalement dans cet état.",
  filterOpen: "Ouverts",
  filterReviewed: "Traités",
  filterDismissed: "Écartés",
  filterAll: "Tous",
  statusOpen: "Ouvert",
  statusReviewed: "Traité",
  statusDismissed: "Écarté",
  reportedAgo: "Signalé il y a {{age}}",
  reportedBy: "Signalé par {{name}}",
  targetUser: "Compte signalé",
  targetCampaign: "Campagne signalée",
  targetMessage: "Message signalé",
  /* Said rather than left blank: a row whose target has no name is not a
     broken row, and an admin should not wonder whether the page failed. */
  targetGone: "Plus de nom disponible. L'identifiant reste ci-dessous.",
  openProfile: "Ouvrir le profil",
  detailsTitle: "Ce que la personne a écrit",
  noDetails: "Aucun détail ajouté.",
  markReviewed: "Traité",
  dismissReport: "Écarter",
  resolving: "Enregistrement...",
  /* The one thing an admin has to know before pressing either button: the
     two look different here and are identical to the person who reported.
     See resolve_report in trust_safety/service.py for why. */
  reportDecisionHint:
    "Dans les deux cas, la personne qui a signalé apprend seulement que le cas est clos, jamais ce qui a été décidé.",
  /* ---- Jobs stalled by a block ---- */
  blockedTitle: "Travaux à l'arrêt après un blocage",
  blockedSub:
    "L'argent est toujours chez Kolabo et les deux parties ne se parlent plus. Écrivez aux deux pour les aider à clôturer.",
  blockedByBusiness: "La marque a bloqué le créateur",
  blockedByCreator: "Le créateur a bloqué la marque",
  blockedByBoth: "Chacun a bloqué l'autre",
  blockedHeld: "Fonds retenus",
  blockedDisputed: "Litige ouvert",
  blockedAgo: "Bloqué il y a {{age}}",
  blockedReason: "Motif indiqué : {{reason}}",
  blockedContract: "Contrat {{id}}",
  /* ---- Reading a reported message ---- */
  readMessage: "Lire le message",
  hideMessage: "Masquer le message",
  messageWindowNote:
    "Vous voyez les messages autour de celui qui a été signalé, pas toute la conversation. Chaque consultation est enregistrée.",
  messageBetween: "Entre {{a}} et {{b}}",
  messageMoreBefore: "Des messages plus anciens existent et ne sont pas affichés.",
  messageMoreAfter: "La conversation continue après ce qui est affiché.",
  commissionHint:
    "La commission ne porte que sur la part libérée : les frais suivent le travail."
};

const en = {
  disputesTitle: "Dispute queue",
  disputesSub: "Cases whose response window has closed come first, oldest first.",
  empty: "Nothing in the queue.",
  brand: "Brand",
  creator: "Creator",
  unnamed: "Unnamed",
  messages: "{{n}} message(s)",
  openedAgo: "Opened {{age}} ago",
  ageDays: "{{n}} d",
  ageHours: "{{n}} h",
  openCase: "Open the case",
  closeCase: "Close",
  resolveTitle: "Decide",
  released: "Released to the creator",
  refunded: "Refunded to the brand",
  remainder: "Still to allocate: {{n}} {{currency}}",
  balanced: "The two amounts cover the escrow exactly.",
  fullRelease: "Release everything",
  fullRefund: "Refund everything",
  note: "Decision note",
  notePlaceholder: "What was decided and why. Both parties will read it.",
  submit: "Record the decision",
  commission: "Commission ({{pct}} %): {{n}} {{currency}}",
  netToCreator: "The creator receives {{n}} {{currency}}",

  /* ---- The report queue ---- */
  reportsTitle: "Report queue",
  reportsSub: "Newest first. Each row says who reported whom, why, and how long ago.",
  reportsEmpty: "Nothing to look at.",
  reportsEmptyFiltered: "No reports in this state.",
  filterOpen: "Open",
  filterReviewed: "Acted on",
  filterDismissed: "Dismissed",
  filterAll: "All",
  statusOpen: "Open",
  statusReviewed: "Acted on",
  statusDismissed: "Dismissed",
  reportedAgo: "Reported {{age}} ago",
  reportedBy: "Reported by {{name}}",
  targetUser: "Reported account",
  targetCampaign: "Reported campaign",
  targetMessage: "Reported message",
  targetGone: "No name available any more. The id is below.",
  openProfile: "Open the profile",
  detailsTitle: "What the reporter wrote",
  noDetails: "No details were added.",
  markReviewed: "Acted on",
  dismissReport: "Dismiss",
  resolving: "Saving...",
  reportDecisionHint:
    "Either way, the person who reported learns only that the case closed and never what was decided.",
  /* ---- Jobs stalled by a block ---- */
  blockedTitle: "Jobs at a standstill after a block",
  blockedSub:
    "Kolabo still holds the money and the two parties have stopped speaking. Write to both and help them close it out.",
  blockedByBusiness: "The brand blocked the creator",
  blockedByCreator: "The creator blocked the brand",
  blockedByBoth: "Each blocked the other",
  blockedHeld: "Funds held",
  blockedDisputed: "Dispute open",
  blockedAgo: "Blocked {{age}} ago",
  blockedReason: "Reason given: {{reason}}",
  blockedContract: "Contract {{id}}",
  /* ---- Reading a reported message ---- */
  readMessage: "Read the message",
  hideMessage: "Hide the message",
  messageWindowNote:
    "You are seeing the messages around the reported one, not the whole conversation. Every read is recorded.",
  messageBetween: "Between {{a}} and {{b}}",
  messageMoreBefore: "Older messages exist and are not shown.",
  messageMoreAfter: "The conversation continues after what is shown.",
  commissionHint:
    "Commission is charged on the released part only: the fee follows the work."
};

/* The one nav label this bundle owns. It joins the nav.* group i18n.ts owns,
   which is the reason main.tsx imports this file after "./i18n":
   addResourceBundle deep-merges, so the key joins that group rather than
   replacing it. Kept short because it sits in a row that already wraps on a
   laptop, and distinct from dispute.nav, which is the same person's own
   disputes rather than everybody's. */
const frNav = { adminDisputes: "File admin", adminReports: "Signalements" };
const enNav = { adminDisputes: "Admin queue", adminReports: "Reports" };

i18n.addResourceBundle("fr", "translation", { admin: fr, nav: frNav }, true, true);
i18n.addResourceBundle("en", "translation", { admin: en, nav: enNav }, true, true);
