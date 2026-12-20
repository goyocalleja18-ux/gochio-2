// «Una vuelta»: la gafa da una vuelta completa y se acerca, una sola vez, cuando
// la sección entra en pantalla. Modelo 3D construido en código (forma de pantalla
// envolvente como la de GOCHIO) a la espera de un modelo 3D o un vídeo reales.
import {
  ACESFilmicToneMapping,
  CanvasTexture,
  Color,
  PlaneGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Shape,
  SRGBColorSpace,
  WebGLRenderer,
  type BufferGeometry,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import crownSvg from '../assets/logo/crown.svg?raw';

const CROWN_URL = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(crownSvg.replace('currentColor', '#ffffff'));

export interface Look { frame: string; lens: string; lensMetal: number; lensOpacity: number }

const R = 9.5; // radio de la curva envolvente (cm)

function bend(geo: BufferGeometry, radius = R) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const r = radius + z;
    const t = x / radius;
    p.setXYZ(i, r * Math.sin(t), p.getY(i), r * Math.cos(t) - radius);
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function lensShape() {
  // Pantalla ancha y plana arriba, esquinas bajas redondeadas y puente marcado (como Marea/Cumbre).
  const s = new Shape();
  s.moveTo(-7.0, 1.9);
  s.quadraticCurveTo(0, 2.3, 7.0, 1.9);
  s.bezierCurveTo(7.25, 1.2, 7.3, -0.4, 7.05, -1.2);
  s.bezierCurveTo(6.8, -1.95, 6.1, -2.25, 5.2, -2.3);
  s.lineTo(2.6, -2.3);
  s.bezierCurveTo(1.9, -2.3, 1.6, -2.0, 1.4, -1.5);
  s.bezierCurveTo(1.1, -0.75, 0.6, -0.55, 0, -0.55);
  s.bezierCurveTo(-0.6, -0.55, -1.1, -0.75, -1.4, -1.5);
  s.bezierCurveTo(-1.6, -2.0, -1.9, -2.3, -2.6, -2.3);
  s.lineTo(-5.2, -2.3);
  s.bezierCurveTo(-6.1, -2.25, -6.8, -1.95, -7.05, -1.2);
  s.bezierCurveTo(-7.3, -0.4, -7.25, 1.2, -7.0, 1.9);
  return s;
}

/** Dibuja la silueta de la lente en un canvas para usarla como máscara (alphaMap). */
function lensMask(w = 1024, h = 416) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  // Espacio de la lente: x ∈ [-7.5, 7.5], y ∈ [-3.05, 3.05] (y hacia arriba)
  g.setTransform(w / 15, 0, 0, -h / 6.1, w / 2, h / 2);
  const pts = lensShape().getPoints(64);
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.closePath();
  g.fillStyle = '#fff'; g.fill();
  const t = new CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

/** Corona de la marca como textura (para la lente). */
function crownTexture(svgUrl: string, onReady: () => void) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const t = new CanvasTexture(c);
  const img = new Image();
  img.onload = () => {
    const g = c.getContext('2d')!;
    g.drawImage(img, 28, 28, 200, 190);
    t.needsUpdate = true;
    onReady();
  };
  img.src = svgUrl;
  return t;
}

function browShape() {
  const s = new Shape();
  s.moveTo(-7.25, 1.78);
  s.quadraticCurveTo(0, 2.18, 7.25, 1.78);
  s.lineTo(7.2, 2.2);
  s.quadraticCurveTo(0, 2.62, -7.2, 2.2);
  s.closePath();
  return s;
}

function noseShape() {
  const s = new Shape();
  s.moveTo(-1.2, -1.3);
  s.bezierCurveTo(-0.9, -0.55, -0.5, -0.42, 0, -0.42);
  s.bezierCurveTo(0.5, -0.42, 0.9, -0.55, 1.2, -1.3);
  s.lineTo(1.45, -2.1);
  s.lineTo(1.0, -2.15);
  s.bezierCurveTo(0.75, -1.2, 0.4, -0.8, 0, -0.8);
  s.bezierCurveTo(-0.4, -0.8, -0.75, -1.2, -1.0, -2.15);
  s.lineTo(-1.45, -2.1);
  s.closePath();
  return s;
}

function templeShape() {
  // Varilla vista de lado: más alta junto a la bisagra y fina hacia la punta.
  const s = new Shape();
  s.moveTo(0, 0.42);
  s.bezierCurveTo(4, 0.36, 8, 0.2, 11.2, 0.12);
  s.quadraticCurveTo(12.9, 0.05, 13.6, -0.95);
  s.lineTo(13.25, -1.15);
  s.quadraticCurveTo(12.6, -0.3, 11.2, -0.2);
  s.bezierCurveTo(8, -0.15, 4, -0.2, 0, -0.32);
  s.closePath();
  return s;
}

