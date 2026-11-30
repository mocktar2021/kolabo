/* THE FIRST ARTICLE ON THE SITE: "Influenceurs au Bénin", at
   /guides/influenceurs-au-benin.

   WHY AN ARTICLE AND NOT A FOURTH EBOOK. The three entries in
   pages/GuideLanding.tsx are lead magnets: a landing page, an email field and
   a PDF. This one exists to be found in a search for "influenceurs au Bénin"
   and read on the spot, so it is a page of text a crawler can index, with the
   creator search one tap away. It sits under /guides/ because that is where a
   visitor already goes for free reading, and the static route is declared
   above /guides/:slug in App.tsx so the ebook table never sees this slug.

   FRENCH ONLY, ON PURPOSE. The search it is written for is a French one.
   pages/ArticlePage.tsx tells an English reader so in one line rather than
   showing them a machine translation.

   THE PRICES ARE OBSERVED, NOT A RATE CARD. They were read off the public
   profiles of creators based in Benin on 30 November 2026 (the demo profile
   excluded), and the copy says so in the same sentence. They will drift: the
   section and the FAQ answer that quote them want a re-read every quarter.

   THE COMMISSION IS INTERPOLATED, never typed. {commission} is replaced with
   COMMISSION_BPS / 100 at render, for the reason pageMeta.test.ts gives: a
   rate written as a sentence only ever proves that two sentences agree.

   INLINE MARKUP is the two forms ArticlePage renders and nothing else:
   **bold** and [text](href). An href starting with "/" is an in-app Link.

   NO EM DASH AND NO EN DASH: punctuation.test.ts reads this file too. */

export type ArticleBlock =
  | { kind: "h2"; text: string }
  | { kind: "h3"; text: string }
  | { kind: "p"; text: string }
  | { kind: "ul"; items: readonly string[] }
  | { kind: "ol"; items: readonly string[] }
  | { kind: "table"; head: readonly string[]; rows: readonly (readonly string[])[] }
  /* A block of plain text the reader is meant to copy, with a copy button. */
  | { kind: "pre"; text: string }
  /* The two calls to action, rendered as the site's own buttons. */
  | { kind: "cta" };

export type Article = {
  slug: string;
  lang: "fr";
  title: string;
  /* Shown under the title as the date the facts were last checked. */
  updated: string;
  updatedLabel: string;
  blocks: readonly ArticleBlock[];
};

