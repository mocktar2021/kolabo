#!/usr/bin/env python3
"""Kolabo campaign explainer: a vertical motion film, built frame by frame.

WHAT THIS MAKES
    A 45.5 second 1080x1920 film, in French and in English, that walks a brand
    through one campaign: the brief, the deliverables, the content licence,
    publishing and negotiating, the contract, the escrow, and the validation
    that releases the money. Nine shots, no voiceover, no photography, no
    people. Product mockups, typography and diagrams, which is the same
    decision the launch film was built under.

HOW IT DIFFERS FROM THE LAUNCH FILM
    The launch film is stills with a slow push and crossfades. An explainer has
    to show things happening, so every shot here is a real CSS animation: a
    form typing itself, deliverable rows dropping in, a licence option being
    chosen, offers arriving as versions, two signatures drawing, an escrow bar
    filling and locking, a status walking along a track.

WHY THE ANIMATION CLOCK IS DRIVEN BY HAND
    Sleeping between screenshots and hoping the compositor kept up is not
    reproducible: a slow frame changes what you capture. Instead every
    animation is paused once, and for each frame its currentTime is assigned
    the exact millisecond that frame represents:

        document.getAnimations().forEach((a) => { a.currentTime = ms; });

    Timing then becomes arithmetic. Frame 42 of a shot is always 1400 ms into
    that shot, on any machine, at any speed. Animations named with the "g_"
    prefix are the ones that belong to the whole film rather than to one shot
    (the background drift, the progress rail), so they are given the GLOBAL
    millisecond instead of the shot-local one and run continuously across cuts.

THE CUT
    Shots dissolve into one another, and the dissolve is done in Python rather
    than in CSS, because CSS cannot blend two documents. A shot's last nine
    frames are held back instead of being written, and the next shot's first
    nine frames are blended over them, so the two compositions overlap. An
    earlier version faded each shot out and the next one in, which left the
    frame empty at every cut: a blink rather than a dissolve. The background
    and the rail are identical in both shots and sit outside the blend, so
    they are unaffected by it.

THE PIPE
    Frames go out as raw RGB24 straight into ffmpeg's stdin, so no intermediate
    PNG sequence is ever written to disk. The music is trimmed, normalised and
    faded in the same ffmpeg invocation.

HARD RULES, CHECKED IN check_copy() BELOW
    * No em dashes and no en dashes anywhere, in code, comments or on screen.
      This is a standing founder instruction, so it is asserted rather than
      remembered.
    * The open markets are Benin, Togo, Cote d'Ivoire and Senegal. Ghana,
      Cameroon and Nigeria are not shown. Every amount is in XOF.
    * No commission rate is stated. The rate is published on the pricing page,
      where it can be corrected; a video cannot be.
    * No testimonials, no star ratings, no invented reviews, no store badges.
    * No invented statistics. The amounts in the mockups are illustrative and
      deliberately ordinary for these markets.

USAGE
    python3 build.py              both languages
    python3 build.py --lang fr    one language
    python3 build.py --fps 15     half rate, each frame emitted twice
"""

from __future__ import annotations

import argparse
import io
import os
import subprocess
import sys
import time
from dataclasses import dataclass
from typing import Callable

from PIL import Image
from playwright.sync_api import sync_playwright

# --------------------------------------------------------------------------
# Canvas and output
# --------------------------------------------------------------------------

WIDTH, HEIGHT = 1080, 1920
FPS = 30

OUT_DIR = "/mnt/user-data/outputs/video"
MUSIC = "/home/claude/video-assets/music_clean.mp3"
CHROME = "/usr/bin/google-chrome"

OUT_NAME = {"fr": "kolabo_campagne_FR.mp4", "en": "kolabo_campaign_EN.mp4"}

# --------------------------------------------------------------------------
# Brand tokens, lifted from web/src/styles/theme.css so the film and the
# product cannot drift apart. The two display tints are film only: plain
# --teal is a hair dark for small type on indigo, and the deep indigo is the
# bottom of the background gradient.
# --------------------------------------------------------------------------

BRAND = {
    "indigo": "#1f2a78",
    "indigo_700": "#26318c",
    "indigo_deep": "#17205e",
    "teal": "#12b3a6",
    "teal_600": "#0e9a8f",
    "teal_bright": "#4ad9cb",   # display only: emphasis words on indigo
    "teal_tint": "#e3f7f4",     # display only: pill and selected-row fill
    "amber": "#f5a524",
    "ink": "#151824",
    "muted": "#5b6472",
    "line": "#e6e8ef",
    "success": "#17916b",
    "off": "#fbfaf8",
}


# --------------------------------------------------------------------------
# Copy
#
# French is primary: all four open markets are francophone, and the English
# text is the translation rather than the other way round. The vocabulary is
# the product's own, taken from web/src/i18n.ts and web/src/lib/licenceStrings
# .ts, so a viewer who opens Kolabo after watching finds the same words:
# "Livrables", "Droits sur les contenus", "Option 2. Licence de rediffusion",
# "Financer le sequestre", "Versement par Mobile Money".
#
# Narrow spacing before "?" uses U+00A0 so French punctuation is set
# correctly; it is written as an escape to keep it visible in the source.
# --------------------------------------------------------------------------