export function mountTurntable(canvas: HTMLCanvasElement, initial: Look) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const key = new DirectionalLight(0xffffff, 1.4);
  key.position.set(6, 10, 12);
  scene.add(key);

  const frameMat = new MeshPhysicalMaterial({ color: new Color(initial.frame), roughness: 0.62, metalness: 0.0, clearcoat: 0.25, clearcoatRoughness: 0.5 });
  const lensMat = new MeshPhysicalMaterial({
    color: new Color(initial.lens), roughness: 0.06, metalness: initial.lensMetal, transparent: true, opacity: initial.lensOpacity,
    iridescence: 0.35, iridescenceIOR: 1.6, clearcoat: 1, clearcoatRoughness: 0.04, side: 2,
  });
  const padMat = new MeshPhysicalMaterial({ color: new Color('#2a2c30'), roughness: 0.9 });

  const glasses = new Group();
  // Lente: malla densa curvada (para que la curva salga suave) recortada con la silueta.
  const lensGeo = new PlaneGeometry(15, 6.1, 180, 72);
  {
    const p = lensGeo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.1 - 0.03 * p.getY(i) * p.getY(i));
  }
  lensMat.alphaMap = lensMask();
  lensMat.alphaTest = 0.5;
  const lens = new Mesh(bend(lensGeo), lensMat);
  const brow = new Mesh(bend(new ExtrudeGeometry(browShape(), { depth: 0.38, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 4, curveSegments: 64 })), frameMat);
  brow.position.z = -0.05;
  const nose = new Mesh(bend(new ExtrudeGeometry(noseShape(), { depth: 0.5, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 24 })), padMat);
  nose.position.z = -0.55;
  glasses.add(lens, brow, nose);

  // Corona sobre la lente, como en las GOCHIO reales (arriba a la izquierda).
  const crownMat = new MeshPhysicalMaterial({ color: new Color('#e9eef3'), roughness: 0.3, metalness: 0.6, transparent: true });
  crownMat.alphaMap = crownTexture(CROWN_URL, () => render());
  crownMat.alphaTest = 0.4;
  const crownGeo = new PlaneGeometry(0.95, 0.95, 8, 8);
  crownGeo.translate(-4.7, 1.0, 0.1 - 0.03 * 1.0 + 0.05);
  glasses.add(new Mesh(bend(crownGeo), crownMat));

  const tGeo = new ExtrudeGeometry(templeShape(), { depth: 0.2, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 4, curveSegments: 32 });
  const theta = 7.2 / R;
  for (const side of [-1, 1]) {
    const t = new Mesh(tGeo, frameMat);
    t.rotation.y = side === 1 ? Math.PI / 2 + 0.05 : Math.PI / 2 - 0.05;
    t.position.set(side * (R * Math.sin(theta)) - (side === 1 ? 0.2 : 0), 1.92, R * Math.cos(theta) - R + 0.1);
    if (side === -1) t.position.x += 0.0;
    glasses.add(t);
  }

  const pivot = new Group();
  glasses.position.set(0, 0, 4.6);
  pivot.add(glasses);
  scene.add(pivot);

  const camera = new PerspectiveCamera(26, 1, 0.1, 200);

  const START = { rot: -0.62, dist: 46, y: 2.2, tilt: 0.1 };
  const END = { rot: -0.62 + Math.PI * 2, dist: 29, y: 1.4, tilt: 0.04 };
  let state = { ...START };

  function place() {
    pivot.rotation.y = state.rot;
    pivot.rotation.x = state.tilt;
    camera.position.set(0, state.y, state.dist);
    camera.lookAt(0, 0, 0);
  }

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // En móvil (vertical) alejamos un poco para que quepa la gafa entera.
    camera.zoom = Math.min(1, (w / h) / 1.75);
    camera.updateProjectionMatrix();
    render();
  }

  function render() {
    place();
    renderer.render(scene, camera);
  }

  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);
  let raf = 0;

  function play(duration = 3400, from = START, to = END) {
    cancelAnimationFrame(raf);
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / duration);
      const r = ease(k);
      const d = easeOut(k);
      state = {
        rot: from.rot + (to.rot - from.rot) * r,
        dist: from.dist + (to.dist - from.dist) * d,
        y: from.y + (to.y - from.y) * d,
        tilt: from.tilt + (to.tilt - from.tilt) * d,
      };
      render();
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  function setLook(l: Look, spin = true) {
    frameMat.color.set(l.frame);
    lensMat.color.set(l.lens);
    lensMat.metalness = l.lensMetal;
    lensMat.opacity = l.lensOpacity;
    if (spin) {
      const from = { ...state, rot: state.rot % (Math.PI * 2) };
      play(1500, from, { ...END, rot: from.rot + Math.PI * 2 });
    } else render();
  }

  function showEnd() {
    state = { ...END };
    render();
  }

  // Arrastrar para girarla a mano (ratón o dedo). En vertical, el dedo sigue haciendo scroll.
  let drag: { x: number; y: number; id: number } | null = null;
  let vel = 0;
  let last = 0;
  const TILT_MIN = -0.35;
  const TILT_MAX = 0.55;
  canvas.style.touchAction = 'pan-y';
  canvas.addEventListener('pointerdown', (e) => {
    cancelAnimationFrame(raf);
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    vel = 0;
    last = performance.now();
    canvas.setPointerCapture(e.pointerId);
    canvas.dataset.dragging = '';
    if (state.dist > END.dist + 0.5) state = { ...state, dist: END.dist, y: END.y };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    const now = performance.now();
    const dt = Math.max(1, now - last);
    last = now;
    const k = 0.0085;
    state.rot += dx * k;
    vel = (dx * k) / dt;
    if (e.pointerType === 'mouse') state.tilt = Math.min(TILT_MAX, Math.max(TILT_MIN, state.tilt + dy * 0.005));
    render();
  });
  const release = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    delete canvas.dataset.dragging;
    // Inercia: sigue girando un poco y se frena sola.
    let v = vel * 16;
    const glide = () => {
      if (Math.abs(v) < 0.0005) return;
      state.rot += v;
      v *= 0.94;
      render();
      raf = requestAnimationFrame(glide);
    };
    raf = requestAnimationFrame(glide);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  new ResizeObserver(resize).observe(canvas);
  resize();
  return { play: () => play(), setLook, showEnd };
}
