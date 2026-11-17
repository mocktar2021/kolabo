#!/usr/bin/env python3
"""Two 15 second vertical French films, 1080x1920: one aimed at creators, one
at businesses.

WHAT MAKES THESE DIFFERENT FROM THE TWO EXPLAINERS. The explainers teach a
sequence and run 45 seconds. These are social posts. The brief was: show the
app immediately and end on one specific action. So there is no title card and
no step counter; frame zero is already a product screen, and the last shot is
a single instruction.

WHY THEY CARRY NO VOICEOVER. Two reasons, and only one of them is the quota.
Social video is watched muted by default, so a film that needs its audio to be
understood is a film most people will not understand. Every claim here is made
in type at a size that survives a phone held at arm's length, and the music is
a bed rather than a carrier. If narration is added later it adds warmth; it
does not add meaning that is missing.

THE MOTION VOCABULARY IS THE SAME FOUR KEYFRAMES as the explainers, and the
brand tokens are the same five values, so a viewer who sees a short and then an
explainer sees one product rather than two agencies. TEAL still means
confirmation only.

Everything shown is a real state of the product: three live offers, a
collaboration request, escrow funded before work, Mobile Money payout. The
four countries on the end card are the four markets actually open (XOF, inside
the FeexPay BCEAO licence), not the older five-country brief.
"""
from __future__ import annotations

import argparse
import io
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import time

from PIL import Image
from playwright.sync_api import sync_playwright

W, H = 1080, 1920
FPS = 30
XFADE = 0.38

OUT_DIR = pathlib.Path(os.environ.get("KOLABO_VIDEO_OUT",
                                      "/mnt/user-data/outputs/video"))
MUSIC = pathlib.Path(os.environ.get("KOLABO_VIDEO_MUSIC",
                                    "/home/claude/video-assets/music_clean.mp3"))
# Scratch for the page and the silent cut. Derived rather than hardcoded: an
# earlier script in this family baked in the scratchpad path of the machine it
# was written on, which means nothing anywhere else.
WORK = pathlib.Path(os.environ.get("KOLABO_VIDEO_WORK",
                                   pathlib.Path(tempfile.gettempdir()) / "kolabo-shorts"))

INDIGO = "#1f2a78"
TEAL = "#12b3a6"
AMBER = "#f5a524"
INK = "#151824"
OFFWHITE = "#fbfaf8"
EASE = "cubic-bezier(.22,.9,.3,1)"

# Narrow no-break space: French spacing before % and :
#
# Built from its code point, the same way DASHES is further down, and for a
# sharper version of the same reason. campaign-video/build.py carried a literal
# U+00A0 that was silently flattened to a plain space in transit, leaving the
# file one byte short. The obvious fix, a backslash-u escape in a string,
# does not survive either: this file reaches the repository as JSON, and a JSON
# parser reads that escape and hands back the character, so the literal comes
# straight back. chr() has no escape in it for anything to interpret, which is
# what makes it the form that actually travels.
NNBSP = chr(0x202F)


def A(name, dur_ms, delay_s, ease=EASE):
    return (f"animation:{name} {dur_ms}ms {ease} "
            f"{int(round(delay_s * 1000))}ms both paused")


def A_many(*parts):
    """Several animations as ONE declaration.

    CSS has a single `animation` property: two `animation:` declarations in one
    style attribute silently discard the first, which is a bug that produces no
    error and no obviously broken frame.
    """
    return "animation:" + ",".join(p.split(":", 1)[1] for p in parts)


def kf(name, stops):
    body = " ".join(f"{p}% {{{d}}}" for p, d in stops)
    return "@keyframes " + name + " {" + body + "}"


# ----------------------------------------------------------------------- css

