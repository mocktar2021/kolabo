#!/usr/bin/env python3
"""Lay the French voice clips onto the two 45 second explainers.

Clips live in `fr/`, one file per shot, named for the shot they belong to. A
shot with no clip present plays on music and its on-screen text, which is the
state five of them are in until the ElevenLabs quota resets; see
`shorts_fr.md` and the voiceover queue note for what is outstanding.

Placement is arithmetic. Each clip starts at the start of its own shot and the
builder refuses outright if a clip is longer than that shot, so a line cannot
cross a cut. The alternative, cutting one long take to its detected pauses, is
what put the launch film out of sync: it guesses which words fall where.

    python3 run.py
"""
import os
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from mix import build                                          # noqa: E402

CLIPS = HERE / "fr"
VIDEO = pathlib.Path(os.environ.get("KOLABO_VIDEO_OUT",
                                    "/mnt/user-data/outputs/video"))
MUSIC = pathlib.Path(os.environ.get("KOLABO_VIDEO_MUSIC",
                                    "/home/claude/video-assets/music_clean.mp3"))

# Cumulative shot tables, mirrored from each film's build.py. The last number
# is the film length, so each shot's window is the gap to the next one. The
# campaign starts are the EFFECTIVE starts after xfade consumption
# (XFADE_FRAMES = 9 at 30fps), not the raw shot durations.
FILMS = {
    "profil": {
        "video": "kolabo_profil_FR.mp4",
        "out": "kolabo_profil_FR_voix.mp4",
        "starts": [0.0, 3.2, 7.4, 10.3, 14.9, 17.6, 20.6, 27.6, 32.7, 36.7, 42.2, 45.0],
        "stems": ["p00_open", "p01_account", "p02_code", "p03_storefront",
                  "p04_categories", "p05_birth", "p06_packages", "p07_social",
                  "p08_party", "p09_live", "p10_end"],
    },
    "campagne": {
        "video": "kolabo_campagne_FR.mp4",
        "out": "kolabo_campagne_FR_voix.mp4",
        "starts": [0.0, 2.7, 10.3, 16.1, 21.7, 28.3, 33.3, 38.7, 42.7, 45.5],
        # The end line is word for word the profile film's, so it is reused
        # rather than generated and paid for twice.
        "stems": ["c00_title", "c01_brief", "c02_deliv", "c03_rights",
                  "c04_publish", "c05_contract", "c06_escrow", "c07_payout",
                  "p10_end"],
    },
}


def main():
    for name, f in FILMS.items():
        shots, missing = [], []
        for i, stem in enumerate(f["stems"]):
            found = sorted(CLIPS.glob(stem + ".*"))
            if found:
                shots.append((f["starts"][i], f["starts"][i + 1], str(found[0])))
            else:
                missing.append(stem)
                shots.append((f["starts"][i], f["starts"][i + 1], None))
        print(f"=== {name.upper()}")
        if missing:
            print(f"  no clip for: {', '.join(missing)} (those shots stay on music)")
        build(str(VIDEO / f["video"]), str(MUSIC), shots, str(VIDEO / f["out"]))


if __name__ == "__main__":
    main()
