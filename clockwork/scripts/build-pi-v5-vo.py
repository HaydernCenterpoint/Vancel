"""Synthesize 5-mode dynamic English voiceover and word-aligned timing
ES module for `scenes/pi-v5-en.js`.

Outputs:
  - clockwork/assets/vo/pi-v5-en-vo.wav (48 kHz stereo 16-bit PCM, mastered)
  - clockwork/scenes/pi-v5-en-timing.js (exports TIMING & findWordTime)
"""
import asyncio
import json
import math
import re
import struct
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import edge_tts

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent.parent
VOICE = "en-US-AndrewNeural"
SYNTH_SR = 24000
MASTER_SR = 48000

MODE_PROFILES = {
    "fast":     {"rate": "+12%", "pitch": "+2Hz", "gain_db": 0.5,  "pre": 0.03, "post": 0.08, "taper": False},
    "normal":   {"rate": "+2%",  "pitch": "+0Hz", "gain_db": 0.2,  "pre": 0.03, "post": 0.14, "taper": False},
    "emphasis": {"rate": "-5%",  "pitch": "+2Hz", "gain_db": 1.6,  "pre": 0.18, "post": 0.22, "taper": False},
    "question": {"rate": "+1%",  "pitch": "+3Hz", "gain_db": 0.9,  "pre": 0.06, "post": 0.28, "taper": False},
    "release":  {"rate": "-7%",  "pitch": "-3Hz", "gain_db": -0.2, "pre": 0.15, "post": 0.00, "taper": True},
}

SCRIPT = {
    "title": "Why Pi Hides Everywhere",
    "voice": VOICE,
    "scenes": [
        {
            "id": "s01-hook",
            "title": "Opening",
            "leadIn": 0.90,
            "lines": [
                {
                    "segments": [
                        {"text": "Everyone knows Pi from circles:", "mode": "normal"},
                        {"text": "three point one four, one five nine.", "mode": "emphasis"},
                    ],
                    "pause": 0.65,
                },
                {
                    "segments": [
                        {"text": "Yet Pi keeps ambushing physics and math,", "mode": "normal"},
                        {"text": "where no circle appears at all.", "mode": "release"},
                    ],
                    "pause": 1.05,
                },
            ],
        },
        {
            "id": "s02-chance",
            "title": "Chance & Monte Carlo",
            "leadIn": 1.20,
            "lines": [
                {
                    "segments": [
                        {"text": "Drop random points onto a square holding a circle.", "mode": "normal"},
                    ],
                    "pause": 0.65,
                },
                {
                    "segments": [
                        {"text": "Even pure chance remembers Pi:", "mode": "emphasis"},
                        {"text": "four times the fraction landing inside", "mode": "fast"},
                        {"text": "converges straight to three point one four.", "mode": "release"},
                    ],
                    "pause": 1.05,
                },
            ],
        },
        {
            "id": "s03-archimedes",
            "title": "Archimedes Limit",
            "leadIn": 1.20,
            "lines": [
                {
                    "segments": [
                        {"text": "Archimedes refused to wait for luck.", "mode": "emphasis"},
                    ],
                    "pause": 0.60,
                },
                {
                    "segments": [
                        {"text": "By trapping the curve between six, twelve, twenty-four, forty-eight,", "mode": "fast"},
                        {"text": "and ninety-six sides,", "mode": "emphasis"},
                        {"text": "he locked Pi between three point one four zero eight and three point one four two nine.", "mode": "release"},
                    ],
                    "pause": 1.05,
                },
            ],
        },
        {
            "id": "s04-oscillation",
            "title": "Springs, Waves & Rotation",
            "leadIn": 1.20,
            "lines": [
                {
                    "segments": [
                        {"text": "So why does Pi govern springs, sound waves,", "mode": "question"},
                        {"text": "and Euler's famous identity?", "mode": "question"},
                    ],
                    "pause": 0.85,
                },
                {
                    "segments": [
                        {"text": "Because Pi is not really about circles.", "mode": "emphasis"},
                        {"text": "It is the natural half-turn of every oscillation and rotation in nature.", "mode": "release"},
                    ],
                    "pause": 1.05,
                },
            ],
        },
        {
            "id": "s05-finale",
            "title": "Symmetry & Waiting Pi",
            "leadIn": 1.00,
            "lines": [
                {
                    "segments": [
                        {"text": "Randomness, limits, springs, and waves.", "mode": "fast"},
                    ],
                    "pause": 0.65,
                },
                {
                    "segments": [
                        {"text": "Wherever symmetry turns back on itself,", "mode": "normal"},
                        {"text": "Pi is already waiting.", "mode": "release"},
                    ],
                    "pause": 2.00,
                },
            ],
        },
    ],
}


