"""Synthesize @median-lab style 5-minute English voiceover and word-aligned
timing ES module for `scenes/pi-5min-en.js` (zero stickman, pure math visuals).

Outputs:
  - clockwork/assets/vo/pi-5min-en-vo.wav (48 kHz stereo 16-bit PCM, mastered)
  - clockwork/scenes/pi-5min-en-timing.js (exports TIMING & findWordTime)
"""
import asyncio
import importlib.util
import json
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import edge_tts

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent.parent

# Reuse proven neural synthesis & word-alignment helpers from build-pi-median-vo.py
_spec = importlib.util.spec_from_file_location(
    "build_pi_median_vo", Path(__file__).resolve().parent / "build-pi-median-vo.py"
)
_base = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_base)

VOICE = _base.VOICE
SYNTH_SR = _base.SYNTH_SR
MASTER_SR = _base.MASTER_SR
MODE_PROFILES = _base.MODE_PROFILES

SCRIPT = {
    "title": "The Hidden Architecture of Pi (5-Minute Edition)",
    "voice": VOICE,
    "scenes": [
        {
            "id": "s01-hook",
            "title": "Opening",
            "coldOpen": True,
            "leadIn": 1.2,
            "lines": [
                {
                    "segments": [
                        {"text": "You met Pi in grade school.", "mode": "normal"},
                        {"text": "Three point one four, one five nine.", "mode": "emphasis"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Roll a circle of diameter one along a straight line,", "mode": "normal"},
                        {"text": "and it traces out Pi.", "mode": "release"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Simple enough.", "mode": "fast"},
                        {"text": "A constant belonging strictly to circles.", "mode": "normal"},
                    ],
                    "pause": 0.70,
                },
                {
                    "segments": [
                        {"text": "Except it does not stay inside circles.", "mode": "emphasis"},
                    ],
                    "pause": 0.80,
                },
                {
                    "segments": [
                        {"text": "Pi shows up in bell curves of random noise,", "mode": "normal"},
                        {"text": "in swinging pendulums, in alternating fractions,", "mode": "fast"},
                        {"text": "and in the spacing of prime numbers.", "mode": "emphasis"},
                    ],
                    "pause": 0.85,
                },
                {
                    "segments": [
                        {"text": "Why does a circle's ratio keep appearing where no circle was ever drawn?", "mode": "question"},
                    ],
                    "pause": 1.0,
                },
            ],
        },
        {
            "id": "s02-archimedes",
            "kicker": "ACT I",
            "title": "The Polygon Squeeze",
            "watermark": "I",
            "leadIn": 2.4,
            "lines": [
                {
                    "segments": [
                        {"text": "Two thousand years ago, Archimedes had no calculators", "mode": "normal"},
                        {"text": "and no decimals.", "mode": "release"},
                    ],
                    "pause": 0.70,
                },
                {
                    "segments": [
                        {"text": "To pin down Pi, he built a geometric trap.", "mode": "emphasis"},
                    ],
                    "pause": 0.70,
                },
                {
                    "segments": [
                        {"text": "Start with a regular polygon tucked inside the circle,", "mode": "normal"},
                        {"text": "and a matching polygon wrapped tightly around the outside.", "mode": "normal"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "The circle's true perimeter must sit strictly between the two.", "mode": "emphasis"},
                    ],
                    "pause": 0.70,
                },
                {
                    "segments": [
                        {"text": "With a hexagon, the gap is wide.", "mode": "normal"},
                        {"text": "Pi is caught between three and three point four six.", "mode": "fast"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Now double the sides.", "mode": "fast"},
                        {"text": "Twelve sides. Twenty-four. Forty-eight.", "mode": "emphasis"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Every time the vertices double, the flat edges melt closer to a true curve.", "mode": "normal"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "At ninety-six sides, Archimedes squeezed Pi into a sliver:", "mode": "normal"},
                        {"text": "between three point one four zero eight and three point one four two nine.", "mode": "release"},
                    ],
                    "pause": 0.90,
                },
                {
                    "segments": [
                        {"text": "Straight lines, pushed to infinity, become curvature.", "mode": "emphasis"},
                    ],
                    "pause": 0.95,
                },
            ],
        },
        {
            "id": "s03-montecarlo",
            "kicker": "ACT II",
            "title": "Pi From Pure Randomness",
            "watermark": "II",
            "leadIn": 2.4,
            "lines": [
                {
                    "segments": [
                        {"text": "What if we throw away geometry altogether", "mode": "normal"},
                        {"text": "and use nothing but chance?", "mode": "question"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Draw a unit square, and tuck a quarter circle inside one corner.", "mode": "normal"},
                    ],
                    "pause": 0.70,
                },
                {
                    "segments": [
                        {"text": "The square has area one.", "mode": "fast"},
                        {"text": "The quarter circle has area Pi over four.", "mode": "emphasis"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Now rain completely random darts across the board.", "mode": "normal"},
                    ],
                    "pause": 0.70,
                },
                {
                    "segments": [
                        {"text": "Each dart lands inside the arc if x squared plus y squared is at most one.", "mode": "normal"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Count the hits, divide by total darts, and multiply by four.", "mode": "fast"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "At first the estimate swings wildly.", "mode": "normal"},
                        {"text": "Three point six. Two point eight. Three point two.", "mode": "fast"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "But as hundreds of random points accumulate, noise cancels noise,", "mode": "normal"},
                        {"text": "and the counter settles quietly toward three point one four.", "mode": "release"},
                    ],
                    "pause": 0.95,
                },
            ],
        },
        {
            "id": "s04-buffon",
            "kicker": "ACT III",
            "title": "Buffon's Needle",
            "watermark": "III",
            "leadIn": 2.4,
            "lines": [
                {
                    "segments": [
                        {"text": "In seventeen seventy-seven, Georges-Louis Leclerc asked an even stranger question.", "mode": "normal"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Take a wooden floor with parallel planks of equal width.", "mode": "normal"},
                    ],
                    "pause": 0.70,
                },
                {
                    "segments": [
                        {"text": "Drop a sewing needle whose length equals the width of a single plank.", "mode": "normal"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Notice what is missing.", "mode": "emphasis"},
                        {"text": "There is no circle anywhere on this floor.", "mode": "release"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Only straight parallel seams and a straight metal pin.", "mode": "normal"},
                    ],
                    "pause": 0.70,
                },
                {
                    "segments": [
                        {"text": "Yet when you drop hundreds of needles at random positions and angles,", "mode": "normal"},
                        {"text": "the probability of crossing a seam is exactly two over Pi.", "mode": "emphasis"},
                    ],
                    "pause": 0.80,
                },
                {
                    "segments": [
                        {"text": "Why?", "mode": "question"},
                        {"text": "Because the needle's landing angle sweeps uniformly across a half turn.", "mode": "normal"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "The circle was never on the floor.", "mode": "normal"},
                        {"text": "It was hiding inside the space of all possible rotations.", "mode": "emphasis"},
                    ],
                    "pause": 0.95,
                },
            ],
        },
        {
            "id": "s05-infinite",
            "kicker": "ACT IV",
            "title": "Infinite Sums & Primes",
            "watermark": "IV",
            "leadIn": 2.4,
            "lines": [
                {
                    "segments": [
                        {"text": "Pi also hides inside pure arithmetic.", "mode": "emphasis"},
                    ],
                    "pause": 0.70,
                },
                {
                    "segments": [
                        {"text": "Start at one. Subtract one third. Add one fifth. Subtract one seventh.", "mode": "fast"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Keep alternating the reciprocals of every odd number forever.", "mode": "normal"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Each term overshoots, then corrects, spiraling slowly into Pi over four.", "mode": "release"},
                    ],
                    "pause": 0.80,
                },
                {
                    "segments": [
                        {"text": "Decades later, Leonhard Euler tackled an even harder puzzle:", "mode": "normal"},
                        {"text": "what happens if you add the reciprocals of every perfect square?", "mode": "question"},
                    ],
                    "pause": 0.80,
                },
                {
                    "segments": [
                        {"text": "One, plus one fourth, plus one ninth, plus one sixteenth.", "mode": "fast"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "No circles. No angles. Just whole numbers squared.", "mode": "normal"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Euler proved the sum is Pi squared over six.", "mode": "emphasis"},
                    ],
                    "pause": 0.85,
                },
                {
                    "segments": [
                        {"text": "Because the sine wave's zeros lie at integer multiples of Pi,", "mode": "normal"},
                        {"text": "factoring it links whole numbers directly to circular geometry.", "mode": "release"},
                    ],
                    "pause": 0.95,
                },
            ],
        },
        {
            "id": "s06-rotation",
            "kicker": "ACT V",
            "title": "Rotation, Waves & Fourier",
            "watermark": "V",
            "leadIn": 2.4,
            "lines": [
                {
                    "segments": [
                        {"text": "Now the real pattern comes into focus.", "mode": "emphasis"},
                    ],
                    "pause": 0.70,
                },
                {
                    "segments": [
                        {"text": "Pi is not fundamentally about static circles.", "mode": "normal"},
                        {"text": "It is the natural clock of rotation and oscillation.", "mode": "emphasis"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Watch a single pointer spin at steady speed.", "mode": "normal"},
                        {"text": "Its vertical shadow traces a pure sine wave.", "mode": "release"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Every repeating rhythm in physics obeys the same law.", "mode": "normal"},
                    ],
                    "pause": 0.70,
                },
                {
                    "segments": [
                        {"text": "A mass on a spring completes one full cycle every two Pi times the square root of m over k.", "mode": "fast"},
                    ],
                    "pause": 0.80,
                },
                {
                    "segments": [
                        {"text": "Even sharp corners are secretly built from circles.", "mode": "emphasis"},
                    ],
                    "pause": 0.70,
                },
                {
                    "segments": [
                        {"text": "Stack spinning epicycles at odd harmonics — one, three, five, seven —", "mode": "normal"},
                        {"text": "and their combined tip carves a crisp square wave.", "mode": "release"},
                    ],
                    "pause": 0.80,
                },
                {
                    "segments": [
                        {"text": "Wherever a system vibrates, resonates, or repeats, Pi sets the beat.", "mode": "emphasis"},
                    ],
                    "pause": 0.95,
                },
            ],
        },
        {
            "id": "s07-gaussian",
            "kicker": "ACT VI",
            "title": "The Bell Curve & Euler",
            "watermark": "VI",
            "leadIn": 2.4,
            "lines": [
                {
                    "segments": [
                        {"text": "Here is the most astonishing ambush of all.", "mode": "emphasis"},
                    ],
                    "pause": 0.70,
                },
                {
                    "segments": [
                        {"text": "Take the bell curve: e to the minus x squared.", "mode": "normal"},
                        {"text": "The shape of measurement error, thermal noise, and quantum probability.", "mode": "fast"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Its total area from minus infinity to infinity is the square root of Pi.", "mode": "emphasis"},
                    ],
                    "pause": 0.80,
                },
                {
                    "segments": [
                        {"text": "How on earth does a bell curve know about Pi?", "mode": "question"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Square the integral, and the flat curve lifts into a three-dimensional dome.", "mode": "normal"},
                    ],
                    "pause": 0.75,
                },
                {
                    "segments": [
                        {"text": "Every horizontal slice of that dome is a perfect circle.", "mode": "emphasis"},
                        {"text": "Its volume is Pi, so the one-dimensional shadow must be root Pi.", "mode": "release"},
                    ],
                    "pause": 0.85,
                },
                {
                    "segments": [
                        {"text": "And at the deepest layer sits Euler's identity:", "mode": "normal"},
                        {"text": "e to the i Pi, plus one, equals zero.", "mode": "emphasis"},
                    ],
                    "pause": 0.85,
                },
                {
                    "segments": [
                        {"text": "Growth, rotation, nothingness, and unity, locked in a single half turn.", "mode": "release"},
                    ],
                    "pause": 0.95,
                },
            ],
        },
        {
            "id": "s08-synthesis",
            "kicker": "FINALE",
            "title": "The Rhythm of Space",
            "watermark": "π",
            "leadIn": 2.2,
            "lines": [
                {
                    "segments": [
                        {"text": "Look back at every place we found it.", "mode": "normal"},
                    ],
                    "pause": 0.70,
                },
                {
                    "segments": [
                        {"text": "Polygons squeezing a curve.", "mode": "fast"},
                        {"text": "Random darts and falling needles.", "mode": "fast"},
                    ],
                    "pause": 0.65,
                },
                {
                    "segments": [
                        {"text": "Infinite sums of squares.", "mode": "fast"},
                        {"text": "Spinning waves, bell curves, and complex numbers.", "mode": "normal"},
                    ],
                    "pause": 0.80,
                },
                {
                    "segments": [
                        {"text": "Pi was never just a trick for measuring wheels.", "mode": "emphasis"},
                    ],
                    "pause": 0.80,
                },
                {
                    "segments": [
                        {"text": "Whenever symmetry meets continuous change,", "mode": "normal"},
                        {"text": "the universe turns through the same universal ratio.", "mode": "release"},
                    ],
                    "pause": 0.95,
                },
                {
                    "segments": [
                        {"text": "Three point one four one five nine,", "mode": "emphasis"},
                        {"text": "and counting forever.", "mode": "release"},
                    ],
                    "pause": 1.6,
                },
            ],
        },
    ],
}


async def _stream_clause(text: str, voice: str, rate: str, pitch: str):
    mp3_buf = bytearray()
    wb: list[tuple[str, float, float]] = []
    comm = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, boundary="WordBoundary")
    async for ev in comm.stream():
        if ev["type"] == "audio":
            mp3_buf.extend(ev["data"])
        elif ev["type"] == "WordBoundary":
            ws = ev["offset"] * 1e-7
            wd = max(0.04, ev["duration"] * 1e-7)
            wb.append((ev["text"], ws, ws + wd))
    return bytes(mp3_buf), wb


async def synth_clause_neural(text: str, voice: str, rate: str, pitch: str, sr: int = SYNTH_SR):
    mp3_bytes = b""
    wb: list[tuple[str, float, float]] = []
    for attempt in range(5):
        try:
            mp3_bytes, wb = await asyncio.wait_for(
                _stream_clause(text, voice, rate, pitch), timeout=25
            )
            if mp3_bytes:
                break
        except Exception as exc:
            print(f"  [retry {attempt+1}/5] '{text[:28]}...': {exc}", flush=True)
            await asyncio.sleep(1.2)
    if not mp3_bytes:
        raise RuntimeError(f"Failed to synthesize clause after 5 attempts: {text}")
    proc = subprocess.run(
        ["ffmpeg", "-hide_banner", "-v", "error", "-i", "pipe:0", "-ac", "1", "-ar", str(sr), "-f", "s16le", "pipe:1"],
        input=mp3_bytes,
        capture_output=True,
        check=True,
    )
    return proc.stdout, wb


async def synth_all():
    scenes_out = {}
    all_pcm_parts: list[bytes] = []
    global_cursor = 0.0
    all_lines_global: list[dict] = []

    for sc in SCRIPT["scenes"]:
        sid = sc["id"]
        lead_in = float(sc.get("leadIn", 2.4))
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
                c_pcm, c_wb = await synth_clause_neural(
                    seg_def["text"], VOICE, prof["rate"], prof["pitch"], sr=SYNTH_SR
                )
                trimmed_pcm, c_dur, shifted_wb = _base.trim_clause_pcm(
                    c_pcm, c_wb, sr=SYNTH_SR, gain_db=prof["gain_db"], taper=prof["taper"]
                )
                aligned = _base.align_display_words(
                    seg_def["text"], shifted_wb, c_dur, seg_on_local, mode
                )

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
            pause_s = float(line.get("pause", 0.75))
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
            "kicker": sc.get("kicker", ""),
            "title": sc.get("title", ""),
            "watermark": sc.get("watermark", ""),
            "leadIn": lead_in,
            "start": sc_start,
            "end": sc_end,
            "duration": round(exact_dur, 4),
            "lines": lines_meta,
        }
        all_pcm_parts.append(scene_bytes)
        global_cursor = sc_end
        print(
            f"Synthesized {sid}: {sc_start:.2f}s .. {sc_end:.2f}s (dur={exact_dur:.2f}s, {len(lines_meta)} lines)",
            flush=True,
        )

    # Clean 1.5s tail
    all_pcm_parts.append(b"\x00\x00" * int(round(1.5 * SYNTH_SR)))
    raw_all = b"".join(all_pcm_parts)
    total_dur = round((len(raw_all) // 2) / SYNTH_SR, 4)

    vo_out = ROOT / "assets" / "vo" / "pi-5min-en-vo.wav"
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

    subtitles = _base.build_subtitle_chunks(all_lines_global, max_words=10)
    timing_payload = {
        "title": SCRIPT["title"],
        "voice": VOICE,
        "duration": total_dur,
        "fps": 30,
        "scenes": scenes_out,
        "subtitles": subtitles,
    }

    timing_js_path = ROOT / "scenes" / "pi-5min-en-timing.js"
    js_content = (
        "// Auto-generated by scripts/build-pi-5min-vo.py — DO NOT HAND-EDIT TIMESTAMPS.\n"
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
    print("\n=== 5-MIN PI VOICEOVER SUMMARY ===")
    print(f"VO WAV:           {vo_out}")
    print(f"Timing Module:    {timing_js_path}")
    print(f"Total Duration:   {total_dur:.2f}s ({total_dur/60:.2f} min, {total_words} spoken words)")
    print(f"Subtitle Chunks:  {len(subtitles)}")
    for sid, sdata in scenes_out.items():
        print(f"  {sid:16s}: {sdata['start']:6.2f}s -> {sdata['end']:6.2f}s (dur={sdata['duration']:5.2f}s)")


if __name__ == "__main__":
    asyncio.run(synth_all())
