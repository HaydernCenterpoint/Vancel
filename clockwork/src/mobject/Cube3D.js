/**
 * Clockwork Orthographic/Isometric 3D Wireframe + Shaded-Face Renderer
 * Includes `(x + Δx)^3 = x^3 + 3x^2Δx + 3x(Δx)^2 + (Δx)^3` Exploding Cube.
 */

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

/**
 * Project a 3D point {x, y, z} (or [x, y, z]) into 2D screen space.
 */
export function project3D(pt, opts = {}) {
  const px = Array.isArray(pt) ? pt[0] : pt.x;
  const py = Array.isArray(pt) ? pt[1] : pt.y;
  const pz = Array.isArray(pt) ? pt[2] : pt.z;

  const yaw = opts.yaw ?? -0.58;
  const pitch = opts.pitch ?? 0.42;
  const roll = opts.roll ?? 0;
  const scale = opts.scale ?? 1;
  const cx = opts.cx ?? 960;
  const cy = opts.cy ?? 540;
  const fov = opts.fov ?? 0;

  // Yaw around Y
  const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
  const x1 = px * cyaw + pz * syaw;
  const z1 = -px * syaw + pz * cyaw;
  const y1 = py;

  // Pitch around X
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const y2 = y1 * cp - z1 * sp;
  const z2 = y1 * sp + z1 * cp;
  const x2 = x1;

  // Optional Roll around Z
  let xr = x2, yr = y2;
  if (roll) {
    const cr = Math.cos(roll), sr = Math.sin(roll);
    xr = x2 * cr - y2 * sr;
    yr = x2 * sr + y2 * cr;
  }

  const persp = fov > 0 ? fov / Math.max(20, fov - z2) : 1;
  return {
    x: cx + xr * scale * persp,
    y: cy - yr * scale * persp,
    vx: xr,
    vy: yr,
    depth: z2,
  };
}

// 6 faces with CCW outward winding in right-handed (X right, Y up, Z toward viewer)
const BOX_FACES = [
  { idx: [0, 1, 2, 3], n: [0, 0, -1] }, // back (-Z)
  { idx: [4, 7, 6, 5], n: [0, 0, 1] },  // front (+Z)
  { idx: [0, 4, 5, 1], n: [0, -1, 0] }, // bottom (-Y)
  { idx: [3, 2, 6, 7], n: [0, 1, 0] },  // top (+Y)
  { idx: [0, 3, 7, 4], n: [-1, 0, 0] }, // left (-X)
  { idx: [1, 5, 6, 2], n: [1, 0, 0] },  // right (+X)
];

function rotateNormal(n, yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const x1 = n[0] * cy + n[2] * sy;
  const z1 = -n[0] * sy + n[2] * cy;
  const y1 = n[1];
  return {
    x: x1,
    y: y1 * cp - z1 * sp,
    z: y1 * sp + z1 * cp,
  };
}

function shadeHex(hex, factor) {
  const clean = String(hex).replace('#', '');
  if (clean.length !== 6) return hex;
  const r = clamp(Math.round(parseInt(clean.slice(0, 2), 16) * factor), 0, 255);
  const g = clamp(Math.round(parseInt(clean.slice(2, 4), 16) * factor), 0, 255);
  const b = clamp(Math.round(parseInt(clean.slice(4, 6), 16) * factor), 0, 255);
  return `rgb(${r}, ${g}, ${b})`;
}

function buildBoxFaces(center, dims, opts = {}) {
  const hx = (Array.isArray(dims) ? dims[0] : dims.x) / 2;
  const hy = (Array.isArray(dims) ? dims[1] : dims.y) / 2;
  const hz = (Array.isArray(dims) ? dims[2] : dims.z) / 2;
  const cx0 = Array.isArray(center) ? center[0] : center.x;
  const cy0 = Array.isArray(center) ? center[1] : center.y;
  const cz0 = Array.isArray(center) ? center[2] : center.z;

  const verts3D = [
    [cx0 - hx, cy0 - hy, cz0 - hz],
    [cx0 + hx, cy0 - hy, cz0 - hz],
    [cx0 + hx, cy0 + hy, cz0 - hz],
    [cx0 - hx, cy0 + hy, cz0 - hz],
    [cx0 - hx, cy0 - hy, cz0 + hz],
    [cx0 + hx, cy0 - hy, cz0 + hz],
    [cx0 + hx, cy0 + hy, cz0 + hz],
    [cx0 - hx, cy0 + hy, cz0 + hz],
  ];

  const proj = verts3D.map((v) => project3D(v, opts));
  const yaw = opts.yaw ?? -0.58;
  const pitch = opts.pitch ?? 0.42;
  const light = opts.lightDir ?? { x: -0.35, y: 0.72, z: 0.60 };
  const lLen = Math.hypot(light.x, light.y, light.z) || 1;
  const lx = light.x / lLen, ly = light.y / lLen, lz = light.z / lLen;
  const baseColor = opts.fill ?? '#ebebeb';
  const stroke = opts.stroke ?? '#080808';
  const wireframe = opts.wireframe ?? false;

  const faces = [];
  for (let f = 0; f < BOX_FACES.length; f++) {
    const face = BOX_FACES[f];
    const rn = rotateNormal(face.n, yaw, pitch);
    if (!wireframe && rn.z <= -1e-4) continue; // back-face cull solid opaque faces

    const pts = face.idx.map((i) => proj[i]);
    const depth = (pts[0].depth + pts[1].depth + pts[2].depth + pts[3].depth) * 0.25;
    const ndotl = clamp(rn.x * lx + rn.y * ly + rn.z * lz, 0, 1);
    const shadeFactor = (opts.shade ?? true) ? 0.52 + 0.48 * ndotl : 1.0;

    faces.push({
      pts,
      depth,
      fill: wireframe ? null : shadeHex(opts.faceColors?.[f] ?? baseColor, shadeFactor),
      stroke,
      lineWidth: opts.lineWidth ?? 1.8,
      alpha: opts.alpha ?? 1,
    });
  }
  return faces;
}

