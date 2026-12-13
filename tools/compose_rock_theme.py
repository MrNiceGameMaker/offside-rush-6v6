"""Render Arena Ignition. Use --fetch once to populate the local VSCO sample folder."""

from argparse import ArgumentParser
from functools import lru_cache
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen
import wave

import numpy as np


RATE = 44_100
BPM = 164
BEAT = 60 / BPM
BARS = 48
TAU = 2 * np.pi

# Individual CC0 notes from Versilian Studios Chamber Orchestra Community Edition.
# Only the finished stereo recording ships with the game. No runtime downloads.
SOURCE = "https://raw.githubusercontent.com/sgossner/VSCO-2-CE/440300901dfe9275fd84e0b7763af1f8443ae62e/"
SAMPLES = {
    "piano": ("Keys/Upright Piano/Player_dyn2_rr1_{}.wav",
              {21 + i * 2: f"{i:03d}" for i in range(10, 31, 2)}),
    "horn": ("Brass/F Horn/sus/MOHorn_sus_{}_v3_1.wav",
             {46: "A#1", 50: "D2", 53: "F2", 57: "A2", 60: "C3"}),
    "trumpet": ("Brass/Trumpet/sus/Sum_SHTrumpet_sus_{}_v3_rr1.wav",
                {57: "A2", 60: "C3", 63: "D#3", 67: "G3", 70: "A#3", 74: "D4", 77: "F4"}),
    "strings": ("Strings/Violin Section/susVib/VlnEns_susVib_{}_v2.wav",
                {55: "G2", 57: "A2", 59: "B2", 62: "D3", 66: "F#3", 69: "A3", 72: "C4", 76: "E4"}),
}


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
    palm = voice == "palm"
    t = timeline(0.24 if palm else 1.0)
    rng = np.random.default_rng(note * 51 + take * 37)
    hz = frequency(note + (take - 1.5) * 0.061)
    bend = 0.25 * (1 - np.exp(-34 * t))
    phase = TAU * hz * t + bend
    pickup = np.zeros_like(t)
    for harmonic in range(1, 25):
        weight = np.sin(0.71 * harmonic) * np.sin(1.17 * harmonic)
        amount = weight / harmonic ** 0.9
        damp = (0.52 + harmonic ** 0.59 * 0.52) * (8 if palm else 1.1)
        pickup += amount * np.sin(harmonic * phase + rng.uniform(-0.22, 0.22)) * np.exp(-damp * t)
    pick = band(rng.normal(size=len(t)), 690, 6200) * np.exp(-260 * t) * 0.09
    amp = np.tanh((pickup + pick) * attack(t, 3) * (5.8 if palm else 4.6))
    cabinet = band(amp, 98, 3250)
    fade = np.minimum(1, (t[-1] - t) / (0.025 if palm else 0.09))
    return cabinet * np.exp(-t * (10.8 if palm else 2.7)) * fade


