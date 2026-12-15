import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export function mountCurtain(canvas: HTMLCanvasElement, onReady: () => void) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    powerPreference: "low-power",
  });
  renderer.setClearColor(0, 0);
  renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
  const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 50);
  camera.position.set(0, 1.15, 11);
  camera.lookAt(0, 0.35, 0);
  const scene = new THREE.Scene();
  let active = true;
  let playing = false;
  let frame = 0;
  let elapsed = 0;
  let last = 0;
  let loaded = false;
  const textures = new Set<THREE.Texture>();
  function paint(now: number) {
    if (!active || !loaded || !playing || document.hidden) return;
    if (now - last >= 1000 / 30) {
      elapsed += Math.min(now - last, 60) / 1000;
      last = now;
      scene.rotation.y = Math.sin(elapsed * 0.17) * 0.065;
      scene.rotation.z = Math.sin(elapsed * 0.13) * 0.018;
      renderer.render(scene, camera);
    }
    frame = requestAnimationFrame(paint);
  }
  function resume() {
    cancelAnimationFrame(frame);
    paint(performance.now());
  }
  const resize = new ResizeObserver(() => {
    const { width, height } = canvas.getBoundingClientRect();
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
    if (loaded && !document.hidden) renderer.render(scene, camera);
  });
  resize.observe(canvas);
  document.addEventListener("visibilitychange", resume);
  new GLTFLoader().load(
    "/aurora.glb",
    (asset) => {
      asset.scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const original = obj.material as THREE.MeshStandardMaterial;
        if (!active) {
          original.map?.dispose();
          original.dispose();
          obj.geometry.dispose();
          return;
        }
        if (original.map) textures.add(original.map);
        obj.material = new THREE.MeshBasicMaterial({
          map: original.map,
          transparent: true,
          opacity: 0.8,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        });
        original.dispose();
      });
      if (!active) return;
      scene.add(asset.scene);
      loaded = true;
      renderer.render(scene, camera);
      resume();
      onReady();
    },
    undefined,
    () => {
      /* The HTML report and its illustrated background are already visible. */
    },
  );
  return {
    setPlaying(value: boolean) {
      playing = value;
      resume();
    },
    dispose() {
      active = false;
      cancelAnimationFrame(frame);
      resize.disconnect();
      document.removeEventListener("visibilitychange", resume);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          obj.material.dispose();
        }
      });
      textures.forEach((texture) => texture.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