CSS = """
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1080px;height:1920px;overflow:hidden;background:@INDIGO@}
body{font-family:"DejaVu Sans","Noto Sans",system-ui,sans-serif;
     -webkit-font-smoothing:antialiased}
.bg{position:absolute;inset:0;background:
    radial-gradient(1200px 900px at 50% 24%,#2b3a96 0%,@INDIGO@ 62%,#16205e 100%)}
.shot{position:absolute;inset:0}
.wrap{position:absolute;inset:0;display:flex;flex-direction:column;
      justify-content:center;padding:0 60px}

/* The app surface. Everything a viewer is meant to read as "the product"
   lives inside this panel; everything outside it is the poster frame around
   the product. Keeping that line hard is what stops the films from reading as
   slides with screenshots pasted on. */
.panel{background:@OFFWHITE@;border-radius:48px;padding:56px 52px;
       flex:none;height:1060px;justify-content:center;
       display:flex;flex-direction:column;gap:30px;
       box-shadow:0 44px 90px rgba(10,14,46,.42)}
.cap{color:#fff;font-size:60px;font-weight:800;line-height:1.1;
     letter-spacing:-.015em;margin-top:52px;min-height:132px}
.kick{color:@AMBER@;font-size:29px;font-weight:800;letter-spacing:.24em;
      margin-bottom:34px;height:36px}

.row{display:flex;align-items:center;gap:28px}
.av{width:132px;height:132px;border-radius:50%;flex:none;display:flex;
    align-items:center;justify-content:center;color:#fff;font-size:50px;
    font-weight:800;background:linear-gradient(140deg,#3c4fb5,@INDIGO@)}
.av.sm{width:92px;height:92px;font-size:34px}
.nm{font-size:54px;font-weight:800;color:@INK@;letter-spacing:-.01em}
.nm.sm{font-size:40px}
.sub{font-size:33px;color:#6b7280;margin-top:8px}
.sub.sm{font-size:28px}

.badge{display:inline-flex;align-items:center;gap:14px;background:#e6f7f4;
       color:#0c7f76;font-size:30px;font-weight:700;padding:16px 28px;
       border-radius:999px;align-self:flex-start}
.tick{width:34px;height:34px;border-radius:50%;background:@TEAL@;color:#fff;
      font-size:21px;display:flex;align-items:center;justify-content:center;
      flex:none}
.tick.big{width:124px;height:124px;font-size:66px}

.stats{display:flex;gap:18px}
.stat{flex:1;background:#f1f3fa;border-radius:26px;padding:26px 24px}
.stat b{display:block;font-size:44px;color:@INK@;font-weight:800}
.stat span{font-size:26px;color:#6b7280}

.card{background:#fff;border:3px solid #e4e7f2;border-radius:30px;
      padding:30px 32px;display:flex;align-items:center;gap:24px}
.card .t{font-size:36px;font-weight:700;color:@INK@;flex:1}
.card .p{font-size:36px;font-weight:800;color:@INDIGO@;white-space:nowrap}

.field{background:#fff;border:3px solid #e4e7f2;border-radius:26px;
       padding:24px 30px}
.field .l{font-size:25px;color:#8d939f;margin-bottom:8px}
.field .v{font-size:40px;color:@INK@;font-weight:700}

.chips{display:flex;gap:16px;flex-wrap:wrap}
.chip{background:#eef1fb;color:@INDIGO@;font-size:28px;font-weight:700;
      padding:16px 28px;border-radius:999px}
.chip.on{background:@INDIGO@;color:#fff}

.btns{display:flex;gap:20px;margin-top:4px}
.btns .btn{flex:1}
.btn{text-align:center;font-size:36px;font-weight:800;padding:28px;
     border-radius:999px;background:@INDIGO@;color:#fff}
.btn.ghost{background:#fff;color:@INDIGO@;border:3px solid #d9ddee}

.mid.tight{flex:none;gap:16px;margin-top:26px}
.mid{flex:1;display:flex;flex-direction:column;align-items:center;
     justify-content:center;gap:26px;text-align:center}
.big{font-size:70px;font-weight:800;color:@INK@;letter-spacing:-.02em}
.amt{font-size:84px;font-weight:800;color:@INDIGO@;letter-spacing:-.025em}
.note{font-size:32px;color:#6b7280}

/* The end card is the only shot with no panel: the instruction is the whole
   frame, because a call to action competing with a product screenshot loses. */
.cta{position:absolute;inset:0;display:flex;flex-direction:column;
     align-items:center;justify-content:center;padding:0 86px;text-align:center;
     gap:40px}
.cta h1{color:#fff;font-size:92px;font-weight:800;line-height:1.05;
        letter-spacing:-.03em}
.cta .url{color:@AMBER@;font-size:46px;font-weight:800;letter-spacing:.01em}
.cta .where{display:flex;gap:14px;flex-wrap:wrap;justify-content:center}
.cta .where span{color:#c6cdf0;font-size:28px;font-weight:600;
                 border:2px solid rgba(255,255,255,.26);padding:11px 22px;
                 border-radius:999px}

@keyframes riseIn{from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:none}}
@keyframes fadeIn{from{opacity:0}to{opacity:1}}
@keyframes popIn{0%{opacity:0;transform:scale(.46)}62%{opacity:1;transform:scale(1.1)}100%{opacity:1;transform:scale(1)}}
@keyframes slideIn{from{opacity:0;transform:translateX(120px)}to{opacity:1;transform:none}}
@keyframes pillOn{from{background:#eef1fb;color:@INDIGO@}to{background:@INDIGO@;color:#fff}}
@keyframes nudge{0%{transform:scale(1)}44%{transform:scale(1.085)}100%{transform:scale(1)}}
"""
CSS = (CSS.replace("@INDIGO@", INDIGO).replace("@TEAL@", TEAL)
          .replace("@AMBER@", AMBER).replace("@INK@", INK)
          .replace("@OFFWHITE@", OFFWHITE))

