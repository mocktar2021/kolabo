#!/usr/bin/env python3
"""Kolabo creator-onboarding explainer, 1080x1920, French and English.

WHAT THIS IS, AND HOW IT DIFFERS FROM THE LAUNCH FILM

`web/marketing/launch-video/build.py` renders twelve stills and moves a camera
over them. That is right for a film whose job is tone. It is wrong here: this
one has to teach nine steps to somebody who is scrolling with the sound off, so
the screen has to DO the thing it is describing. Fields fill, a code lands
digit by digit, three package cards arrive one at a time against a progress
bar, a checklist ticks. A viewer who reads nothing still sees a profile being
assembled.

THE CLOCK IS DRIVEN, NOT SLEPT ON

The whole film is ONE html document. Every shot lives in it at once, and every
animated property is a paused CSS animation whose `animation-delay` is its
absolute position in the 45 second timeline. To render frame n we set

    document.getAnimations().forEach((a) => { a.currentTime = ms; });

and screenshot. `Animation.currentTime` is measured from the start of the
delay, so passing the film time to every animation puts each one exactly where
it belongs: still at its `from` state if its delay has not elapsed, holding its
`to` state if it has finished, mid-tween otherwise. Three consequences, all of
them the point:

  * every frame is reproducible, so a rerun is byte-comparable and a bug is
    findable at a known frame number rather than "somewhere around 22 seconds";
  * timing is arithmetic, so moving a beat is editing a number here, not
    re-recording a capture;
  * nothing depends on how fast the box is. A slow machine makes the build
    slower, never different.

Every animation therefore needs `both` fill (so it holds at each end) and the
`paused` play state (so the wall clock cannot advance it between the evaluate
and the screenshot). `A()` below enforces both; nothing should write an
`animation:` shorthand by hand.

THE NINE STEPS ARE THE PRODUCT'S, NOT A STORY ABOUT IT

Order and wording come from `web/src/pages/Onboarding.tsx` and
`web/src/lib/onboardingStrings.ts`. The live gate is read off
`backend/app/modules/profiles/service.onboarding_status`, which computes

    is_live = has_bio and has_categories and has_pricing
              and has_birth_date and has_party_details

`has_social` is in the payload and is NOT in that conjunction. The film says so
out loud in the last shot, because a creator who believes a Facebook
connection is compulsory will stall at a step that was never a gate, and a
creator who believes it is worthless will never get a confirmed follower count.
Both failures are expensive, so the distinction gets its own row and its own
colour rather than a footnote.

CONSTRAINTS THAT ARE NOT NEGOTIABLE

  * No em dashes and no en dashes, anywhere: source, comments, screen. Checked
    programmatically at the bottom of this file, over this file and over the
    generated html, so the rule cannot rot.
  * Open markets are Benin, Togo, Cote d'Ivoire and Senegal, and money is XOF.
    `web/src/lib/countries.ts` is the list this agrees with. Ghana, Cameroon
    and Nigeria appear nowhere.
  * No photography, no generated imagery, no people. Product mockups,
    typography and diagrams only.
  * No testimonials, no star ratings, no app store badges. A fabricated
    five star review card was cut from this product once already.
  * No voiceover. These are watched muted and the on-screen text carries the
    whole explanation. Nothing may depend on hearing anything.

USAGE

    python3 build.py              both languages
    python3 build.py fr           one language
    python3 build.py --fps 15     half rate, frames doubled on the way out

Output lands in /mnt/user-data/outputs/video.
"""

import io
import json
import pathlib
import subprocess
import sys
import time

from PIL import Image
from playwright.sync_api import sync_playwright

# ---------------------------------------------------------------- film basics

W, H = 1080, 1920
FILM = 45.0          # seconds, the full running length
FPS = 30             # overridable with --fps; 15 duplicates frames on output
XFADE = 0.40         # seconds of overlap between consecutive shots

OUT_DIR = pathlib.Path("/mnt/user-data/outputs/video")
MUSIC = pathlib.Path("/home/claude/video-assets/music_clean.mp3")
WORK = pathlib.Path("/tmp/claude-0/-home-claude/2cba8ea1-a2b4-5c84-85d4-616a68f1a139/scratchpad/profilevid")

# --------------------------------------------------------------- brand tokens
# Same five values the launch film and the product stylesheet carry. INDIGO is
# the field every shot sits on; TEAL is reserved for confirmation (a tick, a
# connected badge, a bar that has reached its target) and must not be spent on
# decoration, or the ticks stop meaning anything. AMBER is for the kicker and
# the step counter only.

INDIGO = "#1f2a78"
TEAL = "#12b3a6"
AMBER = "#f5a524"
INK = "#151824"
OFFWHITE = "#fbfaf8"

EASE = "cubic-bezier(.22,.9,.3,1)"      # the house arrival curve: fast, settles
EASE_OUT = "cubic-bezier(.4,0,.2,1)"


def A(name, dur_ms, delay_s, ease=EASE):
    """One paused, absolutely-timed animation, as an inline style string.

    `delay_s` is the film time at which this animation starts, in SECONDS, so
    shot builders can write `t0 + 0.6` and never think about the global offset
    again. `both` makes the animation hold its first and last keyframe outside
    its active window, which is what lets a single clock drive the whole film;
    `paused` keeps the wall clock out of it.
    """
    return f"animation:{name} {dur_ms}ms {ease} {int(round(delay_s * 1000))}ms both paused"


def A_many(*parts):
    """Several animations on one element, as ONE `animation` declaration.

    This exists because of a bug worth remembering: CSS has a single
    `animation` property, so writing two `animation:` declarations into one
    style attribute silently discards the first. The package progress bar
    carries both a transform and a colour change, and for one build it carried
    only the colour change, because the second declaration won. Nothing
    errored and no frame looked broken; the bar simply never moved.
    """
    return "animation:" + ",".join(p.split(":", 1)[1] for p in parts)


def kf(name, stops):
    """Build a @keyframes block from [(percent, "decls"), ...].

    Exists so that shot visibility windows, whose percentages depend on the
    shot's own length, can be computed rather than hand written. Python format
    strings and CSS braces do not mix, so every keyframe in this file is
    assembled here instead of being interpolated into a template.
    """
    body = " ".join(f"{p}% {{{d}}}" for p, d in stops)
    return "@keyframes " + name + " {" + body + "}"


# ----------------------------------------------------------------------- copy
# French is primary: all four open markets are francophone, so the French
# strings were written first and the English ones follow them rather than the
# other way round. Where the product already has a string for a thing, the
# product's string wins over a nicer one, because a viewer who then opens the
# app should meet the same words. `checkPartyDetails` is the clearest case:
# "informations contractuelles" and not "coordonnees", for the reason recorded
# in web/src/lib/onboardingStrings.ts.

