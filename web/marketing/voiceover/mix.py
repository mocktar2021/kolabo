"""Lay per-shot voice clips onto an existing cut, duck the music under them, mux.

WHY PER-SHOT CLIPS. Each line is generated on its own and placed at the start of
the shot it belongs to, so a line cannot drift out of its shot: the placement is
arithmetic, not an inference from pauses in one long take. A clip must fit
inside its shot; if it does not, that is a script error and this refuses rather
than letting the line spill over the cut.
"""
import subprocess, sys, json, os

def dur(p):
    out = subprocess.run(["ffprobe","-v","error","-show_entries","format=duration",
                          "-of","csv=p=0",p],capture_output=True,text=True).stdout.strip()
    return float(out)

def build(video, music, shots, out):
    """shots: list of (start, end, clip_path_or_None)."""
    vdur = dur(video)
    clips = []
    for start, end, path in shots:
        if path is None:
            continue
        d = dur(path)
        window = end - start
        if d > window:
            raise SystemExit(f"FAIL {path}: {d:.2f}s does not fit shot window {window:.2f}s")
        # Small lead-in so the line does not begin exactly on the cut, capped by
        # whatever headroom the shot actually has.
        pad = min(0.20, (window - d) * 0.4)
        clips.append((start + pad, path, d, window))

    args = ["ffmpeg","-y","-i",video,"-i",music]
    for _, p, _, _ in clips:
        args += ["-i", p]

    fc = []
    labels = []
    for n, (at, p, d, w) in enumerate(clips):
        ms = int(round(at*1000))
        fc.append(f"[{n+2}:a]aformat=sample_fmts=fltp:sample_rates=48000:"
                  f"channel_layouts=stereo,adelay={ms}|{ms}[v{n}]")
        labels.append(f"[v{n}]")
    # normalize=0: these do not overlap, so amix must not scale each input down.
    fc.append("".join(labels) + f"amix=inputs={len(labels)}:duration=longest:normalize=0,"
              f"apad,atrim=0:{vdur:.3f},asetpts=N/SR/TB[vo]")
    # A label cannot feed two filters; split it explicitly.
    fc.append("[vo]asplit=2[vo_mix][vo_key]")
    # sidechaincompress refuses mismatched rate/layout, so force both sides.
    fc.append(f"[1:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,"
              f"apad,atrim=0:{vdur:.3f},asetpts=N/SR/TB,volume=0.55[mus]")
    fc.append("[mus][vo_key]sidechaincompress=threshold=0.025:ratio=9:attack=15:"
              "release=380:makeup=1[duck]")
    fc.append("[duck][vo_mix]amix=inputs=2:duration=first:normalize=0,"
              "loudnorm=I=-14:TP=-1.5:LRA=11[out]")

    args += ["-filter_complex",";".join(fc),
             "-map","0:v","-map","[out]","-c:v","copy","-c:a","aac","-b:a","192k",
             "-movflags","+faststart",out]
    r = subprocess.run(args,capture_output=True,text=True)
    if r.returncode:
        print(r.stderr[-3000:]); raise SystemExit(1)
    print(f"OK {out}  {dur(out):.2f}s   {len(clips)} lines placed")
    for at,p,d,w in clips:
        print(f"   {at:6.2f}s  {d:4.2f}s / {w:4.2f}s  {os.path.basename(p)}")
