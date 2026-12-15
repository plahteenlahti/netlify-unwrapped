import * as THREE from "three";
import { bgFragment, bgVertex, emberFragment, emberVertex, sparkFragment, sparkVertex } from "./shaders";
import { makeView, poleStar, tailTip, type View } from "./world";

export type LayoutBuilder = (view: View) => Float32Array[];

const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function smoothWeeks(weeks: number[]): Uint8Array {
  const n = 64;
  const out = new Uint8Array(n * 4);
  if (!weeks.length) return out;
  const max = Math.max(1, ...weeks);
  const norm = weeks.map((w) => Math.sqrt(w / max));
  for (let i = 0; i < n; i++) {
    const c = (i / (n - 1)) * (norm.length - 1);
    let s = 0;
    let ws = 0;
    for (let k = -4; k <= 4; k++) {
      const j = Math.round(c) + k;
      if (j < 0 || j >= norm.length) continue;
      const wgt = Math.exp(-((j - c) ** 2) / 6);
      s += norm[j] * wgt;
      ws += wgt;
    }
    const v = Math.round(Math.min(1, s / Math.max(ws, 1e-6)) * 255);
    out.set([v, v, v, 255], i * 4);
  }
  return out;
}

export class SkyEngine {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  private bg: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private dataTex: THREE.DataTexture;
  private sparks: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  private embers: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private layouts: Float32Array[] = [];
  private builder: LayoutBuilder | null = null;
  private sparkCount = 0;
  private shownPair = [-1, -1];
  private progress = 0;
  private targetAurora = 0.25;
  private targetPole = 0;
  private targetEmbers = 1;
  private raf = 0;
  private start = performance.now();
  private listeners = new Set<(v: View) => void>();
  private covered = false;
  private frozen: number | null = null;
  reduce = reduceMotion();
  view: View;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
    this.view = makeView(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight);
    this.dataTex = new THREE.DataTexture(smoothWeeks([]), 64, 1, THREE.RGBAFormat);
    this.dataTex.magFilter = THREE.LinearFilter;
    this.dataTex.minFilter = THREE.LinearFilter;
    this.dataTex.needsUpdate = true;