LOGO = ('<svg viewBox="0 0 48 48" width="104" height="104" aria-hidden="true">'
        '<circle cx="24" cy="24" r="22" fill="none" stroke="#f5a524" '
        'stroke-width="3"/><path d="M17 13v22M17 24l12-11M17 24l12 11" '
        'fill="none" stroke="#fbfaf8" stroke-width="4" stroke-linecap="round" '
        'stroke-linejoin="round"/></svg>')

LOCK = ('<svg viewBox="0 0 24 24" width="62" height="62" aria-hidden="true">'
        '<rect x="4" y="10" width="16" height="11" rx="2.5" fill="#fff"/>'
        '<path d="M8 10V7.5a4 4 0 1 1 8 0V10" fill="none" stroke="#fff" '
        'stroke-width="2.4" stroke-linecap="round"/></svg>')

COUNTRIES = ["Bénin", "Togo", "Côte d'Ivoire", "Sénégal"]


# -------------------------------------------------------------- shot helpers

def frame(t0, kicker, body, caption, cap_at=0.55, instant=False):
    """The common furniture: kicker, app panel, caption.

    The caption arrives AFTER the panel, never with it. The panel is the
    evidence and the caption is the claim, and a claim that lands first is a
    claim the viewer has to take on trust for a third of a second.
    """
    return (
        '<div class="wrap">'
        f'<div class="kick" style="{A("fadeIn", 420 if not instant else 1, t0 + (0.10 if not instant else 0))}">{kicker}</div>'
        f'<div class="panel" style="{A("fadeIn", 1, t0) if instant else A("riseIn", 620, t0 + 0.04)}">{body}</div>'
        f'<div class="cap" style="{A("riseIn", 560, t0 + cap_at)}">{caption}</div>'
        '</div>')


def tick(cls=""):
    return f'<div class="tick {cls}">&#10003;</div>'


# ------------------------------------------------------------ creators' film

