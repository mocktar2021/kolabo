import { useTranslation } from "react-i18next";

/* Artwork for the landing page, lifted out of Landing.tsx so that page can
   stay readable. Nothing here is content: every glyph is decorative and every
   vignette is aria-hidden where it is used, so none of it needs translating
   beyond the few labels it already pulls from the bundle. */

/* Shared attributes for the tool glyphs below: currentColor everywhere so a
   tile's own colour drives the drawing, and aria-hidden because the label
   right beside it already says what the glyph means. */
const GLYPH_PROPS = {
  width: 30,
  height: 30,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": "true"
} as const;

/* The six tools Kolabo replaces, each with a small hand drawn glyph.
   Deliberately generic shapes rather than the real logos: what is being
   replaced here are habits (a WhatsApp thread, cash handed over, a contract
   printed and signed) more than SaaS products, so a plain chat bubble says it
   better than a brand mark would. Copying those marks would also carry
   trademark exposure for nothing in return. */
export const TOOL_TILES = [
  {
    key: "toolsT1",
    /* Chat bubble. */
    glyph: (
      <svg {...GLYPH_PROPS}>
        <path d="M4 6.5h16v10h-10l-4 3.5v-3.5H4Z" />
        <path d="M8 10h8M8 13.2h5" />
      </svg>
    )
  },
  {
    key: "toolsT2",
    /* Spreadsheet grid. */
    glyph: (
      <svg {...GLYPH_PROPS}>
        <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
        <path d="M3.5 9.5h17M3.5 14.5h17M9.2 4.5v15M14.8 4.5v15" />
      </svg>
    )
  },
  {
    key: "toolsT3",
    /* Banknote. */
    glyph: (
      <svg {...GLYPH_PROPS}>
        <rect x="2.5" y="6.5" width="19" height="11" rx="2" />
        <circle cx="12" cy="12" r="2.6" />
        <path d="M6 10.2v3.6M18 10.2v3.6" />
      </svg>
    )
  },
  {
    key: "toolsT4",
    /* Paper document with a folded corner and written lines. */
    glyph: (
      <svg {...GLYPH_PROPS}>
        <path d="M6 3.5h7.6L18.5 8.4V20.5H6Z" />
        <path d="M13.6 3.5v4.9h4.9" />
        <path d="M9 9.2h2.5M9 12.5h6.5M9 15.8h6.5" />
      </svg>
    )
  },
  {
    key: "toolsT5",
    /* Envelope. */
    glyph: (
      <svg {...GLYPH_PROPS}>
        <rect x="2.5" y="5.5" width="19" height="13" rx="2" />
        <path d="m3.4 7.2 8.6 6.1 8.6-6.1" />
      </svg>
    )
  },
  {
    key: "toolsT6",
    /* Notebook with a pencil beside it. */
    glyph: (
      <svg {...GLYPH_PROPS}>
        <path d="M7 4h8v16H7z" />
        <path d="M4.5 6.6h2.5M4.5 10h2.5M4.5 13.4h2.5M4.5 16.8h2.5" />
        <path d="m16.4 18.6 3.9-4.4-1.7-1.5-3.9 4.4-.5 2z" />
      </svg>
    )
  }
];

/* Illustrative vignettes for the workflow panels: styled divs only, no images
   to load and almost nothing extra to localise. The index matches the tab
   order in Landing.tsx, and the default arm covers the last tab. */
export function FlowArt({ index }: { index: number }) {
  const { t } = useTranslation();

  switch (index) {
    case 0:
      return (
        <div className="mock-card">
          <div className="mock-row">
            <span className="mock-avatar" />
            <span className="mock-lines"><span className="mock-line w-60" /><span className="mock-line w-40" /></span>
            <span className="mock-pill">25 000 XOF</span>
          </div>
          <div className="mock-row">
            <span className="mock-avatar" />
            <span className="mock-lines"><span className="mock-line w-70" /><span className="mock-line w-50" /></span>
            <span className="mock-pill">40 000 XOF</span>
          </div>
          <div className="mock-row">
            <span className="mock-avatar" />
            <span className="mock-lines"><span className="mock-line w-50" /><span className="mock-line w-40" /></span>
            <span className="mock-pill">15 000 XOF</span>
          </div>
        </div>
      );
    case 1:
      return (
        <div className="mock-card">
          <span className="mock-line w-70" style={{ height: 10 }} />
          <div className="mock-chip-row">
            <span className="mock-chip">2 × Reel</span>
            <span className="mock-chip">1 × Story</span>
            <span className="mock-chip">500 000 XOF</span>
          </div>
          <span className="mock-line w-40" />
        </div>
      );
    case 2:
      return (
        <div className="mock-card">
          <span className="mock-line w-80" />
          <span className="mock-line w-60" />
          <div className="mock-sign"><span className="mock-check">✓</span>{t("contract.businessSigned")}</div>
          <div className="mock-sign"><span className="mock-check">✓</span>{t("contract.creatorSigned")}</div>
        </div>
      );
    case 3:
      return (
        <div className="mock-card">
          <div className="mock-kv"><span>{t("contract.escrowStatus")}</span><span className="mock-status held">{t("escrow.status_held")}</span></div>
          <div className="mock-amount">250 000 XOF</div>
          <div className="mock-kv"><span>Mobile Money</span><span className="mock-status released">{t("escrow.status_released")}</span></div>
        </div>
      );
    case 4:
      return (
        <div className="mock-chat">
          <div className="mock-bubble">{t("landing.wfChat1")}</div>
          <div className="mock-bubble me">{t("landing.wfChat2")}</div>
        </div>
      );
    default:
      return (
        <div className="mock-card">
          <div className="mock-stars">★★★★★</div>
          <p className="mock-quote">{t("landing.wfReview")}</p>
          <div className="mock-row">
            <span className="mock-avatar" />
            <span className="mock-lines"><span className="mock-line w-40" /></span>
          </div>
        </div>
      );
  }
}