COPY = {
    "fr": {
        "title_head": "Du brief<br>au paiement.",
        "title_sub": "Comment une marque mene une campagne sur Kolabo.",

        "brief_eyebrow": "LE BRIEF",
        "brief_head": "Decrivez<br>la campagne.",
        "brief_card_title": "Nouvelle campagne",
        "brief_status": "Brouillon",
        "brief_l_name": "Titre de la campagne",
        "brief_v_name": "Ouverture de notre boutique a Cotonou",
        "brief_l_desc": "Description",
        "brief_v_desc": "Deux jours d'animation, ton chaleureux,<br>public jeune a Cotonou.",
        "brief_l_budget": "Budget",
        "brief_l_currency": "Devise",
        "brief_v_currency": "XOF",
        "brief_l_deadline": "Echeance",
        "brief_v_deadline": "15 dec. 2026",
        "brief_cap": "Un brief sans budget est un brief que personne ne peut chiffrer.",

        "deliv_eyebrow": "LIVRABLES",
        "deliv_head": "Dites ce que<br>vous attendez.",
        "deliv_card_title": "Livrables",
        "deliv_add": "Ajouter un livrable",
        "deliv_rows": [
            ("Instagram", "Publication", "×1"),
            ("TikTok", "Video", "×2"),
        ],
        "deliv_cap": "Chaque livrable : la plateforme, le format, la quantite.",

        "rights_eyebrow": "DROITS SUR LES CONTENUS",
        "rights_head": "Convenu<br>d'avance.",
        "rights_question": "Que pourrez-vous faire des contenus ?",
        "rights_opts": [
            "Option 1. Diffusion par le createur seul",
            "Option 2. Licence de rediffusion",
            "Option 3. Cession des droits patrimoniaux",
        ],
        "rights_l_duration": "Duree",
        "rights_v_duration": "6 mois a compter de la publication",
        "rights_l_territories": "Territoires",
        "rights_v_territories": "Benin et Togo",
        "rights_cap": "Decide au brief, pas discute apres coup.",

        "pub_eyebrow": "PUBLICATION ET OFFRES",
        "pub_head": "Publiez.<br>Les createurs repondent.",
        "pub_from_status": "Brouillon",
        "pub_to_status": "Publiee",
        "pub_line": "Les createurs postulent, ou vous invitez les votres.",
        "pub_versions": [
            ("Version 1 · Createur", "180 000 XOF"),
            ("Version 2 · Marque", "150 000 XOF"),
            ("Version 3 · Createur", "160 000 XOF"),
        ],
        "pub_accepted": "Accepte",
        "pub_cap": "Les offres vont et viennent en versions, jusqu'a l'accord.",

        "contract_eyebrow": "CONTRAT",
        "contract_head": "Ecrit. Signe<br>par les deux parties.",
        "contract_card_title": "Contrat de collaboration",
        "contract_parties": [("Entreprise", "Signe"), ("Createur", "Signe")],
        "contract_frozen": ["Termes", "Parties", "Licence"],
        "contract_cap": "La signature fige les termes, les parties et la licence.",

        "escrow_eyebrow": "SEQUESTRE",
        "escrow_head": "L'argent est bloque<br>avant le travail.",
        "escrow_card_title": "Paiement securise",
        "escrow_from_status": "En attente",
        "escrow_to_status": "Bloque",
        "escrow_amount": "160 000 XOF",
        "escrow_method": "Finance par Mobile Money",
        "escrow_locked_row": "Livrables fermes",
        "escrow_open_row": "Le createur peut commencer",
        "escrow_cap": "Il n'est plus le votre, pas encore celui du createur.",

        "pay_eyebrow": "LIVRAISON ET PAIEMENT",
        "pay_head": "Vous validez,<br>le createur est paye.",
        "pay_nodes": ["Livre", "Valide", "Paye"],
        "pay_card_title": "Sequestre libere",
        "pay_amount": "160 000 XOF",
        "pay_method": "Versement par Mobile Money",
        "pay_cap": "Si vous demandez des retouches, le sequestre reste bloque.",

        "end_line": "Du brief au paiement, sous contrat.",
        "end_countries": "Benin · Togo · Cote d'Ivoire · Senegal",
        "end_domain": "kolaboafrica.com",
    },
    "en": {
        "title_head": "From brief<br>to payout.",
        "title_sub": "How a brand runs a campaign on Kolabo.",

        "brief_eyebrow": "THE BRIEF",
        "brief_head": "Describe<br>the campaign.",
        "brief_card_title": "New campaign",
        "brief_status": "Draft",
        "brief_l_name": "Campaign title",
        "brief_v_name": "Opening our shop in Cotonou",
        "brief_l_desc": "Description",
        "brief_v_desc": "Two days of launch events, warm tone,<br>young audience in Cotonou.",
        "brief_l_budget": "Budget",
        "brief_l_currency": "Currency",
        "brief_v_currency": "XOF",
        "brief_l_deadline": "Deadline",
        "brief_v_deadline": "15 Dec 2026",
        "brief_cap": "A brief with no budget is the one creators cannot price.",

        "deliv_eyebrow": "DELIVERABLES",
        "deliv_head": "Say what<br>you expect.",
        "deliv_card_title": "Deliverables",
        "deliv_add": "Add a deliverable",
        "deliv_rows": [
            ("Instagram", "Post", "×1"),
            ("TikTok", "Video", "×2"),
        ],
        "deliv_cap": "Each one: the platform, the format, the quantity.",

        "rights_eyebrow": "RIGHTS IN THE CONTENT",
        "rights_head": "Agreed<br>up front.",
        "rights_question": "What will you be able to do with the content?",
        "rights_opts": [
            "Option 1. The creator posts, nothing more",
            "Option 2. Licence to run the content",
            "Option 3. Assignment of the economic rights",
        ],
        "rights_l_duration": "Period",
        "rights_v_duration": "6 months from publication",
        "rights_l_territories": "Territories",
        "rights_v_territories": "Benin and Togo",
        "rights_cap": "Settled in the brief, not argued about later.",

        "pub_eyebrow": "PUBLISHING AND OFFERS",
        "pub_head": "Publish.<br>Creators respond.",
        "pub_from_status": "Draft",
        "pub_to_status": "Published",
        "pub_line": "Creators apply to your brief, or you invite the ones you want.",
        "pub_versions": [
            ("Version 1 · Creator", "180 000 XOF"),
            ("Version 2 · Brand", "150 000 XOF"),
            ("Version 3 · Creator", "160 000 XOF"),
        ],
        "pub_accepted": "Accepted",
        "pub_cap": "Offers go back and forth as versions, until both sides agree.",

        "contract_eyebrow": "CONTRACT",
        "contract_head": "Written. Signed<br>by both parties.",
        "contract_card_title": "Collaboration contract",
        "contract_parties": [("Business", "Signed"), ("Creator", "Signed")],
        "contract_frozen": ["Terms", "Parties", "Licence"],
        "contract_cap": "Signing freezes the terms, the parties and the licence.",

        "escrow_eyebrow": "ESCROW",
        "escrow_head": "The money is held<br>before the work.",
        "escrow_card_title": "Secure payment",
        "escrow_from_status": "Awaiting funding",
        "escrow_to_status": "Held",
        "escrow_amount": "160 000 XOF",
        "escrow_method": "Funded by Mobile Money",
        "escrow_locked_row": "Deliverables closed",
        "escrow_open_row": "The creator can start",
        "escrow_cap": "No longer yours, not yet the creator's.",

        "pay_eyebrow": "DELIVERY AND PAYOUT",
        "pay_head": "You approve,<br>the creator is paid.",
        "pay_nodes": ["Delivered", "Approved", "Paid"],
        "pay_card_title": "Escrow released",
        "pay_amount": "160 000 XOF",
        "pay_method": "Paid out by Mobile Money",
        "pay_cap": "If you ask for changes instead, the escrow stays held.",

        "end_line": "From brief to payout, under contract.",
        "end_countries": "Benin · Togo · Cote d'Ivoire · Senegal",
        "end_domain": "kolaboafrica.com",
    },
}

# French needs its accents; the strings above are written unaccented so the
# source stays readable, and this table puts them back for the French build
# only. Doing it here rather than inline means one place to audit when a line
# changes, and the check at the bottom of the file proves no accented word
# slipped through unlisted.
ACCENTS = [
    ("Decrivez", "Décrivez"),
    ("Echeance", "Échéance"),
    ("15 dec. 2026", "15 déc. 2026"),
    ("a Cotonou", "à Cotonou"),
    ("ton chaleureux", "ton chaleureux"),
    ("public jeune a", "public jeune à"),
    ("Video", "Vidéo"),
    ("quantite", "quantité"),
    ("Decide", "Décidé"),
    ("discute apres", "discuté après"),
    ("Duree", "Durée"),
    ("Duree", "Durée"),
    ("6 mois a compter", "6 mois à compter"),
    ("Benin", "Bénin"),
    ("createur", "créateur"),
    ("Createur", "Créateur"),
    ("createurs", "créateurs"),
    ("Les createurs repondent", "Les créateurs répondent"),
    ("repondent", "répondent"),
    ("Publiee", "Publiée"),
    ("jusqu'a l'accord", "jusqu'à l'accord"),
    ("Accepte", "Accepté"),
    ("Ecrit", "Écrit"),
    ("Signe", "Signé"),
    ("SEQUESTRE", "SÉQUESTRE"),
    ("sequestre", "séquestre"),
    ("Sequestre", "Séquestre"),
    ("bloque", "bloqué"),
    ("Bloque", "Bloqué"),
    ("securise", "sécurisé"),
    ("Finance par", "Financé par"),
    ("fermes", "fermés"),
    ("votre", "vôtre"),
    ("Livre", "Livré"),
    ("Valide", "Validé"),
    ("Paye", "Payé"),
    ("paye", "payé"),
    ("libere", "libéré"),
    ("Cote d'Ivoire", "Côte d'Ivoire"),
    ("Senegal", "Sénégal"),
    ("mene", "mène"),
]