def orchestra(folder, fetch):
    @lru_cache(maxsize=32)
    def load_sample(path):
        file = folder / Path(path).name
        if fetch and not file.is_file():
            folder.mkdir(parents=True, exist_ok=True)
            with urlopen(SOURCE + quote(path), timeout=45) as response:
                file.write_bytes(response.read())
        with wave.open(str(file)) as src:
            if src.getframerate() != RATE or src.getsampwidth() not in (2, 3):
                raise ValueError(f"Unexpected sample format in {file}")
            frames = src.readframes(3 * RATE)
            if src.getsampwidth() == 3:
                # Sign-extend little-endian 24-bit piano recordings.
                b = np.frombuffer(frames, dtype=np.uint8).reshape(-1, 3).astype(np.int32)
                data = (b[:, 0] << 8) | (b[:, 1] << 16) | (b[:, 2] << 24)
            else:
                data = np.frombuffer(frames, dtype="<i2")
            return data.reshape(-1, src.getnchannels()).mean(axis=1)

    @lru_cache(maxsize=80)
    def pitched(voice, note):
        template, keys = SAMPLES[voice]
        base = min(keys, key=lambda key: abs(key - note))
        raw = load_sample(template.format(keys[base]))
        signal = np.interp(np.arange(2 * RATE) * 2 ** ((note - base) / 12), np.arange(len(raw)), raw)
        high = {"horn": 2800, "trumpet": 2450, "strings": 4600, "piano": 6800}[voice]
        signal = band(signal, 80, high)
        level = np.sqrt(np.mean(signal[:RATE // 2] ** 2))
        return np.tanh(signal / (level * 3.2)) * 3.2

    def play(voice, note, beats):
        tail = .26 if voice == "piano" else .12
        t = timeline(beats * BEAT + tail)
        envelope = attack(t, 2 if voice == "piano" else 12) * np.minimum(1, (t[-1] - t) / tail)
        return pitched(voice, note)[:len(t)] * envelope

    return play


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


def compose(play):
    stereo = np.zeros((round(RATE * BEAT * 4 * BARS), 2), dtype=np.float64)
    changes = (38, 34, 41, 36)  # D minor, B-flat, F, C
    # Three rising notes for the crowd to sing, then a different answer each time.
    # Each event gives the beat, MIDI pitch and duration in beats.
    anthem = (
        ((0, 62, .82), (1, 65, .42), (1.5, 69, 2.17)),
        ((0, 70, 1.36), (1.5, 69, .40), (2, 65, 1.43)),
        ((0, 65, .79), (1, 69, .44), (1.5, 72, 1.37), (3, 69, .81)),
        ((0, 67, 2.46), (3, 64, .43), (3.5, 60, .39)),
        ((0, 62, .82), (1, 65, .42), (1.5, 69, 2.17)),
        ((0, 70, 1.36), (1.5, 72, .42), (2, 74, 1.65)),
        ((0, 72, 1.86), (2, 69, .81), (3, 65, .89)),
        ((0, 67, 1.43), (1.5, 65, .4), (2, 64, 1.44)),
    )
    answer = (
        ((0, 62, 2.62), (3, 60, .78)),
        ((0, 58, 1.31), (1.5, 60, .4), (2, 62, 1.53)),
        ((0, 60, 1.39), (1.5, 65, 2.18)),
        ((0, 64, 1.83), (2, 67, .86), (3, 64, .74)),
    )
    piano_chords = (
        (50, 57, 62, 65, 69, 74, 77, 81),
        (46, 53, 58, 62, 65, 70, 74, 77),
        (41, 48, 57, 60, 65, 69, 72, 77),
        (48, 55, 60, 64, 67, 72, 76, 79),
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

    def line(voice, events, level, pan, transpose=0):
        for beat, note, length in events:
            sound = play(voice, note + transpose, length)
            # Let the bow and breath arrive on the beat without clipping their attacks.
            onset = begin + beat - {"strings": .19, "horn": .085, "trumpet": .02, "piano": 0}[voice]
            gain = level * (1 if length >= 1 else .88)
            add(sound, onset, gain, pan)
            add(sound, onset + .22, gain * .16, -.72)
            add(sound, onset + .47, gain * .105, .8)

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

        if bar < 4 or 12 <= bar < 20 or 32 <= bar < 40:
            phrase = anthem[bar - 12 if 12 <= bar < 20 else bar % 8]
            line("horn", phrase, .061, -.24, -12)
            line("strings", phrase, .065 if chorus else .051, .33)
            line("trumpet", phrase, .062 if chorus else .048, -.05)
            if bar >= 32:
                line("piano", phrase, .042, .08)
                line("strings", ((0, (69, 65, 69, 67)[bar % 4], 3.56),), .032, -.66)
        elif bridge:
            # Right hand reprises the tune while the left hand accelerates from
            # eighths through triplets to sixteenths, climbing into the last chorus.
            keys = piano_chords[bar % 4]
            if not rising:
                line("piano", anthem[bar % 4], .088, .17)
                pattern = (0, 1, 2, 1, 3, 2, 1, 2)
            elif bar < 30:
                pattern = (0, 1, 2, 3, 4, 3, 2, 3, 4, 5, 4, 3)
            else:
                pattern = (0, 1, 2, 3, 4, 3, 2, 3, 4, 5, 4, 3, 4, 5, 6, 7)
            for step, index in enumerate(pattern):
                onset = begin + step * 4 / len(pattern)
                level = (.067 if step == 0 else .043) * (1 + .5 * step / len(pattern))
                add(play("piano", keys[index], 1.15 if step == 0 else .59), onset, level, index * .1 - .4)
            if rising:
                line("strings", ((0, keys[4], 3.7),), .024 + (bar - 28) * .012, .26)
        else:
            phrase = answer[bar % 4]
            if bar < 8 or 20 <= bar < 24 or bar >= 44:
                line("piano", phrase, .062, .18)
                line("strings", phrase, .041, -.34)
            else:
                line("horn", phrase, .062, -.23, -12)
                line("strings", phrase, .059, .25, 12)
                if bar >= 40:
                    line("trumpet", phrase, .055, -.08)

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
    # Meet at zero even if the encoder pads the loop by a few samples.
    edge = np.linspace(0, 1, round(RATE * .002))[:, None]
    stereo[:len(edge)] *= edge
    stereo[-len(edge):] *= edge[::-1]
    return (stereo * 32_767).astype("<i2")


if __name__ == "__main__":
    args = ArgumentParser()
    args.add_argument("output", type=Path, help="destination WAV file")
    args.add_argument("--samples", required=True, type=Path, help="local folder of VSCO-2-CE WAVs")
    args.add_argument("--fetch", action="store_true", help="download any missing CC0 notes")
    options = args.parse_args()
    with wave.open(str(options.output), "wb") as file:
        file.setparams((2, 2, RATE, 0, "NONE", "not compressed"))
        file.writeframes(compose(orchestra(options.samples, options.fetch)).tobytes())
