/**
 * Base Mobject & MobjectGroup classes for Clockwork 2D/3D math objects.
 */

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

export class Mobject {
  constructor(opts = {}) {
    this.x = opts.x ?? 0;
    this.y = opts.y ?? 0;
    this.z = opts.z ?? 0;
    this.scale = opts.scale ?? 1;
    this.scaleX = opts.scaleX ?? null;
    this.scaleY = opts.scaleY ?? null;
    this.rotation = opts.rotation ?? 0;
    this.skewX = opts.skewX ?? 0;
    this.skewY = opts.skewY ?? 0;
    this.pivotX = opts.pivotX ?? 0;
    this.pivotY = opts.pivotY ?? 0;
    this.opacity = opts.opacity ?? 1;
    this.drawProgress = opts.drawProgress ?? 1;
    this.fill = opts.fill ?? null;
    this.stroke = opts.stroke ?? '#f2f2f2';
    this.lineWidth = opts.lineWidth ?? 2.5;
    this.lineCap = opts.lineCap ?? 'round';
    this.lineJoin = opts.lineJoin ?? 'round';
    this.visible = opts.visible ?? true;
  }

  set(props = {}) {
    Object.assign(this, props);
    return this;
  }

  applyTransform(ctx) {
    ctx.save();
    ctx.globalAlpha *= clamp(this.opacity, 0, 1);
    ctx.translate(this.x + this.pivotX, this.y + this.pivotY);
    if (this.rotation) ctx.rotate(this.rotation);
    if (this.skewX || this.skewY) {
      ctx.transform(1, Math.tan(this.skewY), Math.tan(this.skewX), 1, 0, 0);
    }
    const sx = this.scaleX ?? this.scale;
    const sy = this.scaleY ?? this.scale;
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    if (this.pivotX || this.pivotY) ctx.translate(-this.pivotX, -this.pivotY);
  }

  render(_ctx) {
    // Subclasses override render(ctx)
  }

  draw(ctx) {
    if (!this.visible || this.opacity <= 0 || this.drawProgress <= 0) return;
    this.applyTransform(ctx);
    this.render(ctx);
    ctx.restore();
  }
}

export class MobjectGroup extends Mobject {
  constructor(opts = {}, children = []) {
    super(opts);
    this.children = [];
    if (Array.isArray(children) && children.length > 0) {
      this.add(...children);
    }
  }

  add(...items) {
    for (const item of items) {
      if (Array.isArray(item)) this.children.push(...item);
      else if (item) this.children.push(item);
    }
    return this;
  }

  render(ctx) {
    for (const child of this.children) {
      if (typeof child?.draw === 'function') child.draw(ctx);
      else if (typeof child?.render === 'function') child.render(ctx);
    }
  }
}