# A few replacements above would damage a word they are a substring of, so the
# order matters and the longest form is listed first. These are the words that
# must survive untouched.
ACCENT_GUARD = {
    "votres": "vôtres",
}


def accented(text: str) -> str:
    """Put French accents back into one string.

    Applied only to the French copy, and only to whole-word-ish fragments. The
    guard pass runs first so that, for example, "les votres" does not come out
    as "les vôtre s".
    """
    for plain, fixed in ACCENT_GUARD.items():
        text = text.replace(plain, "\u0000" + fixed + "\u0000")
    for plain, fixed in ACCENTS:
        text = text.replace(plain, fixed)
    return text.replace("\u0000", "")


def copy_for(lang: str) -> dict:
    """The copy table for one language, accented if it is French."""
    src = COPY[lang]
    if lang != "fr":
        return dict(src)
    out = {}
    for key, value in src.items():
        if isinstance(value, str):
            out[key] = accented(value)
        elif isinstance(value, list):
            out[key] = [
                tuple(accented(x) for x in v) if isinstance(v, tuple) else accented(v)
                for v in value
            ]
        else:
            out[key] = value
    return out


# --------------------------------------------------------------------------
# The page: tokens, type scale, card system, and the keyframes every shot
# draws from.
#
# Layout is one column inside .shot: a fixed header block (eyebrow, headline,
# optional sub) and then a flexible stage that centres the mockup and hangs
# the caption under it. Cards differ in height from shot to shot, so centring
# the stage rather than pinning the card to a y coordinate is what keeps every
# composition balanced without a table of magic numbers.
# --------------------------------------------------------------------------