function paintFaces(ctx, faces) {
  faces.sort((a, b) => a.depth - b.depth);
  for (const f of faces) {
    if (f.alpha <= 0) continue;
    ctx.save();
    ctx.globalAlpha *= clamp(f.alpha, 0, 1);
    ctx.beginPath();
    ctx.moveTo(f.pts[0].x, f.pts[0].y);
    ctx.lineTo(f.pts[1].x, f.pts[1].y);
    ctx.lineTo(f.pts[2].x, f.pts[2].y);
    ctx.lineTo(f.pts[3].x, f.pts[3].y);
    ctx.closePath();
    if (f.fill) {
      ctx.fillStyle = f.fill;
      ctx.fill();
    }
    if (f.stroke && f.lineWidth > 0) {
      ctx.strokeStyle = f.stroke;
      ctx.lineWidth = f.lineWidth;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * Render a 3D box at `center` with `dims` using painter's-algorithm face sorting.
 */
export function drawBox3D(ctx, center, dims, opts = {}) {
  const faces = buildBoxFaces(center, dims, opts);
  paintFaces(ctx, faces);
  return faces.length;
}

/**
 * Reproduce `(x + Δx)^3 = x^3 + 3x^2Δx + 3x(Δx)^2 + (Δx)^3` exploding cube
 * with global painter's-algorithm face sorting across all 8 sub-blocks.
 */
export function drawExplodedCube(ctx, cx, cy, size, dx, explodeProgress = 0, yaw = -0.58, pitch = 0.42, opts = {}) {
  const p = clamp(explodeProgress, 0, 1);
  const alpha = clamp(opts.alpha ?? 1, 0, 1);
  if (alpha <= 0) return;

  const xLen = size;
  const dxLen = dx <= 2 && size > 10 ? size * dx : dx;
  const total = xLen + dxLen;
  const gap = (opts.gap ?? Math.max(24, xLen * 0.34)) * p;

  const colors = {
    0: opts.x3Color ?? '#dedede',     // x^3
    1: opts.x2dxColor ?? '#7aa2f7',   // 3 x^2 dx
    2: opts.xdx2Color ?? '#e5c07b',   // 3 x dx^2
    3: opts.dx3Color ?? '#e06c75',    // dx^3
  };

  const axisSegs = (len0, len1) => [
    { min: -total / 2, len: len0, idx: 0 },
    { min: -total / 2 + len0, len: len1, idx: 1 },
  ];

  const xs = axisSegs(xLen, dxLen);
  const ys = axisSegs(xLen, dxLen);
  const zs = axisSegs(xLen, dxLen);

  const allFaces = [];
  for (const sx of xs) {
    for (const sy of ys) {
      for (const sz of zs) {
        const tier = sx.idx + sy.idx + sz.idx;
        const bx = sx.min + sx.len / 2 + (sx.idx - 0.5) * gap;
        const by = sy.min + sy.len / 2 + (sy.idx - 0.5) * gap;
        const bz = sz.min + sz.len / 2 + (sz.idx - 0.5) * gap;
        const boxAlpha = tier === 0 ? 1 : (opts.deltaAlpha ?? 1);

        const faces = buildBoxFaces(
          { x: bx, y: by, z: bz },
          { x: sx.len, y: sy.len, z: sz.len },
          {
            ...opts,
            cx,
            cy,
            yaw,
            pitch,
            fill: colors[tier],
            stroke: opts.stroke ?? '#080808',
            lineWidth: opts.lineWidth ?? 1.8,
            alpha: alpha * boxAlpha,
          },
        );
        for (const f of faces) allFaces.push(f);
      }
    }
  }

  paintFaces(ctx, allFaces);
}
