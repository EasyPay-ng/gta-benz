#!/usr/bin/env python3
"""NOVA HIGH — cinematics builder.

Cuts the intro movie and the in-world "Meridian News 9" broadcast from the
generated key art, the recorded voice tracks and the synthesized score.
Produces browser-ready H.264/AAC MP4s (faststart) for the game.

Usage:  python3 tools/media/build_cinematics.py
Env:    FFMPEG=/path/to/ffmpeg   (defaults to ffmpeg on PATH)
"""
import os
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FF = os.environ.get("FFMPEG", "ffmpeg")
SRC = os.path.join(ROOT, "web-openworld-game/media/cinematics/src")
OUT = os.path.join(ROOT, "web-openworld-game/media/cinematics")
AUD = os.path.join(ROOT, "web-openworld-game/media/audio")
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
W, H, FPS = 1280, 720, 24
CYAN = "0x38F2FF"
CREAM = "0xF6EFE2"


def run(args, capture=False):
    cmd = [FF, "-y", "-hide_banner", "-loglevel", "error"] + args
    if capture:
        return subprocess.run(cmd, check=True, stdout=subprocess.PIPE).stdout
    subprocess.run(cmd, check=True)


def shot(out, img, dur, rate=0.0009, panx=0.5, pany=0.5, xdir=0.0, ydir=0.0, fade_in=0.5, fade_out=0.55):
    frames = int(round(dur * FPS))
    zoom = f"min(1+{rate}*on,1.16)"
    x = f"(iw-iw/zoom)*({panx}+{xdir}*on/{frames})"
    y = f"(ih-ih/zoom)*({pany}+{ydir}*on/{frames})"
    vf = (
        "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,"
        f"zoompan=z='{zoom}':x='{x}':y='{y}':d={frames}:s={W}x{H}:fps={FPS},"
        f"fade=t=in:st=0:d={fade_in},fade=t=out:st={dur - fade_out:.3f}:d={fade_out},"
        "format=yuv420p"
    )
    run(["-i", img, "-vf", vf, "-frames:v", str(frames),
         "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", str(FPS), out])


def concat(paths, out):
    lst = os.path.join(SRC, "_concat.txt")
    with open(lst, "w") as f:
        for p in paths:
            f.write(f"file '{p}'\n")
    run(["-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", out])


_TEXT_N = [0]


def text(txt, x, y, size, color, start, end, alpha=None):
    """drawtext via textfile= so punctuation can never break the filtergraph."""
    _TEXT_N[0] += 1
    path = os.path.join(SRC, f"_title_{_TEXT_N[0]}.txt")
    with open(path, "w", encoding="utf-8") as f:
        f.write(txt)
    a = alpha or (
        f"if(lt(t,{start}),0,if(lt(t,{start + 0.7}),(t-{start})/0.7,"
        f"if(lt(t,{end - 0.7}),1,if(lt(t,{end}),({end}-t)/0.7,0))))"
    )
    return (
        f"drawtext=fontfile={FONT}:textfile={path}:expansion=none:fontcolor={color}:fontsize={size}:"
        f"x={x}:y={y}:alpha='{a}':shadowcolor=black@0.65:shadowx=3:shadowy=3"
    )


def ensure_score():
    """The score is reproducible from its generator; build it if it is absent."""
    score = os.path.join(SRC, "score.wav")
    if not os.path.exists(score):
        print("· composing score")
        subprocess.run([sys.executable, os.path.join(ROOT, "tools/media/make_score.py"), score, "82"], check=True)
    return score


