/**
 * Browser + Node pure-JS musical beat grid & beat-reactive visualizer helpers.
 */

export function createBeatGrid({ bpm = 120, beatsPerBar = 4, offset = 0 } = {}) {
  const safeBpm = Math.max(20, Number(bpm) || 120);
  const bpb = Math.max(1, Math.round(beatsPerBar) || 4);
  const secPerBeat = 60 / safeBpm;
  const secPerBar = bpb * secPerBeat;

  function beat(b) {
    return offset + b * secPerBeat;
  }

  function bar(m, b = 0) {
    return offset + (m * bpb + b) * secPerBeat;
  }

  function beatInfo(t) {
    const rel = Math.max(0, Number(t) - offset);
    const totalBeat = rel / secPerBeat;
    const barIdx = Math.floor(totalBeat / bpb);
    const beatInBar = Math.floor(totalBeat) % bpb;
    const phase = totalBeat - Math.floor(totalBeat);
    const eighthTotal = totalBeat * 2;
    const eighthPhase = eighthTotal - Math.floor(eighthTotal);
    const sixteenthTotal = totalBeat * 4;
    const sixteenthPhase = sixteenthTotal - Math.floor(sixteenthTotal);
    return {
      totalBeat,
      bar: barIdx,
      beatInBar,
      phase,
      eighthPhase,
      sixteenthPhase,
    };
  }

  function pulse(t, decay = 7.5) {
    if (t < offset) return 0;
    const { phase } = beatInfo(t);
    return Math.exp(-phase * decay);
  }

  function downbeatPulse(t, decay = 5.0) {
    if (t < offset) return 0;
    const rel = Math.max(0, t - offset);
    const barPhase = (rel / secPerBar) % 1;
    return Math.exp(-barPhase * bpb * decay);
  }

  function subPulse(t, subdiv = 2, decay = 9.0) {
    if (t < offset) return 0;
    const rel = Math.max(0, t - offset);
    const subPhase = ((rel / secPerBeat) * Math.max(1, subdiv)) % 1;
    return Math.exp(-subPhase * decay);
  }

  function eqBars(t, count = 16, activeEnergy = 1) {
    const bars = new Float32Array(Math.max(1, count));
    const energy = Math.max(0, Math.min(1.5, activeEnergy));
    if (energy <= 0.001) return bars;

    const info = beatInfo(t);
    const kickEnv = Math.exp(-info.phase * 8.5);
    const snareHit = info.beatInBar % 2 === 1 ? Math.exp(-info.phase * 9.5) : 0.08;
    const hatEnv = Math.exp(-info.eighthPhase * 11.0);
    const grooveSwirl = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * (safeBpm / 120) * 0.5);

    for (let i = 0; i < bars.length; i++) {
      const norm = i / Math.max(1, bars.length - 1);
      const lowWeight = Math.max(0, 1 - norm * 2.1);
      const midWeight = Math.exp(-Math.pow((norm - 0.45) / 0.28, 2));
      const highWeight = Math.max(0, (norm - 0.35) / 0.65);

      const wave = 0.55 + 0.45 * Math.sin(info.totalBeat * Math.PI + i * 0.78 + grooveSwirl * 1.4);
      const raw =
        kickEnv * 0.72 * lowWeight +
        (0.28 + snareHit * 0.58) * midWeight +
        (0.22 + hatEnv * 0.56) * highWeight;
      const val = Math.min(1, Math.max(0.06, raw * (0.72 + 0.28 * wave) * energy));
      bars[i] = val;
    }
    return bars;
  }

  return {
    bpm: safeBpm,
    beatsPerBar: bpb,
    offset,
    secPerBeat,
    secPerBar,
    beat,
    bar,
    beatInfo,
    pulse,
    downbeatPulse,
    subPulse,
    eqBars,
  };
}
