"""Render Goal Giant's original Arena Ignition theme to a stereo PCM WAV."""

from argparse import ArgumentParser
from functools import lru_cache
from pathlib import Path
import wave

import numpy as np


RATE = 44_100
BPM = 164
BEAT = 60 / BPM
BARS = 48
TAU = 2 * np.pi


def timeline(seconds):
    return np.arange(round(seconds * RATE), dtype=np.float64) / RATE


def frequency(note):
    return 440 * 2 ** ((note - 69) / 12)


def band(signal, low, high):
    hz = np.fft.rfftfreq(len(signal), 1 / RATE)
    shape = hz**2 / (hz**2 + low**2) / (1 + (hz / high) ** 4)
    return np.fft.irfft(np.fft.rfft(signal) * shape, n=len(signal))


def attack(t, milliseconds):
    return np.minimum(1, t / (milliseconds / 1000))


@lru_cache(maxsize=220)
def guitar(note, voice, take):
    # A picked string through a nonlinear amp, with separate tuning for each take.
    lead = voice == "lead"
    palm = voice == "palm"
    t = timeline(0.24 if palm else 1.3 if lead else 1.0)
    rng = np.random.default_rng(note * 51 + take * 37 + (17 if lead else 0))
    hz = frequency(note + (take - 1.5) * 0.061)
    vibrato = (1 - np.exp(-6 * np.maximum(0, t - 0.17))) * np.sin(TAU * 5.4 * t) * 0.24 if lead else 0
    bend = 0.25 * (1 - np.exp(-34 * t))
    phase = TAU * hz * t + bend + vibrato
    pickup = np.zeros_like(t)
    for harmonic in range(1, 25):
        weight = np.sin(0.71 * harmonic) * np.sin(1.17 * harmonic)
        amount = weight / (harmonic ** (0.78 if lead else 0.9))
        damp = (0.52 + harmonic ** 0.59 * 0.52) * (8 if palm else 1.1)
        pickup += amount * np.sin(harmonic * phase + rng.uniform(-0.22, 0.22)) * np.exp(-damp * t)
    pick = band(rng.normal(size=len(t)), 690, 6200) * np.exp(-260 * t) * 0.09
    amp = np.tanh((pickup + pick) * attack(t, 3) * (5.8 if palm else 5 if lead else 4.6))
    cabinet = band(amp, 300 if lead else 98, 4700 if lead else 3250)
    fade = np.minimum(1, (t[-1] - t) / (0.025 if palm else 0.09))
    return cabinet * np.exp(-t * (10.8 if palm else 2.25 if lead else 2.7)) * fade


@lru_cache(maxsize=96)
def piano(note):
    t = timeline(1.44)
    hz = frequency(note)
    voice = np.zeros_like(t)
    for harmonic, level in enumerate((1, 0.53, 0.36, 0.28, 0.14, 0.095, 0.06, 0.038), 1):
        split = 1 + 0.00068 * harmonic**2
        wave_a = np.sin(TAU * hz * harmonic * split * t)
        wave_b = np.sin(TAU * (hz + 0.71) * harmonic * split * t + 0.11 * harmonic)
        voice += (0.61 * wave_a + 0.39 * wave_b) * level * np.exp(-(1.7 + harmonic * 0.68) * t)
    return band(voice, 125, 6200) * attack(t, 4.2) * np.minimum(1, (t[-1] - t) / 0.08)


@lru_cache(maxsize=36)
def bass(note):
    t = timeline(0.68)
    phase = TAU * frequency(note) * t
    voice = np.sin(phase) + 0.28 * np.sin(phase * 2) + 0.19 * np.sin(phase * 3 + 0.19)
    return band(np.tanh(voice * 1.8), 42, 1200) * attack(t, 7) * np.exp(-4.2 * t)


