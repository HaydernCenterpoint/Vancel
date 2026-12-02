const STYLE_ID = 'clockwork-hud-styles';

const CUE_COLORS = {
  'key-tap': '#949494',
  tick: '#949494',
  'clock-tick': '#e5c07b',
  snap: '#e5c07b',
  'reel-click': '#e5c07b',
  pop: '#52b788',
  'pop-soft': '#52b788',
  whoosh: '#7aa2f7',
  'whoosh-big': '#7aa2f7',
  swish: '#7aa2f7',
  riser: '#7aa2f7',
  'hammer-hit': '#e06c75',
  'strike-slash': '#e06c75',
  'error-buzz': '#e06c75',
  'draw-stroke': '#a3be8c',
  step: '#cbd5e1',
  jump: '#52b788',
  land: '#e5c07b',
  chime: '#bb9af7',
  'chord-reveal': '#bb9af7',
  'sub-drop': '#bb9af7',
};

const BEZIER_PRESETS = [
  { label: 'power3.out', p: [0.22, 1, 0.36, 1] },
  { label: 'smooth', p: [0.4, 0, 0.2, 1] },
  { label: 'back.out', p: [0.34, 1.45, 0.64, 1] },
  { label: 'linear', p: [0, 0, 1, 1] },
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function evalCubicBezier(x1, y1, x2, y2, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  let t = x;
  for (let i = 0; i < 8; i++) {
    const xt = ((ax * t + bx) * t + cx) * t - x;
    if (Math.abs(xt) < 1e-5) break;
    const dxt = (3 * ax * t + 2 * bx) * t + cx;
    if (Math.abs(dxt) < 1e-6) break;
    t = clamp(t - xt / dxt, 0, 1);
  }
  return ((ay * t + by) * t + cy) * t;
}

function formatTimecode(seconds, fps = 60) {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalFrames = Math.floor(safe * fps + 1e-6);
  const ff = totalFrames % fps;
  const totalSecs = Math.floor(totalFrames / fps);
  const ss = totalSecs % 60;
  const mm = Math.floor(totalSecs / 60);
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${String(ff).padStart(2, '0')}`;
}

function injectStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .cw-hud {
      position: fixed;
      inset: 0;
      pointer-events: none;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 16px 20px;
      font-family: "Google Sans Display", "Inter", "Segoe UI", system-ui, sans-serif;
      color: #f2f2f2;
      z-index: 50;
      user-select: none;
    }
    .cw-hud * { box-sizing: border-box; }
    .cw-top-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
    }
    .cw-glass {
      pointer-events: auto;
      background: rgba(12, 12, 15, 0.86);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 12px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
    }
    .cw-brand {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 12px;
    }
    .cw-dot-live {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #52b788;
      box-shadow: 0 0 10px rgba(82, 183, 136, 0.7);
    }
    .cw-brand-title {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #ebebeb;
    }
    .cw-select {
      background: rgba(255, 255, 255, 0.06);
      color: #f2f2f2;
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 7px;
      padding: 4px 8px;
      font-size: 12px;
      outline: none;
      cursor: pointer;
    }
    .cw-select option { background: #121215; color: #f2f2f2; }
    .cw-sfx-pill {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 7px 12px;
      min-width: 240px;
    }
    .cw-sfx-meta {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 112px;
    }
    .cw-sfx-label {
      font-size: 10px;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #949494;
    }
    .cw-sfx-name {
      font-family: ui-monospace, "JetBrains Mono", Consolas, monospace;
      font-size: 12px;
      color: #f2f2f2;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 140px;
    }
    .cw-wave {
      display: flex;
      align-items: center;
      gap: 2px;
      height: 22px;
    }
    .cw-wave-bar {
      width: 3px;
      border-radius: 2px;
      background: #525252;
      transition: height 60ms linear, background-color 80ms linear;
    }
    .cw-right-col {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 10px;
    }
    .cw-bezier-panel {
      width: 224px;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .cw-panel-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 10px;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #949494;
    }
    .cw-bezier-svg {
      width: 100%;
      height: 132px;
      background: rgba(255, 255, 255, 0.025);
      border: 1px solid rgba(255, 255, 255, 0.07);
      border-radius: 8px;
      touch-action: none;
      display: block;
    }
    .cw-bezier-code {
      font-family: ui-monospace, "JetBrains Mono", Consolas, monospace;
      font-size: 11px;
      color: #7aa2f7;
      background: rgba(122, 162, 247, 0.08);
      border: 1px solid rgba(122, 162, 247, 0.2);
      border-radius: 6px;
      padding: 4px 7px;
      text-align: center;
      cursor: pointer;
    }
    .cw-preset-row {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .cw-chip {
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.09);
      color: #b4b4b4;
      border-radius: 5px;
      padding: 2px 6px;
      font-size: 10px;
      cursor: pointer;
    }
    .cw-chip:hover { color: #f2f2f2; border-color: rgba(255, 255, 255, 0.25); }
    .cw-transport {
      padding: 10px 14px 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .cw-scrub-wrap {
      position: relative;
      height: 22px;
      display: flex;
      align-items: center;
      cursor: pointer;
      touch-action: none;
    }
    .cw-scrub-track {
      position: relative;
      width: 100%;
      height: 5px;
      background: rgba(255, 255, 255, 0.12);
      border-radius: 999px;
      overflow: visible;
    }
    .cw-scrub-fill {
      height: 100%;
      width: 0%;
      background: linear-gradient(90deg, #7aa2f7, #bb9af7);
      border-radius: 999px;
    }
    .cw-scrub-thumb {
      position: absolute;
      top: 50%;
      left: 0%;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #f2f2f2;
      box-shadow: 0 0 0 3px rgba(122, 162, 247, 0.35);
      transform: translate(-50%, -50%);
      pointer-events: none;
    }
    .cw-cue-ticks {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }
    .cw-cue-tick {
      position: absolute;
      top: -6px;
      width: 2px;
      height: 17px;
      border-radius: 1px;
      transform: translateX(-50%);
      opacity: 0.85;
    }
    .cw-controls-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .cw-btn-group {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .cw-btn {
      background: rgba(255, 255, 255, 0.06);
      color: #f2f2f2;
      border: 1px solid rgba(255, 255, 255, 0.11);
      border-radius: 7px;
      padding: 5px 10px;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      transition: background 120ms ease, border-color 120ms ease;
    }
    .cw-btn:hover { background: rgba(255, 255, 255, 0.13); border-color: rgba(255, 255, 255, 0.24); }
    .cw-btn.active { background: rgba(122, 162, 247, 0.2); border-color: #7aa2f7; color: #dbeafe; }
    .cw-timecode {
      font-family: ui-monospace, "JetBrains Mono", Consolas, monospace;
      font-size: 12px;
      color: #ebebeb;
      letter-spacing: 0.04em;
    }
    .cw-timecode span { color: #949494; }
  `;
  document.head.appendChild(style);
}

export class Hud {
  constructor({
    player,
    container = typeof document !== 'undefined' ? document.body : null,
    scenes = [],
    activeScene = '',
    onSceneChange = null,
  } = {}) {
    this.player = player;
    this.container = container;
    this.scenes = scenes;
    this.activeScene = activeScene || scenes[0]?.id || '';
    this.onSceneChange = onSceneChange;

    this.bezier = [0.22, 1, 0.36, 1];
    this.muted = false;
    this.volume = 0.9;
    this._draggingHandle = null;
    this._scrubbing = false;
    this._cueCache = [];
    this._lastWaveCue = '';
    this._unsubs = [];

    if (this.container && typeof document !== 'undefined') {
      injectStyles();
      this.#buildDom();
      this.#bindEvents();
      this.refreshCues();
      this.update();
    }
  }

  #buildDom() {
    this.root = document.createElement('div');
    this.root.className = 'cw-hud';

    // Top row: Brand + Scene selector on left, SFX Pill + Bezier Inspector on right
    const top = document.createElement('div');
    top.className = 'cw-top-row';

    const brand = document.createElement('div');
    brand.className = 'cw-glass cw-brand';
    brand.innerHTML = `
      <div class="cw-dot-live"></div>
      <div class="cw-brand-title">Clockwork Studio</div>
    `;

    this.sceneSelect = document.createElement('select');
    this.sceneSelect.className = 'cw-select';
    this.sceneSelect.title = 'Select Scene';
    for (const sc of this.scenes) {
      const opt = document.createElement('option');
      opt.value = sc.id;
      opt.textContent = sc.title || sc.id;
      if (sc.id === this.activeScene) opt.selected = true;
      this.sceneSelect.appendChild(opt);
    }
    brand.appendChild(this.sceneSelect);

    const rightCol = document.createElement('div');
    rightCol.className = 'cw-right-col';

    // SFX Activity Pill & Mini Waveform Meter
    this.sfxPill = document.createElement('div');
    this.sfxPill.className = 'cw-glass cw-sfx-pill';
    this.sfxPill.innerHTML = `
      <div class="cw-sfx-meta">
        <div class="cw-sfx-label">SoundForge SFX</div>
        <div class="cw-sfx-name" data-sfx-name>idle</div>
      </div>
      <div class="cw-wave" data-wave></div>
    `;
    this.sfxNameEl = this.sfxPill.querySelector('[data-sfx-name]');
    const waveEl = this.sfxPill.querySelector('[data-wave]');
    this.waveBars = [];
    for (let i = 0; i < 20; i++) {
      const bar = document.createElement('div');
      bar.className = 'cw-wave-bar';
      bar.style.height = '4px';
      waveEl.appendChild(bar);
      this.waveBars.push(bar);
    }

    // Cubic-Bezier Ease Curve Inspector
    this.bezierPanel = document.createElement('div');
    this.bezierPanel.className = 'cw-glass cw-bezier-panel';
    this.bezierPanel.innerHTML = `
      <div class="cw-panel-head">
        <span>Ease Inspector</span>
        <span data-bezier-collapse style="cursor:pointer">▾</span>
      </div>
      <svg class="cw-bezier-svg" viewBox="-14 -24 128 148">
        <line x1="0" y1="100" x2="100" y2="0" stroke="rgba(255,255,255,0.12)" stroke-dasharray="3 3" />
        <rect x="0" y="0" width="100" height="100" fill="none" stroke="rgba(255,255,255,0.12)" />
        <line data-tan1 x1="0" y1="100" x2="22" y2="0" stroke="#7aa2f7" stroke-opacity="0.55" stroke-width="1.2" />
        <line data-tan2 x1="100" y1="0" x2="36" y2="0" stroke="#bb9af7" stroke-opacity="0.55" stroke-width="1.2" />
        <path data-curve d="" fill="none" stroke="#f2f2f2" stroke-width="2.2" stroke-linecap="round" />
        <circle data-dot cx="0" cy="100" r="3.6" fill="#52b788" />
        <circle data-p="0" cx="22" cy="0" r="5.5" fill="#7aa2f7" stroke="#080808" stroke-width="1.5" style="cursor:grab" />
        <circle data-p="1" cx="36" cy="0" r="5.5" fill="#bb9af7" stroke="#080808" stroke-width="1.5" style="cursor:grab" />
      </svg>
      <div class="cw-bezier-code" data-bezier-code title="Click to copy">cubic-bezier(0.22, 1.00, 0.36, 1.00)</div>
      <div class="cw-preset-row" data-presets></div>
    `;
    this.bezierSvg = this.bezierPanel.querySelector('svg');
    this.bezierTan1 = this.bezierPanel.querySelector('[data-tan1]');
    this.bezierTan2 = this.bezierPanel.querySelector('[data-tan2]');
    this.bezierCurve = this.bezierPanel.querySelector('[data-curve]');
    this.bezierDot = this.bezierPanel.querySelector('[data-dot]');
    this.bezierP1 = this.bezierPanel.querySelector('[data-p="0"]');
    this.bezierP2 = this.bezierPanel.querySelector('[data-p="1"]');
    this.bezierCodeEl = this.bezierPanel.querySelector('[data-bezier-code]');
    const presetRow = this.bezierPanel.querySelector('[data-presets]');
    for (const preset of BEZIER_PRESETS) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'cw-chip';
      chip.textContent = preset.label;
      chip.addEventListener('click', () => {
        this.bezier = [...preset.p];
        this.#renderBezier();
      });
      presetRow.appendChild(chip);
    }

    rightCol.appendChild(this.sfxPill);
    rightCol.appendChild(this.bezierPanel);

    top.appendChild(brand);
    top.appendChild(rightCol);

    // Bottom transport bar
    const transport = document.createElement('div');
    transport.className = 'cw-glass cw-transport';

    this.scrubWrap = document.createElement('div');
    this.scrubWrap.className = 'cw-scrub-wrap';
    this.scrubWrap.innerHTML = `
      <div class="cw-scrub-track">
        <div class="cw-scrub-fill" data-fill></div>
        <div class="cw-cue-ticks" data-cues></div>
        <div class="cw-scrub-thumb" data-thumb></div>
      </div>
    `;
    this.scrubFill = this.scrubWrap.querySelector('[data-fill]');
    this.scrubCuesEl = this.scrubWrap.querySelector('[data-cues]');
    this.scrubThumb = this.scrubWrap.querySelector('[data-thumb]');

    const controls = document.createElement('div');
    controls.className = 'cw-controls-row';

    const leftBtns = document.createElement('div');
    leftBtns.className = 'cw-btn-group';

    this.btnStepBack = document.createElement('button');
    this.btnStepBack.type = 'button';
    this.btnStepBack.className = 'cw-btn';
    this.btnStepBack.textContent = '◀ 1f';
    this.btnStepBack.title = 'Previous Frame (ArrowLeft)';

    this.btnPlay = document.createElement('button');
    this.btnPlay.type = 'button';
    this.btnPlay.className = 'cw-btn active';
    this.btnPlay.textContent = 'Play';
    this.btnPlay.title = 'Play / Pause (Space)';

    this.btnStepFwd = document.createElement('button');
    this.btnStepFwd.type = 'button';
    this.btnStepFwd.className = 'cw-btn';
    this.btnStepFwd.textContent = '1f ▶';
    this.btnStepFwd.title = 'Next Frame (ArrowRight)';

    this.timecodeEl = document.createElement('div');
    this.timecodeEl.className = 'cw-timecode';

    leftBtns.append(this.btnStepBack, this.btnPlay, this.btnStepFwd, this.timecodeEl);

    const rightBtns = document.createElement('div');
    rightBtns.className = 'cw-btn-group';

    this.speedBtns = [];
    for (const spd of [0.25, 0.5, 1]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `cw-btn${spd === 1 ? ' active' : ''}`;
      b.textContent = `${spd}x`;
      b.addEventListener('click', () => {
        if (this.player?.clock) this.player.clock.speed = spd;
        this.#syncSpeedButtons();
      });
      rightBtns.appendChild(b);
      this.speedBtns.push({ spd, el: b });
    }

    this.btnMute = document.createElement('button');
    this.btnMute.type = 'button';
    this.btnMute.className = 'cw-btn';
    this.btnMute.textContent = '🔊 SFX';
    rightBtns.appendChild(this.btnMute);

    controls.append(leftBtns, rightBtns);
    transport.append(this.scrubWrap, controls);

    this.root.append(top, transport);
    this.container.appendChild(this.root);
    this.#renderBezier();
  }

  #bindEvents() {
    this.sceneSelect.addEventListener('change', () => {
      this.activeScene = this.sceneSelect.value;
      this.onSceneChange?.(this.activeScene);
    });

    this.btnPlay.addEventListener('click', () => {
      this.player?.toggle?.();
      this.update();
    });

    this.btnStepBack.addEventListener('click', () => this.stepFrame(-1));
    this.btnStepFwd.addEventListener('click', () => this.stepFrame(1));

    this.btnMute.addEventListener('click', () => {
      this.muted = !this.muted;
      this.player?.audio?.setMuted?.(this.muted);
      this.btnMute.textContent = this.muted ? '🔇 Muted' : '🔊 SFX';
      this.btnMute.classList.toggle('active', this.muted);
    });

    this.bezierCodeEl.addEventListener('click', () => {
      const txt = this.getBezierString();
      navigator.clipboard?.writeText?.(txt).catch(() => {});
      this.bezierCodeEl.textContent = 'Copied!';
      setTimeout(() => {
        if (this.bezierCodeEl) this.bezierCodeEl.textContent = this.getBezierString();
      }, 800);
    });

    const collapseBtn = this.bezierPanel.querySelector('[data-bezier-collapse]');
    collapseBtn.addEventListener('click', () => {
      const hidden = this.bezierSvg.style.display === 'none';
      this.bezierSvg.style.display = hidden ? 'block' : 'none';
      this.bezierCodeEl.style.display = hidden ? 'block' : 'none';
      this.bezierPanel.querySelector('[data-presets]').style.display = hidden ? 'flex' : 'none';
      collapseBtn.textContent = hidden ? '▾' : '▸';
    });

    // Timeline scrubbing
    const seekFromPointer = (clientX) => {
      const rect = this.scrubWrap.getBoundingClientRect();
      const ratio = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      const dur = this.player?.duration || 1;
      this.player?.seek?.(ratio * dur);
      this.update();
    };

    this.scrubWrap.addEventListener('pointerdown', (e) => {
      this._scrubbing = true;
      this.scrubWrap.setPointerCapture(e.pointerId);
      seekFromPointer(e.clientX);
    });
    this.scrubWrap.addEventListener('pointermove', (e) => {
      if (this._scrubbing) seekFromPointer(e.clientX);
    });
    this.scrubWrap.addEventListener('pointerup', () => {
      this._scrubbing = false;
    });

    // Bezier handle dragging
    const updateHandleFromEvent = (e) => {
      if (this._draggingHandle === null) return;
      const rect = this.bezierSvg.getBoundingClientRect();
      // viewBox="-14 -24 128 148"
      const vbX = ((e.clientX - rect.left) / rect.width) * 128 - 14;
      const vbY = ((e.clientY - rect.top) / rect.height) * 148 - 24;
      const nx = clamp(vbX / 100, 0, 1);
      const ny = clamp(1 - vbY / 100, -0.4, 1.4);
      const idx = this._draggingHandle * 2;
      this.bezier[idx] = Number(nx.toFixed(2));
      this.bezier[idx + 1] = Number(ny.toFixed(2));
      this.#renderBezier();
    };

    for (const handle of [this.bezierP1, this.bezierP2]) {
      handle.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this._draggingHandle = Number(handle.dataset.p);
        this.bezierSvg.setPointerCapture(e.pointerId);
      });
    }
    this.bezierSvg.addEventListener('pointermove', updateHandleFromEvent);
    this.bezierSvg.addEventListener('pointerup', () => {
      this._draggingHandle = null;
    });

    // Keyboard shortcuts
    this._onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.code === 'Space') {
        e.preventDefault();
        this.player?.toggle?.();
        this.update();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        this.stepFrame(-1);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        this.stepFrame(1);
      }
    };
    window.addEventListener('keydown', this._onKeyDown);

    if (typeof this.player?.on === 'function') {
      const u1 = this.player.on('frame', () => this.update());
      const u2 = this.player.on('seek', () => this.update());
      const u3 = this.player.on('play', () => this.update());
      const u4 = this.player.on('pause', () => this.update());
      this._unsubs.push(u1, u2, u3, u4);
    }
  }

  stepFrame(delta) {
    if (!this.player) return;
    this.player.pause?.();
    const fps = this.player.fps || 60;
    const t = this.player.clock?.time ?? 0;
    const next = clamp(t + delta / fps, 0, this.player.duration || 0);
    this.player.seek?.(next);
    this.update();
  }

  refreshCues() {
    this._cueCache = this.player?.collectSfxCues?.() || [];
    if (!this.scrubCuesEl) return;
    this.scrubCuesEl.innerHTML = '';
    const dur = Math.max(0.001, this.player?.duration || 1);
    for (const cue of this._cueCache) {
      const tick = document.createElement('div');
      tick.className = 'cw-cue-tick';
      const pct = clamp((cue.at / dur) * 100, 0, 100);
      tick.style.left = `${pct}%`;
      tick.style.background = CUE_COLORS[cue.name] || '#7aa2f7';
      tick.title = `${cue.name} @ ${cue.at.toFixed(2)}s`;
      this.scrubCuesEl.appendChild(tick);
    }
  }

  getBezierString() {
    const [x1, y1, x2, y2] = this.bezier.map((v) => v.toFixed(2));
    return `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`;
  }

  #renderBezier() {
    const [x1, y1, x2, y2] = this.bezier;
    const p1x = x1 * 100;
    const p1y = (1 - y1) * 100;
    const p2x = x2 * 100;
    const p2y = (1 - y2) * 100;

    this.bezierCurve.setAttribute(
      'd',
      `M 0 100 C ${p1x.toFixed(1)} ${p1y.toFixed(1)}, ${p2x.toFixed(1)} ${p2y.toFixed(1)}, 100 0`
    );
    this.bezierTan1.setAttribute('x2', p1x.toFixed(1));
    this.bezierTan1.setAttribute('y2', p1y.toFixed(1));
    this.bezierTan2.setAttribute('x2', p2x.toFixed(1));
    this.bezierTan2.setAttribute('y2', p2y.toFixed(1));
    this.bezierP1.setAttribute('cx', p1x.toFixed(1));
    this.bezierP1.setAttribute('cy', p1y.toFixed(1));
    this.bezierP2.setAttribute('cx', p2x.toFixed(1));
    this.bezierP2.setAttribute('cy', p2y.toFixed(1));
    this.bezierCodeEl.textContent = this.getBezierString();
  }

  #syncSpeedButtons() {
    const cur = this.player?.clock?.speed ?? 1;
    for (const { spd, el } of this.speedBtns) {
      el.classList.toggle('active', Math.abs(cur - spd) < 0.01);
    }
  }

  #getActiveSfx(t) {
    if (this.player?.audio?.getActiveCues) {
      const res = this.player.audio.getActiveCues(t);
      if (Array.isArray(res)) return res;
    }
    return this._cueCache.filter((c) => {
      const start = c.startAt ?? c.at;
      const dur = c.dur || c.meta?.dur_s || 0.25;
      return t >= start && t <= start + dur;
    });
  }

  update() {
    if (!this.root || !this.player) return;
    const t = this.player.clock?.time ?? 0;
    const dur = Math.max(0.001, this.player.duration || 1);
    const fps = this.player.fps || 60;
    const running = Boolean(this.player.clock?.running);

    const pct = clamp((t / dur) * 100, 0, 100);
    this.scrubFill.style.width = `${pct.toFixed(3)}%`;
    this.scrubThumb.style.left = `${pct.toFixed(3)}%`;

    this.timecodeEl.innerHTML = `${formatTimecode(t, fps)} <span>/ ${formatTimecode(dur, fps)} · ${fps}fps</span>`;
    this.btnPlay.textContent = running ? 'Pause' : 'Play';
    this.btnPlay.classList.toggle('active', running);
    this.#syncSpeedButtons();

    // Update bezier preview dot along cycle
    const [x1, y1, x2, y2] = this.bezier;
    const phase = (t % 1.4) / 1.4;
    const eased = evalCubicBezier(x1, y1, x2, y2, phase);
    this.bezierDot.setAttribute('cx', (phase * 100).toFixed(1));
    this.bezierDot.setAttribute('cy', ((1 - eased) * 100).toFixed(1));

    // Update SFX activity pill + mini waveform
    const active = this.#getActiveSfx(t);
    if (active.length > 0) {
      const topCue = active[active.length - 1];
      const names = [...new Set(active.map((c) => c.name))].join(' + ');
      this.sfxNameEl.textContent = names;
      const color = CUE_COLORS[topCue.name] || '#7aa2f7';
      this.sfxNameEl.style.color = color;

      let bins = null;
      if (this.player.audio?.getWaveformPreview) {
        bins = this.player.audio.getWaveformPreview(topCue.name, this.waveBars.length);
      }
      const cueStart = topCue.startAt ?? topCue.at ?? t;
      const cueDur = Math.max(0.08, topCue.dur || topCue.meta?.dur_s || 0.25);
      const localProgress = clamp((t - cueStart) / cueDur, 0, 1);

      for (let i = 0; i < this.waveBars.length; i++) {
        const bar = this.waveBars[i];
        const amp = bins
          ? bins[i] ?? 0.3
          : Math.max(0.15, Math.sin((i / this.waveBars.length) * Math.PI) * (0.45 + 0.55 * Math.abs(Math.sin(i * 1.7 + localProgress * 12))));
        const h = Math.round(4 + clamp(amp, 0, 1) * 18);
        bar.style.height = `${h}px`;
        bar.style.background = i / this.waveBars.length <= localProgress + 0.12 ? color : '#3b3b42';
      }
    } else {
      this.sfxNameEl.textContent = 'idle';
      this.sfxNameEl.style.color = '#949494';
      for (let i = 0; i < this.waveBars.length; i++) {
        this.waveBars[i].style.height = '4px';
        this.waveBars[i].style.background = '#2e2e34';
      }
    }
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    for (const u of this._unsubs) {
      if (typeof u === 'function') u();
    }
    this._unsubs = [];
    this.root?.remove();
  }
}
