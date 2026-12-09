/* What each page calls itself, for the one crawler that will actually read it.

   THE PROBLEM THIS SOLVES. `npm run build` is `tsc && vite build` with no
   prerender step, so nginx serves one index.html for every route. Its head
   holds a single title and a single description, which meant /pricing,
   /for-brands, /guide and every creator profile introduced themselves to
   Google with the same sentence. Nothing distinguished one result from
   another, and the page that answered a searcher's question looked identical
   to the eight that did not.

   WHY SETTING IT IN AN EFFECT IS ENOUGH HERE, AND ONLY HERE. Googlebot runs
   JavaScript and reads the rendered head, so a title, a description and a
   canonical written below are seen by it. The social crawlers do not run
   JavaScript at all: WhatsApp, Facebook, LinkedIn and X read the static head
   and nothing else. So the og: and twitter: tags stay in index.html where
   they are served without rendering, and this file does not touch them.

   Writing per-page og: tags here would be the kind of code that looks like
   progress and is not: it would run, it would change the DOM, and not one of
   the crawlers those tags exist for would ever see the result. Per-page
   social cards need prerendering or SSR. That is named as follow-up work
   rather than faked here.

   THE CANONICAL CANNOT LIVE IN index.html, which is the other half of the
   same fact. One static head serving every route means one static canonical
   claiming every route is the homepage, which would collapse the whole site
   into a single search result. Set per route, it does the opposite and earns
   its keep immediately: /discover?category=fashion and /discover are the same
   page with a filter, and until now nothing told Google which URL was the
   real one. */
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";

export const ORIGIN = "https://kolaboafrica.com";

export type Meta = { title: string; description: string };
export type Entry = { fr: Meta; en: Meta };

/* The fallback, and what every signed-in screen uses. App pages are not in
   the sitemap, carry no inbound links and answer 401 to a crawler without a
   token, so they are not search surfaces and do not need their own
   descriptions. Giving each one a tab title is a real usability improvement
   and is noted as follow-up rather than smuggled into a copy review. */
export const SITE: Entry = {
  fr: {
    title: "Kolabo, le marketing d'influence en Afrique",
    description:
      "Trouvez des créateurs au Bénin, au Togo, en Côte d'Ivoire et au Sénégal. Contrats bilingues, paiement bloqué en séquestre, versement par Mobile Money.",
  },
  en: {
    title: "Kolabo, influencer marketing for Africa",
    description:
      "Find creators in Benin, Togo, Cote d'Ivoire and Senegal. Bilingual contracts, payment held in escrow, released by Mobile Money.",
  },
};

/* THE TEN PUBLIC PAGES, which are exactly the ten in public/sitemap.xml.
   pageMeta.test.ts holds the two lists against each other, so a page that is
   advertised to Google without its own description fails rather than quietly
   inheriting SITE above.

   Each title names the page first and the brand second. A result list is
   scanned down its left edge, so nine results all beginning "Kolabo" are nine
   results a reader cannot tell apart. */
export const PAGE_META: Record<string, Entry> = {
  "/": SITE,

  "/discover": {
    fr: {
      title: "Trouver des créateurs | Kolabo",
      description:
        "Parcourez les créateurs par pays, plateforme et niche. Les tarifs sont affichés sur chaque fiche, et la recherche est gratuite, sans compte.",
    },
    en: {
      title: "Find creators | Kolabo",
      description:
        "Browse creators by country, platform and niche. Rates are shown on every profile, and searching is free with no account needed.",
    },
  },

  "/for-brands": {
    fr: {
      title: "Pour les marques | Kolabo",
      description:
        "Publiez un brief, recevez des candidatures, signez un contrat et payez en séquestre. Votre budget reste protégé jusqu'à la validation du livrable.",
    },
    en: {
      title: "For brands | Kolabo",
      description:
        "Post a brief, receive applications, sign a contract and pay into escrow. Your budget stays protected until the deliverable is approved.",
    },
  },

  "/for-creators": {
    fr: {
      title: "Pour les créateurs | Kolabo",
      description:
        "Créez votre profil gratuitement, affichez vos tarifs et recevez des offres de marques. Vous êtes payé par Mobile Money dès la validation.",
    },
    en: {
      title: "For creators | Kolabo",
      description:
        "Create your profile for free, show your rates and receive offers from brands. You are paid by Mobile Money as soon as your work is approved.",
    },
  },

  "/pricing": {
    fr: {
      title: "Tarifs et commission | Kolabo",
      description:
        "Une commission unique de 15% prélevée sur le paiement du créateur. Aucun abonnement, aucun frais pour la marque, rien à payer à l'avance.",
    },
    en: {
      title: "Pricing and commission | Kolabo",
      description:
        "A single 15% commission taken from the creator's payment. No subscription, no cost to the brand, nothing to pay up front.",
    },
  },

  "/guide": {
    fr: {
      title: "Guide d'utilisation | Kolabo",
      description:
        "Comment créer un compte, publier un brief, signer un contrat et être payé. Le mode d'emploi complet de Kolabo, pour les marques et les créateurs.",
    },
    en: {
      title: "User guide | Kolabo",
      description:
        "How to create an account, post a brief, sign a contract and get paid. The complete guide to Kolabo, for brands and for creators.",
    },
  },

  "/guides": {
    fr: {
      title: "Guides gratuits | Kolabo",
      description:
        "Nos guides gratuits sur le marketing d'influence: tarifs, briefs, contrats et collaborations qui fonctionnent. À télécharger sans frais.",
    },
    en: {
      title: "Free guides | Kolabo",
      description:
        "Our free guides to influencer marketing: rates, briefs, contracts and collaborations that work. Free to download, no payment needed.",
    },
  },

  /* THE FIRST ARTICLE. The French title and description are the ones the
     article was written to rank with, so they lead with the search term. The
     page is French only, and the English entry says so rather than promising
     an English read. It names one market where the rule in pageMeta.test.ts
     is all four or none: the page is about Benin by subject, not a claim
     about Kolabo's footprint, and that test exempts it by path. */
  "/guides/influenceurs-au-benin": {
    fr: {
      title: "Influenceurs au Bénin : choisir, briefer, payer | Kolabo",
      description:
        "Tarifs en XOF, grille de vérification, modèle de brief à copier et mesure des résultats : le guide pratique pour travailler avec un influenceur au Bénin.",
    },
    en: {
      title: "Influencers in Benin, a guide in French | Kolabo",
      description:
        "A practical guide, written in French, to choosing, briefing, paying and measuring an influencer in Benin, with observed rates in XOF and a brief to copy.",
    },
  },
  "/legal/privacy": {
    fr: {
      title: "Politique de confidentialité | Kolabo",
      description:
        "Les données que Kolabo collecte, pourquoi elles le sont, combien de temps elles sont conservées, et comment demander leur suppression.",
    },
    en: {
      title: "Privacy policy | Kolabo",
      description:
        "What data Kolabo collects, why it is collected, how long it is kept, and how to ask for it to be deleted.",
    },
  },

  "/legal/terms": {
    fr: {
      title: "Conditions d'utilisation | Kolabo",
      description:
        "Les règles d'utilisation de Kolabo: comptes, collaborations, paiement en séquestre, commission, litiges et résiliation.",
    },
    en: {
      title: "Terms of use | Kolabo",
      description:
        "The rules for using Kolabo: accounts, collaborations, escrow payment, commission, disputes and ending your account.",
    },
  },
};