def build_intro():
    ensure_score()
    print("· rendering shots")
    shots = [
        ("s1", "shot1_skyline.jpg", 13, 0.0008, 0.42, 0.5, 0.10, 0.0),
        ("s2", "shot2_school.jpg", 10, 0.0009, 0.5, 0.5, 0.0, -0.04),
        ("s3", "shot3_classroom.jpg", 9, 0.0010, 0.55, 0.45, -0.05, 0.0),
        ("s4", "shot4_rooftop.jpg", 9, 0.0007, 0.5, 0.5, 0.0, 0.05),
        ("s5", "shot5_heist.jpg", 9, 0.0012, 0.45, 0.5, 0.08, 0.0),
        ("s6", "shot6_news.jpg", 7, 0.0009, 0.5, 0.45, 0.0, 0.02),
        ("s7", "shot7_villain.jpg", 13, 0.0007, 0.5, 0.5, -0.03, 0.03),
        ("s8", "shot8_title.jpg", 11, 0.0006, 0.5, 0.5, 0.0, -0.02),
    ]
    paths = []
    for name, img, dur, rate, px, py, xd, yd in shots:
        out = os.path.join(SRC, f"{name}.mp4")
        shot(out, os.path.join(SRC, img), dur, rate, px, py, xd, yd)
        paths.append(out)
    concat(paths, os.path.join(SRC, "intro_visual.mp4"))

    print("· grading + titles")
    bars = 92
    overlays = [
        text("MERIDIAN CITY", "(w-text_w)/2", "150", 46, CREAM, 2.6, 9.0),
        text("NORTHGATE HIGH  ·  07:20", "(w-text_w)/2", "150", 40, CREAM, 16.5, 22.0),
        text("NOVA HIGH", "(w-text_w)/2", "(h-text_h)/2-70", 118, CREAM, 72.0, 81.0),
        text("D O U B L E   L I F E", "(w-text_w)/2", "(h-text_h)/2+60", 34, CYAN, 72.6, 81.0),
        text("By day, a student. By night, Meridian’s last hope.",
             "(w-text_w)/2", "(h-text_h)/2+120", 22, "0xBFE6F2", 74.0, 81.0),
    ]
    vf = ",".join(
        [f"drawbox=x=0:y=0:w={W}:h={bars}:color=black:t=fill",
         f"drawbox=x=0:y={H - bars}:w={W}:h={bars}:color=black:t=fill",
         "vignette=PI/4.4", "noise=alls=5:allf=t+u"]
        + overlays
    )
    run(["-i", os.path.join(SRC, "intro_visual.mp4"), "-vf", vf,
         "-c:v", "libx264", "-preset", "slow", "-crf", "22", "-pix_fmt", "yuv420p",
         os.path.join(SRC, "intro_graded.mp4")])

    print("· mixing voices + score")
    score = os.path.join(SRC, "score.wav")
    vo = [
        ("vo_intro_1.mp3", 1.2),
        ("vo_intro_2.mp3", 23.4),
        ("vo_intro_3.mp3", 57.6),
        ("vo_title.mp3", 72.0),
    ]
    inputs = ["-i", os.path.join(SRC, "intro_graded.mp4"), "-i", score]
    for name, _ in vo:
        inputs += ["-i", os.path.join(AUD, name)]
    parts = ["[1:a]aresample=48000,volume=0.50,afade=t=in:st=0:d=2,afade=t=out:st=76:d=5[music]"]
    labels = []
    for i, (name, at) in enumerate(vo):
        idx = i + 2
        ms = int(at * 1000)
        parts.append(f"[{idx}:a]aresample=48000,volume=1.9,adelay={ms}|{ms}[v{i}]")
        labels.append(f"[v{i}]")
    parts.append("".join(labels) + f"amix=inputs={len(vo)}:normalize=0,alimiter=limit=0.95[vo]")
    parts.append("[vo]asplit=2[voA][voB]")
    parts.append("[music][voB]sidechaincompress=threshold=0.04:ratio=5:attack=30:release=600[duck]")
    parts.append("[duck][voA]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.97,apad=whole_dur=82[aout]")
    script = os.path.join(SRC, "_intro_audio.txt")
    with open(script, "w") as f:
        f.write(";\n".join(parts))
    graph = open(script).read()
    run(inputs + ["-filter_complex", graph, "-map", "0:v", "-map", "[aout]",
                  "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-t", "81",
                  "-movflags", "+faststart", os.path.join(OUT, "intro.mp4")])
    print("✅ intro.mp4")


def build_news():
    ensure_score()
    print("· news broadcast")
    dur = 24.5
    frames = int(dur * FPS)
    vf = (
        "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,"
        f"zoompan=z='min(1+0.00045*on,1.06)':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)*0.42'"
        f":d={frames}:s=960x540:fps={FPS},"
        "eq=saturation=1.12:contrast=1.05,noise=alls=7:allf=t+u,vignette=PI/4.6,"
        "format=yuv420p"
    )
    run(["-i", os.path.join(SRC, "shot6_news.jpg"), "-vf", vf, "-frames:v", str(frames),
         "-c:v", "libx264", "-preset", "medium", "-crf", "20",
         os.path.join(SRC, "news_visual.mp4")])

    # broadcast furniture: bug, lower third, ticker
    ticker = ("MASKED FIGURE STOPS ROBBERY   ·   CITY HALL CALLS FOR CALM   ·   "
              "NORTHGATE HIGH REOPENS MONDAY   ·   WEATHER: WARM, CHANCE OF THUNDER   ·   ")
    tick_path = os.path.join(SRC, "_ticker.txt")
    with open(tick_path, "w", encoding="utf-8") as f:
        f.write(ticker)
    vf2 = ",".join([
        "drawbox=x=0:y=0:w=960:h=3:color=0x38F2FF@0.7:t=fill",
        "drawbox=x=0:y=386:w=960:h=54:color=0x071018@0.86:t=fill",
        "drawbox=x=0:y=386:w=7:h=54:color=0xE9305F:t=fill",
        f"drawtext=fontfile={FONT}:text='MERIDIAN NEWS 9':fontcolor=0xF6EFE2:fontsize=25:x=20:y=395",
        f"drawtext=fontfile={FONT}:text='LIVE':fontcolor=0xE9305F:fontsize=19:x=894:y=398",
        "drawbox=x=0:y=462:w=960:h=62:color=0x031018@0.86:t=fill",
        f"drawtext=fontfile={FONT}:textfile={tick_path}:expansion=none:fontcolor=0xBFE6F2:fontsize=19:x='w-mod(t*135,w+tw)':y=484",
        "drawbox=x=0:y=524:w=960:h=4:color=0xE9305F@0.9:t=fill",
    ])
    run(["-i", os.path.join(SRC, "news_visual.mp4"), "-vf", vf2,
         "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p",
         os.path.join(SRC, "news_graded.mp4")])

    parts = [
        "[1:a]aresample=48000,atrim=41:65.5,asetpts=N/SR/TB,volume=0.16[bed]",
        "[2:a]aresample=48000,volume=2.0,adelay=1800|1800[vo]",
        "[bed][vo]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[aout]",
    ]
    script = os.path.join(SRC, "_news_audio.txt")
    with open(script, "w") as f:
        f.write(";\n".join(parts))
    run(["-i", os.path.join(SRC, "news_graded.mp4"),
         "-i", os.path.join(SRC, "score.wav"),
         "-i", os.path.join(AUD, "vo_news_1.mp3"),
         "-filter_complex", open(script).read(), "-map", "0:v", "-map", "[aout]",
         "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-shortest",
         "-movflags", "+faststart", os.path.join(OUT, "news_bulletin.mp4")])
    print("✅ news_bulletin.mp4")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    if "--news" in sys.argv:
        build_news()
    elif "--intro" in sys.argv:
        build_intro()
    else:
        build_intro()
        build_news()