COPY = {
    "fr": {
        "lang": "fr",
        "open_kicker": "CRÉATEURS",
        "open_title": "Mettez votre profil<br>en ligne.",
        "open_sub": "Neuf étapes, dans l'ordre.",
        "step": "ÉTAPE",
        "of": "/ 9",

        "s1_title": "Créez votre compte.",
        "s1_sub": "E-mail, mot de passe, votre pays.",
        "s1_card": "Créer votre compte",
        "s1_email": "Adresse e-mail",
        "s1_email_v": "ama.k@exemple.bj",
        "s1_pass": "Mot de passe",
        "s1_country": "Pays",
        "s1_country_v": "Bénin",
        "s1_role": "Je suis",
        "s1_role_a": "Créateur",
        "s1_role_b": "Entreprise",
        "s1_note": "Créateur ou entreprise se choisit ici.",

        "s2_title": "Confirmez votre e-mail.",
        "s2_sub": "Un code à six chiffres.",
        "s2_card": "Vérifiez votre adresse e-mail",
        "s2_ok": "Adresse vérifiée",

        "s3_title": "Votre vitrine.",
        "s3_sub": "Photo, nom d'affichage, titre, bio.",
        "s3_name": "Nom d'affichage",
        "s3_name_v": "Ama K.",
        "s3_head": "Titre",
        "s3_head_v": "Créatrice mode, Cotonou",
        "s3_bio": "Bio",
        "s3_bio_v": "Je filme des looks du quotidien et je teste les marques locales.",
        "s3_note": "La bio compte en français ou en anglais.",

        "s4_title": "Vos catégories.",
        "s4_sub": "Ce que vous couvrez.",
        "s4_cats": ["Mode", "Beauté", "Lifestyle", "Cuisine", "Tech", "Voyage", "Musique", "Fitness"],
        "s4_picked": [0, 1, 2],
        "s4_card": "Catégories",

        "s5_title": "Votre date de naissance.",
        "s5_sub": "Réservé aux 18 ans et plus.",
        "s5_label": "Date de naissance",
        "s5_value": "14 / 03 / 1999",
        "s5_private": "Privée. Jamais affichée sur votre vitrine.",

        "s6_title": "Trois offres, minimum.",
        "s6_sub": "Au moins trois offres actives, chacune avec un prix en XOF.",
        "s6_card": "Mes offres",
        "s6_pkgs": [
            ("Publication Facebook", "15 000 XOF"),
            ("Vidéo TikTok", "25 000 XOF"),
            ("Pack 3 publications", "40 000 XOF"),
        ],
        "s6_done": "3 offres actives",
        "s6_gate": "En dessous de trois, le profil reste invisible.",

        "s7_title": "Connectez Facebook<br>ou TikTok.",
        "s7_sub": "Votre nombre d'abonnés devient un chiffre confirmé par la plateforme.",
        "s7_typed": "saisi par vous",
        "s7_conf": "confirmé par TikTok",
        "s7_count": "12 400",
        "s7_foll": "abonnés",
        "s7_others": "Instagram, YouTube, X : déclarés, pas connectés.",
        "s7_optional": "Facultatif pour la mise en ligne.",

        "s8_title": "Vos informations<br>contractuelles.",
        "s8_sub": "Qui vous êtes, contractuellement.",
        "s8_doc": "CONTRAT DE COLLABORATION",
        "s8_party": "LE CRÉATEUR",
        "s8_rows": [("Nom complet", "Ama K."), ("Pays, ville", "Bénin, Cotonou"), ("Statut", "Indépendante")],
        "s8_note": "Sans elles, aucun contrat ne peut être généré,\ndonc aucune commande ne peut aboutir.",

        "s9_title": "Votre profil est en ligne.",
        "s9_sub": "Cinq conditions, toutes remplies.",
        "s9_checks": [
            "Bio renseignée",
            "Au moins une catégorie",
            "Au moins 3 offres publiées",
            "Date de naissance renseignée",
            "Informations contractuelles renseignées",
        ],
        "s9_opt": "Un réseau social ajouté",
        "s9_opt_tag": "facultatif",
        "s9_live": "Visible dans la recherche",

        "end_tag": "Le marketing d'influence en Afrique,<br>de la recherche au paiement.",
        "end_url": "kolaboafrica.com",
    },
    "en": {
        "lang": "en",
        "open_kicker": "CREATORS",
        "open_title": "Get your profile<br>live.",
        "open_sub": "Nine steps, in order.",
        "step": "STEP",
        "of": "/ 9",

        "s1_title": "Create your account.",
        "s1_sub": "Email, password, your country.",
        "s1_card": "Create your account",
        "s1_email": "Email address",
        "s1_email_v": "ama.k@example.bj",
        "s1_pass": "Password",
        "s1_country": "Country",
        "s1_country_v": "Benin",
        "s1_role": "I am",
        "s1_role_a": "Creator",
        "s1_role_b": "Business",
        "s1_note": "Creator or business is chosen here.",

        "s2_title": "Confirm your email.",
        "s2_sub": "A six digit code.",
        "s2_card": "Verify your email address",
        "s2_ok": "Address verified",

        "s3_title": "Your storefront.",
        "s3_sub": "Photo, display name, headline, bio.",
        "s3_name": "Display name",
        "s3_name_v": "Ama K.",
        "s3_head": "Headline",
        "s3_head_v": "Fashion creator, Cotonou",
        "s3_bio": "Bio",
        "s3_bio_v": "I film everyday looks and try out local brands.",
        "s3_note": "The bio counts in French or in English.",

        "s4_title": "Your categories.",
        "s4_sub": "What you cover.",
        "s4_cats": ["Fashion", "Beauty", "Lifestyle", "Food", "Tech", "Travel", "Music", "Fitness"],
        "s4_picked": [0, 1, 2],
        "s4_card": "Categories",

        "s5_title": "Your date of birth.",
        "s5_sub": "An 18 plus gate.",
        "s5_label": "Date of birth",
        "s5_value": "14 / 03 / 1999",
        "s5_private": "Private. Never shown on your storefront.",

        "s6_title": "Three offers, minimum.",
        "s6_sub": "At least three active packages, each with a price in XOF.",
        "s6_card": "My packages",
        "s6_pkgs": [
            ("Facebook post", "15 000 XOF"),
            ("TikTok video", "25 000 XOF"),
            ("Pack of 3 posts", "40 000 XOF"),
        ],
        "s6_done": "3 active packages",
        "s6_gate": "Below three, the profile stays invisible.",

        "s7_title": "Connect Facebook<br>or TikTok.",
        "s7_sub": "Your follower count becomes a number confirmed by the platform.",
        "s7_typed": "typed by you",
        "s7_conf": "confirmed by TikTok",
        "s7_count": "12 400",
        "s7_foll": "followers",
        "s7_others": "Instagram, YouTube, X: declared, not connected.",
        "s7_optional": "Not required to go live.",

        "s8_title": "Your contract<br>details.",
        "s8_sub": "Who you are, contractually.",
        "s8_doc": "COLLABORATION CONTRACT",
        "s8_party": "THE CREATOR",
        "s8_rows": [("Full name", "Ama K."), ("Country, city", "Benin, Cotonou"), ("Status", "Self employed")],
        "s8_note": "Without them no contract can be generated,\nso no order can complete.",

        "s9_title": "Your profile is live.",
        "s9_sub": "Five conditions, all of them met.",
        "s9_checks": [
            "Bio added",
            "At least one category",
            "At least 3 published packages",
            "Birth date provided",
            "Contract details provided",
        ],
        "s9_opt": "A social profile added",
        "s9_opt_tag": "optional",
        "s9_live": "Visible in search",

        "end_tag": "Influencer marketing in Africa,<br>from search to payment.",
        "end_url": "kolaboafrica.com",
    },
}

# ------------------------------------------------------------- the shot sheet
# (key, seconds). The step counter is derived from position: shot 0 is the
# title, shots 1 to 9 are the nine product steps, shot 10 is the end card. If a
# beat needs more air, change the number here and nothing else moves, because
# every start time below is accumulated from this list.

SHOTS = [
    ("open", 3.2),
    ("account", 4.2),
    ("code", 2.9),
    ("storefront", 4.6),
    ("categories", 2.7),
    ("birth", 3.0),
    ("packages", 7.0),     # the one most people miss, so it gets the air
    ("social", 5.1),
    ("party", 4.0),
    ("live", 5.5),
    ("end", 2.8),
]

