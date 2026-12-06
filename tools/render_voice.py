"""
Tiny Thinkers — renders every narrator phrase with a neural voice (Kokoro, af_heart) and packs the
recordings into one file the app streams once and then plays offline.

Input : tools/phrases.json          (made by `node tools/phrases.js`)
Output: dist/voice/pack.mp3         (MP3 clips, back to back)
        dist/voice/index.json       ({"v": <hash>, "clips": {phrase: [offset, length]}})
Cache : tools/.voice-cache/<sha>.mp3 (re-runs only render new or changed phrases)

Run: python3 tools/render_voice.py --model ~/kokoro/kokoro-v1.0.onnx --voices ~/kokoro/voices-v1.0.bin
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
import tempfile

import numpy as np
import soundfile as sf

import pronounce

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

VOICE = "af_heart"   # Kokoro's warmest, most natural English voice
SPEED = 0.95         # a touch slower than normal: clear for small children, still lively
BITRATE = "32k"      # mono speech at 24 kHz stays clear at 32 kbps and keeps the pack small


def clip_key(phrase: str, phonemes: str = "") -> str:
    """
    Cache key: changes when the text (or, for fixed pronunciations, the phonemes), voice or speed
    changes, so stale clips are never reused.
    """
    spoken = f"ipa:{phonemes}" if phonemes else phrase
    return hashlib.sha1(f"{VOICE}|{SPEED}|{spoken}".encode("utf-8")).hexdigest()


def spoken_form(phrase: str, tokenizer) -> str:
    """Phonemes for phrases the model would misread (letters, letter sounds…), else "" (read the text)."""
    if not pronounce.needs_fix(phrase):
        return ""
    return pronounce.phonemes(phrase, lambda text: tokenizer.phonemize(text, "en-us"))


def tidy(audio: np.ndarray, sr: int) -> np.ndarray:
    """
    Trims leading/trailing silence (keeping 40 ms so words are not clipped) and levels loudness:
    RMS to -20 dBFS with the peak capped at -1.5 dBFS, so every phrase plays at the same volume.
    """
    audio = np.asarray(audio, dtype=np.float32)
    frame = int(0.01 * sr)
    n = len(audio) // frame
    if n == 0:
        return audio
    rms = np.sqrt((audio[: n * frame].reshape(n, frame) ** 2).mean(1))
    loud = np.where(20 * np.log10(rms + 1e-9) > -50)[0]
    if len(loud):
        pad = int(0.04 * sr)
        audio = audio[max(0, loud[0] * frame - pad): min(len(audio), (loud[-1] + 1) * frame + pad)]
    level = np.sqrt((audio ** 2).mean()) + 1e-9
    gain = min(10 ** (-20 / 20) / level, 10 ** (-1.5 / 20) / (np.abs(audio).max() + 1e-9))
    return audio * gain


def encode_mp3(audio: np.ndarray, sr: int, out_path: str) -> None:
    """Writes mono MP3 with short fades so clips never click when they start or stop."""
    with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
        sf.write(tmp.name, audio, sr)
        dur = len(audio) / sr
        fade = f"afade=t=in:d=0.01,afade=t=out:st={max(0.0, dur - 0.03):.3f}:d=0.03"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", tmp.name, "-af", fade, "-ac", "1",
                        "-ar", "24000", "-b:a", BITRATE, out_path], check=True)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--voices", required=True)
    args = ap.parse_args()

    from kokoro_onnx import Kokoro  # imported here so --help works without the runtime
    from kokoro_onnx.tokenizer import Tokenizer

    phrases = json.load(open(os.path.join(HERE, "phrases.json"), encoding="utf-8"))
    cache = os.path.join(HERE, ".voice-cache")
    os.makedirs(cache, exist_ok=True)
    tts, tokenizer = None, Tokenizer()
    keys = {}

    for i, phrase in enumerate(phrases, 1):
        ipa = spoken_form(phrase, tokenizer)
        keys[phrase] = clip_key(phrase, ipa)
        path = os.path.join(cache, keys[phrase] + ".mp3")
        if os.path.exists(path):
            continue
        if tts is None:
            tts = Kokoro(args.model, args.voices)
        if ipa:
            audio, sr = tts.create(ipa, voice=VOICE, speed=SPEED, lang="en-us", is_phonemes=True)
        else:
            audio, sr = tts.create(phrase, voice=VOICE, speed=SPEED, lang="en-us")
        encode_mp3(tidy(audio, sr), sr, path)
        if i % 50 == 0:
            print(f"{i}/{len(phrases)}", flush=True)

    # Pack: clips back to back plus an index of byte ranges.
    out_dir = os.path.join(ROOT, "dist", "voice")
    os.makedirs(out_dir, exist_ok=True)
    clips, blob = {}, bytearray()
    for phrase in phrases:
        data = open(os.path.join(cache, keys[phrase] + ".mp3"), "rb").read()
        clips[phrase] = [len(blob), len(data)]
        blob += data
    version = hashlib.sha1(bytes(blob)).hexdigest()[:12]
    open(os.path.join(out_dir, "pack.mp3"), "wb").write(blob)
    json.dump({"v": version, "voice": VOICE, "clips": clips}, open(os.path.join(out_dir, "index.json"), "w", encoding="utf-8"),
              ensure_ascii=False, separators=(",", ":"))
    print(f"packed {len(clips)} clips, {len(blob) / 1e6:.1f} MB, version {version}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