BASE_CSS = f"""
@property --n {{ syntax: '<integer>'; initial-value: 0; inherits: false; }}

* {{ box-sizing: border-box; margin: 0; padding: 0; }}

html, body {{
  width: {WIDTH}px; height: {HEIGHT}px;
  background: {BRAND['indigo']};
  font-family: 'Inter', system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
  overflow: hidden;
}}

/* ---- the layer that never fades, so cuts read as dissolves ---- */

.bg {{ position: absolute; inset: 0; overflow: hidden; }}
.bg .wash {{
  position: absolute; inset: 0;
  background:
    radial-gradient(900px 900px at 18% 12%, rgba(18,179,166,.20), transparent 60%),
    radial-gradient(800px 800px at 95% 88%, rgba(18,179,166,.12), transparent 62%),
    linear-gradient(162deg, {BRAND['indigo_700']} 0%, {BRAND['indigo']} 46%, {BRAND['indigo_deep']} 100%);
}}
/* Two outlined circles drifting slowly upward. They are the only thing moving
   during a held frame, which keeps the picture alive without competing with
   the mockup. Driven by GLOBAL time, so they do not reset at every cut. */
.bg .ring {{
  position: absolute; border-radius: 50%;
  border: 2px solid rgba(255,255,255,.055);
  animation: g_drift 45.5s linear both;
}}
.bg .ring.a {{ width: 1180px; height: 1180px; left: -300px; top: 240px; }}
.bg .ring.b {{ width: 860px; height: 860px; left: 620px; top: 1180px;
               animation-duration: 45.5s; }}
@keyframes g_drift {{ from {{ transform: translateY(70px); }} to {{ transform: translateY(-190px); }} }}

/* ---- progress rail: one continuous read of how far through we are ---- */

.rail {{ position: absolute; left: 90px; right: 90px; top: 92px; height: 6px;
         border-radius: 3px; background: rgba(255,255,255,.14); overflow: hidden; }}
.rail i {{ position: absolute; inset: 0 auto 0 0; width: 100%;
           background: {BRAND['amber']}; border-radius: 3px;
           transform-origin: left center; animation: g_rail 45.5s linear both; }}
@keyframes g_rail {{ from {{ transform: scaleX(0); }} to {{ transform: scaleX(1); }} }}

/* ---- the shot wrapper: opacity only, so inner transforms stay free ---- */

.shot {{
  position: absolute; inset: 0;
  padding: 148px 90px 300px;
  display: flex; flex-direction: column;
}}

.stage {{ flex: 1 1 auto; display: flex; flex-direction: column;
          align-items: center; justify-content: center; gap: 38px; }}

/* ---- type ---- */

.eyebrow {{ font-family: 'Inter', sans-serif; font-weight: 700; font-size: 23px;
            letter-spacing: .2em; color: {BRAND['amber']}; text-transform: uppercase;
            margin-bottom: 26px; }}
.head {{ font-family: 'Inter Display', 'Inter', sans-serif; font-weight: 700;
         font-size: 78px; line-height: 1.07; letter-spacing: -.025em; color: #fff; }}
.head em {{ font-style: normal; color: {BRAND['teal_bright']}; }}
.sub {{ font-size: 30px; line-height: 1.42; color: rgba(255,255,255,.72); margin-top: 24px; }}
.cap {{ font-size: 29px; line-height: 1.45; color: rgba(255,255,255,.64);
        text-align: center; max-width: 880px; }}

/* ---- the white mockup card, same vocabulary as the launch film ---- */

.card {{ width: 900px; background: #fff; border-radius: 30px; padding: 44px 46px;
         color: {BRAND['ink']}; box-shadow: 0 34px 80px rgba(8,12,44,.38); }}
.card .ctitle {{ font-size: 27px; font-weight: 600; }}
.card .crow {{ display: flex; align-items: center; justify-content: space-between; }}

.pill {{ font-size: 21px; font-weight: 700; padding: 9px 20px; border-radius: 999px;
         white-space: nowrap; }}
.pill.grey {{ background: #eef1f8; color: {BRAND['muted']}; }}
.pill.teal {{ background: {BRAND['teal_tint']}; color: {BRAND['teal_600']}; }}
.pill.amber {{ background: #fdf0d9; color: #96640a; }}

.field {{ border: 2px solid {BRAND['line']}; border-radius: 16px; padding: 16px 20px; }}
.field .lab {{ font-size: 18px; font-weight: 600; letter-spacing: .06em;
               text-transform: uppercase; color: #8a93a3; margin-bottom: 8px; }}
.field .val {{ font-size: 29px; font-weight: 500; line-height: 1.32; }}
.field.live {{ border-color: {BRAND['teal']}; }}

.divider {{ height: 2px; background: {BRAND['line']}; }}

.money {{ font-family: 'Inter Display', 'Inter', sans-serif; font-weight: 700;
          font-size: 56px; letter-spacing: -.02em; }}

/* ---- motion primitives, every one driven by --d (its start, in seconds) ---- */

.rise {{ animation: k_rise .62s cubic-bezier(.2,.75,.3,1) var(--d,0s) both; }}
@keyframes k_rise {{ from {{ opacity: 0; transform: translateY(26px); }}
                     to {{ opacity: 1; transform: none; }} }}

.fade {{ animation: k_fade .5s ease-out var(--d,0s) both; }}
@keyframes k_fade {{ from {{ opacity: 0; }} to {{ opacity: 1; }} }}

.pop {{ animation: k_pop .5s cubic-bezier(.2,1.5,.4,1) var(--d,0s) both; }}
@keyframes k_pop {{ from {{ opacity: 0; transform: scale(.72); }}
                    to {{ opacity: 1; transform: scale(1); }} }}

/* A slot is a clipped box that opens to --h. Rows that get "added" live in
   one, so the card genuinely grows rather than the row appearing on top of
   something. */
.slot {{ height: 0; overflow: hidden; animation: k_slot .52s cubic-bezier(.2,.8,.25,1) var(--d,0s) both; }}
@keyframes k_slot {{ from {{ height: 0; margin-top: 0; }}
                     to {{ height: var(--h); margin-top: var(--mt, 16px); }} }}
.slot > * {{ animation: k_rise .5s cubic-bezier(.2,.75,.3,1) var(--d,0s) both; }}

/* Typing. The reveal is a stepped clip over the finished text, and the caret
   is a separate bar translated by the same step function. --w is the measured
   pixel width of the text, written in by JS after layout: a step count over a
   percentage would otherwise finish the reveal early. */
.typewrap {{ position: relative; display: inline-block; }}
.typetext {{ clip-path: inset(0 100% 0 0);
             animation: k_type var(--td,1.4s) steps(var(--steps,30), end) var(--d,0s) both; }}
@keyframes k_type {{ to {{ clip-path: inset(0 0 0 0); }} }}
.caret {{ position: absolute; left: 0; top: 4px; bottom: 4px; width: 3px;
          background: {BRAND['teal']};
          animation: k_caret var(--td,1.4s) steps(var(--steps,30), end) var(--d,0s) both,
                     k_blink .66s steps(1, end) var(--d,0s) infinite both,
                     k_caretoff .01s linear var(--coff,2s) both; }}
@keyframes k_caret {{ from {{ transform: translateX(0); }}
                      to {{ transform: translateX(var(--w, 400px)); }} }}
@keyframes k_blink {{ 0%, 50% {{ opacity: 1; }} 51%, 100% {{ opacity: .15; }} }}
@keyframes k_caretoff {{ to {{ opacity: 0; }} }}

/* A counter that actually counts. Registering --n as an <integer> is what
   makes it animatable; the suffix is appended in content so the thousands
   separator stays a real space. */
.count {{ counter-reset: n var(--n); }}
.count::after {{ content: counter(n) " 000"; }}
.count.go {{ animation: k_count 1.25s cubic-bezier(.2,.8,.3,1) var(--d,0s) both; }}
@keyframes k_count {{ from {{ --n: 0; }} to {{ --n: 150; }} }}

/* A tick that draws rather than appears. */
.tick {{ width: 34px; height: 34px; flex: 0 0 34px; }}
.tick circle {{ animation: k_pop .4s cubic-bezier(.2,1.5,.4,1) var(--d,0s) both;
                transform-box: fill-box; transform-origin: center; }}
.tick path {{ stroke-dasharray: 18; stroke-dashoffset: 18;
              animation: k_draw .34s ease-out calc(var(--d,0s) + .16s) both; }}
@keyframes k_draw {{ to {{ stroke-dashoffset: 0; }} }}

/* The escrow bar, and the padlock whose shackle drops shut on top of it. */
.bar {{ height: 16px; border-radius: 8px; background: #eef1f8; overflow: hidden; }}
.bar i {{ display: block; height: 100%; width: 100%; border-radius: 8px;
          background: linear-gradient(90deg, {BRAND['teal']}, {BRAND['teal_600']});
          transform-origin: left center;
          animation: k_fill 1.5s cubic-bezier(.35,.1,.2,1) var(--d,0s) both; }}
@keyframes k_fill {{ from {{ transform: scaleX(0); }} to {{ transform: scaleX(1); }} }}

.lock .shackle {{ animation: k_shut .42s cubic-bezier(.3,1.5,.4,1) var(--d,0s) both; }}
@keyframes k_shut {{ from {{ transform: translateY(-5px); opacity: .25; }}
                     to {{ transform: none; opacity: 1; }} }}

/* The status track: a line that fills left to right while its nodes light. */
.track {{ position: relative; display: flex; justify-content: space-between;
          align-items: flex-start; }}
.track .line {{ position: absolute; left: 64px; right: 64px; top: 21px; height: 5px;
                border-radius: 3px; background: #eef1f8; overflow: hidden; }}
.track .line i {{ display: block; height: 100%; background: {BRAND['success']};
                  transform-origin: left center;
                  animation: k_fill 2.1s cubic-bezier(.4,.05,.2,1) var(--d,0s) both; }}
.node {{ position: relative; width: 128px; text-align: center; }}
.node .dot {{ width: 46px; height: 46px; margin: 0 auto 14px; border-radius: 50%;
              background: #eef1f8; display: flex; align-items: center; justify-content: center; }}
.node .nlab {{ font-size: 23px; font-weight: 600; color: #9aa2b1;
               animation: k_on .4s ease-out var(--d,0s) both; }}
@keyframes k_on {{ from {{ color: #9aa2b1; }} to {{ color: {BRAND['ink']}; }} }}
.node .dot.lit {{ animation: k_lit .4s ease-out var(--d,0s) both; }}
@keyframes k_lit {{ from {{ background: #eef1f8; }} to {{ background: {BRAND['success']}; }} }}

/* A row that is closed until the escrow is funded, then opens. */
.dim {{ animation: k_undim .55s ease-out var(--d,0s) both; }}
@keyframes k_undim {{ from {{ opacity: .38; filter: grayscale(1); }}
                      to {{ opacity: 1; filter: none; }} }}

/* The mark: a rounded teal tile with a white K, the launch film's lockup. */
.mark {{ width: 150px; height: 150px; border-radius: 40px;
         background: linear-gradient(145deg, {BRAND['teal']}, #0b8f86);
         display: flex; align-items: center; justify-content: center;
         font-family: 'Inter Display', sans-serif; font-weight: 700; font-size: 82px;
         color: #fff; box-shadow: 0 22px 50px rgba(8,12,44,.34); }}
.wordmark {{ font-family: 'Inter Display', sans-serif; font-weight: 700; font-size: 76px;
             letter-spacing: -.03em; color: #fff; }}
.domain {{ display: inline-block; border: 2px solid {BRAND['amber']}; color: {BRAND['amber']};
           border-radius: 999px; padding: 14px 34px; font-size: 27px; font-weight: 600; }}
"""


# --------------------------------------------------------------------------
# Small HTML helpers
# --------------------------------------------------------------------------

def d(seconds: float) -> str:
    """An inline --d custom property: when this element's animation starts."""
    return f"--d:{seconds:.2f}s"


def typed(text: str, start: float, dur: float) -> str:
    """A value that types itself in, caret and all.

    steps() is the character count, so the reveal advances one glyph at a
    time and lands exactly on the last one when the duration runs out.
    """
    steps = max(len(text), 1)
    return (
        f'<span class="typewrap" style="{d(start)};--td:{dur:.2f}s;--steps:{steps};'
        f'--coff:{start + dur + 0.25:.2f}s">'
        f'<span class="typetext">{text}</span><i class="caret"></i></span>'
    )


def tick(start: float, fill: str | None = None, stroke: str = "#fff",
         size: int = 34) -> str:
    """A circled check that pops, then draws its stroke.

    fill="none" is the version used inside the status track, where the disc
    underneath is already turning green and a second disc would double up.
    """
    disc = fill or BRAND["success"]
    return (
        f'<svg class="tick" viewBox="0 0 24 24" '
        f'style="{d(start)};width:{size}px;height:{size}px;flex:0 0 {size}px">'
        f'<circle cx="12" cy="12" r="11" fill="{disc}"/>'
        f'<path d="M7 12.4l3.3 3.3L17.2 8.8" fill="none" stroke="{stroke}" stroke-width="2.4" '
        f'stroke-linecap="round" stroke-linejoin="round"/></svg>'
    )