STARTS = []
_acc = 0.0
for _k, _d in SHOTS:
    STARTS.append(_acc)
    _acc += _d
assert abs(_acc - FILM) < 1e-6, f"shot sheet sums to {_acc}, not {FILM}"


# ------------------------------------------------------------------------ css
# Written as a plain string with @TOKEN@ placeholders rather than an f-string,
# because CSS is mostly braces and doubling every one of them makes the
# stylesheet unreadable. The placeholders are substituted once, below.
#
# THE MOTION VOCABULARY IS FOUR KEYFRAMES AND NO MORE:
#   riseIn    content arrives from 28px below, fading. Everything enters this
#             way so the film has one grammar instead of eleven.
#   popIn     a small element lands with a slight overshoot. Ticks, badges,
#             code digits. Never used on text blocks: it reads as a gimmick at
#             paragraph size.
#   slideIn   a card arrives from the right. Reserved for the package cards,
#             where the horizontal direction is what sells "another one, and
#             another one".
#   typeIn    a clip-path wipe driven by steps(), which is how a field fills.
#             The step count rides in on the easing slot of A(), so one
#             keyframe serves every string length.
# Anything that needs to fade and nothing else uses fadeIn. Confirmation
# colour (teal) is applied by its own keyframe so a tick and the bar that
# turns teal are visibly the same event.

