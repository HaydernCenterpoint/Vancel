#!/usr/bin/env python3
"""Import selected earshot.forge.bank presets into clockwork/assets/sfx/earshot/."""

import argparse
import json
import os
import sys
import wave
import numpy as np

EARSHOT_REPO = r"C:\Users\datmk\OneDrive\Desktop\Video  Builder\external_repos\earshot\repo"
if EARSHOT_REPO not in sys.path:
    sys.path.insert(0, EARSHOT_REPO)

from earshot.forge import bank  # noqa: E402

SFX_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "assets", "sfx"))
EARSHOT_DIR = os.path.join(SFX_DIR, "earshot")
MANIFEST_PATH = os.path.join(SFX_DIR, "manifest.json")


def write_wav_int16(path, y, sr):
    arr = np.asarray(y, dtype=np.float32)
    if arr.ndim == 1:
        arr = np.column_stack([arr, arr])
    pcm = np.clip(arr, -1.0, 1.0)
    pcm_i16 = np.round(pcm * 32767.0).astype("<i2")
    pcm_i16[0, :] = 0
    pcm_i16[-1, :] = 0
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(pcm_i16.shape[1])
        wf.setsampwidth(2)
        wf.setframerate(int(sr))
        wf.writeframes(pcm_i16.tobytes())


def main():
    ap = argparse.ArgumentParser(description="Import earshot bank SFX into Clockwork.")
    ap.add_argument("--ids", nargs="+", required=True, help="Earshot bank IDs, e.g. typing_key/crisp whoosh_fast/crisp")
    ap.add_argument("--dry-run", action="store_true", help="Inspect entries without writing WAVs or manifest")
    ap.add_argument("--seed", type=int, default=None, help="Optional override seed")
    args = ap.parse_args()

    imported = {}
    for sid in args.ids:
        entry = bank.get(sid)
        slug = sid.replace("/", "__")
        rel = f"earshot/{slug}.wav"
        if args.dry_run:
            print(f"[dry-run] {sid} -> {rel} (category={entry.get('category')}, seed={args.seed or entry.get('seed')})")
            continue
        y, meta = bank.render(sid, seed=args.seed)
        write_wav_int16(os.path.join(SFX_DIR, rel), y, meta["sr"])
        imported[sid] = {"file": rel, **meta}
        print(f"IMPORTED {sid} -> {rel} (dur={meta['dur_s']}s, apex={meta['peak_s']}s, peak={meta['peak_db']}dB)")

    if args.dry_run:
        return

    manifest = {}
    if os.path.exists(MANIFEST_PATH):
        with open(MANIFEST_PATH, encoding="utf-8") as fh:
            manifest = json.load(fh)
    manifest.setdefault("earshot", {}).update(imported)
    os.makedirs(SFX_DIR, exist_ok=True)
    with open(MANIFEST_PATH, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2)
        fh.write("\n")
    print(f"Updated {MANIFEST_PATH} (+{len(imported)} earshot entries)")


if __name__ == "__main__":
    main()
