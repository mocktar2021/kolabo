#!/usr/bin/env python3
"""Lay a voice track onto the two 15 second shorts.

Takes whatever audio is in `voiceover/shorts/` (recorded takes in any common
format, or generated clips), trims the silence off each end, places each line at
the start of its own shot, ducks the music under it and masters the result.

Placement is arithmetic. A line cannot drift out of its shot, because the
builder refuses outright if a clip is longer than the shot window it belongs to.
That refusal is the point: a line that does not fit is a script problem to fix
in the script, not something to paper over by sliding the cut.

    python3 run_shorts.py              # both films, whatever clips are present
    python3 run_shorts.py --film createurs
"""
import argparse
import os
import pathlib
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from mix import build, dur                                    # noqa: E402

HERE = pathlib.Path(__file__).parent
CLIPS = HERE / "shorts"
PREPPED = HERE / "shorts" / "_prepped"
VIDEO = pathlib.Path(os.environ.get("KOLABO_VIDEO_OUT",
                                    "/mnt/user-data/outputs/video"))
MUSIC = pathlib.Path(os.environ.get("KOLABO_VIDEO_MUSIC",
                                    "/home/claude/video-assets/music_clean.mp3"))

# Shot sheets, mirrored from web/marketing/shorts/build.py. Starts are
# cumulative; the last entry is the film length, so each shot's window is the
# gap to the next number.
SHEETS = {
    "createurs": {
        "video": "kolabo_short_createurs_FR.mp4",
        "out": "kolabo_short_createurs_FR_voix.mp4",
        "starts": [0.0, 3.4, 6.7, 9.9, 13.0, 15.0],
        "stems": ["s1_profile", "s2_offers", "s3_request", "s4_paid", "s5_cta"],
    },
    "entreprises": {
        "video": "kolabo_short_entreprises_FR.mp4",
        "out": "kolabo_short_entreprises_FR_voix.mp4",
        "starts": [0.0, 3.4, 6.7, 9.9, 13.0, 15.0],
        "stems": ["e1_search", "e2_brief", "e3_escrow", "e4_approve", "e5_cta"],
    },
}


def prep(src: pathlib.Path) -> pathlib.Path:
    """Normalise one take: mono 48k, silence trimmed off both ends.

    A recorded take carries the breath before the line and the pause after it.
    Placed raw, that padding is what pushes a line past its shot boundary, so it
    comes off here rather than being budgeted for in the script.
    """
    PREPPED.mkdir(parents=True, exist_ok=True)
    out = PREPPED / (src.stem + ".wav")
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(src),
         "-af", "silenceremove=start_periods=1:start_silence=0.05:"
                "start_threshold=-45dB:detection=peak,"
                "areverse,"
                "silenceremove=start_periods=1:start_silence=0.05:"
                "start_threshold=-45dB:detection=peak,"
                "areverse,"
                # A light touch so a phone take sits where a studio one would.
                "highpass=f=85,afftdn=nf=-22,dynaudnorm=f=180:g=9",
         "-ac", "1", "-ar", "48000", str(out)], check=True)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--film", default="all", choices=["all", *SHEETS])
    a = ap.parse_args()

    for name in (list(SHEETS) if a.film == "all" else [a.film]):
        sheet = SHEETS[name]
        starts = sheet["starts"]
        shots, missing = [], []
        for i, stem in enumerate(sheet["stems"]):
            found = sorted(CLIPS.glob(stem + ".*"))
            found = [f for f in found if f.parent == CLIPS and f.is_file()]
            if not found:
                missing.append(stem)
                shots.append((starts[i], starts[i + 1], None))
                continue
            clipped = prep(found[0])
            window = starts[i + 1] - starts[i]
            d = dur(clipped)
            if d > window:
                raise SystemExit(
                    f"{stem}: take runs {d:.2f}s but the shot is {window:.2f}s. "
                    f"Shorten the line or record it a little faster.")
            shots.append((starts[i], starts[i + 1], str(clipped)))

        if len(missing) == len(sheet["stems"]):
            print(f"[{name}] no takes found in {CLIPS}, skipping")
            continue
        if missing:
            print(f"[{name}] no take for: {', '.join(missing)} "
                  f"(those shots stay on music)")
        build(str(VIDEO / sheet["video"]), str(MUSIC), shots,
              str(VIDEO / sheet["out"]))


if __name__ == "__main__":
    main()