CSS = """
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1080px;height:1920px;overflow:hidden;background:@INDIGO@}
body{
  font-family:'Inter','Inter Display',sans-serif;
  -webkit-font-smoothing:antialiased;
  text-rendering:optimizeLegibility;
}

/* The field every shot sits on. The radial lift stops a flat 1080x1920 slab
   of indigo from banding on a phone screen, and the ring in the top right is
   the same decorative arc the launch film carries, so the two read as one
   campaign. */
.bg{position:absolute;inset:0;background:
  radial-gradient(1200px 900px at 78% 8%, #2a3691 0%, @INDIGO@ 62%)}
.ring{position:absolute;top:-230px;right:-170px;width:760px;height:760px;
  border:2px solid rgba(255,255,255,.085);border-radius:50%}
/* The end card alone swaps the field for the indigo to teal gradient the
   launch film signs off on. It is a separate layer rather than a change to
   .bg so the cross dissolve happens on the background too. */
.bg-end{position:absolute;inset:0;opacity:0;
  background:linear-gradient(165deg,#1b246b 0%,@INDIGO@ 38%,#176f93 78%,@TEAL@ 100%)}

/* SAFE AREA. Vertical video is covered top and bottom by the host app's own
   chrome: roughly 240px of it at the top and 400px at the bottom on TikTok,
   less on the others. Nothing that has to be read may sit outside 260..1540. */
.shot{position:absolute;inset:0;padding:300px 82px 396px;
  display:flex;flex-direction:column;justify-content:center;opacity:0}

.kicker{font-family:'Inter Display';font-weight:700;font-size:30px;
  letter-spacing:.3em;color:@AMBER@;margin-bottom:26px}
.h1{font-family:'Inter Display';font-weight:700;font-size:92px;line-height:1.02;
  letter-spacing:-.022em;color:#fff}
.h1.sm{font-size:80px}
.sub{font-size:39px;line-height:1.38;color:rgba(255,255,255,.76);
  margin-top:26px;max-width:860px}
.note{font-size:33px;line-height:1.42;color:rgba(255,255,255,.62)}
.note b{color:#fff;font-weight:600}

/* The step counter and the film progress bar are the only two things on
   screen for the whole 45 seconds. They exist for the muted viewer: one says
   where we are, the other says how much is left, and neither needs reading. */
.filmbar{position:absolute;top:188px;left:82px;right:82px;height:7px;
  border-radius:4px;background:rgba(255,255,255,.14);overflow:hidden}
.filmbar i{display:block;height:100%;width:100%;background:@TEAL@;
  transform-origin:left center;transform:scaleX(0)}
.stepchip{position:absolute;top:224px;left:82px;
  font-family:'Inter Display';font-weight:700;font-size:26px;letter-spacing:.24em;
  color:@AMBER@;opacity:0}

/* PRODUCT MOCKUPS. Same construction as the launch film's MOCKS: a white
   sheet on the indigo, 30px radius, one soft shadow, product typography at
   product-ish proportions. They are mockups and never screenshots, so they
   stay correct when the app's chrome changes. */
.card{background:#fff;border-radius:30px;padding:40px 40px 44px;
  box-shadow:0 36px 90px rgba(5,10,40,.36);color:@INK@}
.card h3{font-family:'Inter Display';font-weight:700;font-size:40px;
  letter-spacing:-.01em;margin-bottom:28px}
.field{border:2px solid #e4e7f2;border-radius:16px;padding:20px 22px;
  margin-bottom:18px;background:#fff}
.flabel{font-size:24px;font-weight:600;color:#7d839c;margin-bottom:8px;
  letter-spacing:.02em}
.fval{font-size:34px;color:@INK@;white-space:nowrap;overflow:hidden}
.fval.ph{color:#aab0c6}
.dots{letter-spacing:.22em;font-size:30px;color:@INK@}
.pill{display:inline-block;background:#eef1fb;color:@INDIGO@;font-weight:600;
  font-size:30px;padding:14px 26px;border-radius:999px;margin:0 12px 14px 0}
.pill.on{background:@INDIGO@;color:#fff}
.pill.cat{font-size:29px;padding:13px 24px}

.row{display:flex;align-items:center;gap:18px}
.mono-av{width:84px;height:84px;border-radius:50%;flex:0 0 84px;
  background:linear-gradient(140deg,@INDIGO@,@TEAL@);color:#fff;
  font-family:'Inter Display';font-weight:700;font-size:32px;
  display:flex;align-items:center;justify-content:center}
.av-slot{width:84px;height:84px;border-radius:50%;flex:0 0 84px;
  border:3px dashed #ccd2e6;display:flex;align-items:center;justify-content:center;
  color:#aab0c6;font-size:40px;font-weight:300}

/* The six digit code. Each box is its own element so each digit can land on
   its own beat, which is what makes a code read as being entered rather than
   pasted. */
.codes{display:flex;gap:16px;justify-content:space-between;margin:8px 0 6px}
.cbox{width:116px;height:132px;border:3px solid #e4e7f2;border-radius:18px;
  display:flex;align-items:center;justify-content:center;
  font-family:'Inter Display';font-weight:700;font-size:54px;color:@INK@}
.cbox span{display:inline-block;opacity:0}

/* Package cards. Three of them, arriving from the right one at a time, over a
   bar that fills in thirds. The bar is the argument: the number three is the
   thing a creator has to come away with. */
.pkg{display:flex;align-items:center;justify-content:space-between;
  border:2px solid #e9ecf6;border-radius:18px;padding:24px 26px;margin-bottom:16px;
  background:#fff;opacity:0}
.pkg .t{font-size:33px;font-weight:600;color:@INK@}
.pkg .p{font-size:33px;font-weight:700;color:@INDIGO@;white-space:nowrap}
.pkgbar{height:14px;border-radius:8px;background:#e9ecf6;overflow:hidden;margin-top:26px}
.pkgbar i{display:block;height:100%;width:100%;background:@INDIGO@;
  transform-origin:left center;transform:scaleX(0)}
.pkgcount{display:flex;align-items:baseline;justify-content:space-between;margin-top:22px}
.pkgcount .n{font-family:'Inter Display';font-weight:700;font-size:40px;position:relative;
  height:48px;min-width:170px}
.pkgcount .n span{position:absolute;left:0;top:0;opacity:0;white-space:nowrap}

/* Checklist. The circle fades out as the tick pops in, on the same beat, and
   the label travels from muted grey to ink. Three cheap properties that
   together read unmistakably as "done". */
.chk{display:flex;align-items:center;gap:20px;padding:15px 0;font-size:33px}
.chk .m{position:relative;width:42px;height:42px;flex:0 0 42px}
.chk .m .o{position:absolute;inset:0;border:3px solid #ccd2e6;border-radius:50%}
.chk .m .v{position:absolute;inset:0;border-radius:50%;background:@TEAL@;color:#fff;
  display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:700;
  opacity:0;transform:scale(.4)}
.chk .l{color:#8d939f}
.chk.opt{border-top:2px solid #eceef6;margin-top:14px;padding-top:24px}
.chk.opt .m .o{border-style:dashed}
.tag{font-size:25px;font-weight:700;letter-spacing:.14em;color:#8a5a05;
  background:#fff6e6;border-radius:999px;padding:7px 16px;margin-left:auto}
.live{display:flex;align-items:center;gap:16px;background:#e7f7f4;color:#0b6f66;
  border-radius:18px;padding:22px 26px;margin-top:26px;font-size:32px;font-weight:600;
  opacity:0}

/* The contract sheet. Ruled like a document rather than styled like a form,
   because the point of the shot is that these fields end up printed on
   something somebody signs. */
.doc{background:#fff;border-radius:22px;padding:40px 42px 46px;color:@INK@;
  box-shadow:0 36px 90px rgba(5,10,40,.36)}
.doc .dh{font-size:25px;font-weight:700;letter-spacing:.22em;color:#9aa0b8;
  padding-bottom:22px;border-bottom:2px solid #eceef6}
.doc .party{font-size:25px;font-weight:700;letter-spacing:.2em;color:@INDIGO@;
  margin:28px 0 18px}
.drow{display:flex;justify-content:space-between;align-items:baseline;gap:24px;
  padding:17px 0;border-bottom:1px dashed #e4e7f2}
.drow .k{font-size:29px;color:#7d839c}
.drow .v{font-size:31px;font-weight:600;color:@INK@;overflow:hidden;white-space:nowrap}

/* Social connect. Two buttons, because two platforms is the whole truth of
   what can be connected today. */
.sbtn{display:flex;align-items:center;gap:16px;border:2px solid #e4e7f2;
  border-radius:18px;padding:24px 26px;font-size:32px;font-weight:600;color:@INK@;
  margin-bottom:16px;background:#fff}
.sbtn .ic{width:54px;height:54px;border-radius:14px;flex:0 0 54px;color:#fff;
  display:flex;align-items:center;justify-content:center;
  font-family:'Inter Display';font-weight:700;font-size:28px}
.statline{display:flex;align-items:center;gap:18px;margin-top:10px}
.statline .num{font-family:'Inter Display';font-weight:700;font-size:52px;color:@INK@}
.badge{display:inline-flex;align-items:center;gap:10px;background:#e7f7f4;color:#0b6f66;
  border-radius:999px;padding:10px 20px;font-size:26px;font-weight:700;opacity:0}

/* End card, matching the launch film's sign off so the two films end the
   same way. */
.endwrap{position:absolute;inset:0;display:flex;flex-direction:column;
  align-items:center;justify-content:center;padding:0 90px}
.mark{width:206px;height:206px;border-radius:52px;
  background:linear-gradient(140deg,@INDIGO@,@TEAL@);
  display:flex;align-items:center;justify-content:center;box-shadow:0 26px 70px rgba(0,0,0,.3)}
.wordmark{font-family:'Inter Display';font-weight:700;font-size:104px;color:#fff;
  letter-spacing:-.03em;margin-top:46px}
.endtag{font-size:40px;line-height:1.36;color:rgba(255,255,255,.88);text-align:center;
  margin-top:26px}
.urlpill{margin-top:46px;border:2px solid rgba(245,165,36,.72);border-radius:999px;
  padding:22px 52px;font-size:42px;font-weight:700;color:@AMBER@}

/* ---------------------------------------------------------- the four verbs */
@keyframes riseIn{from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:none}}
@keyframes fadeIn{from{opacity:0}to{opacity:1}}
@keyframes fadeOut{from{opacity:1}to{opacity:0}}
@keyframes popIn{0%{opacity:0;transform:scale(.46)}62%{opacity:1;transform:scale(1.1)}100%{opacity:1;transform:scale(1)}}
@keyframes slideIn{from{opacity:0;transform:translateX(120px)}to{opacity:1;transform:none}}
@keyframes typeIn{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}

/* The focus ring that says "this field is the one being filled". One keyframe
   with plateaus rather than an on animation and an off animation, because two
   animations fighting over border-color is a race the clock cannot settle. */
@keyframes ringPulse{
  0%{border-color:#e4e7f2;box-shadow:0 0 0 0 rgba(31,42,120,0)}
  10%{border-color:@INDIGO@;box-shadow:0 0 0 5px rgba(31,42,120,.13)}
  86%{border-color:@INDIGO@;box-shadow:0 0 0 5px rgba(31,42,120,.13)}
  100%{border-color:#e4e7f2;box-shadow:0 0 0 0 rgba(31,42,120,0)}}
@keyframes ringTeal{from{border-color:#e4e7f2}to{border-color:@TEAL@}}
@keyframes inkOn{from{color:#8d939f}to{color:@INK@}}
@keyframes tealFill{from{background:@INDIGO@}to{background:@TEAL@}}
@keyframes press{0%{transform:scale(1)}38%{transform:scale(.962)}100%{transform:scale(1)}}
@keyframes barX{from{transform:scaleX(0)}to{transform:scaleX(1)}}
/* Selection, done without changing the element's width. An earlier version
   laid a second pill over the first with `inset:0` and put a tick in it; the
   tick made the overlay's text wider than the box it was pinned to, so the
   label was clipped and the pill underneath bled out below it. Colour alone
   reads as selection and cannot reflow anything. */
@keyframes pillOn{from{background:#eef1fb;color:@INDIGO@}to{background:@INDIGO@;color:#fff}}
@keyframes nudge{0%{transform:scale(1)}44%{transform:scale(1.085)}100%{transform:scale(1)}}
"""

CSS = (CSS.replace("@INDIGO@", INDIGO).replace("@TEAL@", TEAL)
          .replace("@AMBER@", AMBER).replace("@INK@", INK).replace("@OFFWHITE@", OFFWHITE))


# ------------------------------------------------------------------- helpers

def steps(n):
    """Easing slot for typeIn: a wipe in n discrete jumps, one per character.

    Proportional type means the jumps are not exactly character aligned, which
    does not matter at 1080 wide: what the eye reads is a field filling at a
    human rate rather than a smooth slide, and that is the whole job.
    """
    return f"steps({max(4, n)},end)"


def head_html(t0, C, step_no, title, sub=None, small=False):
    """Kicker, headline, subhead. Every shot opens the same way on purpose.

    The step chip lives inside the shot rather than in the stage, so it cross
    dissolves with its own shot and a frame can never show step 4 over step
    5's content.
    """
    out = []
    if step_no:
        out.append(f'<div class="stepchip" style="{A("fadeIn", 420, t0 + 0.12)}">'
                   f'{C["step"]} {step_no} {C["of"]}</div>')
    cls = "h1 sm" if small else "h1"
    out.append(f'<div class="{cls}" style="{A("riseIn", 760, t0 + 0.16)}">{title}</div>')
    if sub:
        out.append(f'<div class="sub" style="{A("riseIn", 760, t0 + 0.34)}">{sub}</div>')
    return "".join(out)