def a_profile(t0):
    body = (
        '<div class="row">'
        '<div class="av">AK</div><div>'
        '<div class="nm">Ama K.</div>'
        '<div class="sub">Créatrice mode, Cotonou</div></div></div>'
        f'<div class="badge" style="{A("popIn", 520, t0 + 0.30)}">'
        f'{tick()}Abonnés confirmés</div>'
        f'<div class="stats" style="{A("riseIn", 560, t0 + 0.52)}">'
        '<div class="stat"><b>48' + NNBSP + '200</b><span>abonnés</span></div>'
        '<div class="stat"><b>6,4' + NNBSP + '%</b><span>engagement</span></div>'
        '<div class="stat"><b>TikTok</b><span>connecté</span></div></div>')
    return frame(t0, "KOLABO", body, "Votre profil, vu par les marques.", 0.88, instant=True)


def a_offers(t0):
    rows = [("1 vidéo TikTok", "25" + NNBSP + "000 FCFA"),
            ("3 stories Instagram", "15" + NNBSP + "000 FCFA"),
            ("1 post + 2 stories", "40" + NNBSP + "000 FCFA")]
    cards = "".join(
        f'<div class="card" style="{A("slideIn", 540, t0 + 0.30 + i * 0.34)}">'
        f'<div class="t">{t}</div><div class="p">{p}</div></div>'
        for i, (t, p) in enumerate(rows))
    body = (f'<div class="big" style="{A("riseIn", 500, t0 + 0.14)}">Vos offres</div>'
            + cards)
    return frame(t0, "VOS TARIFS", body, "Vos offres, vos prix.", 1.46)


def a_request(t0):
    body = (
        f'<div class="row" style="{A("riseIn", 540, t0 + 0.18)}">'
        '<div class="av sm">ML</div><div>'
        '<div class="nm sm">Maison Lora</div>'
        '<div class="sub sm">Entreprise vérifiée, Cotonou</div></div></div>'
        f'<div class="field" style="{A("riseIn", 520, t0 + 0.52)}">'
        '<div class="l">Proposition</div>'
        '<div class="v">1 vidéo TikTok, 40' + NNBSP + '000 FCFA</div></div>'
        f'<div class="btns" style="{A("riseIn", 500, t0 + 0.86)}">'
        f'<div class="btn" style="{A("nudge", 700, t0 + 1.60)}">Accepter</div>'
        '<div class="btn ghost">Refuser</div></div>')
    return frame(t0, "NOUVELLE DEMANDE", body, "Les marques vous contactent.", 1.22)


def a_paid(t0):
    body = ('<div class="mid">'
            f'<div class="tick big" style="{A("popIn", 620, t0 + 0.26)}">&#10003;</div>'
            f'<div class="big" style="{A("riseIn", 520, t0 + 0.62)}">Paiement reçu</div>'
            f'<div class="amt" style="{A("riseIn", 540, t0 + 0.82)}">'
            '40' + NNBSP + '000 FCFA</div>'
            f'<div class="note" style="{A("fadeIn", 520, t0 + 1.06)}">'
            'Mobile Money</div></div>')
    return frame(t0, "APRÈS VALIDATION", body, "Payé par Mobile Money.", 1.30)


# ------------------------------------------------------------ business film

def b_search(t0):
    chips = "".join(
        f'<span class="chip" style="{A("pillOn", 420, t0 + 0.22 + i * 0.14)}">{c}</span>'
        for i, c in enumerate(["Bénin", "Mode", "Abonnés confirmés"]))
    people = [("AK", "Ama K.", "48" + NNBSP + "200 abonnés", "dès 15" + NNBSP + "000 FCFA"),
              ("TS", "Tchéri S.", "31" + NNBSP + "400 abonnés", "dès 12" + NNBSP + "000 FCFA")]
    rows = "".join(
        f'<div class="card" style="{A("riseIn", 520, t0 + 0.58 + i * 0.24)}">'
        f'<div class="av sm">{ini}</div><div class="t">{nm}'
        f'<div class="sub sm">{fo}</div></div>'
        f'<div class="p">{pr}</div></div>'
        for i, (ini, nm, fo, pr) in enumerate(people))
    body = ('<div class="big">Rechercher</div>'
            f'<div class="chips">{chips}</div>' + rows)
    return frame(t0, "TROUVER", body, "Des créateurs vérifiés, près de vous.",
                 1.05, instant=True)


