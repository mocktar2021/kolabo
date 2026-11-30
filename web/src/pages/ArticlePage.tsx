import { Fragment, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Layout } from "../components/Layout";
import { COMMISSION_BPS } from "../lib/pricing";
import { languageOf } from "../lib/pageMeta";
import type { Article, ArticleBlock } from "../content/influenceursAuBenin";

/* A LONG-FORM ARTICLE, rendered from a typed outline in src/content/.

   NOT LegalPage, though it is the closest thing in the product. A legal
   document is two languages of one text keyed through i18next; an article is
   one language, written for one search, with tables, a copyable template and
   calls to action that a legal text has no use for. The measure and the
   heading rhythm are LegalPage's, so the two long reads on the site look like
   the same publication.

   THE BODY IS ITS OWN EXPORT (ArticleBody) so it can be rendered without the
   router or Layout, which is how a preview of the page is produced before it
   ships. The default export wraps it in Layout like every public page.

   UNWRAPPED, like /guides and /guide: the whole audience is people without an
   account. */

const COLUMN: React.CSSProperties = { maxWidth: "68ch" };
const H2: React.CSSProperties = { fontSize: 22, marginTop: 36, marginBottom: 12 };
const H3: React.CSSProperties = { fontSize: 17, marginTop: 24, marginBottom: 8 };
const PARA: React.CSSProperties = { marginTop: 0, marginBottom: 14, lineHeight: 1.65 };
const LIST: React.CSSProperties = { paddingLeft: 22, marginTop: 0, marginBottom: 16, lineHeight: 1.6 };
const ITEM: React.CSSProperties = { marginBottom: 8 };
const TABLE_WRAP: React.CSSProperties = { overflowX: "auto", margin: "4px 0 18px" };
const TABLE: React.CSSProperties = { width: "100%", borderCollapse: "collapse", fontSize: 14.5 };
const TH: React.CSSProperties = {
  textAlign: "left",
  padding: "8px 10px",
  borderBottom: "2px solid var(--line)",
  fontSize: 13,
  color: "var(--muted)",
};
const TD: React.CSSProperties = { padding: "10px", borderBottom: "1px solid var(--line)", verticalAlign: "top" };
const PRE: React.CSSProperties = {
  whiteSpace: "pre-wrap",
  fontSize: 14,
  lineHeight: 1.55,
  background: "var(--surface-2)",
  border: "1px solid var(--line)",
  borderRadius: 12,
  padding: "16px 18px",
  margin: 0,
};

/* The rate as a reader writes it: 15, or 12,5 in French. */
function commission(): string {
  return (COMMISSION_BPS / 100).toString().replace(".", ",");
}

/* **bold** and [text](href), the only two forms the content uses. Anything
   else in brackets, like the [placeholders] of the brief template, is left as
   typed because it has no (href) after it. */
const INLINE = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

export function Inline({ text }: { text: string }) {
  const source = text.replace(/\{commission\}/g, commission());
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of source.matchAll(INLINE)) {
    const at = m.index ?? 0;
    if (at > last) out.push(source.slice(last, at));
    if (m[1] !== undefined) {
      out.push(<strong key={at}>{m[1]}</strong>);
    } else if (m[3].startsWith("/")) {
      out.push(<Link key={at} to={m[3]}>{m[2]}</Link>);
    } else {
      out.push(
        <a key={at} href={m[3]} target="_blank" rel="noreferrer">
          {m[2]}
        </a>
      );
    }
    last = at + m[0].length;
  }
  if (last < source.length) out.push(source.slice(last));
  return <>{out.map((n, i) => (typeof n === "string" ? <Fragment key={`t${i}`}>{n}</Fragment> : n))}</>;
}

function CopyBlock({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(text).then(
      () => setCopied(true),
      () => setCopied(false)
    );
  };
  return (
    <div style={{ margin: "4px 0 16px" }}>
      <pre style={PRE}>{text}</pre>
      <button type="button" className="btn btn-ghost" style={{ marginTop: 10 }} onClick={copy}>
        {copied ? "Modèle copié" : "Copier le modèle"}
      </button>
    </div>
  );
}

