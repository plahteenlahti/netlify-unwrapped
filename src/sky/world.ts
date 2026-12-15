export type View = {
  w: number;
  h: number;
  aspect: number;
  portrait: boolean;
  horizon: number;
  auroraBase: number;
  /** World units per CSS pixel. */
  px: number;
};

export function makeView(w: number, h: number): View {
  const aspect = w / Math.max(h, 1);
  const portrait = aspect < 0.9;
  const horizon = portrait ? -0.3 : -0.46;
  return {
    w,
    h,
    aspect,
    portrait,
    horizon,
    auroraBase: horizon + (portrait ? 0.62 : 0.52),
    px: 2 / Math.max(h, 1),
  };
}

export const farRidge = (v: View, x: number) =>
  v.horizon + .12 + .23 * (1 - 2 * Math.abs(x * .89 + .18 - Math.floor(x * .89 + .18) - .5))
    + .027 * Math.sin(13 * x) + .015 * Math.sin(31 * x);

export const midRidge = (v: View, x: number) =>
  v.horizon + 0.07 + 0.05 * Math.sin(1.4 * x + 2.2) + 0.022 * Math.sin(3.7 * x + 0.9);

export const nearRidge = (v: View, x: number) =>
  v.horizon - 0.08 + 0.035 * Math.sin(1.1 * x + 0.5) + 0.015 * Math.sin(4.1 * x + 2.0);

/** Width of the sky in world units that content may use. */
export const skyHalfWidth = (v: View) => v.aspect * (v.portrait ? 0.86 : 0.8);

export function foxFeet(v: View) {
  const x = v.aspect * (v.portrait ? 0.42 : 0.62);
  return { x, y: nearRidge(v, x) };
}

/** Fox size in world units (height of the svg box). */
export const foxHeight = (v: View) => (v.portrait ? 0.13 : 0.24);

export function tailTip(v: View) {
  const f = foxFeet(v);
  const s = foxHeight(v);
  return { x: f.x + s * 0.62, y: f.y + s * 0.78 };
}

export function poleStar(v: View) {
  return { x: v.portrait ? 0 : -v.aspect * 0.12, y: v.portrait ? 0.4 : 0.3 };
}

export function toScreen(v: View, x: number, y: number) {
  return { left: (x / v.aspect + 1) * 0.5 * v.w, top: (1 - (y + 1) * 0.5) * v.h };
}