LOGO = """<svg viewBox="0 0 48 48" width="120" height="120" aria-hidden="true">
<path d="M16.5 14v20" stroke="#fff" stroke-width="5.5" stroke-linecap="round" fill="none"/>
<path d="M31.5 14 22.5 24l9 10" stroke="#fff" stroke-width="5.5" stroke-linecap="round"
 stroke-linejoin="round" fill="none"/>
<circle cx="22.5" cy="24" r="3.2" fill="#f5a524"/></svg>"""


# -------------------------------------------------------------- shot builders
# Each returns the inner html of one `.shot`. Times are written as `t0 + x`,
# where x is seconds into the shot, so a beat can be nudged without touching
# anything else and a shot can be moved in the sheet without touching its
# beats at all.

def shot_open(t0, C):
    return (f'<div style="margin:auto 0">'
            f'<div class="kicker" style="{A("riseIn", 700, t0 + 0.10)}">{C["open_kicker"]}</div>'
            f'<div class="h1" style="{A("riseIn", 820, t0 + 0.26)}">{C["open_title"]}</div>'
            f'<div class="sub" style="{A("riseIn", 820, t0 + 0.52)}">{C["open_sub"]}</div>'
            f'</div>')


def shot_account(t0, C):
    """Step 1. The form exists from the moment the card lands and only the
    VALUES arrive, one field at a time. A form that assembles itself field by
    field looks like a page loading badly; a form being filled in looks like
    somebody signing up."""
    a_card = A("riseIn", 720, t0 + 0.48)
    r_mail = A("ringPulse", 1200, t0 + 0.74, "linear")
    t_mail = A("typeIn", 880, t0 + 0.88, steps(len(C["s1_email_v"])))
    r_pass = A("ringPulse", 900, t0 + 1.80, "linear")
    t_pass = A("typeIn", 620, t0 + 1.92, steps(10))
    r_ctry = A("ringPulse", 900, t0 + 2.62, "linear")
    t_ctry = A("typeIn", 420, t0 + 2.74, steps(len(C["s1_country_v"])))
    a_on = A_many(A("pillOn", 320, t0 + 3.30), A("nudge", 440, t0 + 3.30))
    a_note = A("riseIn", 620, t0 + 3.52)
    return (
        head_html(t0, C, 1, C["s1_title"], C["s1_sub"])
        + f'<div class="card" style="margin-top:50px;{a_card}">'
          f'<h3>{C["s1_card"]}</h3>'
          f'<div class="field" style="{r_mail}"><div class="flabel">{C["s1_email"]}</div>'
          f'<div class="fval"><span style="display:inline-block;{t_mail}">{C["s1_email_v"]}</span></div></div>'
          f'<div class="field" style="{r_pass}"><div class="flabel">{C["s1_pass"]}</div>'
          f'<div class="fval"><span class="dots" style="display:inline-block;{t_pass}">'
          f'&#9679;&#9679;&#9679;&#9679;&#9679;&#9679;&#9679;&#9679;&#9679;&#9679;</span></div></div>'
          f'<div class="field" style="{r_ctry}"><div class="flabel">{C["s1_country"]}</div>'
          f'<div class="fval"><span style="display:inline-block;{t_ctry}">{C["s1_country_v"]}</span></div></div>'
          f'<div class="flabel" style="margin:24px 0 14px">{C["s1_role"]}</div>'
          f'<div><span class="pill" style="{a_on}">{C["s1_role_a"]}</span>'
          f'<span class="pill">{C["s1_role_b"]}</span></div>'
          f'</div>'
          f'<div class="note" style="margin-top:28px;{a_note}">{C["s1_note"]}</div>'
    )


def shot_code(t0, C):
    """Step 2. Six boxes, six beats, 0.16s apart. The borders go teal with the
    digit that lands in them, so the row fills left to right in two properties
    at once and the eye follows it without being told to."""
    digits = "483901"
    boxes = []
    for i, d in enumerate(digits):
        at = t0 + 0.92 + i * 0.17
        boxes.append(f'<div class="cbox" style="{A("ringTeal", 240, at)}">'
                     f'<span style="{A("popIn", 320, at)}">{d}</span></div>')
    a_card = A("riseIn", 720, t0 + 0.46)
    a_ok = A("popIn", 460, t0 + 2.22)
    return (
        head_html(t0, C, 2, C["s2_title"], C["s2_sub"])
        + f'<div class="card" style="margin-top:62px;{a_card}">'
          f'<h3>{C["s2_card"]}</h3>'
          f'<div class="codes">{"".join(boxes)}</div>'
          f'<div class="live" style="margin-top:34px;{a_ok}">'
          f'<span style="font-size:30px">&#10003;</span>{C["s2_ok"]}</div>'
          f'</div>'
    )


def shot_storefront(t0, C):
    """Step 3. The avatar slot is a dashed ring that a monogram drops into. No
    photograph and no generated face: the monogram is what the product itself
    shows for a creator who has not uploaded one, so it is honest as well as
    being the standing decision on imagery."""
    a_card = A("riseIn", 720, t0 + 0.44)
    a_slot = A("fadeOut", 360, t0 + 1.00)
    a_av = A("popIn", 520, t0 + 1.02)
    t_name = A("typeIn", 520, t0 + 1.18, steps(len(C["s3_name_v"])))
    r_head = A("ringPulse", 1000, t0 + 1.78, "linear")
    t_head = A("typeIn", 700, t0 + 1.90, steps(len(C["s3_head_v"])))
    r_bio = A("ringPulse", 1380, t0 + 2.52, "linear")
    t_bio = A("typeIn", 1120, t0 + 2.62, steps(len(C["s3_bio_v"])))
    a_note = A("riseIn", 620, t0 + 3.26)
    return (
        head_html(t0, C, 3, C["s3_title"], C["s3_sub"])
        + f'<div class="card" style="margin-top:46px;{a_card}">'
          f'<div class="row" style="margin-bottom:30px">'
          f'<div style="position:relative;width:84px;height:84px;flex:0 0 84px">'
          f'<div class="av-slot" style="position:absolute;inset:0;{a_slot}">+</div>'
          f'<div class="mono-av" style="position:absolute;inset:0;{a_av}">AK</div></div>'
          f'<div><div class="flabel" style="margin-bottom:4px">{C["s3_name"]}</div>'
          f'<div style="font-size:38px;font-weight:700;overflow:hidden;white-space:nowrap">'
          f'<span style="display:inline-block;{t_name}">{C["s3_name_v"]}</span></div></div></div>'
          f'<div class="field" style="{r_head}"><div class="flabel">{C["s3_head"]}</div>'
          f'<div class="fval"><span style="display:inline-block;{t_head}">{C["s3_head_v"]}</span></div></div>'
          f'<div class="field" style="{r_bio}">'
          f'<div class="flabel"><span style="color:#1f2a78">FR</span>'
          f'<span style="color:#aab0c6"> / EN &#183; {C["s3_bio"]}</span></div>'
          f'<div style="font-size:31px;line-height:1.34;color:#151824">'
          f'<span style="display:inline-block;{t_bio}">{C["s3_bio_v"]}</span></div></div>'
          f'</div>'
          f'<div class="note" style="margin-top:26px;{a_note}">{C["s3_note"]}</div>'
    )


