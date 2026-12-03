#!/usr/bin/env python3
"""
build-zero-factorial-en-vo.py
-----------------------------
Faithful English recreation of median's "Tại sao 0! = 1?" ("Why does 0! = 1?").
All 7 chapters translated faithfully from the original Vietnamese transcript,
synthesized with calm, clear en-US-AndrewNeural narration and exact word-level
timestamps for clockwork/scenes/zero-factorial-en.js.
"""

from __future__ import annotations

import asyncio
import json
import struct
import subprocess
import sys
import wave
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parent.parent

VOICE = "en-US-AndrewNeural"
SYNTH_SR = 24000
TARGET_SR = 48000

OUT_WAV = ROOT / "assets" / "vo" / "zero-factorial-en-vo.wav"
OUT_TIMING = ROOT / "scenes" / "zero-factorial-en-timing.js"

# Calm, contemplative rate matching median's unhurried delivery
SCENES: list[dict] = [
    {
        "id": "s01-opening",
        "title": "Why does 0! = 1?",
        "lead_in": 0.7,
        "lead_out": 1.6,
        "lines": [
            {"text": "Try typing zero factorial into a calculator.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.75},
            {"text": "The answer comes out to one, doesn't it?", "rate": "-5%", "pitch": "-1Hz", "pause": 0.90},
            {"text": "Three factorial is three times two times one.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.65},
            {"text": "But for zero factorial, what are we even multiplying together to get one?", "rate": "-5%", "pitch": "-1Hz", "pause": 0.85},
            {"text": "There is nothing to multiply, so why isn't the answer zero?", "rate": "-5%", "pitch": "-1Hz", "pause": 1.05},
            {"text": "To answer that, let me ask you a simple question.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.75},
            {"text": "If you have an empty bookshelf and no books in your hands, how many ways are there to arrange those books on the shelf?", "rate": "-4%", "pitch": "-1Hz", "pause": 0.95},
            {"text": "The answer is not zero.", "rate": "-7%", "pitch": "-2Hz", "pause": 0.70},
            {"text": "And once you see why, you will realize that zero factorial equals one is the only possible choice.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.6},
        ],
    },
    {
        "id": "s02-counting",
        "title": "What Factorial Actually Counts",
        "lead_in": 2.4,
        "lead_out": 1.6,
        "lines": [
            {"text": "Before we talk about zero, let's look at factorials from a slightly different angle.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.80},
            {"text": "Usually, you learn that n factorial is the product of every positive integer from one up to n.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.75},
            {"text": "That definition is true, yet it never tells you what factorials were invented for.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.90},
            {"text": "Factorials were born to count arrangements.", "rate": "-6%", "pitch": "-1Hz", "pause": 1.00},
            {"text": "Imagine you have three different books, and you want to line them up in a row on a shelf.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.75},
            {"text": "For the first spot, you have three choices.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.65},
            {"text": "Once you place one book down, the second spot has two choices left.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.65},
            {"text": "The final spot leaves just one book.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.70},
            {"text": "Altogether, you have three times two times one, which is six arrangements.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.70},
            {"text": "That number six is three factorial.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.80},
            {"text": "In the same way, with four books, you have twenty-four arrangements.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.65},
            {"text": "With five books, you have one hundred twenty.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.75},
            {"text": "The numbers grow extraordinarily fast, and every single one of them answers the exact same question.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.75},
            {"text": "How many ways can you arrange n distinct objects in a row?", "rate": "-5%", "pitch": "-1Hz", "pause": 0.90},
            {"text": "What matters here is that a factorial answers a real question about the world.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.75},
            {"text": "Once we understand what we are really asking, we can see why the case of n equals zero gives one.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.6},
        ],
    },
    {
        "id": "s03-empty-shelf",
        "title": "How Many Ways to Arrange an Empty Shelf",
        "lead_in": 2.8,
        "lead_out": 1.6,
        "lines": [
            {"text": "Back to our earlier question. When you have no books at all, your shelf is completely bare.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.80},
            {"text": "How many ways are there to arrange those books on the shelf?", "rate": "-5%", "pitch": "-1Hz", "pause": 0.85},
            {"text": "Many people immediately think the answer is zero, because with no books, there is nothing to arrange, so surely there are no ways.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.95},
            {"text": "Pause and think about that for a moment.", "rate": "-6%", "pitch": "-1Hz", "pause": 0.75},
            {"text": "When you say the number of ways is zero, you are saying the task is impossible.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.85},
            {"text": "For example, if I ask you to line up three books so that the red book is both first and last at the same time, then yes, the number of ways truly is zero, because you cannot do it.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.95},
            {"text": "But arranging a shelf when you hold zero books is not impossible.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.80},
            {"text": "You can absolutely do it.", "rate": "-6%", "pitch": "-1Hz", "pause": 0.65},
            {"text": "You simply stand in front of the shelf, place nothing on it, and you are done.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.80},
            {"text": "The task is complete. The empty shelf itself is the result.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.85},
            {"text": "So the number of arrangements of zero objects is one: the empty arrangement, also known as the empty permutation.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.95},
            {"text": "If that argument feels a little like wordplay, I completely understand.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.85},
            {"text": "Yet in a moment, you will see that if we set zero factorial to zero instead of one, every formula in mathematics that relies on factorials breaks or becomes meaningless.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.95},
            {"text": "On the other hand, when zero factorial equals one, every single formula stays coherent and runs smoothly, with zero exceptions.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.6},
        ],
    },
    {
        "id": "s04-combinations",
        "title": "The Combination Formula Demands 0! = 1",
        "lead_in": 2.4,
        "lead_out": 1.6,
        "lines": [
            {"text": "Look at a formula you may already know: the combination formula, which counts how many ways to choose k objects from n objects when order does not matter.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.85},
            {"text": "It is n factorial divided by k factorial times n minus k factorial.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.85},
            {"text": "Suppose you have five friends and want to invite two of them to dinner.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.70},
            {"text": "The number of ways is five factorial divided by two factorial times three factorial, which is one hundred twenty over two times six, equal to ten.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.80},
            {"text": "You could list them out by hand and count exactly ten pairs.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.90},
            {"text": "Now ask a simpler question: how many ways can you choose all five friends out of five?", "rate": "-5%", "pitch": "-1Hz", "pause": 0.80},
            {"text": "Intuition answers immediately: one way. You have only a single choice, invite everyone.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.85},
            {"text": "Plug that into the formula, and we get five factorial divided by five factorial times zero factorial.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.85},
            {"text": "For that fraction to equal one, zero factorial has to equal one.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.80},
            {"text": "If zero factorial were zero, we would be dividing by zero, and the formula would collapse instantly.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.90},
            {"text": "Similarly, how many ways can you choose an empty group, inviting nobody out of your five friends?", "rate": "-4%", "pitch": "-1Hz", "pause": 0.80},
            {"text": "Again, just one way: invite no one.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.75},
            {"text": "The formula gives five factorial over zero factorial times five factorial, and once again, zero factorial must equal one.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.90},
            {"text": "This shows that zero factorial equals one is not a decorative exception bolted on at the end.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.80},
            {"text": "It is the inevitable requirement that keeps the combination formula faithful to reality in every single case: one formula, one consistent meaning from start to finish.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.6},
        ],
    },
    {
        "id": "s05-backward",
        "title": "The Backward Pattern from n!",
        "lead_in": 2.6,
        "lead_out": 1.6,
        "lines": [
            {"text": "There is another perspective, purely arithmetic, and I find it deeply convincing because it needs no philosophical debate about empty arrangements.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.90},
            {"text": "Notice the relationship between any two consecutive factorials.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.70},
            {"text": "Five factorial equals five times four factorial.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.65},
            {"text": "Four factorial equals four times three factorial.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.70},
            {"text": "In general, n factorial equals n times n minus one factorial.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.85},
            {"text": "This is the core property of factorials, and every related formula rests on it.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.85},
            {"text": "From there, we can rewrite it backward: n minus one factorial equals n factorial divided by n.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.95},
            {"text": "Let's use that rule to step down from the top.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.75},
            {"text": "Four factorial is one hundred twenty divided by five, which is twenty-four.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.65},
            {"text": "Three factorial is twenty-four divided by four, which is six.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.65},
            {"text": "Two factorial is six divided by three, which is two.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.65},
            {"text": "One factorial is two divided by two, which is one.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.85},
            {"text": "For the next step, if we want the pattern to hold, zero factorial is one factorial divided by one, which equals one.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.95},
            {"text": "We are not forcing anything. We are simply doing the exact same division we did at every step above, and the number one falls right out.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.95},
            {"text": "Try stepping back one more time to see where the pattern ends.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.75},
            {"text": "Negative one factorial would be zero factorial divided by zero, and division by zero is undefined.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.90},
            {"text": "So in its classical definition, the factorial accepts only non-negative integers, and its final resting point is zero, with the value one.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.6},
        ],
    },
    {
        "id": "s06-empty-product",
        "title": "The Empty Product and a Universal Principle",
        "lead_in": 2.8,
        "lead_out": 1.6,
        "lines": [
            {"text": "Now let's zoom out a little further, because the story of zero factorial is really one instance of a much larger idea: the empty product.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.95},
            {"text": "When you add a list of numbers, your starting value is zero. If you add no numbers at all, the sum is zero.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.80},
            {"text": "Adding zero to any number leaves it unchanged, so zero is the identity value of addition.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.90},
            {"text": "For multiplication, the identity value is one. Multiplying any number by one leaves it unchanged.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.85},
            {"text": "Therefore, when you multiply a list containing no numbers at all, the only sensible result is one.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.95},
            {"text": "If you have ever wondered why a to the zero equals one for any nonzero a, it comes from this exact same principle.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.85},
            {"text": "It is also why the product of the empty set is one, and why zero factorial is one. They all trace back to the same root.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.95},
            {"text": "Picture it as a multiplication machine. You drop numbers in, and the machine multiplies them together.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.80},
            {"text": "Before you drop a single number inside, what number must the screen display?", "rate": "-5%", "pitch": "-1Hz", "pause": 0.90},
            {"text": "If the screen started at zero, then every number you ever dropped in would be multiplied by zero and vanish.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.85},
            {"text": "The machine only works if its starting display is one.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.75},
            {"text": "Zero factorial is simply the state before anything has been dropped into the machine.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.90},
            {"text": "Seeing it this way reveals that zero factorial equals one is not a quirky rule invented just for factorials, but how mathematics consistently handles nothingness inside multiplication.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.6},
        ],
    },
    {
        "id": "s07-conclusion",
        "title": "Convention or Truth?",
        "lead_in": 2.4,
        "lead_out": 2.2,
        "lines": [
            {"text": "After everything we have explored, one fascinating question remains.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.85},
            {"text": "Is the one in zero factorial equals one merely a convention we invented for convenience, or is it an inescapable truth of mathematics?", "rate": "-5%", "pitch": "-1Hz", "pause": 1.00},
            {"text": "The honest answer is that it begins as a question of definition, and ends as an inevitable truth.", "rate": "-5%", "pitch": "-1Hz", "pause": 1.00},
            {"text": "At the start, we are free to define zero factorial to be whatever number we like, yet only one choice makes every piece fit together.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.90},
            {"text": "The combination formula gives the right answer in every case, the recurrence n factorial equals n times n minus one factorial stays intact, and the empty product principle is preserved.", "rate": "-4%", "pitch": "-1Hz", "pause": 0.95},
            {"text": "At the deepest level, it says something remarkably simple: there is exactly one way to do nothing at all.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.95},
            {"text": "When there are no books to arrange, the single state is the empty shelf, and that itself is one valid arrangement.", "rate": "-5%", "pitch": "-1Hz", "pause": 1.05},
            {"text": "Hopefully this gives you a clearer mathematical way to think about nothingness, and how to reason about it with complete consistency.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.95},
            {"text": "Thank you for watching. If there is another mathematical idea that has ever made you pause in the same way, share it in the comments, and we will untangle it together next time.", "rate": "-5%", "pitch": "-1Hz", "pause": 0.85},
            {"text": "See you in the next one.", "rate": "-6%", "pitch": "-2Hz", "pause": 0.5},
        ],
    },
]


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


def trim_pcm_silence(raw: bytes, sr: int = SYNTH_SR, thresh: int = 240, pad_ms: int = 25):
    n = len(raw) // 2
    if n == 0:
        return raw, 0.0
    samples = struct.unpack(f"<{n}h", raw)
    start = 0
    while start < n and abs(samples[start]) < thresh:
        start += 1
    end = n - 1
    while end > start and abs(samples[end]) < thresh:
        end -= 1
    pad = int(sr * pad_ms / 1000)
    s0 = max(0, start - pad)
    e0 = min(n, end + pad)
    return raw[s0 * 2 : e0 * 2], s0 / sr


def split_words_into_chunks(words_abs: list[dict], max_chars: int = 52) -> list[dict]:
    chunks = []
    cur = []
    cur_len = 0
    for w in words_abs:
        wlen = len(w["word"]) + (1 if cur else 0)
        if cur and cur_len + wlen > max_chars:
            chunks.append({
                "start": cur[0]["start"],
                "end": cur[-1]["end"],
                "text": " ".join(x["word"] for x in cur),
                "words": cur,
            })
            cur = [w]
            cur_len = len(w["word"])
        else:
            cur.append(w)
            cur_len += wlen
    if cur:
        chunks.append({
            "start": cur[0]["start"],
            "end": cur[-1]["end"],
            "text": " ".join(x["word"] for x in cur),
            "words": cur,
        })
    return chunks


def write_wav_mono16(path: Path, pcm: bytes, sr: int):
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm)


async def synth_line(line: dict) -> tuple[bytes, list[tuple[str, float, float]]]:
    text = line["text"].strip()
    rate = line.get("rate", "-4%")
    pitch = line.get("pitch", "-1Hz")
    raw, wb = await synth_clause_neural(text, VOICE, rate, pitch, sr=SYNTH_SR)
    trimmed, trim_s = trim_pcm_silence(raw, SYNTH_SR, pad_ms=25)
    shifted = [(w, max(0.0, s - trim_s), max(0.04, e - trim_s)) for (w, s, e) in wb]
    return trimmed, shifted


def silence_pcm(sec: float, sr: int = SYNTH_SR) -> bytes:
    return b"\x00\x00" * max(0, int(round(sec * sr)))


async def main() -> int:
    print(f"=== Building Zero Factorial EN Voiceover ({VOICE}) ===", flush=True)
    pcm_parts: list[bytes] = []
    cursor = 0.0
    scenes_out: dict[str, dict] = {}
    subtitles_out: list[dict] = []
    total_words = 0

    for sc in SCENES:
        sc_start = cursor
        lead_in = float(sc.get("lead_in", 0.8))
        lead_out = float(sc.get("lead_out", 1.4))
        pcm_parts.append(silence_pcm(lead_in, SYNTH_SR))
        cursor += lead_in

        lines_out = []
        print(f"\n[{sc['id']}] {sc['title']} @ {sc_start:.2f}s", flush=True)
        for ln in sc["lines"]:
            pcm, wb = await synth_line(ln)
            dur = len(pcm) / (2 * SYNTH_SR)
            ln_start = cursor
            ln_end = cursor + dur
            words_abs = [
                {"word": w, "start": round(ln_start + s, 3), "end": round(ln_start + e, 3)}
                for (w, s, e) in wb
            ]
            total_words += len(words_abs)
            chunks = split_words_into_chunks(words_abs, max_chars=52)
            for ch in chunks:
                subtitles_out.append({
                    "scene": sc["id"],
                    "start": ch["start"],
                    "end": ch["end"],
                    "text": ch["text"],
                    "words": ch["words"],
                })
            lines_out.append({
                "text": ln["text"],
                "start": round(ln_start, 3),
                "end": round(ln_end, 3),
                "chunks": chunks,
                "words": words_abs,
            })
            pcm_parts.append(pcm)
            cursor = ln_end

            pause = float(ln.get("pause", 0.7))
            if pause > 0:
                pcm_parts.append(silence_pcm(pause, SYNTH_SR))
                cursor += pause

        pcm_parts.append(silence_pcm(lead_out, SYNTH_SR))
        cursor += lead_out
        scenes_out[sc["id"]] = {
            "id": sc["id"],
            "title": sc["title"],
            "start": round(sc_start, 3),
            "end": round(cursor, 3),
            "duration": round(cursor - sc_start, 3),
            "leadIn": lead_in,
            "leadOut": lead_out,
            "lines": lines_out,
        }
        print(f"  -> {sc['id']}: {sc_start:.2f}s .. {cursor:.2f}s ({cursor - sc_start:.2f}s)", flush=True)

    full_pcm = b"".join(pcm_parts)
    OUT_WAV.parent.mkdir(parents=True, exist_ok=True)
    tmp_wav = OUT_WAV.with_suffix(".raw.wav")
    write_wav_mono16(tmp_wav, full_pcm, SYNTH_SR)

    # Clean, natural speech conditioning (NO hiss/noise boost, gentle presence & smooth level)
    af = (
        "highpass=f=75,"
        "equalizer=f=150:width_type=o:width=1.0:g=1.4,"
        "equalizer=f=2800:width_type=o:width=1.3:g=1.0,"
        "lowpass=f=12000,"
        "acompressor=threshold=-20dB:ratio=2.4:attack=12:release=140:makeup=2,"
        "loudnorm=I=-16.0:TP=-1.8:LRA=4.0"
    )
    subprocess.run(
        ["ffmpeg", "-hide_banner", "-v", "error", "-y", "-i", str(tmp_wav), "-af", af, "-ar", str(TARGET_SR), "-ac", "1", "-c:a", "pcm_s16le", str(OUT_WAV)],
        check=True,
    )
    tmp_wav.unlink(missing_ok=True)

    timing_obj = {
        "voice": VOICE,
        "duration": round(cursor, 2),
        "sampleRate": TARGET_SR,
        "scenes": scenes_out,
        "subtitles": subtitles_out,
    }
    js_src = (
        "// Auto-generated by clockwork/scripts/build-zero-factorial-en-vo.py\n"
        f"export const TIMING = {json.dumps(timing_obj, indent=2, ensure_ascii=False)};\n\n"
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
    OUT_TIMING.write_text(js_src, encoding="utf-8")
    print("\n============================================================")
    print(f"  Voiceover WAV:    {OUT_WAV}")
    print(f"  Timing JS:        {OUT_TIMING}")
    print(f"  Total Duration:   {cursor:.2f}s ({cursor/60:.2f} min, {total_words} spoken words)")
    print(f"  Subtitle Chunks:  {len(subtitles_out)}")
    print("============================================================")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