def norm_alnum(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


async def synth_clause_neural(text: str, voice: str, rate: str, pitch: str, sr: int = SYNTH_SR) -> tuple[bytes, list[tuple[str, float, float]]]:
    mp3_buf = bytearray()
    wb: list[tuple[str, float, float]] = []
    for attempt in range(5):
        try:
            mp3_buf.clear()
            wb.clear()
            comm = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, boundary="WordBoundary")
            async with asyncio.timeout(25):
                async for ev in comm.stream():
                    if ev["type"] == "audio":
                        mp3_buf.extend(ev["data"])
                    elif ev["type"] == "WordBoundary":
                        ws = ev["offset"] * 1e-7
                        wd = max(0.04, ev["duration"] * 1e-7)
                        wb.append((ev["text"], ws, ws + wd))
            if mp3_buf:
                break
        except Exception as exc:
            print(f"  [retry {attempt+1}/5] '{text[:28]}...': {exc}", flush=True)
            await asyncio.sleep(1.2)
    if not mp3_buf:
        raise RuntimeError(f"Failed to synthesize clause after 5 attempts: {text}")

    proc = subprocess.run(
        ["ffmpeg", "-hide_banner", "-v", "error", "-i", "pipe:0", "-ac", "1", "-ar", str(sr), "-f", "s16le", "pipe:1"],
        input=bytes(mp3_buf),
        capture_output=True,
        check=True,
    )
    return proc.stdout, wb