def shot_categories(t0, C):
    """Step 4. Eight pills, three of them filling in with a 0.3s gap. The
    unpicked five stay on screen so the choice looks like a choice."""
    a_card = A("riseIn", 720, t0 + 0.44)
    pills = []
    for i, name in enumerate(C["s4_cats"]):
        if i in C["s4_picked"]:
            at = t0 + 0.94 + C["s4_picked"].index(i) * 0.30
            on = A_many(A("pillOn", 300, at), A("nudge", 420, at))
            pills.append(f'<span class="pill cat" style="{on}">{name}</span>')
        else:
            pills.append(f'<span class="pill cat">{name}</span>')
    return (
        head_html(t0, C, 4, C["s4_title"], C["s4_sub"])
        + f'<div class="card" style="margin-top:62px;{a_card}">'
          f'<h3>{C["s4_card"]}</h3><div>{"".join(pills)}</div></div>'
    )


def shot_birth(t0, C):
    """Step 5. The private line is the payload of this shot, not the date, so
    it lands last and on its own, with a lock."""
    a_card = A("riseIn", 720, t0 + 0.44)
    r_d = A("ringPulse", 1050, t0 + 0.86, "linear")
    t_d = A("typeIn", 760, t0 + 0.98, steps(14))
    a_priv = A("riseIn", 620, t0 + 1.92)
    return (
        head_html(t0, C, 5, C["s5_title"], C["s5_sub"])
        + f'<div class="card" style="margin-top:62px;{a_card}">'
          f'<div class="field" style="margin-bottom:0;{r_d}">'
          f'<div class="flabel">{C["s5_label"]}</div>'
          f'<div class="fval" style="font-size:40px;font-weight:600">'
          f'<span style="display:inline-block;{t_d}">{C["s5_value"]}</span></div></div>'
          f'<div class="row" style="margin-top:30px;gap:14px;{a_priv}">'
          '<svg width="30" height="34" viewBox="0 0 24 28" aria-hidden="true">'
          '<path d="M7 12V8a5 5 0 0 1 10 0v4" fill="none" stroke="#5c6378" stroke-width="2.4"/>'
          '<rect x="4" y="12" width="16" height="13" rx="3" fill="#5c6378"/></svg>'
          f'<span style="font-size:30px;color:#5c6378;line-height:1.3">{C["s5_private"]}</span>'
          f'</div></div>'
    )


def shot_packages(t0, C):
    """Step 6, and the longest shot in the film by a wide margin.

    Three active packages is the requirement creators miss, and they miss it
    because nothing in a signup flow ever asks for three of anything. So the
    shot does not state the number, it counts it: a card arrives, the bar
    takes a third, the counter advances, twice more. By the time the bar is
    full the viewer has watched three happen rather than read the word.

    The bar's plateaus are tied to the card arrivals, which is why barThirds
    is generated rather than written: move a card and the bar follows.
    """
    a_card = A("riseIn", 720, t0 + 0.44)
    cards = []
    for i, (title, price) in enumerate(C["s6_pkgs"]):
        at = t0 + 1.10 + i * 1.40
        cards.append(f'<div class="pkg" style="{A("slideIn", 600, at)}">'
                     f'<span class="t">{title}</span><span class="p">{price}</span></div>')
    a_bar = A("barThirds", 3600, t0 + 1.10, "linear")
    a_teal = A("tealFill", 420, t0 + 4.56)
    counters = []
    for i in range(3):
        at = t0 + 1.70 + i * 1.40
        if i < 2:
            counters.append(f'<span style="{A("flash", 1400, at, "linear")}">{i + 1} / 3</span>')
        else:
            counters.append(f'<span style="color:{TEAL};{A("fadeIn", 300, at)}">3 / 3</span>')
    a_done = A("riseIn", 520, t0 + 4.86)
    a_gate = A("riseIn", 620, t0 + 5.34)
    return (
        head_html(t0, C, 6, C["s6_title"], C["s6_sub"])
        + f'<div class="card" style="margin-top:44px;{a_card}">'
          f'<h3>{C["s6_card"]}</h3>{"".join(cards)}'
          f'<div class="pkgbar"><i style="{A_many(a_bar, a_teal)}"></i></div>'
          f'<div class="pkgcount"><span class="n">{"".join(counters)}</span>'
          f'<span style="font-size:31px;font-weight:600;color:{TEAL};{a_done}">'
          f'&#10003; {C["s6_done"]}</span></div>'
          f'</div>'
          f'<div class="note" style="margin-top:26px;{a_gate}"><b>{C["s6_gate"]}</b></div>'
    )


def shot_social(t0, C):
    """Step 7. Facebook and TikTok and nothing else, because those are the two
    the product can actually connect today. The others get a line of their own
    saying they are declared, which is the honest word for a number a creator
    typed.

    The amber line at the bottom is doing real work: this step is NOT part of
    the live gate (see service.onboarding_status), and a creator who stalls
    here waiting for an approval that was never required loses days.
    """
    a_card = A("riseIn", 720, t0 + 0.42)
    a_fb = A("riseIn", 520, t0 + 0.76)
    a_tt = A("riseIn", 520, t0 + 0.90)
    a_press = A("press", 560, t0 + 1.42, "linear")
    a_conn = A("ringTeal", 420, t0 + 2.42)
    a_cmark = A("popIn", 420, t0 + 2.48)
    a_stat = A("riseIn", 520, t0 + 1.86)
    a_typed = A("flash", 760, t0 + 1.90, "linear")
    a_badge = A("popIn", 460, t0 + 2.52)
    a_oth = A("riseIn", 520, t0 + 2.98)
    a_opt = A("riseIn", 620, t0 + 3.42)
    return (
        head_html(t0, C, 7, C["s7_title"], C["s7_sub"], small=True)
        + f'<div class="card" style="margin-top:40px;{a_card}">'
          f'<div class="sbtn" style="{a_fb}"><span class="ic" style="background:#1877f2">f</span>Facebook</div>'
          f'<div class="sbtn" style="{A_many(a_tt, a_press, a_conn)}">'
          f'<span class="ic" style="background:{INK}">&#9834;</span>TikTok'
          f'<span style="margin-left:auto;color:{TEAL};font-size:34px;{a_cmark}">&#10003;</span></div>'
          f'<div class="statline" style="{a_stat}">'
          f'<span class="num">{C["s7_count"]}</span>'
          f'<span style="font-size:30px;color:#7d839c">{C["s7_foll"]}</span>'
          f'<span style="position:relative;margin-left:auto;min-width:330px;height:52px">'
          f'<span style="position:absolute;right:0;top:12px;font-size:28px;color:#aab0c6;{a_typed}">'
          f'{C["s7_typed"]}</span>'
          f'<span class="badge" style="position:absolute;right:0;top:0;{a_badge}">'
          f'&#10003; {C["s7_conf"]}</span></span></div>'
          f'<div style="font-size:28px;color:#7d839c;margin-top:28px;{a_oth}">{C["s7_others"]}</div>'
          f'</div>'
          f'<div class="note" style="margin-top:26px;color:{AMBER};{a_opt}">'
          f'<b style="color:{AMBER}">{C["s7_optional"]}</b></div>'
    )