    this.bg = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        vertexShader: bgVertex,
        fragmentShader: bgFragment,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uAspect: { value: 1 },
          uHorizon: { value: -0.4 },
          uAurora: { value: 0 },
          uBase: { value: 0.1 },
          uPx: { value: 0.002 },
          uReduce: { value: this.reduce ? 1 : 0 },
          uStars: { value: 1 },
          uData: { value: this.dataTex },
          uPole: { value: new THREE.Vector3(0, 0, 0) },
        },
      }),
    );
    this.bg.renderOrder = 0;
    this.scene.add(this.bg);

    const n = 220;
    const eg = new THREE.BufferGeometry();
    eg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    eg.setAttribute("aSeed", new THREE.BufferAttribute(Float32Array.from({ length: n }, (_, i) => ((i * 0.6180339887) % 1)), 1));
    this.embers = new THREE.Points(
      eg,
      new THREE.ShaderMaterial({
        vertexShader: emberVertex,
        fragmentShader: emberFragment,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPx: { value: 1 },
          uReduce: { value: this.reduce ? 1 : 0 },
          uTail: { value: new THREE.Vector2() },
          uSpan: { value: 1 },
          uStrength: { value: 1 },
        },
      }),
    );
    this.embers.frustumCulled = false;
    this.embers.renderOrder = 1;
    this.scene.add(this.embers);

    const params = new URLSearchParams(location.search);
    if (params.has("still")) this.frozen = 40;
    this.resize();
    addEventListener("resize", this.resize);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.loop();
  }

  onResize(fn: (v: View) => void) {
    this.listeners.add(fn);
    fn(this.view);
    return () => {
      this.listeners.delete(fn);
    };
  }

  setCovered(covered: boolean) {
    if (this.covered === covered) return;
    this.covered = covered;
    this.onVisibility();
  }

  private onVisibility = () => {
    cancelAnimationFrame(this.raf);
    if (!document.hidden && !this.covered) this.loop();
  };

  resize = () => {
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, w < 700 ? 1.5 : 1.75);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.view = makeView(w, h);
    const v = this.view;
    this.camera.left = -v.aspect;
    this.camera.right = v.aspect;
    this.camera.top = 1;
    this.camera.bottom = -1;
    this.camera.updateProjectionMatrix();
    this.bg.scale.set(v.aspect, 1, 1);
    const u = this.bg.material.uniforms;
    u.uAspect.value = v.aspect;
    u.uHorizon.value = v.horizon;
    u.uBase.value = v.auroraBase;
    u.uPx.value = v.px;
    const tail = tailTip(v);
    const eu = this.embers.material.uniforms;
    eu.uTail.value.set(tail.x, tail.y);
    eu.uSpan.value = v.portrait ? 0.7 : 1;
    eu.uPx.value = dpr;
    if (this.sparks) this.sparks.material.uniforms.uPx.value = dpr;
    if (this.builder) this.rebuild();
    this.listeners.forEach((fn) => fn(v));
  };

  setWeeks(weeks: number[]) {
    this.dataTex.image.data = smoothWeeks(weeks);
    this.dataTex.needsUpdate = true;
  }

  setAurora(strength: number) {
    this.targetAurora = strength;
  }

  setPole(on: boolean) {
    this.targetPole = on ? 1 : 0;
  }

  setEmbers(strength: number) {
    this.targetEmbers = strength;
  }

  setLayouts(builder: LayoutBuilder | null) {
    this.builder = builder;
    this.rebuild();
  }

  private rebuild() {
    if (this.sparks) {
      this.scene.remove(this.sparks);
      this.sparks.geometry.dispose();
      this.sparks.material.dispose();
      this.sparks = null;
    }
    this.layouts = this.builder ? this.builder(this.view) : [];
    this.shownPair = [-1, -1];
    const first = this.layouts[0];
    if (!first) return;
    const n = first.length / 4;
    this.sparkCount = n;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("aA", new THREE.BufferAttribute(new Float32Array(first), 4));
    g.setAttribute("aB", new THREE.BufferAttribute(new Float32Array(first), 4));
    const seeds = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const r = Math.sin(i * 12.9898 + 1.7) * 43758.5453;
      seeds[i] = r - Math.floor(r);
    }
    g.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    const scale = n > 6000 ? 0.85 : n > 2500 ? 1.05 : n > 600 ? 1.35 : 1.7;
    this.sparks = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        vertexShader: sparkVertex,
        fragmentShader: sparkFragment,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uMix: { value: 0 },
          uTime: { value: 0 },
          uPx: { value: this.renderer.getPixelRatio() },
          uScale: { value: 4.2 * scale * (this.view.portrait ? 0.85 : 1) },
          uReduce: { value: this.reduce ? 1 : 0 },
          uIntensity: { value: Math.min(1, 0.55 + 600 / Math.max(n, 1)) },
        },
      }),
    );
    this.sparks.frustumCulled = false;
    this.sparks.renderOrder = 2;
    this.scene.add(this.sparks);
    this.applyProgress();
  }

  get count() {
    return this.sparkCount;
  }

  setDrawCount(n: number | null) {
    this.sparks?.geometry.setDrawRange(0, n == null ? Infinity : Math.max(0, Math.floor(n)));
  }

  setProgress(p: number) {
    this.progress = p;
    this.applyProgress();
  }

  private applyProgress() {
    if (!this.sparks || !this.layouts.length) return;
    const last = this.layouts.length - 1;
    const p = Math.max(0, Math.min(last, this.progress));
    const i = Math.min(Math.floor(p), last);
    const j = Math.min(i + 1, last);
    let f = p - i;
    if (this.reduce) f = f < 0.5 ? 0 : 1;
    const mix = Math.max(0, Math.min(1, (f - 0.08) / 0.84));
    const g = this.sparks.geometry;
    if (this.shownPair[0] !== i || this.shownPair[1] !== j) {
      (g.getAttribute("aA") as THREE.BufferAttribute).copyArray(this.layouts[i]).needsUpdate = true;
      (g.getAttribute("aB") as THREE.BufferAttribute).copyArray(this.layouts[j]).needsUpdate = true;
      this.shownPair = [i, j];
    }
    this.sparks.material.uniforms.uMix.value = mix;
  }

  /** Render one frame now and return the canvas (for posters). */
  snapshot() {
    this.renderer.render(this.scene, this.camera);
    return this.canvas;
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const t = this.frozen ?? (performance.now() - this.start) / 1000;
    const speed = this.reduce ? 0.15 : 1;
    const u = this.bg.material.uniforms;
    u.uTime.value = t * speed;
    u.uAurora.value += (this.targetAurora - u.uAurora.value) * 0.04;
    const pole = u.uPole.value as THREE.Vector3;
    const ps = poleStar(this.view);
    pole.set(ps.x, ps.y, pole.z + (this.targetPole - pole.z) * 0.06);
    const eu = this.embers.material.uniforms;
    eu.uTime.value = t;
    eu.uStrength.value += (this.targetEmbers - eu.uStrength.value) * 0.05;
    if (this.sparks) this.sparks.material.uniforms.uTime.value = t * speed;
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    removeEventListener("resize", this.resize);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.renderer.dispose();
  }
}
