/* Copy for reporting and blocking. A VERBATIM TWIN of
   web/src/lib/safetyStrings.ts from the import line down, and that is the
   point rather than laziness.

   WHY IDENTICAL AND NOT MERELY SIMILAR. The two clients are one product to
   the person using them, and these particular sentences are the ones a
   reader meets at the worst moment they will have on Kolabo: somebody is
   harassing them, or has taken their money, or is pretending to be them. A
   block that "stops new contact" on the phone and "stops this person
   starting anything new with you" on the site would read as two different
   promises about the same button, and the one a reader remembers is
   whichever they saw first. mobile/tests/safety.test.ts compares the two
   files and fails when they drift, the way checkoutFunding.test.ts pins the
   mobile funding path to the web one after KOL-169.

   So a change here is a change in both files, always. If a platform ever
   genuinely needs its own wording, add a key rather than editing a shared
   one, and say in the test why it is exempt.

   Everything the web file's own header says about WHAT the copy does and
   does not promise applies here unchanged: the block confirmation states
   both halves, it does not promise an admin flag that is not built, and no
   moderation response time is published. Read that file for the reasoning;
   it is not repeated here so the two cannot disagree about it either. */
import i18n from "../i18n";

const fr = {
  /* Le bouton sur un profil public. Il nomme les DEUX actions, parce que
     quelqu'un qui veut bloquer ne cherche pas le mot « signaler » et
     inversement, et parce que les deux doivent être joignables depuis le même
     endroit. */
  open: "Signaler ou bloquer",

  sheetTitle: "Signaler {{name}}",
  /* Reporting a MESSAGE rather than a person, from a thread. Two keys, not a
     second sheet: the eight reasons, the details box, the block checkbox and
     every refusal are the same, and the only thing that changes is what the
     reader is pointing at. */
  reportThis: "Signaler",
  sheetTitleMessage: "Signaler ce message",
  sheetIntro: "Dites-nous ce qui ne va pas. Votre signalement part à l'équipe Kolabo et la personne concernée n'est pas prévenue que vous l'avez envoyé.",
  reasonLabel: "Que se passe-t-il ?",

  reason_fake_followers: "Abonnés achetés ou faux",
  reason_fake_engagement: "Likes ou commentaires achetés",
  reason_fraud: "Arnaque ou tentative d'escroquerie",
  reason_impersonation: "Se fait passer pour quelqu'un d'autre",
  reason_harassment: "Harcèlement ou intimidation",
  reason_spam: "Spam ou sollicitations répétées",
  reason_inappropriate_content: "Contenu choquant ou inapproprié",
  reason_other: "Autre chose",

  detailsLabel: "Dites-en plus (facultatif)",
  detailsPlaceholder: "Ce qui s'est passé, et où. Plus c'est précis, plus vite nous pouvons agir.",

  alsoBlock: "Bloquer aussi cette personne",
  alsoBlockHint: "Elle ne pourra plus vous contacter ni travailler avec vous pendant que nous examinons le signalement.",

  submit: "Envoyer le signalement",
  cancel: "Annuler",
  close: "Fermer",

  sentTitle: "Signalement envoyé",
  sentBody: "Merci. Nous l'examinons et vous recevrez une notification quand le dossier sera clos. Nous ne vous dirons pas ce qui a été décidé au sujet de l'autre compte : cela ne nous appartient pas.",
  sentBlocked: "Cette personne est aussi bloquée. Vous pouvez la débloquer à tout moment depuis votre compte.",
  /* Les deux moitiés ne réussissent pas toujours ensemble. Dire laquelle est
     partie vaut mieux qu'annoncer un succès complet, parce que la personne
     croirait être protégée alors qu'elle ne l'est pas. */
  sentBlockFailed: "Le signalement est bien parti, mais le blocage n'a pas abouti. Vous pouvez bloquer cette personne depuis son profil ou depuis votre compte.",

  /* Le chemin « bloquer sans signaler ». Un lien discret plutôt qu'un second
     bouton : la plupart des gens veulent signaler, et celui qui veut
     seulement disparaître d'un radar n'a pas à expliquer pourquoi. */
  blockOnly: "Je veux seulement bloquer cette personne",

  blockTitle: "Bloquer {{name}} ?",
  blockWhat: "Bloquer empêche cette personne de commencer quoi que ce soit de nouveau avec vous. Elle ne peut plus vous écrire, vous inviter, commander chez vous, ni apparaître dans vos recherches et vos listes, et vous n'apparaissez plus dans les siennes.",
  blockWhatNot: "Cela n'annule pas un contrat. Ce qui est déjà signé reste valable, l'argent déjà placé sous séquestre ne bouge pas, et vous pouvez tous les deux continuer à lire votre conversation.",
  blockLive: "Si une collaboration est en cours avec cette personne, écrivez au support avant de bloquer pour qu'on vous aide à la clôturer.",
  blockSupport: "Écrire au support",
  blockConfirm: "Bloquer",
  blockedTitle: "Personne bloquée",
  blockedBody: "{{name}} ne peut plus vous contacter. Vous pouvez la débloquer à tout moment depuis votre compte.",

  /* La liste dans les réglages du compte. */
  listTitle: "Comptes bloqués",
  listIntro: "Les personnes que vous avez bloquées. Elles ne le savent pas tant qu'elles n'essaient pas de vous contacter.",
  listEmpty: "Vous n'avez bloqué personne.",
  listUnknown: "Compte sans nom",
  listSince: "Bloqué le {{date}}",
  listReason: "Motif signalé : {{reason}}",
  unblock: "Débloquer",
  unblocking: "Déblocage..."
};