def shot_party(t0, C):
    """Step 8. Drawn as a document rather than a form, because the reason to
    fill it in is that it gets printed on something both sides sign. The
    consequence line is the shot: contracts/service refuses to generate a
    document when either party block is empty, so a brand cannot complete an
    order with a creator who skipped this."""
    a_doc = A("riseIn", 720, t0 + 0.42)
    a_party = A("fadeIn", 420, t0 + 0.92)
    rows = []
    for i, (k, v) in enumerate(C["s8_rows"]):
        at = t0 + 1.16 + i * 0.58
        rows.append(f'<div class="drow"><span class="k">{k}</span>'
                    f'<span class="v"><span style="display:inline-block;'
                    f'{A("typeIn", 480, at, steps(len(v)))}">{v}</span></span></div>')
    note = C["s8_note"].replace("\n", "<br>")
    a_note = A("riseIn", 620, t0 + 3.04)
    return (
        head_html(t0, C, 8, C["s8_title"], C["s8_sub"], small=True)
        + f'<div class="doc" style="margin-top:40px;{a_doc}">'
          f'<div class="dh">{C["s8_doc"]}</div>'
          f'<div class="party" style="{a_party}">{C["s8_party"]}</div>'
          f'{"".join(rows)}</div>'
          f'<div class="note" style="margin-top:28px;{a_note}">{note}</div>'
    )


def shot_live(t0, C):
    """Step 9, and the one sentence this film exists to get right.

    All six rows are on screen from the moment the card lands. Five of them
    tick, 0.42s apart. The sixth does not, keeps a dashed ring and takes an
    amber `facultatif` tag. That is the live gate exactly as the backend
    computes it:

        is_live = has_bio and has_categories and has_pricing
                  and has_birth_date and has_party_details

    Showing the social row and leaving it unticked is deliberate. Omitting it
    would be safe but useless: creators ask about it constantly, and a film
    that silently drops the question leaves them where they started.
    """
    a_card = A("riseIn", 720, t0 + 0.42)
    rows = []
    for i, label in enumerate(C["s9_checks"]):
        at = t0 + 0.86 + i * 0.42
        rows.append(f'<div class="chk"><span class="m">'
                    f'<span class="o" style="{A("fadeOut", 260, at)}"></span>'
                    f'<span class="v" style="{A("popIn", 420, at)}">&#10003;</span></span>'
                    f'<span class="l" style="{A("inkOn", 420, at)}">{label}</span></div>')
    a_tag = A("popIn", 460, t0 + 3.26)
    a_live = A("riseIn", 560, t0 + 3.72)
    return (
        head_html(t0, C, 9, C["s9_title"], C["s9_sub"])
        + f'<div class="card" style="margin-top:46px;{a_card}">{"".join(rows)}'
          f'<div class="chk opt"><span class="m"><span class="o"></span></span>'
          f'<span class="l">{C["s9_opt"]}</span>'
          f'<span class="tag" style="{a_tag}">{C["s9_opt_tag"]}</span></div>'
          f'<div class="live" style="{a_live}">'
          f'<span style="font-size:30px">&#10003;</span>{C["s9_live"]}</div>'
          f'</div>'
    )


def shot_end(t0, C):
    """Sign off, matched to the launch film so the two read as one campaign.
    The url is the only call to action and there is no app store badge, which
    is a standing decision and not an oversight."""
    return (
        f'<div class="endwrap">'
        f'<div class="mark" style="{A("popIn", 620, t0 + 0.22)}">{LOGO}</div>'
        f'<div class="wordmark" style="{A("riseIn", 700, t0 + 0.42)}">Kolabo</div>'
        f'<div class="endtag" style="{A("riseIn", 700, t0 + 0.60)}">{C["end_tag"]}</div>'
        f'<div class="urlpill" style="{A("riseIn", 700, t0 + 0.82)}">{C["end_url"]}</div>'
        f'</div>'
    )


BUILDERS = {
    "open": shot_open, "account": shot_account, "code": shot_code,
    "storefront": shot_storefront, "categories": shot_categories,
    "birth": shot_birth, "packages": shot_packages, "social": shot_social,
    "party": shot_party, "live": shot_live, "end": shot_end,
}


# ------------------------------------------------------------ page assembly

def build_page(C):
    """The entire film as one html document.

    Every shot is in the DOM at once. A shot's visibility is itself an
    absolutely timed animation whose percentages are computed from that shot's
    own length, which is why these keyframes are generated here rather than
    sitting in CSS: the fade is always XFADE seconds whatever the shot's
    duration, so the percentage differs per shot.

    Consecutive windows overlap by exactly XFADE, so shot n fades out across
    the same 0.4s that shot n+1 fades in. Both are transparent over the same
    indigo field, so the result is a dissolve and not a dip to black.
    """
    extra = []

    # Visibility window per shot.
    shots_html = []
    for i, ((key, dur), start) in enumerate(zip(SHOTS, STARTS)):
        last = i == len(SHOTS) - 1
        win_end = FILM if last else min(FILM, start + dur + XFADE)
        span = win_end - start
        p_in = round(XFADE / span * 100, 3)
        stops = [(0, "opacity:0;visibility:hidden"),
                 (0.01, "opacity:0;visibility:visible"),
                 (p_in, "opacity:1;visibility:visible")]
        if last:
            # The end card holds. Fading the last shot out would show four
            # frames of bare background before the file ends, which looks like
            # a truncated export rather than an ending.
            stops.append((100, "opacity:1;visibility:visible"))
        else:
            stops += [(round(100 - p_in, 3), "opacity:1;visibility:visible"),
                      (99.99, "opacity:0;visibility:visible"),
                      (100, "opacity:0;visibility:hidden")]
        extra.append(kf(f"shot{i}", stops))
        inner = BUILDERS[key](start, C)
        shots_html.append(f'<div class="shot" style="'
                          f'{A(f"shot{i}", int(span * 1000), start, "linear")}">{inner}</div>')

    # The package bar's plateaus, derived from the card arrival times so the
    # two can never drift apart.
    pk_start, pk_dur = 1.10, 3.60
    pk_stops = [(0, "transform:scaleX(0)")]
    for i in range(3):
        settled = 1.70 + i * 1.40
        enters = 1.10 + i * 1.40
        if i:
            pk_stops.append((round((enters - pk_start) / pk_dur * 100, 2),
                             f"transform:scaleX({i / 3:.4f})"))
        pk_stops.append((round((settled - pk_start) / pk_dur * 100, 2),
                         f"transform:scaleX({(i + 1) / 3:.4f})"))
    pk_stops.append((100, "transform:scaleX(1)"))
    extra.append(kf("barThirds", pk_stops))

    # A show-then-hide window for anything that is on screen for a stretch and
    # then gone. Percentages are relative to the element's own duration, so one
    # keyframe serves every window length.
    extra.append(kf("flash", [(0, "opacity:0"), (9, "opacity:1"),
                              (91, "opacity:1"), (100, "opacity:0")]))

    end_start = STARTS[-1]
    bg_end = A("fadeIn", 900, end_start - 0.40)
    film_bar = A_many(A("barX", int(FILM * 1000), 0.0, "linear"),
                      A("fadeIn", 1, 0.0))
    bar_out = A("fadeOut", 520, end_start - 0.30)

    return (
        "<!doctype html><html lang=\"" + C["lang"] + "\"><head><meta charset=\"utf-8\">"
        "<style>" + CSS + "\n" + "\n".join(extra) + "</style></head><body>"
        '<div class="bg"></div>'
        f'<div class="bg-end" style="{bg_end}"></div>'
        '<div class="ring"></div>'
        f'<div class="filmbar" style="{bar_out}"><i style="{film_bar}"></i></div>'
        + "".join(shots_html) +
        "</body></html>"
    )


# ------------------------------------------------------------- the render run

