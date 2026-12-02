export class Layer {
  constructor({ zIndex = 0, visible = true, screenSpace = false, opacity = 1 } = {}) {
    this.zIndex = zIndex;
    this.visible = visible;
    this.screenSpace = screenSpace;
    this.opacity = opacity;
  }

  update(t, dt) {}

  render(ctx, t) {}
}