@lru_cache(maxsize=28)
def drum(kind, take):
    rng = np.random.default_rng(741 + take)
    if kind == "kick":
        t = timeline(0.36)
        phase = TAU * (52 * t + 109 / 35 * (1 - np.exp(-35 * t)))
        click = band(rng.normal(size=len(t)), 920, 7200) * np.exp(-230 * t)
        return np.tanh(1.7 * (np.sin(phase) * np.exp(-11 * t) + 0.21 * click)) * attack(t, 1.2)
    if kind == "snare":
        t = timeline(0.31)
        noise = band(rng.normal(size=len(t)), 740, 11400)
        head = np.sin(TAU * (181 * t + 0.97 * (1 - np.exp(-70 * t)))) * np.exp(-34 * t)
        return (0.63 * noise * np.exp(-15 * t) + 0.48 * head) * attack(t, 1.7)
    if kind == "tom":
        t = timeline(0.41)
        phase = TAU * (83 * t + 2.3 * (1 - np.exp(-25 * t)))
        return (np.sin(phase) + 0.27 * np.sin(phase * 1.57)) * np.exp(-10 * t) * attack(t, 1.5)
    t = timeline(0.13 if kind == "hat" else 1.65)
    metal = sum(np.sin(TAU * partial * t) for partial in (2783, 3871, 4273, 5921, 7213, 8479))
    decay = 53 if kind == "hat" else 3.4
    return band(0.37 * metal + rng.normal(size=len(t)), 3850 if kind == "hat" else 1700, 12500) * np.exp(-t * decay) * attack(t, 2)