def render(lang, fps, out_path):
    """Drive the clock, screenshot every frame, pipe raw rgb into ffmpeg.

    JPEG rather than PNG off the page: at 1080x1920 a png screenshot costs
    roughly three times a jpeg and the frame is re-encoded to h264 immediately
    afterwards, so the png's exactness buys nothing. The decode back to raw rgb
    happens here rather than letting ffmpeg demux a stream of jpegs, because a
    raw pipe cannot misread a frame boundary.
    """
    C = COPY[lang]
    html = build_page(C)
    WORK.mkdir(parents=True, exist_ok=True)
    page_file = WORK / f"film-{lang}.html"
    page_file.write_text(html, encoding="utf-8")

    n_frames = int(round(FILM * fps))
    silent = WORK / f"silent-{lang}.mp4"

    ff = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error",
         "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(fps),
         "-i", "-",
         "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "19",
         "-pix_fmt", "yuv420p", "-movflags", "+faststart",
         # Social players want 30fps. At fps 15 this duplicates frames on the
         # way out rather than shipping a file that stutters on playback.
         "-r", "30", str(silent)],
        stdin=subprocess.PIPE)

    t_start = time.time()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--no-sandbox", "--font-render-hinting=none",
                                           "--disable-lcd-text"])
        page = browser.new_page(viewport={"width": W, "height": H}, device_scale_factor=1)
        page.goto(page_file.as_uri(), wait_until="load")
        page.wait_for_timeout(700)          # let fontconfig settle before frame 0

        # Sanity check on the mechanism itself. If getAnimations() comes back
        # empty or shrinks as the clock advances, every frame after that point
        # is silently wrong, and a 45 second file of nothing happening is a
        # long way to find out. Fail here instead.
        counts = []
        for probe in (0, int(FILM * 500), int(FILM * 1000) - 1):
            counts.append(page.evaluate(
                "(t) => { const a = document.getAnimations();"
                " a.forEach((x) => { x.currentTime = t; }); return a.length; }", probe))
        if len(set(counts)) != 1 or counts[0] < 50:
            raise SystemExit(f"animation clock looks wrong: counts at 3 probes were {counts}")
        print(f"  {counts[0]} animations under the clock")

        for i in range(n_frames):
            ms = i * 1000.0 / fps
            page.evaluate(
                "(t) => { document.getAnimations().forEach((a) => { a.currentTime = t; }); }", ms)
            buf = page.screenshot(type="jpeg", quality=95)
            ff.stdin.write(Image.open(io.BytesIO(buf)).convert("RGB").tobytes())
            if i and i % 150 == 0:
                done = i / n_frames
                el = time.time() - t_start
                print(f"  {lang}: frame {i}/{n_frames} "
                      f"({done * 100:.0f}%, {el:.0f}s elapsed, {el / done - el:.0f}s left)")
        browser.close()

    ff.stdin.close()
    if ff.wait() != 0:
        raise SystemExit("ffmpeg rejected the frame stream")

    mux_audio(silent, out_path)
    return out_path


def mux_audio(silent, out_path):
    """Trim the bed to length, fade it, master to -14 LUFS, mux.

    loudnorm runs TWICE. The single pass version guesses at the programme
    loudness as it goes, and on this material it landed at -15.1 LUFS rather
    than -14: about a decibel quiet, because the 2.5 second fade at the end
    drags the integrated measurement down and a one pass filter cannot know
    that in advance. The first pass here measures the trimmed and faded audio
    and prints the numbers; the second feeds them back as `measured_*`.

    `linear=true` is deliberately NOT set: a constant gain takes the loudness
    target over the ceiling, and the file came back at -0.7 dBTP. Dynamic mode
    plus the limiter below is what holds both numbers at once.

    The fade comes BEFORE the measurement on both passes, for the same reason:
    normalising first would measure a loudness the delivered file no longer
    has.
    """
    bed = (f"[1:a]atrim=0:{FILM},asetpts=N/SR/TB,"
           f"afade=t=in:st=0:d=1.2,afade=t=out:st={FILM - 2.5}:d=2.5")

    probe = subprocess.run(
        ["ffmpeg", "-nostats", "-i", str(silent), "-i", str(MUSIC),
         "-filter_complex",
         bed + ",loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json[a]",
         "-map", "[a]", "-f", "null", "-"],
        capture_output=True, text=True)
    tail = probe.stderr[probe.stderr.rindex("{"):]
    m = json.loads(tail[:tail.index("}") + 1])
    print(f"  measured {m['input_i']} LUFS, peak {m['input_tp']} dBTP")

    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error",
         "-i", str(silent), "-i", str(MUSIC),
         "-filter_complex",
         bed + f",loudnorm=I=-14:TP=-1.5:LRA=11"
               f":measured_I={m['input_i']}:measured_TP={m['input_tp']}"
               f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}"
               f":offset={m['target_offset']},"
         # loudnorm's own TP ceiling does not survive the trip: the delivered
         # file measured -0.7 dBTP against a -1.5 request. So the ceiling is
         # held here, by a limiter with `level=disabled`. That flag is the
         # whole trick. alimiter makes up level by default, and with it left
         # on the file came back at -12.9 LUFS and -0.1 dBTP: louder than the
         # target rather than safer. Disabled, it attenuates the few peaks
         # that need it and leaves the programme loudness where loudnorm put
         # it.
         #
         # `level=false` is the flag that matters. alimiter makes up level by
         # default, and with it left on the file came back at -12.9 LUFS and
         # -0.1 dBTP: louder than the target rather than safer. Off, it
         # attenuates the few peaks that need it and leaves the programme
         # loudness where loudnorm put it.
         #
         # 0.80 is -1.9 dBFS, not the -1.5 dBFS the ceiling asks for, because
         # alimiter works on sample peaks and the AAC encode after it
         # reconstructs inter sample peaks above them. Aimed at -1.5 exactly
         # the delivered file measured -1.0 dBTP; at 0.80 it measures -1.7.
         # The difference is codec headroom, swept and measured rather than
         # assumed, and the sweep is worth redoing if the bitrate changes.
         "alimiter=limit=0.80:level=false:attack=5:release=60[a]",
         "-map", "0:v", "-map", "[a]",
         "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
         "-shortest", "-movflags", "+faststart", str(out_path)],
        check=True)




# --------------------------------------------------------------- house rules

# Built from code points rather than written out, because this file is one of
# the things the check runs over and a literal em dash here would fail the
# build on its own checker. That is not a hypothetical: it did.
DASHES = {chr(0x2014): "em dash", chr(0x2013): "en dash", chr(0x2015): "horizontal bar"}


def check_no_dashes(label, text):
    """Standing founder instruction, checked rather than remembered.

    Run over this file and over both generated documents. A rule that lives
    only in somebody's head comes back the first time a string is edited in a
    hurry, and this one has been asked for more than once.
    """
    for ch, name in DASHES.items():
        if ch in text:
            i = text.index(ch)
            raise SystemExit(f"{label}: {name} at offset {i}: ...{text[max(0, i - 60):i + 60]}...")


def main():
    args = [a for a in sys.argv[1:]]
    fps = FPS
    if "--fps" in args:
        k = args.index("--fps")
        fps = int(args[k + 1])
        del args[k:k + 2]
    langs = [a for a in args if a in COPY] or list(COPY)

    check_no_dashes("build.py", pathlib.Path(__file__).read_text(encoding="utf-8"))
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    names = {"fr": "kolabo_profil_FR.mp4", "en": "kolabo_profile_EN.mp4"}
    for lang in langs:
        check_no_dashes(f"page[{lang}]", build_page(COPY[lang]))
        out = OUT_DIR / names[lang]
        print(f"[{lang}] {FILM}s at {fps}fps into {out.name}")
        t = time.time()
        render(lang, fps, out)
        size = out.stat().st_size / 1e6
        print(f"[{lang}] done in {time.time() - t:.0f}s, {size:.1f} MB")


if __name__ == "__main__":
    main()
