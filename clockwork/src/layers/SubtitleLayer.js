import { Layer } from '../Layer.js';
import { PALETTE } from '../palette.js';
import { clamp } from '../utils/math.js';

export class SubtitleLayer extends Layer {
  constructor({
    segments = [],
    fade = 0.15,
    font = null,
    fontSize = 36,
    color = PALETTE.ink,
    highlightColor = PALETTE.blue,
    shadow = true,
    maxWidth = 0.85,
    bottomOffset = 80,
    lineHeight = 1.32,
    wordHighlight = true,
    zIndex = 100,
    visible = true,
    opacity = 1,
  } = {}) {
    super({ zIndex, visible, screenSpace: true, opacity });
    this.segments = segments;
    this.fade = fade;
    this.fontSize = fontSize;
    this.font = font || `500 ${fontSize}px ${PALETTE.fontSans}`;
    this.color = color;
    this.highlightColor = highlightColor;
    this.shadow = shadow;
    this.maxWidth = maxWidth;
    this.bottomOffset = bottomOffset;
    this.lineHeight = lineHeight;
    this.wordHighlight = wordHighlight;
  }

  setSegments(segments) {
    this.segments = segments || [];
    return this;
  }

  addSegment(seg) {
    this.segments.push(seg);
    return this;
  }

  #getTimedWords(seg) {
    if (Array.isArray(seg.words) && seg.words.length > 0) return seg.words;
    const raw = String(seg.text || '').trim().split(/\s+/).filter(Boolean);
    const span = Math.max(0.01, seg.end - seg.start);
    const totalChars = raw.reduce((s, w) => s + w.length + 1, 0) || 1;
    let cursor = seg.start;
    return raw.map((word) => {
      const dur = span * ((word.length + 1) / totalChars);
      const item = { word, start: cursor, end: cursor + dur };
      cursor += dur;
      return item;
    });
  }

  #wrapWords(ctx, words, maxPx) {
    const lines = [];
    let current = [];
    let width = 0;
    const spaceW = ctx.measureText(' ').width;
    for (const item of words) {
      const w = ctx.measureText(item.word).width;
      const nextW = current.length === 0 ? w : width + spaceW + w;
      if (current.length > 0 && nextW > maxPx) {
        lines.push({ words: current, width });
        current = [item];
        width = w;
      } else {
        current.push(item);
        width = nextW;
      }
    }
    if (current.length > 0) lines.push({ words: current, width });
    return lines;
  }

  render(ctx, t) {
    const seg = this.segments.find((s) => t >= s.start && t <= s.end);
    if (!seg || !seg.text) return;

    const fadeIn = this.fade > 0 ? clamp((t - seg.start) / this.fade, 0, 1) : 1;
    const fadeOut = this.fade > 0 ? clamp((seg.end - t) / this.fade, 0, 1) : 1;
    const alpha = Math.min(fadeIn, fadeOut);
    if (alpha <= 0.001) return;

    const w = ctx.canvas?.width || 1920;
    const h = ctx.canvas?.height || 1080;

    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = this.font;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';

    if (this.shadow) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 2;
    }

    const words = this.#getTimedWords(seg);
    const lines = this.#wrapWords(ctx, words, w * this.maxWidth);
    const stepY = this.fontSize * this.lineHeight;
    const startY = h - this.bottomOffset - (lines.length - 1) * stepY;
    const spaceW = ctx.measureText(' ').width;

    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      let x = (w - line.width) * 0.5;
      const y = startY + li * stepY;

      for (const item of line.words) {
        const isCurrent = this.wordHighlight && t >= item.start && t <= item.end;
        const isSpoken = !this.wordHighlight || t >= item.start;
        ctx.fillStyle = isCurrent
          ? this.highlightColor
          : isSpoken
            ? this.color
            : PALETTE.inkDim;
        ctx.fillText(item.word, x, y);
        x += ctx.measureText(item.word).width + spaceW;
      }
    }

    ctx.restore();
  }
}