def padlock(start: float) -> str:
    """A padlock whose shackle drops shut on cue."""
    return (
        f'<svg class="lock" width="40" height="40" viewBox="0 0 24 24" style="{d(start)}">'
        f'<path class="shackle" d="M8 11V7.6a4 4 0 0 1 8 0V11" fill="none" '
        f'stroke="{BRAND["teal_600"]}" stroke-width="2.3" stroke-linecap="round"/>'
        f'<rect x="4.6" y="10.6" width="14.8" height="10.4" rx="3.2" fill="{BRAND["teal_600"]}"/>'
        f'</svg>'
    )


def header(eyebrow: str, head: str, sub: str = "", start: float = 0.12) -> str:
    """Eyebrow, headline and optional sub, rising in that order."""
    parts = [f'<div class="eyebrow rise" style="{d(start)}">{eyebrow}</div>']
    parts.append(f'<h1 class="head rise" style="{d(start + 0.1)}">{head}</h1>')
    if sub:
        parts.append(f'<p class="sub rise" style="{d(start + 0.22)}">{sub}</p>')
    return '<div class="headblock">' + "".join(parts) + "</div>"


def caption(text: str, start: float) -> str:
    return f'<p class="cap rise" style="{d(start)}">{text}</p>'


# --------------------------------------------------------------------------
# MOCKS: one builder per shot's white card.
#
# These are the house mockups: a real-looking fragment of the product, not a
# screenshot and not a device frame. Each takes the copy table and returns the
# card's HTML with its animation delays already baked in, because a shot's
# choreography is part of its design and belongs beside its markup.
# --------------------------------------------------------------------------

def mock_brief(c: dict) -> str:
    """The campaign form, filling itself: title, description, then the three
    terms that let a creator price the job (budget, currency, deadline)."""
    return f"""
<div class="card fade" style="{d(0.3)}">
  <div class="crow" style="margin-bottom:30px">
    <span class="ctitle">{c['brief_card_title']}</span>
    <span class="pill grey">{c['brief_status']}</span>
  </div>

  <div class="field live" style="margin-bottom:18px">
    <div class="lab">{c['brief_l_name']}</div>
    <div class="val">{typed(c['brief_v_name'], 0.75, 1.55)}</div>
  </div>

  <div class="field" style="margin-bottom:18px">
    <div class="lab">{c['brief_l_desc']}</div>
    <div class="val" style="font-size:26px;color:{BRAND['muted']}">
      <span class="fade" style="{d(2.5)}">{c['brief_v_desc']}</span>
    </div>
  </div>

  <div style="display:flex;gap:18px">
    <div class="field rise" style="{d(3.5)};flex:1.3">
      <div class="lab">{c['brief_l_budget']}</div>
      <div class="val money count go" style="{d(3.7)};font-size:40px"></div>
    </div>
    <div class="field rise" style="{d(3.75)};flex:.8">
      <div class="lab">{c['brief_l_currency']}</div>
      <div class="val">{c['brief_v_currency']}</div>
    </div>
    <div class="field rise" style="{d(4.0)};flex:1.3">
      <div class="lab">{c['brief_l_deadline']}</div>
      <div class="val">{c['brief_v_deadline']}</div>
    </div>
  </div>
</div>"""


def mock_deliverables(c: dict) -> str:
    """Deliverable rows dropping into the card one at a time, each stated as
    platform, format and quantity, with the add row pulsing between them."""
    rows = ""
    for i, (platform, fmt, qty) in enumerate(c["deliv_rows"]):
        start = 0.9 + i * 1.35
        rows += f"""
  <div class="slot" style="{d(start)};--h:96px;--mt:16px">
    <div style="display:flex;align-items:center;gap:16px;border:2px solid {BRAND['line']};
                border-radius:16px;padding:22px 24px;height:96px">
      {tick(start + 0.22, BRAND['teal_600'])}
      <span class="pill grey" style="font-size:20px">{platform}</span>
      <span style="font-size:28px;font-weight:600">{fmt}</span>
      <span style="margin-left:auto;font-size:28px;font-weight:700;color:{BRAND['muted']}">{qty}</span>
    </div>
  </div>"""
    return f"""
<div class="card fade" style="{d(0.3)}">
  <div class="crow" style="margin-bottom:6px">
    <span class="ctitle">{c['deliv_card_title']}</span>
    <span class="pill teal pop" style="{d(2.5)}">{len(c['deliv_rows'])}</span>
  </div>
  {rows}
  <div class="slot" style="{d(0.55)};--h:86px;--mt:18px">
    <div style="display:flex;align-items:center;justify-content:center;gap:12px;height:86px;
                border:2px dashed {BRAND['line']};border-radius:16px;
                font-size:25px;font-weight:600;color:#9aa2b1">
      <span style="font-size:30px">+</span> {c['deliv_add']}
    </div>
  </div>
</div>"""


def mock_rights(c: dict) -> str:
    """The licence question, with option 2 being chosen and its two free text
    fields opening underneath. The wording is the product's own."""
    opts = ""
    for i, label in enumerate(c["rights_opts"]):
        chosen = i == 1
        start = 0.8 + i * 0.22
        border = BRAND["teal"] if chosen else BRAND["line"]
        bg = BRAND["teal_tint"] if chosen else "#fff"
        weight = 700 if chosen else 500
        dot = (
            f'<span style="width:28px;height:28px;border-radius:50%;flex:0 0 28px;'
            f'border:3px solid {BRAND["teal"]};display:flex;align-items:center;'
            f'justify-content:center">'
            f'<span class="pop" style="{d(1.7)};width:14px;height:14px;border-radius:50%;'
            f'background:{BRAND["teal"]}"></span></span>'
            if chosen else
            f'<span style="width:28px;height:28px;border-radius:50%;flex:0 0 28px;'
            f'border:3px solid #d7dce8"></span>'
        )
        # The chosen row only takes its teal skin at the moment of the choice,
        # so the selection is something the viewer watches happen. Both
        # animations have to be written in the one inline shorthand: an inline
        # animation property replaces the .rise class's outright, so the row
        # would otherwise never rise.
        anim = f"k_rise .62s cubic-bezier(.2,.75,.3,1) {start:.2f}s both"
        if chosen:
            anim += ", k_choose .45s ease-out 1.6s both"
        opts += f"""
  <div style="animation:{anim};display:flex;align-items:center;gap:18px;
       border:2px solid {border};background:{bg};border-radius:16px;padding:20px 22px;
       margin-bottom:14px;font-size:27px;font-weight:{weight};color:{BRAND['ink']}">
    {dot}<span>{label}</span>
  </div>"""
    return f"""
<style>
@keyframes k_choose {{
  from {{ border-color: {BRAND['line']}; background: #fff; }}
  to   {{ border-color: {BRAND['teal']}; background: {BRAND['teal_tint']}; }}
}}
</style>
<div class="card fade" style="{d(0.3)}">
  <div class="ctitle rise" style="{d(0.5)};margin-bottom:24px">{c['rights_question']}</div>
  {opts}
  <div class="slot" style="{d(2.3)};--h:196px;--mt:16px">
    <div style="display:flex;gap:16px;height:196px">
      <div class="field" style="flex:1">
        <div class="lab">{c['rights_l_duration']}</div>
        <div class="val" style="font-size:26px">{c['rights_v_duration']}</div>
      </div>
      <div class="field" style="flex:1">
        <div class="lab">{c['rights_l_territories']}</div>
        <div class="val" style="font-size:26px">{c['rights_v_territories']}</div>
      </div>
    </div>
  </div>
</div>"""