def compose():
    stereo = np.zeros((round(RATE * BEAT * 4 * BARS), 2), dtype=np.float64)
    changes = (38, 34, 41, 36)  # D minor, B-flat, F, C
    lead_lines = (
        ((0, 69, .55), (.75, 74, .43), (1.25, 77, .86), (2.25, 76, .39), (2.75, 74, .96)),
        ((0, 77, .56), (.75, 79, .46), (1.25, 77, .42), (1.75, 74, 1.35), (3.25, 70, .53)),
        ((0, 69, .46), (.5, 72, .48), (1, 77, 1.14), (2.25, 79, .5), (2.75, 81, 1.03)),
        ((0, 79, .62), (.75, 76, .42), (1.25, 72, .83), (2.25, 76, .32), (2.75, 74, 1.12)),
    )

    def add(sound, beat, amount, pan=0):
        start = round(beat * BEAT * RATE) % len(stereo)
        balance = np.sqrt(((1 - pan) / 2, (1 + pan) / 2))
        offset = min(len(sound), len(stereo) - start)
        stereo[start:start + offset] += sound[:offset, None] * amount * balance
        if offset < len(sound):
            stereo[:len(sound) - offset] += sound[offset:, None] * amount * balance

    def chord(root, beat, strength, short, accent):
        voice = "palm" if short else "open"
        for side, spread in enumerate((-0.83, 0.83)):
            take = (accent + side * 2) % 4
            for finger, interval in enumerate((0, 7, 12)):
                off = finger * 0.018 + side * 0.021
                loudness = strength * (1 if finger == 0 else 0.78 if finger == 1 else 0.55)
                add(guitar(root + interval, voice, take), beat + off, loudness, spread)

    for bar in range(BARS):
        begin = bar * 4
        root = changes[bar % 4]
        bridge = 24 <= bar < 32
        chorus = 12 <= bar < 20 or 32 <= bar < 44
        rising = 28 <= bar < 32
        fill = bar in (3, 11, 19, 23, 27, 31, 39, 43, 47)

        if not bridge:
            pattern = (0, .75, 1.5, 2, 2.75, 3.5) if chorus else (0, .5, 1, 1.5, 1.75, 2.25, 2.5, 3, 3.5)
            for step, beat in enumerate(pattern):
                accent = beat in (0, 2) or (not chorus and beat == 3 and bar % 2 == 1)
                note = root + (5 if bar % 4 == 3 and beat == 3.5 else 0)
                chord(note, begin + beat, (0.145 if chorus else 0.124) * (1.20 if accent else 0.8),
                      not accent and (not chorus or step % 3 != 1), step + bar)
            for tick, beat in enumerate((0, 0.5, 1, 1.75, 2, 2.5, 3.25, 3.5)):
                interval = 12 if tick == 6 and chorus else 7 if tick == 7 else 0
                add(bass(root - 12 + interval), begin + beat, 0.145 if tick % 4 == 0 else 0.088)
        elif rising:
            for beat in (0, 2, 3.5):
                add(bass(root - 12), begin + beat, 0.084 + (bar - 28) * 0.02)
            if bar >= 30:
                chord(root, begin + 2, 0.125, False, bar)

        if chorus or bar in (2, 3, 22, 23, 44, 45, 46, 47):
            for beat, note, length in lead_lines[bar % 4]:
                sound = guitar(note, "lead", bar % 4)
                sound = sound[:min(len(sound), round((length * BEAT + 0.19) * RATE))]
                fade = np.minimum(1, np.arange(len(sound) - 1, -1, -1) / (0.055 * RATE))
                sound = sound * fade
                add(sound, begin + beat, 0.208 if chorus else 0.144, -0.15)
                add(sound, begin + beat + 0.27, 0.041, 0.45)
                if chorus and bar >= 36 and beat in (0, 1.25, 2.75):
                    add(guitar(note - 5, "lead", 2), begin + beat + 0.018, 0.054, 0.54)

        if bridge:
            triad = (0, 3, 7, 12) if bar % 4 == 0 else (0, 4, 7, 12)
            start_note = root + 24
            subdivisions = 16 if rising else 8
            for step in range(subdivisions):
                octave = 12 * (step // 8) + (12 if bar >= 30 else 0)
                note = start_note + triad[step % 4] + octave
                add(piano(note), begin + step * 4 / subdivisions, 0.098 if step % 4 == 0 else 0.061, (step % 4 - 1.5) * 0.24)
                add(piano(note), begin + step * 4 / subdivisions + 0.73, 0.016, 0.45)
            if bar in (24, 28, 31):
                add(piano(root + 12), begin, 0.19, -0.23)

        kicks = (0, 2) if bridge and not rising else (0, .75, 1.75, 2.5, 3.25) if chorus else (0, .5, 1.75, 2.25, 3.5)
        for tick, beat in enumerate(kicks):
            add(drum("kick", (bar + tick) % 4), begin + beat, (0.20 if bridge and not rising else 0.32) * (1 if tick == 0 else 0.8))
        for beat in ((2,) if bridge and not rising else (1, 3)):
            add(drum("snare", bar % 4), begin + beat + 0.01, 0.16 if bridge else 0.31)
        if not bridge or rising:
            for tick in range(8):
                timing = tick * 0.5 + (0.018 if tick % 2 else 0)
                add(drum("hat", (bar + tick) % 4), begin + timing, 0.092 if tick % 2 == 0 else 0.047, 0.39)
        if bar in (0, 4, 8, 12, 16, 20, 28, 32, 36, 40, 44):
            add(drum("crash", bar % 4), begin, 0.145, -0.38)
        if fill:
            for tick, off in enumerate((3, 3.25, 3.5, 3.75)):
                add(drum("tom" if tick in (1, 2) else "snare", tick), begin + off, 0.125 + 0.025 * tick, (tick - 1.5) * 0.22)
        if rising:
            for tick in range(8 + (bar - 28) * 2):
                add(drum("snare", tick % 4), begin + tick * 0.25, 0.029 + (bar - 28) * 0.019 + tick * 0.004)

    # Leave headroom for the in-game effects. Gentle saturation keeps peaks musical.
    stereo = np.tanh(stereo * 1.25)
    stereo *= 0.91 / np.max(np.abs(stereo))
    return (stereo * 32_767).astype("<i2")


if __name__ == "__main__":
    args = ArgumentParser()
    args.add_argument("output", type=Path, help="destination WAV file")
    output = args.parse_args().output
    with wave.open(str(output), "wb") as file:
        file.setparams((2, 2, RATE, 0, "NONE", "not compressed"))
        file.writeframes(compose().tobytes())