def trim_clause_pcm(
    pcm: bytes,
    wb: list[tuple[str, float, float]],
    sr: int,
    gain_db: float = 0.0,
    taper: bool = False,
) -> tuple[bytes, float, list[tuple[str, float, float]]]:
    n = len(pcm) // 2
    if n < 400:
        return pcm, n / sr, wb

    samples = list(struct.unpack(f"<{n}h", pcm))
    hop = int(0.010 * sr)
    n_frames = max(1, n // hop)
    env = [
        math.sqrt(sum(x * x for x in samples[i * hop : (i + 1) * hop]) / max(1, hop))
        for i in range(n_frames)
    ]
    peak = max(env) if env else 1.0
    thr = max(85.0, peak * 0.05)
    voiced = [i for i, v in enumerate(env) if v >= thr]
    if voiced:
        f_first = max(0, voiced[0] - 3)
        f_last = min(n_frames, voiced[-1] + 7)
    else:
        f_first, f_last = 0, n_frames

    trim_start_s = f_first * 0.010
    s0 = f_first * hop
    s1 = min(n, f_last * hop)
    trimmed = samples[s0:s1]
    m = len(trimmed)

    lin_gain = 10.0 ** (gain_db / 20.0)
    taper_start = int(m * 0.55) if taper else m
    taper_span = max(1, m - taper_start)

    for i in range(m):
        g = lin_gain
        if taper and i >= taper_start:
            u = (i - taper_start) / taper_span
            g *= 1.0 - 0.16 * (0.5 * (1.0 - math.cos(math.pi * u)))
        fade_n = min(int(0.012 * sr), m // 4)
        if i < fade_n:
            g *= 0.5 * (1.0 - math.cos(math.pi * i / max(1, fade_n)))
        elif i >= m - fade_n:
            g *= 0.5 * (1.0 - math.cos(math.pi * (m - 1 - i) / max(1, fade_n)))
        trimmed[i] = max(-32767, min(32767, int(trimmed[i] * g)))

    dur = m / sr
    shifted_wb = []
    for w_txt, ws, we in wb:
        n_ws = max(0.0, ws - trim_start_s)
        n_we = min(dur, max(n_ws + 0.04, we - trim_start_s))
        shifted_wb.append((w_txt, round(n_ws, 4), round(n_we, 4)))

    return struct.pack(f"<{m}h", *trimmed), dur, shifted_wb


def align_display_words(text: str, shifted_wb: list[tuple[str, float, float]], c_dur: float, seg_start: float, mode: str) -> list[dict]:
    display_tokens = [tok for tok in text.strip().split() if tok]
    if not display_tokens:
        return []

    def interp_fallback():
        total_chars = sum(len(tok) + 1 for tok in display_tokens) or 1
        cur = 0.0
        out = []
        for tok in display_tokens:
            span = c_dur * ((len(tok) + 1) / total_chars)
            out.append({
                "word": tok,
                "start": round(seg_start + cur, 4),
                "end": round(seg_start + min(c_dur, cur + span), 4),
                "mode": mode,
            })
            cur += span
        return out

    wb_clean = [(w_txt, ws, we, norm_alnum(w_txt)) for w_txt, ws, we in shifted_wb if norm_alnum(w_txt)]
    if not wb_clean:
        return interp_fallback()

    aligned: list[dict] = []
    wb_idx = 0
    for tok in display_tokens:
        parts = [norm_alnum(p) for p in re.split(r"[-']", tok) if norm_alnum(p)]
        if not parts:
            parts = [norm_alnum(tok)]
        full_norm = norm_alnum(tok)

        if wb_idx >= len(wb_clean):
            return interp_fallback()

        start_s = wb_clean[wb_idx][1]
        end_s = wb_clean[wb_idx][2]
        matched = False

        if wb_clean[wb_idx][3] == full_norm or full_norm.startswith(wb_clean[wb_idx][3]):
            acc = wb_clean[wb_idx][3]
            j = wb_idx + 1
            while len(acc) < len(full_norm) and j < len(wb_clean):
                acc += wb_clean[j][3]
                end_s = wb_clean[j][2]
                j += 1
            if acc == full_norm:
                wb_idx = j
                matched = True

        if not matched and len(parts) > 1 and wb_idx + len(parts) <= len(wb_clean):
            ok = all(wb_clean[wb_idx + k][3] == parts[k] for k in range(len(parts)))
            if ok:
                start_s = wb_clean[wb_idx][1]
                end_s = wb_clean[wb_idx + len(parts) - 1][2]
                wb_idx += len(parts)
                matched = True

        if not matched:
            if len(display_tokens) - len(aligned) == len(wb_clean) - wb_idx:
                start_s = wb_clean[wb_idx][1]
                end_s = wb_clean[wb_idx][2]
                wb_idx += 1
                matched = True
            else:
                return interp_fallback()

        aligned.append({
            "word": tok,
            "start": round(seg_start + start_s, 4),
            "end": round(seg_start + end_s, 4),
            "mode": mode,
        })

    if wb_idx != len(wb_clean):
        return interp_fallback()

    return aligned


def build_subtitle_chunks(lines_meta: list[dict], max_words: int = 10) -> list[dict]:
    chunks: list[dict] = []

    for ln in lines_meta:
        words = ln["words"]
        if not words:
            continue

        seg_ends = set()
        cursor_idx = 0
        for sg in ln["segments"]:
            cnt = len(sg["words"])
            cursor_idx += cnt
            if 0 < cursor_idx < len(words):
                seg_ends.add(cursor_idx - 1)

        def is_break_after(idx: int) -> int:
            w = words[idx]["word"]
            if idx in seg_ends:
                return 2
            if re.search(r"[,:;—.?!]$", w):
                return 1
            return 0

        start_i = 0
        while start_i < len(words):
            rem = len(words) - start_i
            if rem <= max_words:
                sub = words[start_i:]
                start_i = len(words)
            else:
                ideal_hi = min(max_words, rem - 3 if rem <= max_words + 3 else max_words)
                ideal_lo = max(3, min(ideal_hi, (rem + 1) // 2 if rem <= 2 * max_words else 5))
                best_end = start_i + ideal_hi - 1
                best_score = -1
                for cand in range(start_i + ideal_lo - 1, start_i + ideal_hi):
                    sc = is_break_after(cand) * 10 - abs((cand - start_i + 1) - 7)
                    if sc > best_score:
                        best_score = sc
                        best_end = cand
                sub = words[start_i : best_end + 1]
                start_i = best_end + 1

            raw_start = round(max(0.0, sub[0]["start"] - 0.04), 4)
            raw_end = round(sub[-1]["end"] + 0.16, 4)

            smooth_words = []
            for k, item in enumerate(sub):
                w_start = item["start"]
                w_end = item["end"]
                if k + 1 < len(sub):
                    gap = sub[k + 1]["start"] - w_end
                    if 0 <= gap < 0.25:
                        w_end = sub[k + 1]["start"]
                smooth_words.append({
                    "word": item["word"],
                    "start": round(w_start, 4),
                    "end": round(max(w_start + 0.03, w_end), 4),
                })

            chunks.append({
                "start": raw_start,
                "end": raw_end,
                "text": " ".join(item["word"] for item in smooth_words),
                "words": smooth_words,
            })

    for i in range(len(chunks) - 1):
        if chunks[i]["end"] > chunks[i + 1]["start"] - 0.01:
            mid = round(min(chunks[i + 1]["start"] - 0.01, max(chunks[i]["words"][-1]["end"] + 0.02, (chunks[i]["end"] + chunks[i + 1]["start"]) * 0.5)), 4)
            chunks[i]["end"] = mid
            chunks[i]["words"][-1]["end"] = min(chunks[i]["words"][-1]["end"], chunks[i]["end"])
            if chunks[i + 1]["start"] < chunks[i]["end"] + 0.01:
                chunks[i + 1]["start"] = round(chunks[i]["end"] + 0.01, 4)

    return chunks


async def synth_all():
    scenes_out = {}
    all_pcm_parts: list[bytes] = []
    global_cursor = 0.0
    all_lines_global: list[dict] = []

    for sc in SCRIPT["scenes"]:
        sid = sc["id"]
        lead_in = float(sc.get("leadIn", 1.0))
        sc_start = round(global_cursor, 4)
        sc_cursor = lead_in
        scene_pcm = [b"\x00\x00" * int(round(lead_in * SYNTH_SR))]
        lines_meta = []

        for l_idx, line in enumerate(sc["lines"]):
            l_on_local = sc_cursor
            seg_spans = []
            line_words_local = []

            for c_idx, seg_def in enumerate(line["segments"]):
                mode = seg_def.get("mode", "normal")
                prof = MODE_PROFILES[mode].copy()
                if c_idx == len(line["segments"]) - 1:
                    prof["post"] = 0.0

                if prof["pre"] > 0 and c_idx > 0:
                    scene_pcm.append(b"\x00\x00" * int(round(prof["pre"] * SYNTH_SR)))
                    sc_cursor += prof["pre"]

                seg_on_local = sc_cursor
                c_pcm, c_wb = await synth_clause_neural(seg_def["text"], VOICE, prof["rate"], prof["pitch"], sr=SYNTH_SR)
                trimmed_pcm, c_dur, shifted_wb = trim_clause_pcm(
                    c_pcm, c_wb, sr=SYNTH_SR, gain_db=prof["gain_db"], taper=prof["taper"]
                )
                aligned = align_display_words(seg_def["text"], shifted_wb, c_dur, seg_on_local, mode)

                scene_pcm.append(trimmed_pcm)
                sc_cursor += c_dur
                seg_off_local = sc_cursor

                seg_spans.append({
                    "text": seg_def["text"],
                    "mode": mode,
                    "on": round(sc_start + seg_on_local, 4),
                    "off": round(sc_start + seg_off_local, 4),
                    "words": [
                        {
                            "word": w["word"],
                            "start": round(sc_start + w["start"], 4),
                            "end": round(sc_start + w["end"], 4),
                            "mode": w["mode"],
                        }
                        for w in aligned
                    ],
                })
                line_words_local.extend(seg_spans[-1]["words"])

                if prof["post"] > 0:
                    scene_pcm.append(b"\x00\x00" * int(round(prof["post"] * SYNTH_SR)))
                    sc_cursor += prof["post"]

            l_off_local = sc_cursor
            pause_s = float(line.get("pause", 0.7))
            line_entry = {
                "index": l_idx,
                "text": " ".join(s["text"] for s in seg_spans),
                "on": round(sc_start + l_on_local, 4),
                "off": round(sc_start + l_off_local, 4),
                "pause": pause_s,
                "segments": seg_spans,
                "words": line_words_local,
            }
            lines_meta.append(line_entry)
            all_lines_global.append(line_entry)

            scene_pcm.append(b"\x00\x00" * int(round(pause_s * SYNTH_SR)))
            sc_cursor += pause_s

        scene_bytes = b"".join(scene_pcm)
        exact_dur = (len(scene_bytes) // 2) / SYNTH_SR
        sc_end = round(sc_start + exact_dur, 4)

        scenes_out[sid] = {
            "id": sid,
            "title": sc.get("title", ""),
            "leadIn": lead_in,
            "start": sc_start,
            "end": sc_end,
            "duration": round(exact_dur, 4),
            "lines": lines_meta,
        }
        all_pcm_parts.append(scene_bytes)
        global_cursor = sc_end
        print(f"Synthesized {sid}: {sc_start:.2f}s .. {sc_end:.2f}s (dur={exact_dur:.2f}s, {len(lines_meta)} lines)", flush=True)

    all_pcm_parts.append(b"\x00\x00" * int(round(0.6 * SYNTH_SR)))
    raw_all = b"".join(all_pcm_parts)
    total_dur = round((len(raw_all) // 2) / SYNTH_SR, 4)

    vo_out = ROOT / "assets" / "vo" / "pi-v5-en-vo.wav"
    vo_out.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        raw_path = Path(tf.name)

    try:
        with wave.open(str(raw_path), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SYNTH_SR)
            wf.writeframes(raw_all)

        af_chain = (
            "highpass=f=75,"
            "equalizer=f=125:t=q:w=1.1:g=2.0,"
            "equalizer=f=270:t=q:w=1.5:g=-1.2,"
            "equalizer=f=3600:t=q:w=1.4:g=1.4,"
            "acompressor=threshold=-22dB:ratio=1.5:attack=25:release=260:makeup=1.5dB,"
            "loudnorm=I=-14.5:TP=-1.8:LRA=6.5"
        )
        subprocess.run(
            [
                "ffmpeg", "-hide_banner", "-v", "error", "-y",
                "-i", str(raw_path),
                "-af", af_chain,
                "-ar", str(MASTER_SR), "-ac", "2", "-c:a", "pcm_s16le",
                str(vo_out),
            ],
            check=True,
        )
    finally:
        raw_path.unlink(missing_ok=True)

    subtitles = build_subtitle_chunks(all_lines_global, max_words=10)
    max_chunk_words = max((len(c["words"]) for c in subtitles), default=0)
    has_overlap = any(subtitles[i]["end"] > subtitles[i + 1]["start"] for i in range(len(subtitles) - 1))

    timing_payload = {
        "title": SCRIPT["title"],
        "voice": VOICE,
        "duration": total_dur,
        "fps": 60,
        "scenes": scenes_out,
        "subtitles": subtitles,
    }

    timing_js_path = ROOT / "scenes" / "pi-v5-en-timing.js"
    js_content = (
        "// Auto-generated by scripts/build-pi-v5-vo.py — DO NOT HAND-EDIT TIMESTAMPS.\n"
        f"export const TIMING = {json.dumps(timing_payload, ensure_ascii=False, indent=2)};\n\n"
        "export function findWordTime(sceneId, keyword, occ = 0, fallbackOffset = 0) {\n"
        "  const sc = TIMING.scenes?.[sceneId];\n"
        "  if (!sc) return fallbackOffset;\n"
        "  const needle = String(keyword || '').toLowerCase().replace(/[^a-z0-9]/g, '');\n"
        "  let seen = 0;\n"
        "  for (const ln of sc.lines || []) {\n"
        "    for (const w of ln.words || []) {\n"
        "      const hay = String(w.word || '').toLowerCase().replace(/[^a-z0-9]/g, '');\n"
        "      if (hay === needle || hay.includes(needle)) {\n"
        "        if (seen === occ) return w.start;\n"
        "        seen++;\n"
        "      }\n"
        "    }\n"
        "  }\n"
        "  return sc.start + sc.leadIn + fallbackOffset;\n"
        "}\n"
    )
    timing_js_path.write_text(js_content, encoding="utf8")

    total_words = sum(len(ln["words"]) for ln in all_lines_global)
    print("\n=== VOICEOVER SUMMARY ===")
    print(f"VO WAV:           {vo_out}")
    print(f"Timing Module:    {timing_js_path}")
    print(f"Total Duration:   {total_dur:.2f}s ({total_words} spoken words)")
    print(f"Subtitle Chunks:  {len(subtitles)} (maxWords={max_chunk_words}, overlap={has_overlap})")
    for sid, sdata in scenes_out.items():
        print(f"  {sid:14s}: {sdata['start']:6.2f}s -> {sdata['end']:6.2f}s (leadIn={sdata['leadIn']:.2f}s)")


if __name__ == "__main__":
    asyncio.run(synth_all())