def b_brief(t0):
    fields = [("Nom de la campagne", "Lancement collection Lora"),
              ("Budget", "150" + NNBSP + "000 FCFA"),
              ("Échéance", "30 novembre")]
    fs = "".join(
        f'<div class="field" style="{A("riseIn", 500, t0 + 0.22 + i * 0.24)}">'
        f'<div class="l">{l}</div><div class="v">{v}</div></div>'
        for i, (l, v) in enumerate(fields))
    body = (fs + f'<div class="chips" style="{A("fadeIn", 460, t0 + 1.06)}">'
            '<span class="chip on">TikTok</span>'
            '<span class="chip on">1 vidéo</span>'
            '<span class="chip">Droits 30 jours</span></div>')
    return frame(t0, "NOUVELLE CAMPAGNE", body, "Décrivez votre campagne.", 1.40)


def b_escrow(t0):
    body = ('<div class="mid">'
            f'<div class="tick big" style="{A("popIn", 620, t0 + 0.24)}">{LOCK}</div>'
            f'<div class="big" style="{A("riseIn", 520, t0 + 0.60)}">Fonds bloqués</div>'
            f'<div class="amt" style="{A("riseIn", 540, t0 + 0.80)}">'
            '150' + NNBSP + '000 FCFA</div>'
            f'<div class="note" style="{A("fadeIn", 520, t0 + 1.04)}">'
            'Le créateur peut commencer.</div></div>')
    return frame(t0, "SÉQUESTRE", body, "L'argent est bloqué avant le travail.", 1.28)


def b_approve(t0):
    body = (
        f'<div class="card" style="{A("riseIn", 540, t0 + 0.20)}">'
        f'{tick()}<div class="t">Livraison reçue<div class="sub sm">'
        '1 vidéo TikTok</div></div></div>'
        f'<div class="btn" style="{A_many(A("riseIn", 500, t0 + 0.56), A("nudge", 700, t0 + 1.02))}">'
        'Valider la livraison</div>'
        '<div class="mid tight">'
        f'<div class="big" style="{A("riseIn", 520, t0 + 1.12)}">Créateur payé</div>'
        f'<div class="note" style="{A("fadeIn", 500, t0 + 1.32)}">'
        'Mobile Money, le jour même</div></div>')
    return frame(t0, "LIVRAISON", body, "Vous validez, le créateur est payé.", 1.44)


# ------------------------------------------------------------------ end card

def make_cta(headline):
    def _cta(t0):
        where = "".join(f"<span>{c}</span>" for c in COUNTRIES)
        return ('<div class="cta">'
                f'<div style="{A("popIn", 620, t0 + 0.10)}">{LOGO}</div>'
                f'<h1 style="{A("riseIn", 620, t0 + 0.28)}">{headline}</h1>'
                f'<div class="url" style="{A("riseIn", 560, t0 + 0.58)}">'
                'kolaboafrica.com</div>'
                f'<div class="where" style="{A("fadeIn", 620, t0 + 0.82)}">{where}</div>'
                '</div>')
    return _cta


# ------------------------------------------------------------------- films
# Each sheet must sum to its film length; the assert below is the guard. The
# end card gets 2.0s, which is short but it is one instruction and a URL, and
# a social player loops: a long hold on the last frame wastes the loop point.