function Block({ block }: { block: ArticleBlock }) {
  switch (block.kind) {
    case "h2":
      return <h2 style={H2}><Inline text={block.text} /></h2>;
    case "h3":
      return <h3 style={H3}><Inline text={block.text} /></h3>;
    case "p":
      return <p style={PARA}><Inline text={block.text} /></p>;
    case "ul":
      return (
        <ul style={LIST}>
          {block.items.map((item) => (
            <li key={item} style={ITEM}><Inline text={item} /></li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol style={LIST}>
          {block.items.map((item) => (
            <li key={item} style={ITEM}><Inline text={item} /></li>
          ))}
        </ol>
      );
    case "table":
      return (
        <div style={TABLE_WRAP}>
          <table style={TABLE}>
            <thead>
              <tr>{block.head.map((h) => <th key={h} style={TH}><Inline text={h} /></th>)}</tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row.join("|")}>
                  {row.map((cell, i) => <td key={i} style={TD}><Inline text={cell} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "pre":
      return <CopyBlock text={block.text} />;
    case "cta":
      return (
        <div className="gl-cta" style={{ marginTop: 18, marginBottom: 8 }}>
          <Link className="btn btn-primary" to="/discover?country=BJ">Trouver un créateur au Bénin</Link>
          <Link className="btn btn-ghost" to="/register">Créer un compte marque gratuit</Link>
        </div>
      );
  }
}

/* The FAQ section as schema.org FAQPage, so the questions can show as rich
   results. Read off the outline (every h3 after the "Questions fréquentes" h2
   and the paragraph under it) rather than typed twice. Googlebot runs
   JavaScript, which is the same bet lib/pageMeta.ts makes for the title. */
export function faqSchema(article: Article): object | null {
  const start = article.blocks.findIndex((b) => b.kind === "h2" && b.text.startsWith("Questions fréquentes"));
  if (start === -1) return null;
  const entities: object[] = [];
  for (let i = start + 1; i < article.blocks.length; i++) {
    const b = article.blocks[i];
    if (b.kind === "h2") break;
    const next = article.blocks[i + 1];
    if (b.kind === "h3" && next?.kind === "p") {
      const plain = (s: string) =>
        s.replace(/\{commission\}/g, commission()).replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
      entities.push({
        "@type": "Question",
        name: plain(b.text),
        acceptedAnswer: { "@type": "Answer", text: plain(next.text) },
      });
    }
  }
  return entities.length ? { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: entities } : null;
}

export function ArticleBody({ article, englishReader = false }: { article: Article; englishReader?: boolean }) {
  return (
    <article lang={article.lang} className="container page" style={COLUMN}>
      {englishReader && (
        <p lang="en" className="muted" style={{ fontSize: 14, marginTop: 0 }}>
          This guide is written in French for brands working in Benin.
        </p>
      )}
      <h1 style={{ lineHeight: 1.25 }}>{article.title}</h1>
      <p className="muted" style={{ marginTop: -4, marginBottom: 22 }}>
        <time dateTime={article.updated}>{article.updatedLabel}</time>
      </p>
      {article.blocks.map((block, i) => (
        <Block key={i} block={block} />
      ))}
    </article>
  );
}

export default function ArticlePage({ article }: { article: Article }) {
  const { i18n } = useTranslation();

  useEffect(() => {
    const schema = faqSchema(article);
    if (!schema) return;
    const tag = document.createElement("script");
    tag.type = "application/ld+json";
    tag.text = JSON.stringify(schema);
    document.head.appendChild(tag);
    return () => tag.remove();
  }, [article]);

  return (
    <Layout>
      <ArticleBody article={article} englishReader={languageOf(i18n.language) === "en"} />
    </Layout>
  );
}