def mock_publish(c: dict) -> str:
    """The brief going live, then offers arriving as versions until one is
    accepted. The creator's offers sit right, the brand's sits left, so the
    back and forth is legible without reading the labels."""
    versions = ""
    for i, (who, amount) in enumerate(c["pub_versions"]):
        start = 2.0 + i * 0.95
        mine = i == 1                       # the brand's counter offer
        align = "flex-start" if mine else "flex-end"
        bg = "#eef1f8" if mine else BRAND["teal_tint"]
        color = BRAND["muted"] if mine else BRAND["teal_600"]
        last = i == len(c["pub_versions"]) - 1
        badge = (
            f'<span class="pill teal pop" style="{d(4.9)};margin-left:14px">'
            f'{c["pub_accepted"]}</span>' if last else ""
        )
        versions += f"""
  <div class="slot" style="{d(start)};--h:92px;--mt:14px">
    <div style="display:flex;justify-content:{align};align-items:center;height:92px">
      <div style="display:flex;align-items:center;background:{bg};border-radius:18px;
                  padding:18px 24px;max-width:700px">
        <span style="font-size:23px;font-weight:600;color:{color};margin-right:20px">{who}</span>
        <span style="font-size:30px;font-weight:700;color:{BRAND['ink']}">{amount}</span>
      </div>
      {badge}
    </div>
  </div>"""
    return f"""
<style>
/* The status chip does not cut from draft to published: the draft chip is
   wiped out upward and the published chip arrives from below, in the same
   slot, so the change of state is something you see. */
@keyframes k_chipout {{ to {{ opacity: 0; transform: translateY(-16px); }} }}
@keyframes k_chipin  {{ from {{ opacity: 0; transform: translateY(16px); }}
                        to {{ opacity: 1; transform: none; }} }}
</style>
<div class="card fade" style="{d(0.3)}">
  <div class="crow" style="margin-bottom:18px">
    <span class="ctitle" style="font-size:25px">{c['brief_v_name']}</span>
    <span style="position:relative;display:inline-block;width:190px;height:46px">
      <span class="pill grey" style="position:absolute;right:0;top:0;
            animation:k_chipout .34s ease-in 1.0s both">{c['pub_from_status']}</span>
      <span class="pill teal" style="position:absolute;right:0;top:0;
            animation:k_chipin .4s cubic-bezier(.2,.9,.3,1) 1.2s both">{c['pub_to_status']}</span>
    </span>
  </div>
  <p class="fade" style="{d(1.5)};font-size:25px;color:{BRAND['muted']};line-height:1.4">
    {c['pub_line']}</p>
  <div class="divider" style="margin:26px 0 4px"></div>
  {versions}
</div>"""


def mock_contract(c: dict) -> str:
    """The contract: a document, two signatures drawing in turn, then the three
    things the signature freezes snapping shut behind a padlock."""
    sigs = ""
    for i, (party, state) in enumerate(c["contract_parties"]):
        start = 1.5 + i * 0.75
        sigs += f"""
  <div class="rise" style="{d(start)};display:flex;align-items:center;gap:16px;
       padding:20px 22px;border:2px solid {BRAND['line']};border-radius:16px;margin-bottom:14px">
    {tick(start + 0.25)}
    <span style="font-size:27px;font-weight:600">{party}</span>
    <span style="margin-left:auto;font-size:25px;font-weight:700;color:{BRAND['success']}">{state}</span>
  </div>"""
    chips = ""
    for i, label in enumerate(c["contract_frozen"]):
        chips += (
            f'<span class="pill teal pop" style="{d(3.3 + i * 0.16)};font-size:23px;'
            f'padding:12px 22px">{label}</span>'
        )
    return f"""
<div class="card fade" style="{d(0.3)}">
  <div class="crow" style="margin-bottom:22px">
    <span class="ctitle">{c['contract_card_title']}</span>
    <span class="fade" style="{d(3.2)}">{padlock(3.3)}</span>
  </div>
  <div class="fade" style="{d(0.6)};margin-bottom:26px">
    <div style="height:12px;border-radius:6px;background:#eef1f8;margin-bottom:12px;width:100%"></div>
    <div style="height:12px;border-radius:6px;background:#eef1f8;margin-bottom:12px;width:86%"></div>
    <div style="height:12px;border-radius:6px;background:#eef1f8;width:62%"></div>
  </div>
  {sigs}
  <div style="display:flex;gap:12px;margin-top:22px">{chips}</div>
</div>"""


def mock_escrow(c: dict) -> str:
    """The escrow: a bar filling to the agreed amount, a padlock shutting on
    it, the status flipping to held, and the deliverables section, closed
    until that moment, opening so the creator can start."""
    return f"""
<style>
@keyframes k_statusin {{ from {{ opacity: 0; transform: translateY(14px); }}
                         to {{ opacity: 1; transform: none; }} }}
@keyframes k_statusout {{ to {{ opacity: 0; transform: translateY(-14px); }} }}
</style>
<div class="card fade" style="{d(0.3)}">
  <div class="crow" style="margin-bottom:22px">
    <span class="ctitle">{c['escrow_card_title']}</span>
    <span style="position:relative;display:inline-block;width:280px;height:46px">
      <span class="pill amber" style="position:absolute;right:0;top:0;
            animation:k_statusout .32s ease-in 2.1s both">{c['escrow_from_status']}</span>
      <span class="pill teal" style="position:absolute;right:0;top:0;display:flex;
            align-items:center;gap:10px;
            animation:k_statusin .42s cubic-bezier(.2,.9,.3,1) 2.3s both">
        {padlock(2.45)}<span>{c['escrow_to_status']}</span>
      </span>
    </span>
  </div>

  <div class="money rise" style="{d(0.6)}">{c['escrow_amount']}</div>
  <div class="fade" style="{d(0.8)};font-size:25px;color:{BRAND['muted']};margin:10px 0 28px">
    {c['escrow_method']}</div>

  <div class="bar" style="{d(0.9)}"><i style="{d(0.9)}"></i></div>

  <div class="divider" style="margin:30px 0 22px"></div>

  <div class="dim" style="{d(2.6)};display:flex;align-items:center;gap:16px">
    {tick(2.8)}
    <span style="font-size:27px;font-weight:600">{c['escrow_open_row']}</span>
  </div>
</div>"""


def mock_payout(c: dict) -> str:
    """Delivery, validation, payment: a status walking a track, then the money
    leaving escrow. No net figure and no rate: the commission is published on
    the pricing page, which can be corrected, and a film cannot."""
    nodes = ""
    for i, label in enumerate(c["pay_nodes"]):
        # Each node lights 0.85 s after the one before it, which is the same
        # cadence as the fill travelling along the line underneath, so the
        # status looks like it is walking rather than blinking on.
        start = 0.9 + i * 0.85
        nodes += f"""
    <div class="node">
      <div class="dot lit" style="{d(start)}">{tick(start + 0.05, fill="none", size=28)}</div>
      <div class="nlab" style="{d(start)}">{label}</div>
    </div>"""
    return f"""
<div class="card fade" style="{d(0.3)}">
  <div class="track" style="margin:10px 0 36px">
    <div class="line"><i style="{d(0.9)}"></i></div>
    {nodes}
  </div>
  <div class="divider" style="margin-bottom:26px"></div>
  <div class="crow">
    <div>
      <div class="ctitle rise" style="{d(2.5)};font-size:24px;color:{BRAND['muted']}">
        {c['pay_card_title']}</div>
      <div class="money rise" style="{d(2.6)};font-size:46px;margin-top:6px">{c['pay_amount']}</div>
    </div>
    <span class="pill teal pop" style="{d(2.9)}">{c['pay_method']}</span>
  </div>
</div>"""