FILMS = {
    "createurs": {
        "out": "kolabo_short_createurs_FR.mp4",
        "len": 15.0,
        "shots": [("profile", 3.4, a_profile),
                  ("offers", 3.3, a_offers),
                  ("request", 3.2, a_request),
                  ("paid", 3.1, a_paid),
                  ("cta", 2.0, make_cta("Créez<br>votre profil."))],
    },
    "entreprises": {
        "out": "kolabo_short_entreprises_FR.mp4",
        "len": 15.0,
        "shots": [("search", 3.4, b_search),
                  ("brief", 3.3, b_brief),
                  ("escrow", 3.2, b_escrow),
                  ("approve", 3.1, b_approve),
                  ("cta", 2.0, make_cta("Publiez votre<br>première campagne."))],
    },
}

for _k, _f in FILMS.items():
    _s = sum(d for _, d, _ in _f["shots"])
    assert abs(_s - _f["len"]) < 1e-9, f"{_k}: sheet sums to {_s}, not {_f['len']}"


def build_page(film):
    """The whole film as one document, every shot in the DOM at once.

    A shot's visibility is itself an absolutely timed animation. Consecutive
    windows overlap by exactly XFADE, both transparent over the same indigo
    field, so a cut is a dissolve and never a dip to black.
    """
    length = film["len"]
    starts, acc = [], 0.0
    for _, d, _ in film["shots"]:
        starts.append(acc)
        acc += d

    extra, html = [], []
    for i, ((key, dur, fn), start) in enumerate(zip(film["shots"], starts)):
        last = i == len(film["shots"]) - 1
        win_end = length if last else min(length, start + dur + XFADE)
        span = win_end - start
        p_in = round(XFADE / span * 100, 3)
        if i == 0:
            stops = [(0, "opacity:1;visibility:visible")]
        else:
            stops = [(0, "opacity:0;visibility:hidden"),
                     (0.01, "opacity:0;visibility:visible"),
                     (p_in, "opacity:1;visibility:visible")]
        if last:
            # The end card holds to the final frame. Fading it would show bare
            # background before the file ends, which reads as a bad export.
            stops.append((100, "opacity:1;visibility:visible"))
        else:
            stops += [(round(100 - p_in, 3), "opacity:1;visibility:visible"),
                      (99.99, "opacity:0;visibility:visible"),
                      (100, "opacity:0;visibility:hidden")]
        extra.append(kf(f"shot{i}", stops))
        html.append(f'<div class="shot" style="'
                    f'{A(f"shot{i}", int(span * 1000), start, "linear")}">'
                    f'{fn(start)}</div>')

    return ('<!doctype html><html lang="fr"><head><meta charset="utf-8">'
            "<style>" + CSS + "\n" + "\n".join(extra) + "</style></head><body>"
            '<div class="bg"></div>' + "".join(html) + "</body></html>")


# -------------------------------------------------------------- house rules
# Built from code points rather than written out, because this file is one of
# the things the check runs over and a literal em dash here would fail the
# build on its own checker.

DASHES = {chr(0x2014): "em dash", chr(0x2013): "en dash", chr(0x2015): "horizontal bar"}


def check_no_dashes(label, text):
    for ch, name in DASHES.items():
        if ch in text:
            i = text.index(ch)
            raise SystemExit(f"{label}: {name} found near "
                             f"{text[max(0, i - 50):i + 50]!r}")


# ------------------------------------------------------------- the render run