/* The two parameterized families. Neither can be listed by hand and neither
   is in the sitemap, but both are public, both get shared, and both deserve a
   plain fallback rather than nothing.

   A CREATOR PROFILE DESERVES BETTER THAN THIS AND WILL GET IT. The real
   answer names the creator, their niche and their country, which means
   reading data this module does not have: PublicProfile has it and can set a
   title once it has loaded. That is follow-up work, and it is the same piece
   of work as giving those pages slugs and real social cards. */
const DYNAMIC: Array<{ match: RegExp; entry: Entry }> = [
  {
    match: /^\/u\/[^/]+$/,
    entry: {
      fr: {
        title: "Profil créateur | Kolabo",
        description:
          "Le profil d'un créateur sur Kolabo: audience, catégories, tarifs affichés et offres disponibles. La consultation est gratuite et sans compte.",
      },
      en: {
        title: "Creator profile | Kolabo",
        description:
          "A creator's profile on Kolabo: audience, categories, published rates and available packages. Free to view, with no account needed.",
      },
    },
  },
  {
    match: /^\/guides\/[^/]+$/,
    entry: {
      fr: {
        title: "Guide gratuit | Kolabo",
        description:
          "Un guide gratuit de Kolabo sur le marketing d'influence en Afrique. À télécharger sans frais, sans compte à créer.",
      },
      en: {
        title: "Free guide | Kolabo",
        description:
          "A free Kolabo guide to influencer marketing in Africa. Free to download, with no account to create.",
      },
    },
  },
];

/* Two languages, and anything that is not English is French. The app ships
   fr and en only, i18next can report a regional tag like en-GB, and French is
   the default the site opens in. */
export function languageOf(raw: string | undefined): "fr" | "en" {
  return raw && raw.toLowerCase().startsWith("en") ? "en" : "fr";
}

/* The path without its query string or hash. /discover?category=fashion is
   /discover, which is the whole point of the canonical below. */
export function pathOf(url: string): string {
  return url.split(/[?#]/)[0] || "/";
}

export function metaFor(pathname: string, language: string): Meta {
  const lang = languageOf(language);
  const path = pathOf(pathname);
  const exact = PAGE_META[path];
  if (exact) return exact[lang];
  const dynamic = DYNAMIC.find((d) => d.match.test(path));
  if (dynamic) return dynamic.entry[lang];
  return SITE[lang];
}

/* Update rather than append. index.html already ships a description, so
   creating a second one would leave two in the head and let a crawler pick
   whichever it liked. */
function setNamedMeta(name: string, content: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute("name", name);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

function setCanonical(href: string) {
  let tag = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!tag) {
    tag = document.createElement("link");
    tag.setAttribute("rel", "canonical");
    document.head.appendChild(tag);
  }
  tag.setAttribute("href", href);
}

/* Renders nothing. It is mounted inside BrowserRouter in App.tsx, above
   Routes, because it needs useLocation and has to run for every route rather
   than being repeated in forty page components. */
export default function PageMeta() {
  const { pathname } = useLocation();
  const { i18n } = useTranslation();
  const lang = languageOf(i18n.language);

  useEffect(() => {
    const meta = metaFor(pathname, lang);
    document.title = meta.title;
    setNamedMeta("description", meta.description);
    setCanonical(`${ORIGIN}${pathOf(pathname)}`);
    /* Hardcoded to fr in index.html, so an English reader was served a page
       that told screen readers and Google it was in French. */
    document.documentElement.lang = lang;
  }, [pathname, lang]);

  return null;
}
