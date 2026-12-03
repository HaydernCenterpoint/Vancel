export { Emitter } from './utils/events.js';
export {
  clamp,
  lerp,
  smoothstep,
  mapRange,
  mulberry32,
  cubicBezier,
  parseEase,
  steps,
  linearEase,
  createIrregularEase,
  noteToHz,
} from './utils/math.js';
export { Spring, createSpring, SPRING_PRESETS } from './Spring.js';
export { isColorString, parseColor, formatRgba, formatHex, lerpColor } from './Color.js';
export { stagger } from './Stagger.js';
export {
  registerAdapter,
  resolveAdapterEntry,
  getPropValue,
  setPropValue,
  clockworkAdapter,
} from './Adapter.js';
export { PALETTE, palette } from './palette.js';
export { Clock } from './Clock.js';
export { Camera } from './Camera.js';
export { Layer } from './Layer.js';
export { Timeline, createTimeline, timeline } from './Timeline.js';
export { Player } from './Player.js';

export { SubtitleLayer } from './layers/SubtitleLayer.js';
export { AudioLayer, sfx, geoCue } from './layers/AudioLayer.js';
export { createBeatGrid } from './sfx/BeatGrid.js';

export {
  FONT_SANS,
  FONT_MATH,
  FONT_MONO,
  glyph,
  measureGlyphs,
  drawTyped,
  drawReelSlot,
  drawFraction,
  drawEquation,
  strikeThrough,
  shake,
  flash,
  scrambleTextAt,
  drawScramble,
  drawOdometer,
} from './effects/text.js';
export { hammer, drawHammer } from './effects/hammer.js';

export { Mobject, MobjectGroup } from './mobject/Mobject.js';
export {
  createMorph,
  morphPoints,
  drawMorph,
  resamplePolyline,
  alignRing,
} from './mobject/Morph.js';
export {
  drawLine,
  drawArrow,
  drawRect,
  drawCircle,
  drawArc,
  drawPolygon,
  drawDimensionBracket,
  drawStrip,
  drawSpotlight,
  drawChapterCard,
} from './mobject/Shapes.js';
export { Axes2D, UnitCircleTrig, BarCompare } from './mobject/Graph.js';
export { project3D, drawBox3D, drawExplodedCube } from './mobject/Cube3D.js';

export {
  bentPath,
  drawBentLimb,
  drawTaperedLimb,
  dimHexColor,
  drawGroundShadow,
} from './stickman/brush.js';
export { Stickman, solveIK2Bone, STICKMAN_PROFILES } from './stickman/Stickman.js';
export { POSE_LIBRARY, blendPoses, applyLookAt, evalPose } from './stickman/poses.js';
export { getSocketTransform, drawProp, drawScarf } from './stickman/props.js';
export {
  drawSmearArc,
  drawImpactBurst,
  drawDustPuff,
  drawSpeedLines,
  applyHitStop,
} from './stickman/vfx.js';
export { createStickmanTrack } from './stickman/animator.js';

export {
  DEFAULT_SR,
  TAU,
  createRng,
  generatePinkNoise,
  generateBrownNoise,
  createSvfTPT,
  softSaturate,
  applyMicroRoom,
  panGains,
  measureAndAudit,
  measureIntegratedLufs,
  measureLoudnessRange,
  measureTruePeak,
  createKWeightMeter,
  applyLookaheadLimiter,
  masterToLufs,
  normalizeAndPolish,
} from './sfx/dsp.js';
export { renderAmbientPad } from './sfx/AmbientPad.js';
export { RECIPES, RECIPE_META } from './sfx/recipes.js';
export {
  renderSound,
  listSounds,
  encodeWav,
  toAudioBuffer,
  stripSoundExt,
} from './sfx/SoundBank.js';