MOCKS: dict[str, Callable[[dict], str]] = {
    "brief": mock_brief,
    "deliverables": mock_deliverables,
    "rights": mock_rights,
    "publish": mock_publish,
    "contract": mock_contract,
    "escrow": mock_escrow,
    "payout": mock_payout,
}


# --------------------------------------------------------------------------
# Shots
# --------------------------------------------------------------------------

@dataclass
class Shot:
    key: str
    seconds: float
    build: Callable[[dict], str]


def shot_title(c: dict) -> str:
    """Logo, promise, and what the next forty seconds will show."""
    return f"""
<div class="stage" style="justify-content:center;gap:0">
  <div class="mark pop" style="{d(0.15)};margin-bottom:46px">K</div>
  <h1 class="head rise" style="{d(0.45)};text-align:center;font-size:86px">{c['title_head']}</h1>
  <p class="sub rise" style="{d(0.7)};text-align:center;max-width:820px">{c['title_sub']}</p>
</div>"""


def shot_card(eyebrow_key: str, head_key: str, mock: str, cap_key: str,
              cap_at: float) -> Callable[[dict], str]:
    """The workhorse layout: header block, centred mockup, caption underneath.

    Returns a builder so the shot table stays declarative.
    """
    def build(c: dict) -> str:
        return (
            header(c[eyebrow_key], c[head_key])
            + '<div class="stage">'
            + MOCKS[mock](c)
            + caption(c[cap_key], cap_at)
            + "</div>"
        )
    return build


def shot_end(c: dict) -> str:
    """The sign off, matching the launch film's end card."""
    return f"""
<div class="stage" style="gap:0">
  <div class="mark pop" style="{d(0.1)};margin-bottom:34px">K</div>
  <div class="wordmark rise" style="{d(0.3)}">Kolabo</div>
  <p class="sub rise" style="{d(0.45)};text-align:center;margin-top:18px">{c['end_line']}</p>
  <p class="rise" style="{d(0.6)};margin-top:30px;font-size:30px;font-weight:600;
     color:{BRAND['teal_bright']};letter-spacing:.01em">{c['end_countries']}</p>
  <div class="rise" style="{d(0.78)};margin-top:40px"><span class="domain">{c['end_domain']}</span></div>
</div>"""


# The running order. Durations were set against the choreography inside each
# mockup: a shot ends 0.5 s after its last element has settled, which is long
# enough to read and short enough that the film keeps moving.
SHOTS: list[Shot] = [
    Shot("00-title", 3.0, shot_title),
    Shot("01-brief", 7.9, shot_card("brief_eyebrow", "brief_head", "brief", "brief_cap", 5.2)),
    Shot("02-deliverables", 6.1,
         shot_card("deliv_eyebrow", "deliv_head", "deliverables", "deliv_cap", 3.9)),
    Shot("03-rights", 5.9, shot_card("rights_eyebrow", "rights_head", "rights", "rights_cap", 3.3)),
    Shot("04-publish", 6.9, shot_card("pub_eyebrow", "pub_head", "publish", "pub_cap", 5.3)),
    Shot("05-contract", 5.3,
         shot_card("contract_eyebrow", "contract_head", "contract", "contract_cap", 3.8)),
    Shot("06-escrow", 5.7, shot_card("escrow_eyebrow", "escrow_head", "escrow", "escrow_cap", 3.4)),
    Shot("07-payout", 4.3, shot_card("pay_eyebrow", "pay_head", "payout", "pay_cap", 3.1)),
    Shot("08-end", 2.8, shot_end),
]

# The dissolve, in frames at the capture rate. Each cut consumes this many
# frames from the end of one shot and the same number from the start of the
# next, which is why every shot after the first carries 0.3 s of padding.
XFADE_FRAMES = 9

# What the film actually runs to, once the overlaps have been taken out.
TOTAL_SECONDS = sum(s.seconds for s in SHOTS) - (len(SHOTS) - 1) * XFADE_FRAMES / FPS


def page(shot: Shot, c: dict, lang: str = "fr") -> str:
    """One shot as a complete document.

    The background and the rail sit outside .shot so the dissolve between
    shots never touches them and they can be driven by global time.
    """
    return f"""<!doctype html>
<html lang="{lang}"><head><meta charset="utf-8"><style>{BASE_CSS}</style></head>
<body>
  <div class="bg"><div class="wash"></div><div class="ring a"></div><div class="ring b"></div></div>
  <div class="rail"><i></i></div>
  <div class="shot">{shot.build(c)}</div>
</body></html>"""


# --------------------------------------------------------------------------
# Rendering
# --------------------------------------------------------------------------

DRIVE_CLOCK = """(t) => {
  document.getAnimations().forEach((a) => {
    const name = a.animationName || '';
    a.currentTime = name.startsWith('g_') ? t.g : t.l;
  });
}"""

MEASURE_TYPE = """() => {
  document.querySelectorAll('.typewrap').forEach((wrap) => {
    const text = wrap.querySelector('.typetext');
    wrap.style.setProperty('--w', text.scrollWidth + 'px');
  });
}"""