export const INFLUENCEURS_AU_BENIN: Article = {
  slug: "influenceurs-au-benin",
  lang: "fr",
  title: "Influenceurs au Bénin : comment les choisir et collaborer (guide 2026)",
  updated: "2026-11-30",
  updatedLabel: "Mis à jour le 30 novembre 2026",
  blocks: [
    { kind: "p", text: "Au Bénin, une recommandation passe souvent mieux par une voix que l'on suit chaque jour que par une affiche. Encore faut-il choisir la bonne voix, lui donner un brief clair, la payer correctement et savoir ce que la campagne a vraiment rapporté. Ce guide reprend chaque étape, avec des prix réels observés sur des profils béninois, une grille de vérification et un modèle de brief que vous pouvez copier." },
    { kind: "h2", text: "En bref" },
    { kind: "ul", items: [
      "**Commencez par l'objectif**, pas par le créateur : notoriété, visites, ventes ou inscriptions ne demandent pas le même profil.",
      "**Vérifiez l'audience au Bénin** avec des captures de statistiques, pas avec le nombre d'abonnés.",
      "**Comptez de 5 000 à 60 000 XOF** pour une première prestation auprès des créateurs béninois que nous avons observés sur Kolabo, selon le format.",
      "**Écrivez un brief d'une page** et faites-le valider avant le tournage.",
      "**Donnez à chaque créateur son propre lien ou code** pour savoir qui a vraiment fait vendre.",
    ] },
    { kind: "h2", text: "1. Ce que disent les chiffres sur le numérique au Bénin" },
    { kind: "p", text: "Selon le rapport Digital 2027 de DataReportal (données d'octobre 2026) :" },
    { kind: "ul", items: [
      "le Bénin compte **5,19 millions d'internautes**, soit 34,0 % de la population ;",
      "on y recense **2,40 millions d'identités actives sur les réseaux sociaux**, soit 15,7 % de la population ;",
      "les outils publicitaires de **Facebook** permettent d'y toucher environ **2,40 millions** de personnes, ceux d'**Instagram** environ **226 000**, et **LinkedIn** déclare **810 000 membres**.",
    ] },
    { kind: "p", text: "Deux remarques pour lire ces chiffres. D'abord, une identité sur un réseau social n'est pas forcément une personne unique : une même personne peut avoir plusieurs comptes. Ensuite, le rapport ne publie pas de chiffre pour TikTok, YouTube ou Snapchat au Bénin. Pour ces plateformes, la seule donnée fiable reste celle du créateur lui-même : demandez-lui une capture de ses statistiques." },
    { kind: "p", text: "Ce qu'il faut en retenir pour une marque : Facebook reste la plateforme de plus grande portée mesurée, et Instagram touche un public plus restreint. Un créateur présent sur plusieurs plateformes peut donc vous offrir deux publics différents pour une seule collaboration." },
    { kind: "h2", text: "2. Fixez un seul objectif avant de chercher" },
    { kind: "p", text: "Le bon créateur dépend de ce que vous attendez. Choisissez un objectif principal, puis le format et l'indicateur qui vont avec." },
    {
      kind: "table",
      head: ["Objectif", "Format conseillé", "Indicateur à suivre"],
      rows: [
        ["Faire connaître une marque ou un produit", "Vidéo courte (Reel, TikTok, Short), humour ou mise en situation", "Vues, portée, vues complètes"],
        ["Amener du monde sur un site ou une page WhatsApp", "Vidéo avec appel à l'action, lien en bio ou en story", "Clics sur le lien suivi, messages reçus"],
        ["Vendre", "Démonstration du produit, avis honnête, code promo", "Ventes avec le code, coût par vente"],
        ["Faire venir en boutique ou à un événement", "Story le jour même, vidéo sur place", "Clients qui citent le créateur, entrées"],
        ["Récupérer des vidéos pour vos propres publicités", "Contenu UGC (le créateur tourne, vous diffusez)", "Nombre de vidéos livrées, coût par vidéo"],
      ],
    },
    { kind: "p", text: "Un objectif par campagne. Si vous voulez à la fois de la notoriété et des ventes, faites deux vagues." },
    { kind: "h2", text: "3. Nano, micro ou grand créateur : lequel choisir ?" },
    { kind: "p", text: "On classe souvent les créateurs par taille d'audience :" },
    { kind: "ul", items: [
      "**Nano (moins de 10 000 abonnés)** : public proche, souvent un quartier, une ville, une communauté. Prix bas, confiance forte. Idéal pour un commerce local à Cotonou, Porto-Novo ou Parakou.",
      "**Micro (10 000 à 100 000 abonnés)** : bon équilibre entre portée et proximité. Souvent spécialisé (cuisine, beauté, tech, sport).",
      "**Grand créateur (plus de 100 000 abonnés)** : forte visibilité nationale, voire dans la diaspora. Utile pour un lancement, moins pour vendre un produit très local.",
    ] },
    { kind: "p", text: "Plusieurs petits créateurs coûtent souvent le même prix qu'un grand, et vous permettent de tester plusieurs messages et plusieurs publics à la fois. Pour une première campagne, trois à cinq nano ou micro créateurs sont un bon point de départ." },
    { kind: "h2", text: "4. Combien coûte un influenceur au Bénin ?" },
    { kind: "p", text: "C'est la question que tout le monde pose, et celle à laquelle on répond le moins souvent avec des chiffres. Voici ce que nous avons relevé le 30 novembre 2026 sur les profils de créateurs basés au Bénin publiés sur Kolabo, où chaque créateur affiche ses propres tarifs." },
    {
      kind: "table",
      head: ["Ce que nous avons observé", "Prix affiché"],
      rows: [
        ["Prix d'entrée le plus bas (première prestation proposée)", "5 000 XOF"],
        ["Prix d'entrée le plus courant", "25 000 à 30 000 XOF"],
        ["Short YouTube de 30 secondes (créatrice cuisine, 16 000 abonnés)", "30 000 XOF"],
        ["Reel Facebook ou vidéo publicitaire de 3 minutes", "30 000 XOF"],
        ["Vidéo UGC de 1 à 2 minutes", "50 000 à 60 000 XOF"],
        ["Pack de 5 photos promotionnelles", "50 000 XOF"],
        ["Créateur de plus de 600 000 abonnés (prix d'entrée)", "30 000 XOF"],
      ],
    },
    { kind: "p", text: "Ces prix viennent d'un petit nombre de profils (sept créateurs béninois au moment de la relève). Ils donnent un ordre de grandeur, pas un barème. Ils évoluent aussi : consultez les profils à jour avant de fixer votre budget." },
    { kind: "p", text: "**Ce qui fait varier le prix :**" },
    { kind: "ul", items: [
      "le nombre de contenus et de plateformes (une vidéo publiée sur TikTok et Facebook vaut plus qu'une seule publication) ;",
      "la durée et le niveau de production (tournage simple au téléphone ou réalisation montée) ;",
      "le droit de réutiliser la vidéo dans vos publicités, et pour combien de temps ;",
      "l'exclusivité (le créateur s'engage à ne pas travailler avec un concurrent pendant une période) ;",
      "les délais très courts.",
    ] },
    { kind: "p", text: "**Les frais à prévoir sur Kolabo :** la marque paie le prix convenu avec le créateur. Kolabo ne rajoute rien côté marque : sa commission de {commission} % est prélevée sur la part du créateur, au moment où l'argent lui est versé. Seuls les frais de l'opérateur Mobile Money s'ajoutent au paiement de la marque. Le détail est sur la page [Tarifs](/pricing)." },
    { kind: "h2", text: "5. La grille de vérification avant de signer" },
    { kind: "p", text: "Le nombre d'abonnés ne dit presque rien. Passez chaque créateur au crible de ces dix points." },
    { kind: "ol", items: [
      "**L'audience est-elle au Bénin ?** Demandez une capture des statistiques par pays et par ville. Si votre client est à Cotonou, une audience surtout à l'étranger ne vous servira pas.",
      "**Les abonnés sont-ils vérifiés ?** Sur Kolabo, chaque profil indique si le nombre d'abonnés est « confirmé par la plateforme » ou seulement « déclaré par le créateur ». Préférez les comptes connectés.",
      "**Quel est le taux d'engagement ?** Additionnez les mentions j'aime, commentaires et partages des dix dernières publications, divisez par le nombre de publications, puis par le nombre d'abonnés, et multipliez par 100. Sur TikTok, rapportez plutôt les interactions aux vues.",
      "**Les commentaires sont-ils réels ?** Des questions, des avis, des discussions : bon signe. Des émojis seuls et des « super » en série : prudence.",
      "**La courbe d'abonnés est-elle régulière ?** Un bond de plusieurs milliers d'abonnés en un jour sans vidéo virale peut signaler des abonnés achetés.",
      "**Le ton colle-t-il à votre marque ?** Regardez au moins quinze contenus récents, pas seulement le plus populaire.",
      "**La qualité est-elle constante ?** Image, son, montage : vous paierez ce que vous voyez dans ses contenus habituels.",
      "**Quelles marques a-t-il déjà servies ?** Un créateur qui fait la promotion de trois concurrents le même mois perd en crédibilité.",
      "**Quelle langue parle son public ?** Français, fon, yoruba, mina, dendi ou un mélange : choisissez la langue de vos clients. Un message en langue nationale peut toucher un public que le français seul ne touche pas.",
      "**Répond-il clairement et à temps ?** La façon dont un créateur gère les premiers échanges annonce la façon dont il gérera les délais.",
    ] },
    { kind: "h2", text: "6. Le modèle de brief à copier" },
    { kind: "p", text: "Un bon brief tient sur une page. Copiez ce modèle, remplacez les éléments entre crochets, et envoyez-le avant toute discussion de prix. Sur Kolabo, vous pouvez aussi le publier comme brief ouvert et recevoir les propositions des créateurs." },
    { kind: "pre", text: "BRIEF DE COLLABORATION\n\nMarque : [nom de la marque]\nContact : [nom, numéro WhatsApp]\n\n1. Objectif (un seul)\n[Ex. : faire connaître notre nouveau jus de bissap auprès des 18-30 ans de Cotonou.]\n\n2. Public visé\n[Âge, ville ou quartier, centres d'intérêt, langue.]\n\n3. Le message à faire passer\n[Une phrase. Ex. : « Le bissap de chez nous, sans sucre ajouté, à 500 F la bouteille. »]\n\n4. Ce qu'il faut absolument dire ou montrer\n- [Nom exact du produit et prix]\n- [Où l'acheter : adresse, numéro, lien]\n- [Le code promo ou le lien suivi du créateur]\n\n5. Ce qu'il ne faut pas faire\n- [Ex. : ne pas citer de concurrent, ne pas promettre d'effet sur la santé]\n\n6. Livrables\n- [Nombre et type : ex. 1 Reel de 30 à 45 secondes + 2 stories]\n- [Plateformes : ex. Instagram et Facebook]\n- [Langue : ex. français avec quelques mots en fon]\n\n7. Calendrier\n- Envoi du script ou de l'idée : [date]\n- Envoi de la vidéo pour validation : [date]\n- Publication : [date et heure]\n- Envoi des statistiques : [7 jours après publication]\n\n8. Droits d'usage\n[Ex. : la marque peut reprendre la vidéo dans ses publicités pendant 3 mois.]\n\n9. Mention du partenariat\nLe contenu indique clairement qu'il s'agit d'un partenariat\n(mention « partenariat » ou outil de contenu sponsorisé de la plateforme).\n\n10. Budget et paiement\n[Montant en XOF, paiement à la validation du contenu.]" },
    { kind: "p", text: "Ajoutez une ou deux vidéos d'exemple que vous aimez. Elles valent mieux qu'un long paragraphe." },
    { kind: "h2", text: "7. Contrat et paiement : protégez les deux parties" },
    { kind: "p", text: "Un accord sur WhatsApp ne suffit pas quand il y a un litige. Votre contrat doit au minimum préciser : les livrables, les dates, le nombre de retouches possibles, les droits d'usage, l'exclusivité éventuelle, le montant et le moment du paiement, et ce qui se passe si le contenu n'est pas publié." },
    { kind: "p", text: "Sur Kolabo, chaque collaboration passe par un contrat bilingue signé par les deux parties. La marque dépose le montant en séquestre : l'argent est bloqué, puis versé au créateur par Mobile Money une fois que la marque a validé la livraison. Le créateur sait qu'il sera payé, la marque sait qu'elle ne paie pas pour rien." },
    { kind: "p", text: "Si votre produit relève d'un secteur réglementé (santé, médicaments, alcool, finance, jeux d'argent), faites valider le message par un juriste avant la publication." },
    { kind: "h2", text: "8. Mesurer ce que la campagne a rapporté" },
    { kind: "p", text: "Sans mesure, impossible de savoir quel créateur reprendre la prochaine fois." },
    { kind: "ul", items: [
      "**Un lien suivi par créateur** : ajoutez des paramètres UTM différents à chaque lien (par exemple `?utm_source=instagram&utm_campaign=bissap&utm_content=createur1`) pour voir les visites dans vos statistiques.",
      "**Un code promo par créateur** : le moyen le plus simple de compter les ventes, en ligne comme en boutique.",
      "**Un mot-clé WhatsApp par créateur** : « Écrivez BISSAP1 au [numéro] ». Vous savez qui vous a envoyé chaque client.",
      "**Les statistiques du créateur** : demandez les captures à J+2 et J+7 (vues, portée, vues complètes, clics, partages).",
    ] },
    { kind: "p", text: "Puis calculez un coût par résultat. Exemple fictif : 30 000 XOF pour une vidéo qui apporte 12 ventes avec le code, soit 2 500 XOF par vente. Comparez ce chiffre à votre marge par vente et à vos autres canaux." },
    { kind: "h2", text: "9. Les erreurs qui coûtent cher" },
    { kind: "ul", items: [
      "Choisir sur le seul nombre d'abonnés.",
      "Écrire le script à la place du créateur : son public sent quand le ton n'est pas le sien. Donnez le message, laissez-lui la forme.",
      "Payer tout d'avance, sans contrat ni validation.",
      "Oublier de demander les statistiques, puis ne plus savoir ce qui a marché.",
      "Lancer une seule vidéo et conclure que « l'influence ne marche pas ». Testez plusieurs créateurs et plusieurs angles.",
      "Cacher le partenariat : un public qui se sent trompé ne revient pas.",
    ] },
    { kind: "h2", text: "10. Trouver un influenceur béninois sur Kolabo" },
    { kind: "p", text: "Kolabo réunit des créateurs du Bénin, du Togo, de Côte d'Ivoire et du Sénégal, avec leurs tarifs affichés sur chaque profil." },
    { kind: "ol", items: [
      "**Cherchez gratuitement, sans compte.** Ouvrez la [recherche de créateurs au Bénin](/discover?country=BJ) et filtrez par catégorie (mode, beauté, cuisine, tech, humour, musique, sport et plus), par plateforme et par nombre minimum d'abonnés.",
      "**Comparez les profils.** Prix des forfaits, abonnés vérifiés ou déclarés, portfolio : tout est sur la page du créateur.",
      "**Commandez un forfait ou négociez.** Achetez une offre à prix fixe, ou proposez votre propre prix et votre brief.",
      "**Ou publiez un brief.** Décrivez votre besoin et laissez les créateurs vous envoyer leur proposition.",
      "**Signez, déposez, validez.** Contrat signé, paiement en séquestre, versement par Mobile Money après validation.",
    ] },
    { kind: "cta" },
    { kind: "h2", text: "Questions fréquentes" },
    { kind: "h3", text: "Combien coûte une publication sponsorisée au Bénin ?" },
    { kind: "p", text: "Sur les profils de créateurs béninois publiés sur Kolabo au 30 novembre 2026, les premières prestations commencent à 5 000 XOF et le prix d'entrée le plus courant se situe entre 25 000 et 30 000 XOF. Une vidéo UGC ou un pack de photos peut monter à 50 000 ou 60 000 XOF. Le prix dépend du format, du nombre de contenus et des droits d'usage." },
    { kind: "h3", text: "Comment savoir si l'audience d'un influenceur est vraiment au Bénin ?" },
    { kind: "p", text: "Demandez une capture récente de ses statistiques par pays et par ville. Sur Kolabo, vérifiez aussi si le nombre d'abonnés est confirmé par la plateforme, ce qui veut dire que le créateur a connecté son compte." },
    { kind: "h3", text: "Vaut-il mieux un grand influenceur ou plusieurs petits ?" },
    { kind: "p", text: "Pour une première campagne ou un commerce local, plusieurs nano ou micro créateurs donnent souvent plus de résultats pour le même budget, et permettent de comparer. Un grand créateur sert surtout à un lancement national." },
    { kind: "h3", text: "Faut-il un compte pour chercher des créateurs sur Kolabo ?" },
    { kind: "p", text: "Non. La recherche est gratuite et ouverte sans compte. Un compte, gratuit lui aussi, est nécessaire pour enregistrer un créateur ou lancer une collaboration." },
    { kind: "h3", text: "Comment payer un influenceur au Bénin en toute sécurité ?" },
    { kind: "p", text: "Signez un contrat qui précise les livrables, et ne libérez le paiement qu'après validation du contenu. Sur Kolabo, l'argent est bloqué en séquestre puis versé au créateur par Mobile Money quand vous validez la livraison." },
  { kind: "h2", text: "Sources" },
  {
    kind: "ul",
    items: [
      "DataReportal, [Digital 2027: Benin](https://datareportal.com/reports/digital-2027-benin), données d'octobre 2026.",
      "Kolabo, [créateurs basés au Bénin](/discover?country=BJ) et [page Tarifs](/pricing), consultés le 30 novembre 2026.",
    ],
  },
  ],
};
