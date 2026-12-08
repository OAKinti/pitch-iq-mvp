/**
 * three.js engine for the web frame viewer. Imported only by FrameViewer3D.web.tsx.
 * Owns the renderer, scene, controls, animation loop and full disposal.
 */
import {
  ACESFilmicToneMapping,
  Box3,
  Color,
  DirectionalLight,
  HemisphereLight,
  Material,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Texture,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { colors } from '../../theme/tokens';
import { getColorway, PART_NAMES, type ColorwayId, type PartName } from './config';

export interface FrameEngineOptions {
  container: HTMLElement;
  modelUrl: string;
  initialColorway: ColorwayId;
  onReady: () => void;
  onError: (reason: string) => void;
}

export interface FrameEngine {
  setColorway: (id: ColorwayId) => void;
  setExploded: (exploded: boolean) => void;
  setHotspotsVisible: (visible: boolean) => void;
  setHotspotElement: (id: string, el: HTMLElement | null) => void;
  resetView: () => void;
  dispose: () => void;
}

const MAX_PIXEL_RATIO = 2;
const IDLE_RESUME_MS = 3500;
const EXPLODE_OFFSETS: Record<PartName, [number, number, number]> = {
  front: [0, 0, 0.35],
  arm_left: [0.8, 0.05, -0.15],
  arm_right: [-0.8, 0.05, -0.15],
  band_left: [0.55, -0.35, -0.75],
  band_right: [-0.1, -0.4, -1.05],
};

export function supportsWebGL(): boolean {
  try {
    if (typeof document === 'undefined') return false;
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

interface Anchor {
  point: Vector3;
  normal: Vector3;
}

export function createFrameEngine(opts: FrameEngineOptions): FrameEngine {
  const { container } = opts;
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.setClearColor(new Color(colors.bg), 0);
  const canvas = renderer.domElement;
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.setAttribute('data-testid', 'frame-viewer-canvas');
  container.appendChild(canvas);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTarget = pmrem.fromScene(room, 0.04);
  const envTexture: Texture = envTarget.texture;
  room.traverse((child) => {
    const m = child as Mesh;
    if (!m.isMesh) return;
    (m.geometry as BufferGeometry).dispose();
    (m.material as Material).dispose();
  });
  scene.environment = envTexture;
  scene.environmentIntensity = 0.55;

  const camera = new PerspectiveCamera(32, 1, 0.1, 50);
  const homePosition = new Vector3(2.9, 0.9, 3.6);
  camera.position.copy(homePosition);

  // Studio lighting: soft key (casts the contact shadow), cyan rim from behind, low fill.
  const key = new DirectionalLight(colors.white, 2.2);
  key.position.set(2.5, 4, 3);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 6;
  key.shadow.bias = -0.0005;
  const shadowCam = key.shadow.camera;
  shadowCam.left = -2.5;
  shadowCam.right = 2.5;
  shadowCam.top = 2.5;
  shadowCam.bottom = -2.5;
  const rim = new DirectionalLight(colors.telemetry, 2.4);
  rim.position.set(-3, 1.5, -3.5);
  const fill = new HemisphereLight(colors.textPrimary, colors.bg, 0.35);
  scene.add(key, rim, fill);

  const ground = new Mesh(new PlaneGeometry(14, 14), new ShadowMaterial({ opacity: 0.38 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 2.4;
  controls.maxDistance = 9;
  controls.minPolarAngle = 0.2;
  controls.maxPolarAngle = Math.PI / 2 - 0.05;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.1;

  const parts = new Map<PartName, Object3D>();
  const basePositions = new Map<PartName, Vector3>();
  const materials = new Map<PartName, MeshStandardMaterial>();
  const anchors = new Map<string, Anchor>();
  const hotspotEls = new Map<string, HTMLElement>();
  let hotspotsVisible = true;
  let colorwayId = opts.initialColorway;
  let exploded = false;
  let explodeT = 0;
  let disposed = false;
  let ready = false;
  let raf = 0;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let envRoot: Object3D | null = null;

  function applyColorway(): void {
    const cw = getColorway(colorwayId);
    for (const name of PART_NAMES) {
      const mat = materials.get(name);
      if (!mat) continue;
      mat.color.set(cw.parts[name]);
      mat.roughness = cw.roughness;
      mat.metalness = cw.metalness;
    }
  }

  function computeAnchors(root: Object3D): void {
    const box = (name: PartName): Box3 => new Box3().setFromObject(parts.get(name) ?? root);
    const front = box('front');
    const armL = box('arm_left');
    const armR = box('arm_right');
    const bandR = box('band_right');
    const fc = front.getCenter(new Vector3());
    anchors.set('side', {
      point: new Vector3(front.max.x, fc.y, (front.min.z + front.max.z) / 2),
      normal: new Vector3(1, 0, 0),
    });
    anchors.set('arms', {
      point: new Vector3(armL.max.x, armL.getCenter(new Vector3()).y, armL.max.z),
      normal: new Vector3(1, 0, 0.3),
    });
    anchors.set('nose', {
      point: new Vector3(0, front.min.y + (front.max.y - front.min.y) * 0.3, front.max.z),
      normal: new Vector3(0, 0, 1),
    });
    anchors.set('band', { point: new Vector3(bandR.getCenter(new Vector3()).x, bandR.max.y, bandR.min.z), normal: new Vector3(0, 0.4, -1) });
    anchors.set('pod', {
      point: new Vector3(armR.min.x, armR.getCenter(new Vector3()).y, armR.getCenter(new Vector3()).z),
      normal: new Vector3(-1, 0, 0),
    });
  }

  function setSize(): void {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setPixelRatio(Math.min(typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keep the whole model in frame on narrow (portrait) containers.
    camera.fov = camera.aspect < 1 ? 44 : 32;
    camera.updateProjectionMatrix();
  }

  const tmp = new Vector3();
  const toCam = new Vector3();
  function updateHotspots(): void {
    if (!ready) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    for (const [id, el] of hotspotEls) {
      const a = anchors.get(id);
      if (!a || !hotspotsVisible) {
        el.style.opacity = '0';
        continue;
      }
      tmp.copy(a.point);
      const part = id === 'side' ? 'front' : id === 'arms' ? 'arm_left' : id === 'nose' ? 'front' : id === 'band' ? 'band_right' : 'arm_right';
      const off = basePositions.get(part);
      const cur = parts.get(part)?.position;
      if (off && cur) tmp.add(cur).sub(off);
      toCam.copy(camera.position).sub(tmp).normalize();
      const facing = toCam.dot(a.normal.clone().normalize());
      tmp.project(camera);
      const x = (tmp.x * 0.5 + 0.5) * w;
      const y = (-tmp.y * 0.5 + 0.5) * h;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.style.opacity = facing > 0.15 ? '1' : '0';
    }
  }

  function frame(): void {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const target = exploded ? 1 : 0;
    if (Math.abs(target - explodeT) > 0.0005) {
      explodeT += (target - explodeT) * 0.12;
      for (const name of PART_NAMES) {
        const obj = parts.get(name);
        const base = basePositions.get(name);
        if (!obj || !base) continue;
        const o = EXPLODE_OFFSETS[name];
        obj.position.set(base.x + o[0] * explodeT, base.y + o[1] * explodeT, base.z + o[2] * explodeT);
      }
    }
    controls.update();
    renderer.render(scene, camera);
    updateHotspots();
  }

  function pauseAutoRotate(): void {
    controls.autoRotate = false;
    if (idleTimer) clearTimeout(idleTimer);
  }
  function resumeAutoRotateSoon(): void {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      controls.autoRotate = true;
    }, IDLE_RESUME_MS);
  }
  function resetView(): void {
    camera.position.copy(homePosition);
    controls.target.set(0, 0, 0);
    controls.update();
    controls.autoRotate = true;
  }
  const onDouble = (): void => resetView();
  const onContextLost = (e: Event): void => {
    e.preventDefault();
    opts.onError('webgl-context-lost');
  };
  controls.addEventListener('start', pauseAutoRotate);
  controls.addEventListener('end', resumeAutoRotateSoon);
  canvas.addEventListener('dblclick', onDouble);
  canvas.addEventListener('webglcontextlost', onContextLost);

  let observer: ResizeObserver | null = null;
  const onWindowResize = (): void => setSize();
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(setSize);
    observer.observe(container);
  } else {
    window.addEventListener('resize', onWindowResize);
  }
  setSize();

  new GLTFLoader().load(
    opts.modelUrl,
    (gltf) => {
      const root = gltf.scene;
      if (disposed) {
        root.traverse((child) => {
          const m = child as Mesh;
          if (!m.isMesh) return;
          (m.geometry as BufferGeometry).dispose();
          (m.material as Material).dispose();
        });
        return;
      }
      for (const name of PART_NAMES) {
        const obj = root.getObjectByName(name);
        if (obj) {
          parts.set(name, obj);
          basePositions.set(name, obj.position.clone());
        }
      }
      if (parts.size === 0) {
        opts.onError('model-missing-parts');
        return;
      }
      const sharedBox = new Box3().setFromObject(root);
      ground.position.y = sharedBox.min.y - 0.02;
      root.traverse((child) => {
        const m = child as Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.receiveShadow = true;
        const owner = PART_NAMES.find((n) => {
          let p: Object3D | null = m;
          while (p) {
            if (p === parts.get(n)) return true;
            p = p.parent;
          }
          return false;
        });
        const mat = new MeshStandardMaterial({ envMapIntensity: 1 });
        (m.material as Material).dispose();
        m.material = mat;
        if (owner) materials.set(owner, mat);
      });
      computeAnchors(root);
      applyColorway();
      scene.add(root);
      envRoot = root;
      ready = true;
      opts.onReady();
    },
    undefined,
    (err) => {
      if (disposed) return;
      opts.onError(err instanceof Error ? err.message : 'model-load-failed');
    },
  );
  raf = requestAnimationFrame(frame);

  return {
    setColorway(id) {
      colorwayId = id;
      applyColorway();
    },
    setExploded(next) {
      exploded = next;
    },
    setHotspotsVisible(v) {
      hotspotsVisible = v;
    },
    setHotspotElement(id, el) {
      if (el) hotspotEls.set(id, el);
      else hotspotEls.delete(id);
    },
    resetView,
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      if (idleTimer) clearTimeout(idleTimer);
      controls.removeEventListener('start', pauseAutoRotate);
      controls.removeEventListener('end', resumeAutoRotateSoon);
      canvas.removeEventListener('dblclick', onDouble);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      observer?.disconnect();
      window.removeEventListener('resize', onWindowResize);
      controls.dispose();
      envRoot?.traverse((child) => {
        const m = child as Mesh;
        if (!m.isMesh) return;
        (m.geometry as BufferGeometry).dispose();
        (m.material as Material).dispose();
      });
      ground.geometry.dispose();
      (ground.material as Material).dispose();
      envTexture.dispose();
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