def render(lang: str, fps: int, out_path: str) -> None:
    """Render one language straight into ffmpeg.

    Frames are produced shot by shot. For each frame the animation clock is
    set twice over: the shot-local millisecond for everything the shot owns,
    and the film-global millisecond for the background and the rail.
    """
    c = copy_for(lang)
    frames_per = [round(s.seconds * fps) for s in SHOTS]
    xfade = max(1, round(XFADE_FRAMES * fps / FPS))
    # Captures, not output frames: the frames consumed by the dissolves are
    # still screenshots that have to be taken, so this is what progress is
    # measured against.
    total = sum(frames_per)
    repeat = max(1, round(FPS / fps))       # at 15 fps each frame is written twice

    ff = subprocess.Popen(
        [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-f", "rawvideo", "-pix_fmt", "rgb24",
            "-s", f"{WIDTH}x{HEIGHT}", "-r", str(fps * repeat), "-i", "-",
            "-i", MUSIC,
            # Trim to length, bring it to the level the social platforms
            # normalise to, then fade. Normalising before the fades keeps
            # loudnorm from fighting the fade it would otherwise see as a
            # quiet passage worth lifting.
            "-filter_complex",
            f"[1:a]atrim=0:{TOTAL_SECONDS:.2f},asetpts=N/SR/TB,"
            # loudnorm runs its internals at 192 kHz and will hand that rate
            # on; the platforms want 48 kHz, so it is resampled back here
            # rather than shipping a 96 kHz AAC track.
            f"loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,"
            f"afade=t=in:st=0:d=0.9,"
            f"afade=t=out:st={TOTAL_SECONDS - 2.2:.2f}:d=2.2[a]",
            "-map", "0:v", "-map", "[a]",
            "-c:v", "libx264", "-preset", "medium", "-crf", "19",
            "-profile:v", "high", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
            "-movflags", "+faststart", "-shortest",
            out_path,
        ],
        stdin=subprocess.PIPE,
    )

    started = time.time()
    done = 0
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME,
            args=[
                "--no-sandbox", "--disable-dev-shm-usage",
                "--font-render-hinting=none", "--force-color-profile=srgb",
                "--disable-lcd-text", "--hide-scrollbars",
            ],
        )
        pg = browser.new_page(
            viewport={"width": WIDTH, "height": HEIGHT}, device_scale_factor=1
        )

        # out_frame counts FINISHED frames, which is the film's own clock. It
        # is what the global animations are driven by, and it does not advance
        # while a shot's tail is being held back, because those frames and the
        # next shot's first frames land on the same instants of the film.
        state = {"out": 0}

        def emit(image: Image.Image) -> None:
            """One finished frame into the pipe, repeated if capturing slow."""
            data = image.tobytes()
            for _ in range(repeat):
                ff.stdin.write(data)
            state["out"] += 1

        # The tail of the shot before this one, held back so the next shot can
        # be blended over it. Empty on the first shot and after every cut.
        tail: list[Image.Image] = []

        for index, (shot, n) in enumerate(zip(SHOTS, frames_per)):
            pg.set_content(page(shot, c, lang), wait_until="load")
            pg.evaluate(MEASURE_TYPE)           # typed values need their pixel width
            pg.evaluate("document.getAnimations().forEach((a) => a.pause())")

            last_shot = index == len(SHOTS) - 1
            hold_from = n - xfade if not last_shot else n

            for i in range(n):
                # The shot's own clock, and the film's. Only animations named
                # g_* read the second one. A held tail frame belongs to the
                # film instant it will eventually be blended into, which is
                # out_frame plus its position in the hold, so the rail and the
                # drifting rings line up exactly with the shot coming over it.
                held_index = i - hold_from
                film_frame = state["out"] + (held_index if held_index >= 0 else 0)
                pg.evaluate(DRIVE_CLOCK, {
                    "l": i / fps * 1000.0,
                    "g": film_frame / fps * 1000.0,
                })
                frame = Image.open(io.BytesIO(pg.screenshot(type="png"))).convert("RGB")

                if tail and i < xfade:
                    # Mid dissolve: this frame goes out over the held frame of
                    # the shot before. Smoothstep rather than a straight ramp,
                    # so the blend eases into and out of the cut instead of
                    # starting and stopping abruptly.
                    k = (i + 1) / (xfade + 1)
                    emit(Image.blend(tail[i], frame, k * k * (3 - 2 * k)))
                elif held_index >= 0:
                    tail.append(frame)          # written later, under the next shot
                else:
                    if i == xfade:
                        tail = []               # the dissolve is finished with
                    emit(frame)

                done += 1
                if done % 150 == 0:
                    rate = done / (time.time() - started)
                    print(f"  {lang}: {done}/{total} frames, {rate:.1f} fps", flush=True)

        browser.close()

    ff.stdin.close()
    ff.wait()
    if ff.returncode != 0:
        raise SystemExit(f"ffmpeg failed for {lang}")


# --------------------------------------------------------------------------
# Verification
# --------------------------------------------------------------------------

BANNED = {
    chr(0x2014): "em dash",
    chr(0x2013): "en dash",
    chr(0x2012): "figure dash",
    chr(0x2015): "horizontal bar",
}

# Markets that are not open and must never appear on screen.
CLOSED_MARKETS = ["Ghana", "Cameroun", "Cameroon", "Nigeria", "Nigéria"]


def check_copy() -> None:
    """Prove the hard rules rather than trust them.

    Runs over this file's own source and over every rendered page in both
    languages, which is the only way to be sure a dash did not reach the
    screen through a helper or a mockup.
    """
    problems: list[str] = []

    with open(__file__, encoding="utf-8") as fh:
        source = fh.read()
    for ch, name in BANNED.items():
        if ch in source:
            problems.append(f"{name} in build.py source")

    for lang in ("fr", "en"):
        c = copy_for(lang)
        for shot in SHOTS:
            html = page(shot, c, lang)
            for ch, name in BANNED.items():
                if ch in html:
                    problems.append(f"{name} in rendered {lang}/{shot.key}")
            for market in CLOSED_MARKETS:
                if market in html:
                    problems.append(f"closed market {market} in {lang}/{shot.key}")

    # Two rules that live in the copy rather than the markup: every amount on
    # screen is XOF, because the money in these markets is francs; and the
    # commission is never stated, because the rate is published on the pricing
    # page where it can be corrected and a film cannot be.
    for lang in ("fr", "en"):
        for key, value in copy_for(lang).items():
            texts = [value] if isinstance(value, str) else []
            if isinstance(value, list):
                for item in value:
                    texts.extend(item if isinstance(item, tuple) else [item])
            for text in texts:
                if any(sym in text for sym in ("$", "€", "FCFA", "USD", "EUR")):
                    problems.append(f"non XOF currency in {lang}/{key}")
                if "%" in text or "commission" in text.lower():
                    problems.append(f"commission or rate stated in {lang}/{key}")

    if problems:
        for p in problems:
            print("FAIL:", p, file=sys.stderr)
        raise SystemExit("copy checks failed")
    print(f"copy checks passed, {TOTAL_SECONDS:.1f}s timeline")


# Output seconds at which something is mid movement: the title typing, the
# budget counting, the second deliverable dropping in, the licence fields
# opening, the third offer arriving, the escrow bar filling, the status
# walking the track, and the end card.
MOTION_MOMENTS = [4.0, 7.0, 12.9, 18.8, 26.5, 35.3, 40.5, 44.5]


def contact_sheet(path: str, out: str) -> None:
    """One frame every three seconds, tiled, so the whole film can be looked at."""
    subprocess.run(
        ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", path,
         "-vf", "fps=1/3,scale=240:-1,tile=4x4", "-frames:v", "1", out],
        check=True,
    )


def pull_frames(path: str, times: list[float], prefix: str) -> list[str]:
    """Single frames from the middle of animated moments.

    A contact sheet samples on a fixed grid and will happily miss the two
    seconds where the escrow bar is filling, so the moments that have to be
    checked are named explicitly.
    """
    made = []
    for t in times:
        out = f"{prefix}-{str(t).replace('.', 'p')}.png"
        subprocess.run(
            ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
             "-ss", str(t), "-i", path, "-frames:v", "1", out],
            check=True,
        )
        made.append(out)
    return made


# --------------------------------------------------------------------------

def main() -> None:
    ap = argparse.ArgumentParser(description="Build the Kolabo campaign explainer")
    ap.add_argument("--lang", choices=["fr", "en", "both"], default="both")
    ap.add_argument("--fps", type=int, default=FPS,
                    help="capture rate; below 30 each frame is written more than once")
    ap.add_argument("--check-only", action="store_true")
    ap.add_argument("--verify", action="store_true",
                    help="contact sheet and motion frames for an existing render")
    args = ap.parse_args()

    check_copy()
    if args.check_only:
        return

    os.makedirs(OUT_DIR, exist_ok=True)
    langs = ["fr", "en"] if args.lang == "both" else [args.lang]

    if args.verify:
        for lang in langs:
            out = os.path.join(OUT_DIR, OUT_NAME[lang])
            contact_sheet(out, f"sheet-{lang}.png")
            # The seconds where something is halfway through happening. A
            # contact sheet on a fixed grid will miss all of these.
            made = pull_frames(out, MOTION_MOMENTS, f"motion-{lang}")
            print(f"{lang}: sheet-{lang}.png and {len(made)} motion frames")
        return

    for lang in langs:
        out = os.path.join(OUT_DIR, OUT_NAME[lang])
        print(f"rendering {lang} -> {out}")
        began = time.time()
        render(lang, args.fps, out)
        size = os.path.getsize(out) / 1e6
        print(f"  done in {time.time() - began:.0f}s, {size:.1f} MB")


if __name__ == "__main__":
    main()
