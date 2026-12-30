#!/usr/bin/env python3
"""NOVA HIGH — cinematic score generator.

Writes an original cue (no samples, no downloads) as 16-bit WAV using additive
synthesis: low drone, pad chords, piano-ish plucks, taiko-style hits, a driving
action ostinato and a final major swell. Deterministic seed so rebuilds match.

Usage: python3 tools/media/make_score.py <out.wav> [seconds]
"""
import math
import random
import struct
import sys
import wave

SR = 44100
TAU = math.pi * 2


def hz(semi):
    """Semitone offset from A4=440."""
    return 440.0 * (2 ** (semi / 12))


class Track:
    def __init__(self, seconds):
        self.n = int(seconds * SR)
        self.buf = [0.0] * self.n

    def add(self, i, v):
        if 0 <= i < self.n:
            self.buf[i] += v

    def env(self, t, dur, a, r):
        head = min(1.0, t / a) if a > 0 else 1.0
        tail = min(1.0, max(0.0, dur - t) / r) if r > 0 else 1.0
        return head * tail

    def tone(self, freq, start, dur, amp, kind="sine", a=0.05, r=0.25, detune=0.0):
        s0 = int(start * SR)
        n = int(dur * SR)
        for i in range(n):
            t = i / SR
            e = self.env(t, dur, a, r)
            ph = TAU * freq * t + detune
            if kind == "sine":
                v = math.sin(ph)
            elif kind == "tri":
                v = 2 * abs(2 * ((freq * t) % 1) - 1) - 1
            elif kind == "saw":
                v = 2 * ((freq * t) % 1) - 1
            elif kind == "soft":
                v = math.sin(ph) + 0.45 * math.sin(ph * 2) + 0.18 * math.sin(ph * 3)
            else:
                v = math.sin(ph)
            self.add(s0 + i, v * amp * e)

    def pad(self, freqs, start, dur, amp, a=0.9, r=1.2):
        for k, f in enumerate(freqs):
            self.tone(f, start, dur, amp / (1 + 0.35 * k), "soft", a, r, detune=0.0)
            self.tone(f * 1.005, start, dur, amp * 0.5 / (1 + 0.35 * k), "sine", a, r, detune=0.0)

    def pluck(self, freq, start, amp, dur=1.1):
        s0 = int(start * SR)
        n = int(dur * SR)
        for i in range(n):
            t = i / SR
            e = math.exp(-5.5 * t)
            v = math.sin(TAU * freq * t) + 0.35 * math.sin(TAU * freq * 2 * t)
            self.add(s0 + i, v * amp * e)

    def kick(self, start, amp=0.9, length=0.45):
        s0 = int(start * SR)
        n = int(length * SR)
        for i in range(n):
            t = i / SR
            f = 58 * math.exp(-9 * t) + 34
            e = math.exp(-7.0 * t)
            self.add(s0 + i, math.sin(TAU * f * t) * amp * e)

    def taiko(self, start, amp=0.55, length=0.9):
        rnd = random.Random(int(start * 1000))
        s0 = int(start * SR)
        n = int(length * SR)
        for i in range(n):
            t = i / SR
            e = math.exp(-5.5 * t)
            body = math.sin(TAU * (70 * math.exp(-3 * t) + 46) * t)
            skin = (rnd.random() * 2 - 1) * math.exp(-28 * t) * 0.5
            self.add(s0 + i, (body + skin) * amp * e)

    def hat(self, start, amp=0.18, length=0.09):
        rnd = random.Random(int(start * 9973) + 7)
        s0 = int(start * SR)
        n = int(length * SR)
        for i in range(n):
            t = i / SR
            e = math.exp(-55 * t)
            self.add(s0 + i, (rnd.random() * 2 - 1) * amp * e)

    def swell(self, start, dur, amp=0.3, rising=True):
        rnd = random.Random(int(start * 31) + 3)
        s0 = int(start * SR)
        n = int(dur * SR)
        for i in range(n):
            t = i / SR
            x = t / dur
            e = x if rising else (1 - x)
            e = e * e
            self.add(s0 + i, (rnd.random() * 2 - 1) * amp * e)

    def boom(self, start, amp=0.8):
        self.taiko(start, amp, 1.6)
        self.tone(hz(-24), start, 2.4, amp * 0.6, "sine", 0.01, 2.2)

    def write(self, path):
        peak = max(0.0001, max(abs(v) for v in self.buf))
        scale = 0.92 / peak
        frames = bytearray()
        for v in self.buf:
            x = math.tanh(v * scale * 1.15)
            frames += struct.pack("<h", int(max(-1.0, min(1.0, x)) * 32000))
        with wave.open(path, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(bytes(frames))


def compose(seconds=82.0):
    t = Track(seconds)
    # ---- 1. mystery (0-23) ---------------------------------------------
    t.pad([hz(-31), hz(-24), hz(-19)], 0, 24, 0.20, a=3.0, r=3.0)   # Dm drone
    t.tone(hz(-31), 0, 23, 0.16, "sine", 2.0, 2.0)
    t.pluck(hz(5), 3.2, 0.20)
    t.pluck(hz(8), 6.4, 0.16)
    t.pluck(hz(3), 9.6, 0.18)
    t.pluck(hz(5), 13.0, 0.16)
    t.kick(0.2, 0.55)
    t.taiko(11.5, 0.35)

    # ---- 2. school life (23-41) ---------------------------------------
    t.pad([hz(-24), hz(-19), hz(-12)], 23, 19, 0.16, a=1.6, r=2.0)  # F major
    t.pad([hz(-17), hz(-12), hz(-5)], 33, 10, 0.12, a=1.6, r=2.0)
    for i, s in enumerate([23.5, 25.5, 27.5, 29.5, 31.5, 33.5, 35.5, 37.5, 39.5]):
        t.pluck(hz([-12, -5, 0, 3, 7, 3, 0, -5, -12][i]), s, 0.14, 0.9)
        if i % 2 == 0:
            t.kick(s, 0.30, 0.3)

    # ---- 3. action (41-58) --------------------------------------------
    t.boom(41.0, 0.75)
    for i in range(34):
        s = 41.0 + i * 0.5
        t.kick(s, 0.42, 0.28)
        if i % 2 == 1:
            t.hat(s, 0.10)
        if i % 4 == 0:
            t.taiko(s, 0.30, 0.6)
    for i in range(34):
        s = 41.0 + i * 0.5
        t.tone(hz([-31, -31, -24, -19][i % 4]), s, 0.46, 0.30, "saw", 0.01, 0.35)
        t.tone(hz([-19, -15, -12, -17][i % 4]), s, 0.46, 0.14, "sine", 0.01, 0.35)
    t.swell(41.0, 16.5, 0.18, rising=True)
    t.pad([hz(-24), hz(-17), hz(-12)], 41, 17, 0.10, a=1.2, r=2.0)

    # ---- 4. the villain (58-71) ---------------------------------------
    t.boom(58.0, 0.9)
    t.pad([hz(-31), hz(-25), hz(-22)], 58, 13, 0.22, a=0.8, r=2.4)
    t.tone(hz(-43), 58, 13, 0.20, "sine", 1.0, 2.0)
    for i, s in enumerate([60.5, 63.0, 65.5, 68.0]):
        t.taiko(s, 0.45, 1.4)
        t.tone(hz([-22, -21, -22, -19][i]), s, 2.6, 0.12, "saw", 0.02, 2.2)
    t.swell(58.0, 12.0, 0.20)

    # ---- 5. title (71-82) ---------------------------------------------
    t.boom(71.0, 1.0)
    t.pad([hz(-24), hz(-17), hz(-12), hz(-8), hz(-5)], 71.2, 10.2, 0.26, a=0.5, r=3.0)  # D major
    t.pluck(hz(12), 71.6, 0.18, 1.6)
    t.pluck(hz(16), 72.2, 0.14, 1.6)
    t.pluck(hz(19), 72.8, 0.12, 1.8)
    t.taiko(71.0, 0.6, 2.4)
    t.swell(71.0, 3.0, 0.12, rising=False)
    return t


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else "intro_score.wav"
    secs = float(sys.argv[2]) if len(sys.argv) > 2 else 82.0
    compose(secs).write(out)
    print(f"wrote {out} ({secs:.0f}s)")