def render(name, film, fps):
    html = build_page(film)
    check_no_dashes(name, html)
    WORK.mkdir(parents=True, exist_ok=True)
    page_file = WORK / f"{name}.html"
    page_file.write_text(html, encoding="utf-8")

    length = film["len"]
    n_frames = int(round(length * fps))
    silent = WORK / f"silent-{name}.mp4"

    ff = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error",
         "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(fps),
         "-i", "-", "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "19",
         "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-r", "30", str(silent)],
        stdin=subprocess.PIPE)

    t0 = time.time()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--no-sandbox",
                                           "--font-render-hinting=none",
                                           "--disable-lcd-text"])
        page = browser.new_page(viewport={"width": W, "height": H},
                                device_scale_factor=1)
        page.goto(page_file.as_uri(), wait_until="load")
        page.wait_for_timeout(700)

        # If getAnimations() comes back empty or shrinks as the clock advances,
        # every frame after that point is silently wrong. Fail here instead of
        # shipping a film of nothing happening.
        counts = []
        for probe in (0, int(length * 500), int(length * 1000) - 1):
            counts.append(page.evaluate(
                "(t) => { const a = document.getAnimations();"
                " a.forEach((x) => { x.currentTime = t; }); return a.length; }",
                probe))
        if len(set(counts)) != 1 or counts[0] < 20:
            raise SystemExit(f"animation clock looks wrong: {counts}")
        print(f"  {counts[0]} animations under the clock")

        for i in range(n_frames):
            page.evaluate(
                "(t) => { document.getAnimations().forEach((a) => "
                "{ a.currentTime = t; }); }", i * 1000.0 / fps)
            buf = page.screenshot(type="jpeg", quality=95)
            ff.stdin.write(Image.open(io.BytesIO(buf)).convert("RGB").tobytes())
            if i and i % 120 == 0:
                print(f"  {name}: frame {i}/{n_frames} "
                      f"({time.time() - t0:.0f}s elapsed)")
        browser.close()

    ff.stdin.close()
    if ff.wait() != 0:
        raise SystemExit("ffmpeg rejected the frame stream")

    out = OUT_DIR / film["out"]
    mux_audio(silent, out, length)
    return out


def mux_audio(silent, out_path, length):
    """Trim the bed, fade it, master to -14 LUFS, mux.

    loudnorm runs TWICE: the one pass version guesses the programme loudness as
    it goes and the tail fade drags its estimate off target. Pass one measures
    the trimmed and faded audio, pass two feeds the numbers back.

    The true peak ceiling does not survive loudnorm alone, so alimiter holds it
    with level=false. That flag is the whole trick: left on, alimiter makes up
    level and the file comes back LOUDER than the target rather than safer.
    """
    fade_out = 1.6
    bed = (f"[1:a]atrim=0:{length},asetpts=N/SR/TB,"
           f"afade=t=in:st=0:d=0.8,"
           f"afade=t=out:st={length - fade_out}:d={fade_out}")

    probe = subprocess.run(
        ["ffmpeg", "-nostats", "-i", str(silent), "-i", str(MUSIC),
         "-filter_complex",
         bed + ",loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json[a]",
         "-map", "[a]", "-f", "null", "-"], capture_output=True, text=True)
    tail = probe.stderr[probe.stderr.rindex("{"):]
    m = json.loads(tail[:tail.index("}") + 1])
    print(f"  measured {m['input_i']} LUFS, peak {m['input_tp']} dBTP")

    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error",
         "-i", str(silent), "-i", str(MUSIC), "-filter_complex",
         bed + f",loudnorm=I=-14:TP=-1.5:LRA=11"
               f":measured_I={m['input_i']}:measured_TP={m['input_tp']}"
               f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}"
               f":offset={m['target_offset']},"
         "alimiter=limit=0.80:level=false:attack=5:release=60[a]",
         "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac",
         "-b:a", "192k", "-ar", "48000", "-shortest", "-movflags", "+faststart",
         str(out_path)], check=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--film", default="all", choices=["all", *FILMS])
    ap.add_argument("--fps", type=int, default=FPS)
    a = ap.parse_args()
    check_no_dashes("source", pathlib.Path(__file__).read_text(encoding="utf-8"))
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    names = list(FILMS) if a.film == "all" else [a.film]
    for n in names:
        print(f"[{n}] {FILMS[n]['len']}s at {a.fps}fps")
        t = time.time()
        out = render(n, FILMS[n], a.fps)
        mb = out.stat().st_size / 1e6
        print(f"[{n}] {out}  {mb:.1f} MB in {time.time() - t:.0f}s")


if __name__ == "__main__":
    main()