const en = {
  open: "Report or block",

  sheetTitle: "Report {{name}}",
  reportThis: "Report",
  sheetTitleMessage: "Report this message",
  sheetIntro: "Tell us what is wrong. Your report goes to the Kolabo team, and the person you are reporting is not told that you sent it.",
  reasonLabel: "What is happening?",

  reason_fake_followers: "Bought or fake followers",
  reason_fake_engagement: "Bought likes or comments",
  reason_fraud: "A scam or an attempt at one",
  reason_impersonation: "Pretending to be someone else",
  reason_harassment: "Harassment or intimidation",
  reason_spam: "Spam or repeated unwanted contact",
  reason_inappropriate_content: "Offensive or inappropriate content",
  reason_other: "Something else",

  detailsLabel: "Tell us more (optional)",
  detailsPlaceholder: "What happened, and where. The more precise you are, the faster we can act.",

  alsoBlock: "Also block this person",
  alsoBlockHint: "They will not be able to contact you or work with you while we look at the report.",

  submit: "Send the report",
  cancel: "Cancel",
  close: "Close",

  sentTitle: "Report sent",
  sentBody: "Thank you. We are looking at it and you will get a notification when the case is closed. We will not tell you what was decided about the other account, because that is not ours to share.",
  sentBlocked: "That person is blocked as well. You can unblock them at any time from your account.",
  sentBlockFailed: "The report was sent, but the block did not go through. You can block this person from their profile or from your account.",

  blockOnly: "I only want to block this person",

  blockTitle: "Block {{name}}?",
  blockWhat: "Blocking stops this person starting anything new with you. They cannot message you, invite you, order from you, or appear in your searches and lists, and you will not appear in theirs.",
  blockWhatNot: "It does not cancel a contract. Anything already signed stands, money already in escrow stays where it is, and you can both still read your existing conversation.",
  blockLive: "If a job with this person is live, write to support before you block so somebody can help you close it out.",
  blockSupport: "Write to support",
  blockConfirm: "Block",
  blockedTitle: "Person blocked",
  blockedBody: "{{name}} can no longer contact you. You can unblock them at any time from your account.",

  listTitle: "Blocked accounts",
  listIntro: "The people you have blocked. They are not told unless they try to contact you.",
  listEmpty: "You have not blocked anyone.",
  listUnknown: "Unnamed account",
  listSince: "Blocked on {{date}}",
  listReason: "Reported reason: {{reason}}",
  unblock: "Unblock",
  unblocking: "Unblocking..."
};

i18n.addResourceBundle("fr", "translation", { safety: fr }, true, true);
i18n.addResourceBundle("en", "translation", { safety: en }, true, true);
