import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {
  Box,
  Camera,
  ChevronDown,
  ChevronUp,
  Copy,
  ImagePlus,
  Layers,
  Move,
  Plus,
  RotateCw,
  Scale,
  Trash2,
} from 'lucide-react';
import {
  CAD3D_CATALOG,
  CAD3D_MATERIALS,
  createSample3DScene,
  type Cad3DMaterialKind,
  type Cad3DObject,
  type Cad3DObjectKind,
  type Cad3DVisualStyle,
} from '../types/cad3d';
import type {NetPlan} from '../types/net';
import {getMetersPerPx} from '../utils/units';
import {getProceduralMaterialTexture} from '../utils/cad3dTextures';

interface Cad3DWorkspaceProps {
  plan: NetPlan;
  onUpdateObjects3D: (objects: Cad3DObject[], summary: string) => void;
  readOnly?: boolean;
}

type DockTab = 'create' | 'extrude' | 'edit' | 'view' | 'style';
type GizmoMode = 'translate' | 'rotate' | 'scale';

const BG_COLOR = 0x161b24;

// Pre-allocated math helpers outside render loop
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _rayHit = new THREE.Vector3();
const _ndc = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function makePbrMaterial(
  colorHex: string,
  kind: Cad3DMaterialKind,
  visualStyle: Cad3DVisualStyle,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  overrideRoughness?: number,
  overrideMetalness?: number
): THREE.Material {
  const matMeta = CAD3D_MATERIALS.find((m) => m.id === kind) ?? CAD3D_MATERIALS[0];
  const color = new THREE.Color(colorHex);

  if (visualStyle === 'wireframe') {
    return new THREE.MeshBasicMaterial({color, wireframe: true});
  }
  if (visualStyle === 'xray') {
    return new THREE.MeshStandardMaterial({
      color,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      roughness: 0.35,
      metalness: 0.2,
    });
  }

  const map = getProceduralMaterialTexture(kind, maxAnisotropy);
  if (kind === 'glass') {
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      ior: 1.52,
      transmission: isSoftwareGl ? 0 : 0.72,
      transparent: true,
      opacity: isSoftwareGl ? 0.38 : 0.92,
      depthWrite: false,
    });
  }

  return new THREE.MeshStandardMaterial({
    color,
    map: map ?? undefined,
    roughness: overrideRoughness ?? matMeta.roughness,
    metalness: overrideMetalness ?? matMeta.metalness,
  });
}

function addEdgeOverlay(group: THREE.Group, edgeColor = 0xe2e8f0, opacity = 0.45): void {
  const lineMat = new THREE.LineBasicMaterial({
    color: edgeColor,
    transparent: opacity < 1,
    opacity,
  });
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      if (m.userData.isEdgeOverlay) return;
      const edges = new THREE.EdgesGeometry(m.geometry, 26);
      const seg = new THREE.LineSegments(edges, lineMat);
      seg.userData.isEdgeOverlay = true;
      m.add(seg);
    }
  });
}

function disposeGroup(group: THREE.Object3D): void {
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh || (child as THREE.LineSegments).isLineSegments) {
      const obj = child as THREE.Mesh;
      obj.geometry?.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else if (mat) {
        mat.dispose();
      }
    }
  });
}

/**
 * Builds composite multi-part procedural 3D meshes seated flush at local y = 0.
 */
function build3DObjectGroup(
  data: Cad3DObject,
  visualStyle: Cad3DVisualStyle,
  selected: boolean,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): THREE.Group {
  const group = new THREE.Group();
  group.userData.cadId = data.id;
  group.position.set(data.position[0], data.position[1], data.position[2]);
  group.rotation.set(data.rotation[0], data.rotation[1], data.rotation[2]);
  group.scale.set(data.scale[0], data.scale[1], data.scale[2]);

  const [sx, sy, sz] = data.size;
  const mainMat = makePbrMaterial(data.color, data.material, visualStyle, maxAnisotropy, isSoftwareGl);
  const accentDark = makePbrMaterial('#334155', 'steel', visualStyle, maxAnisotropy, isSoftwareGl, 0.36, 0.88);
  const accentLight = makePbrMaterial('#e2e8f0', 'aluminum', visualStyle, maxAnisotropy, isSoftwareGl, 0.2, 0.9);
  const glassMat = makePbrMaterial('#38bdf8', 'glass', visualStyle, maxAnisotropy, isSoftwareGl);

  const addMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = !isSoftwareGl && visualStyle !== 'wireframe';
    m.receiveShadow = !isSoftwareGl && visualStyle !== 'wireframe';
    m.userData.cadId = data.id;
    group.add(m);
    return m;
  };

  if (data.kind === 'box' || data.kind === 'extrude_rect') {
    addMesh(new THREE.BoxGeometry(sx, sy, sz), mainMat, 0, sy / 2, 0);
  } else if (data.kind === 'cylinder') {
    addMesh(new THREE.CylinderGeometry(sx / 2, sx / 2, sy, 32), mainMat, 0, sy / 2, 0);
  } else if (data.kind === 'sphere') {
    addMesh(new THREE.SphereGeometry(sx / 2, 32, 20), mainMat, 0, sx / 2, 0);
  } else if (data.kind === 'cone') {
    addMesh(new THREE.ConeGeometry(sx / 2, sy, 32), mainMat, 0, sy / 2, 0);
  } else if (data.kind === 'torus') {
    const tube = Math.max(0.12, sy * 0.34);
    const radius = Math.max(0.4, sx * 0.42);
    addMesh(new THREE.TorusGeometry(radius, tube, 20, 44), mainMat, 0, radius + tube, 0);
  } else if (data.kind === 'ibeam') {
    // 5-part structural steel I-beam
    const flH = sy * 0.16;
    const webW = Math.max(0.06, sz * 0.18);
    addMesh(new THREE.BoxGeometry(sx, flH, sz), mainMat, 0, flH / 2, 0);
    addMesh(new THREE.BoxGeometry(sx, sy - flH * 2, webW), accentDark, 0, sy / 2, 0);
    addMesh(new THREE.BoxGeometry(sx, flH, sz), mainMat, 0, sy - flH / 2, 0);
    addMesh(new THREE.BoxGeometry(0.08, sy, sz * 1.04), accentLight, -sx / 2 + 0.04, sy / 2, 0);
    addMesh(new THREE.BoxGeometry(0.08, sy, sz * 1.04), accentLight, sx / 2 - 0.04, sy / 2, 0);
  } else if (data.kind === 'tank') {
    // 9-part industrial tank/silo with legs, rings, dome & hatch
    const r = sx / 2;
    const legH = sy * 0.24;
    const bodyH = sy * 0.62;
    addMesh(new THREE.CylinderGeometry(r * 1.05, r * 1.05, 0.12, 32), accentDark, 0, 0.06, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      addMesh(
        new THREE.CylinderGeometry(r * 0.09, r * 0.11, legH, 12),
        accentDark,
        Math.cos(a) * r * 0.72,
        legH / 2,
        Math.sin(a) * r * 0.72
      );
    }
    addMesh(new THREE.CylinderGeometry(r, r, bodyH, 32), mainMat, 0, legH + bodyH / 2, 0);
    addMesh(new THREE.TorusGeometry(r * 1.01, 0.05, 10, 32), accentDark, 0, legH + 0.04, 0, Math.PI / 2);
    addMesh(new THREE.TorusGeometry(r * 1.01, 0.05, 10, 32), accentDark, 0, legH + bodyH - 0.04, 0, Math.PI / 2);
    addMesh(new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), accentLight, 0, legH + bodyH, 0);
    addMesh(new THREE.CylinderGeometry(r * 0.22, r * 0.22, 0.22, 16), accentDark, 0, legH + bodyH + r * 0.92, 0);
  } else if (data.kind === 'shed') {
    // 9-part industrial warehouse / technical building
    const slabH = 0.22;
    const wallH = sy * 0.68;
    const roofPeak = sy * 0.28;
    addMesh(new THREE.BoxGeometry(sx + 0.4, slabH, sz + 0.4), accentDark, 0, slabH / 2, 0);
    addMesh(new THREE.BoxGeometry(sx, wallH, sz), mainMat, 0, slabH + wallH / 2, 0);

    // Gable roof via ExtrudeGeometry
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-sz / 2 - 0.28, 0);
    roofShape.lineTo(0, roofPeak);
    roofShape.lineTo(sz / 2 + 0.28, 0);
    roofShape.lineTo(sz / 2 + 0.28, -0.14);
    roofShape.lineTo(0, roofPeak - 0.14);
    roofShape.lineTo(-sz / 2 - 0.28, -0.14);
    roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, {depth: sx + 0.36, bevelEnabled: false});
    roofGeo.rotateY(Math.PI / 2);
    roofGeo.translate(-(sx + 0.36) / 2, slabH + wallH, 0);
    addMesh(roofGeo, accentDark, 0, 0, 0);

    // Roll-up steel door
    addMesh(new THREE.BoxGeometry(sx * 0.32, wallH * 0.72, 0.12), accentLight, -sx * 0.2, slabH + wallH * 0.36, sz / 2 + 0.04);
    // Clerestory glass windows
    addMesh(new THREE.BoxGeometry(sx * 0.22, wallH * 0.28, 0.1), glassMat, sx * 0.25, slabH + wallH * 0.64, sz / 2 + 0.04);
    addMesh(new THREE.BoxGeometry(0.1, wallH * 0.28, sz * 0.46), glassMat, sx / 2 + 0.03, slabH + wallH * 0.64, 0);
    // Door frame accent
    addMesh(new THREE.BoxGeometry(sx * 0.35, 0.12, 0.18), accentDark, -sx * 0.2, slabH + wallH * 0.72, sz / 2 + 0.05);
  } else if (data.kind === 'stairs') {
    const steps = 8;
    const stepH = sy / steps;
    const stepD = sz / steps;
    for (let i = 0; i < steps; i++) {
      addMesh(
        new THREE.BoxGeometry(sx, stepH * 0.35, stepD * 1.08),
        mainMat,
        0,
        stepH * (i + 0.8),
        -sz / 2 + stepD * (i + 0.5)
      );
    }
    const diagLen = Math.hypot(sy, sz);
    const pitch = Math.atan2(sy, sz);
    addMesh(new THREE.BoxGeometry(0.08, 0.18, diagLen), accentDark, -sx / 2 + 0.04, sy / 2, 0, -pitch, 0, 0);
    addMesh(new THREE.BoxGeometry(0.08, 0.18, diagLen), accentDark, sx / 2 - 0.04, sy / 2, 0, -pitch, 0, 0);
    // Handrail posts & rails
    for (const side of [-1, 1]) {
      const px = side * (sx / 2 - 0.04);
      addMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), accentLight, px, 0.45, -sz / 2 + 0.1);
      addMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), accentLight, px, sy + 0.45, sz / 2 - 0.1);
      addMesh(new THREE.CylinderGeometry(0.035, 0.035, diagLen, 8), accentLight, px, sy / 2 + 0.9, 0, Math.PI / 2 - pitch, 0, 0);
    }
  } else if (data.kind === 'extrude_poly' && data.footprint && data.footprint.length >= 3) {
    const shape = new THREE.Shape();
    shape.moveTo(data.footprint[0].x, -data.footprint[0].y);
    for (let i = 1; i < data.footprint.length; i++) {
      shape.lineTo(data.footprint[i].x, -data.footprint[i].y);
    }
    shape.closePath();
    const h = Math.max(0.2, data.extrudeHeight ?? sy);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: h,
      bevelEnabled: true,
      bevelThickness: Math.min(0.08, h * 0.06),
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    geo.rotateX(-Math.PI / 2);
    addMesh(geo, mainMat, 0, 0, 0);
  } else {
    addMesh(new THREE.BoxGeometry(sx, sy, sz), mainMat, 0, sy / 2, 0);
  }

  if (visualStyle === 'shaded_edges' || selected) {
    addEdgeOverlay(group, selected ? 0x38bdf8 : 0x0f172a, selected ? 0.95 : 0.48);
  }

  return group;
}

export const Cad3DWorkspace: React.FC<Cad3DWorkspaceProps> = ({
  plan,
  onUpdateObjects3D,
  readOnly = false,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const objects = useMemo<Cad3DObject[]>(
    () => (plan.objects3d && plan.objects3d.length > 0 ? plan.objects3d : createSample3DScene()),
    [plan.objects3d]
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dockTab, setDockTab] = useState<DockTab>('create');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('translate');
  const [visualStyle, setVisualStyle] = useState<Cad3DVisualStyle>('shaded_edges');
  const [extrudeHeight, setExtrudeHeight] = useState(2.2);
  const [showCrosshair3D, setShowCrosshair3D] = useState(true);
  const [crosshairScreen, setCrosshairScreen] = useState<{x: number; y: number; visible: boolean}>({
    x: 0,
    y: 0,
    visible: false,
  });
  const [toast, setToast] = useState<string | null>(null);
  const [refMode, setRefMode] = useState<'none' | 'plan2d' | 'image'>('none');
  const [refImageUrl, setRefImageUrl] = useState<string | null>(null);
  const [refOpacity, setRefOpacity] = useState(0.75);
  const [refScale, setRefScale] = useState(14);
  const refInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((p) => (p === msg ? null : p)), 2600);
  }, []);

  // Refs for stable WebGL lifecycle
  const objectsRef = useRef(objects);
  objectsRef.current = objects;
  const onUpdateRef = useRef(onUpdateObjects3D);
  onUpdateRef.current = onUpdateObjects3D;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;

  const sceneCtxRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    transform: TransformControls;
    modelsGroup: THREE.Group;
    refGroup: THREE.Group;
    requestRender: () => void;
    isSoftwareGl: boolean;
    maxAniso: number;
    animateCameraTo: (pos: [number, number, number], target: [number, number, number]) => void;
  } | null>(null);

  // Initialize Three.js scene ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(200, container.clientHeight);
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(BG_COLOR);
    scene.fog = new THREE.Fog(BG_COLOR, 26, 72);

    // Procedural Studio Environment Map on EVERY device
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 200);
    camera.position.set(11, 8.5, 12);

    // Balanced 3-point warm/cool studio rig
    const hemi = new THREE.HemisphereLight(0xb8d4f2, 0x262f3d, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
    keyLight.position.set(12, 18, 10);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -18;
    keyLight.shadow.camera.right = 18;
    keyLight.shadow.camera.top = 18;
    keyLight.shadow.camera.bottom = -18;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.65);
    rimLight.position.set(-14, 8, -12);
    scene.add(rimLight);

    // Ground plane for soft shadows & raycast reference (polygonOffset avoids Z-fighting)
    const groundGeo = new THREE.PlaneGeometry(140, 140);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x1a202c,
      roughness: 0.96,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.01;
    ground.receiveShadow = !isSoftwareGl;
    scene.add(ground);

    // AutoCAD-style technical grid
    const gridHelper = new THREE.GridHelper(48, 48, 0x3b485e, 0x252e3d);
    gridHelper.position.y = 0.002;
    scene.add(gridHelper);

    // Origin XYZ axes (Red X, Green Y/Z, Blue vertical)
    const axisGroup = new THREE.Group();
    const axisLen = 2.6;
    const mkAxis = (end: [number, number, number], col: number) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0.015, 0),
        new THREE.Vector3(end[0], end[1], end[2]),
      ]);
      return new THREE.Line(geo, new THREE.LineBasicMaterial({color: col}));
    };
    axisGroup.add(mkAxis([axisLen, 0.015, 0], 0xef4444));
    axisGroup.add(mkAxis([0, axisLen, 0], 0x818cf8));
    axisGroup.add(mkAxis([0, 0.015, -axisLen], 0x4ade80));
    scene.add(axisGroup);

    const refGroup = new THREE.Group();
    scene.add(refGroup);

    const modelsGroup = new THREE.Group();
    scene.add(modelsGroup);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minDistance = 2;
    controls.maxDistance = 60;
    controls.target.set(0.6, 1.2, 0);

    const transform = new TransformControls(camera, renderer.domElement);
    transform.setSize(0.8);
    scene.add(transform.getHelper());

    // On-demand render scheduler with software-WebGL pacing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let camTransitionActive = false;
    let lastTransitionMs = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTransitionMs) / 1000);
        lastTransitionMs = now;

        if (camTransitionActive) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, 7, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, 7, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, 7, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, 7, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, 7, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, 7, dt);
          if (
            camera.position.distanceTo(_targetPos) < 0.03 &&
            controls.target.distanceTo(_targetLook) < 0.03
          ) {
            camera.position.copy(_targetPos);
            controls.target.copy(_targetLook);
            camTransitionActive = false;
          } else {
            renderDirty = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    const animateCameraTo = (pos: [number, number, number], target: [number, number, number]) => {
      _targetPos.set(pos[0], pos[1], pos[2]);
      _targetLook.set(target[0], target[1], target[2]);
      if (isSoftwareGl) {
        camera.position.copy(_targetPos);
        controls.target.copy(_targetLook);
        camTransitionActive = false;
      } else {
        camTransitionActive = true;
        lastTransitionMs = performance.now();
      }
      requestRender();
    };

    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      camTransitionActive = false;
    });

    transform.addEventListener('dragging-changed', (ev) => {
      controls.enabled = !ev.value;
      if (!ev.value && transform.object) {
        const obj = transform.object;
        const cid = obj.userData.cadId as string | undefined;
        if (cid && !readOnlyRef.current) {
          const nextList = objectsRef.current.map((it) =>
            it.id === cid
              ? {
                  ...it,
                  position: [
                    Number(obj.position.x.toFixed(2)),
                    Number(Math.max(0, obj.position.y).toFixed(2)),
                    Number(obj.position.z.toFixed(2)),
                  ] as [number, number, number],
                  rotation: [
                    Number(obj.rotation.x.toFixed(3)),
                    Number(obj.rotation.y.toFixed(3)),
                    Number(obj.rotation.z.toFixed(3)),
                  ] as [number, number, number],
                  scale: [
                    Number(Math.max(0.15, obj.scale.x).toFixed(2)),
                    Number(Math.max(0.15, obj.scale.y).toFixed(2)),
                    Number(Math.max(0.15, obj.scale.z).toFixed(2)),
                  ] as [number, number, number],
                }
              : it
          );
          onUpdateRef.current(nextList, 'Transformó sólido 3D');
        }
      }
      requestRender();
    });
    transform.addEventListener('change', requestRender);

    // Click picking raycaster (throttled away from pointermove drag)
    const raycaster = new THREE.Raycaster();
    let downPos = {x: 0, y: 0};

    const onPointerDown = (e: PointerEvent) => {
      downPos = {x: e.clientX, y: e.clientY};
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) return;
      if (e.button !== 0 || transform.dragging) return;
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_ndc, camera);
      const hits = raycaster.intersectObjects(modelsGroup.children, true);
      const found = hits.find((h) => !h.object.userData.isEdgeOverlay && h.object.userData.cadId);
      if (found) {
        setSelectedId(found.object.userData.cadId as string);
        setDockTab('edit');
      } else {
        raycaster.ray.intersectPlane(_groundPlane, _rayHit);
        setSelectedId(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(200, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    sceneCtxRef.current = {
      scene,
      camera,
      renderer,
      controls,
      transform,
      modelsGroup,
      refGroup,
      requestRender,
      isSoftwareGl,
      maxAniso,
      animateCameraTo,
    };

    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      transform.detach();
      transform.dispose();
      controls.dispose();
      disposeGroup(refGroup);
      disposeGroup(modelsGroup);
      groundGeo.dispose();
      groundMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneCtxRef.current = null;
    };
  }, []);

  // Render Reference Plan underlay (either active 2D CAD plan or uploaded PNG/JPG image) onto y = 0.008
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    disposeGroup(ctx.refGroup);

    if (refMode === 'none') {
      ctx.requestRender();
      return;
    }

    const mountPlane = (tex: THREE.Texture, aspect: number) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = ctx.maxAniso;
      const w = refScale;
      const h = refScale / Math.max(0.2, Math.min(5, aspect));
      const geo = new THREE.PlaneGeometry(w, h);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: refOpacity,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.008;
      ctx.refGroup.add(mesh);
      ctx.requestRender();
    };

    if (refMode === 'image' && refImageUrl) {
      let alive = true;
      const img = new Image();
      img.onload = () => {
        if (!alive) return;
        const tex = new THREE.Texture(img);
        tex.needsUpdate = true;
        mountPlane(tex, img.naturalWidth / Math.max(1, img.naturalHeight));
      };
      img.src = refImageUrl;
      return () => {
        alive = false;
      };
    }

    if (refMode === 'plan2d') {
      const ents = plan.entities ?? [];
      const size = 1024;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const c2 = canvas.getContext('2d');
      if (!c2) return;
      c2.fillStyle = '#07101c';
      c2.fillRect(0, 0, size, size);

      // Compute bounds of 2D plan entities
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const e of ents) {
        for (const p of e.points) {
          if (p.x < minX) minX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.x > maxX) maxX = p.x;
          if (p.y > maxY) maxY = p.y;
        }
      }
      if (!Number.isFinite(minX)) {
        c2.strokeStyle = '#38bdf8';
        c2.lineWidth = 2;
        c2.strokeRect(120, 120, size - 240, size - 240);
        c2.fillStyle = '#94a3b8';
        c2.font = '24px monospace';
        c2.textAlign = 'center';
        c2.fillText('Plano 2D vacío', size / 2, size / 2);
      } else {
        const span = Math.max(20, maxX - minX, maxY - minY);
        const pad = 64;
        const sc = (size - pad * 2) / span;
        const ox = pad + ((size - pad * 2) - (maxX - minX) * sc) / 2;
        const oy = pad + ((size - pad * 2) - (maxY - minY) * sc) / 2;
        const tx = (x: number) => ox + (x - minX) * sc;
        const ty = (y: number) => oy + (y - minY) * sc;

        for (const e of ents) {
          if (e.points.length === 0) continue;
          c2.strokeStyle = e.color || '#38bdf8';
          c2.lineWidth = 2.2;
          c2.beginPath();
          if (e.type === 'line' && e.points.length >= 2) {
            c2.moveTo(tx(e.points[0].x), ty(e.points[0].y));
            c2.lineTo(tx(e.points[1].x), ty(e.points[1].y));
            c2.stroke();
          } else if (e.type === 'polyline' && e.points.length >= 2) {
            c2.moveTo(tx(e.points[0].x), ty(e.points[0].y));
            for (let i = 1; i < e.points.length; i++) c2.lineTo(tx(e.points[i].x), ty(e.points[i].y));
            if (e.closed) c2.closePath();
            c2.stroke();
          } else if (e.type === 'rect' && e.points.length >= 2) {
            const [a, b] = e.points;
            c2.strokeRect(
              tx(Math.min(a.x, b.x)),
              ty(Math.min(a.y, b.y)),
              Math.abs(b.x - a.x) * sc,
              Math.abs(b.y - a.y) * sc
            );
          } else if (e.type === 'circle' && e.points.length >= 2) {
            const r = Math.hypot(e.points[1].x - e.points[0].x, e.points[1].y - e.points[0].y) * sc;
            c2.arc(tx(e.points[0].x), ty(e.points[0].y), Math.max(1, r), 0, Math.PI * 2);
            c2.stroke();
          }
        }
      }
      const tex = new THREE.CanvasTexture(canvas);
      mountPlane(tex, 1);
    }
  }, [refMode, refImageUrl, refOpacity, refScale, plan.entities]);

  // Rebuild 3D meshes whenever objects, selection, or visualStyle change
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    const {modelsGroup, transform, maxAniso, isSoftwareGl, requestRender} = ctx;

    transform.detach();
    while (modelsGroup.children.length > 0) {
      const child = modelsGroup.children[0];
      modelsGroup.remove(child);
      disposeGroup(child);
    }

    let selectedGroup: THREE.Group | null = null;
    for (const item of objects) {
      const g = build3DObjectGroup(item, visualStyle, item.id === selectedId, maxAniso, isSoftwareGl);
      modelsGroup.add(g);
      if (item.id === selectedId) selectedGroup = g;
    }

    if (selectedGroup && !readOnly) {
      transform.setMode(gizmoMode);
      transform.attach(selectedGroup);
    }

    requestRender();
  }, [objects, selectedId, visualStyle, gizmoMode, readOnly]);

  const selectedObj = useMemo(
    () => objects.find((o) => o.id === selectedId) ?? null,
    [objects, selectedId]
  );

  const handleAddObject = (kind: Cad3DObjectKind) => {
    if (readOnly) return;
    const meta = CAD3D_CATALOG.find((c) => c.kind === kind) ?? CAD3D_CATALOG[0];
    const offset = (objects.length % 5) * 1.4 - 2.4;
    const next: Cad3DObject = {
      id: `3d-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      name: `${meta.label} ${objects.length + 1}`,
      kind: meta.kind,
      position: [Number(offset.toFixed(1)), 0, Number((((objects.length % 3) - 1) * 2.2).toFixed(1))],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      size: [...meta.defaultSize] as [number, number, number],
      color: meta.defaultColor,
      material: meta.defaultMaterial,
    };
    onUpdateObjects3D([...objects, next], `Agregó sólido 3D: ${next.name}`);
    setSelectedId(next.id);
    setDockTab('edit');
    showToast(`${next.name} agregado al escenario 3D.`);
  };

  const handleExtrudeFrom2D = () => {
    if (readOnly) return;
    const mpp = getMetersPerPx(plan);
    const scaleFactor = Math.max(0.008, Math.min(0.08, mpp));
    const closed = plan.entities.filter(
      (e) =>
        e.type === 'rect' ||
        e.type === 'circle' ||
        e.type === 'polygon' ||
        (e.type === 'polyline' && e.points.length >= 3)
    );
    if (closed.length === 0) {
      showToast('Dibuja primero un rectángulo, círculo, polígono o polilínea en el Plano CAD 2D.');
      return;
    }

    // Center 2D entities around origin (0, 0) in 3D space
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const e of closed) {
      for (const p of e.points) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const stamp = Date.now();
    const generated: Cad3DObject[] = [];

    closed.slice(0, 40).forEach((e, idx) => {
      if (e.type === 'rect' && e.points.length >= 2) {
        const w = Math.max(0.4, Math.abs(e.points[1].x - e.points[0].x) * scaleFactor);
        const d = Math.max(0.4, Math.abs(e.points[1].y - e.points[0].y) * scaleFactor);
        const mx = ((e.points[0].x + e.points[1].x) / 2 - cx) * scaleFactor;
        const mz = ((e.points[0].y + e.points[1].y) / 2 - cy) * scaleFactor;
        generated.push({
          id: `3d-ext-${stamp}-${idx}`,
          name: `Extrusión Rect ${idx + 1}`,
          kind: 'extrude_rect',
          position: [Number(mx.toFixed(2)), 0, Number(mz.toFixed(2))],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          size: [w, extrudeHeight, d],
          color: e.color || '#38bdf8',
          material: 'concrete',
        });
      } else if (e.type === 'circle' && e.points.length >= 2) {
        const rPx = Math.hypot(e.points[1].x - e.points[0].x, e.points[1].y - e.points[0].y);
        const diam = Math.max(0.4, rPx * 2 * scaleFactor);
        const mx = (e.points[0].x - cx) * scaleFactor;
        const mz = (e.points[0].y - cy) * scaleFactor;
        generated.push({
          id: `3d-ext-${stamp}-${idx}`,
          name: `Extrusión Cilindro ${idx + 1}`,
          kind: 'cylinder',
          position: [Number(mx.toFixed(2)), 0, Number(mz.toFixed(2))],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          size: [diam, extrudeHeight, diam],
          color: e.color || '#94a3b8',
          material: 'steel',
        });
      } else if (e.type === 'polyline' && e.points.length >= 3) {
        const footprint = e.points.map((p) => ({
          x: (p.x - cx) * scaleFactor,
          y: (p.y - cy) * scaleFactor,
        }));
        generated.push({
          id: `3d-ext-${stamp}-${idx}`,
          name: `Extrusión Poli ${idx + 1}`,
          kind: 'extrude_poly',
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          size: [2, extrudeHeight, 2],
          color: e.color || '#38bdf8',
          material: 'concrete',
          footprint,
          extrudeHeight,
        });
      }
    });

    if (generated.length > 0) {
      onUpdateObjects3D(generated, `Extrudió ${generated.length} figura(s) del plano 2D a 3D`);
      setSelectedId(generated[0].id);
      showToast(`${generated.length} figura(s) 2D convertidas a sólidos 3D (altura ${extrudeHeight.toFixed(1)} m).`);
    }
  };

  const handleUpdateSelected = (patch: Partial<Cad3DObject>) => {
    if (!selectedObj || readOnly) return;
    const next = objects.map((o) => (o.id === selectedObj.id ? {...o, ...patch} : o));
    onUpdateObjects3D(next, `Editó sólido 3D: ${selectedObj.name}`);
  };

  const handleDuplicateSelected = () => {
    if (!selectedObj || readOnly) return;
    const copy: Cad3DObject = {
      ...JSON.parse(JSON.stringify(selectedObj)),
      id: `3d-${Date.now()}`,
      name: `${selectedObj.name} (Copia)`,
      position: [selectedObj.position[0] + 1.5, selectedObj.position[1], selectedObj.position[2] + 1.2],
    };
    onUpdateObjects3D([...objects, copy], `Duplicó sólido 3D: ${selectedObj.name}`);
    setSelectedId(copy.id);
  };

  const handleDeleteSelected = () => {
    if (!selectedObj || readOnly) return;
    onUpdateObjects3D(
      objects.filter((o) => o.id !== selectedObj.id),
      `Eliminó sólido 3D: ${selectedObj.name}`
    );
    setSelectedId(null);
  };

  const handleExportPng = () => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    ctx.renderer.render(ctx.scene, ctx.camera);
    const dataUrl = ctx.renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${(plan.name || 'MODELO_3D').replace(/[^a-z0-9]+/gi, '_').toUpperCase()}_3D.png`;
    a.click();
    showToast('Imagen 3D exportada en PNG.');
  };

  const presetCam = (preset: 'iso' | 'top' | 'front' | 'right' | 'persp') => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    switch (preset) {
      case 'iso':
        ctx.animateCameraTo([11, 8.5, 12], [0.5, 1.2, 0]);
        break;
      case 'top':
        ctx.animateCameraTo([0, 18, 0.2], [0, 0, 0]);
        break;
      case 'front':
        ctx.animateCameraTo([0, 2.8, 15], [0, 1.4, 0]);
        break;
      case 'right':
        ctx.animateCameraTo([15, 2.8, 0], [0, 1.4, 0]);
        break;
      case 'persp':
        ctx.animateCameraTo([-10, 6.5, 13], [0.5, 1.4, 0]);
        break;
    }
  };

  return (
    <div
      className="relative flex-1 overflow-hidden bg-[#161b24] select-none"
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setCrosshairScreen({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          visible: true,
        });
      }}
      onPointerLeave={() => setCrosshairScreen((p) => ({...p, visible: false}))}
    >
      {/* Isolated WebGL mount container (no sibling overlays inside) */}
      <div
        ref={mountRef}
        className={`w-full h-full ${showCrosshair3D && crosshairScreen.visible ? 'cursor-none' : ''}`}
      />

      {/* Classic AutoCAD 2D White Crosshair Cursor with Hollow Pickbox (exact match to user screenshot) */}
      {showCrosshair3D && crosshairScreen.visible && (
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
          aria-hidden="true"
        >
          <g transform={`translate(${crosshairScreen.x}, ${crosshairScreen.y})`}>
            <line x1={-56} y1={0} x2={56} y2={0} stroke="#e2e8f0" strokeWidth={1.15} strokeOpacity={0.95} />
            <line x1={0} y1={-56} x2={0} y2={56} stroke="#e2e8f0" strokeWidth={1.15} strokeOpacity={0.95} />
            <rect x={-7} y={-7} width={14} height={14} fill="none" stroke="#f8fafc" strokeWidth={1.25} />
          </g>
        </svg>
      )}

      {/* Minimal top-left studio badge */}
      <div className="absolute top-3 left-3 z-20 pointer-events-none px-2.5 py-1 rounded bg-[#0c1118]/90 border border-[#283344] text-[11px] text-neutral-200 flex items-center gap-2">
        <Box className="w-3.5 h-3.5 text-sky-400" />
        <span className="font-semibold">Estudio 3D</span>
        <span className="text-neutral-500 font-mono">· {objects.length} objetos</span>
      </div>

      {/* Transient feedback banner */}
      {toast && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3 py-1.5 rounded bg-[#0c1422] border border-sky-400/50 text-xs text-sky-200 shadow-lg">
          {toast}
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock (zero center occlusion, solid opaque bg — no backdrop-blur over WebGL!) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(900px,95vw)] flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="mb-1 px-3 py-0.5 rounded-t bg-[#0d131d] border border-b-0 border-[#283344] text-[10px] text-neutral-300 hover:text-sky-300 flex items-center gap-1 cursor-pointer"
        >
          {dockCollapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          {dockCollapsed ? 'Mostrar controles 3D' : 'Ocultar controles'}
        </button>

        {!dockCollapsed && (
          <div className="w-full bg-[#0b1018]/95 border border-[#283344] rounded-md shadow-2xl overflow-hidden">
            {/* Tabs header */}
            <div className="flex items-center justify-between px-2 py-1 border-b border-[#1d2635] gap-2">
              <div className="flex items-center gap-1">
                {(
                  [
                    {id: 'create', label: 'Crear sólidos'},
                    {id: 'extrude', label: 'Plano ref. / 2D→3D'},
                    {id: 'edit', label: selectedObj ? `Editar (${selectedObj.name.slice(0, 14)})` : 'Editar'},
                    {id: 'view', label: 'Vistas'},
                    {id: 'style', label: 'Estilo visual'},
                  ] as Array<{id: DockTab; label: string}>
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDockTab(t.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                      dockTab === t.id
                        ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                        : 'text-neutral-400 hover:text-neutral-100 border border-transparent'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowCrosshair3D((v) => !v)}
                  title="Mostrar/ocultar cruz 3D AutoCAD"
                  className={`px-2 py-1 rounded text-[10px] border cursor-pointer ${
                    showCrosshair3D
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : 'text-neutral-500 border-transparent hover:text-neutral-200'
                  }`}
                >
                  Cruz 3D
                </button>
                <button
                  type="button"
                  onClick={handleExportPng}
                  title="Capturar imagen PNG 3D"
                  className="flex items-center gap-1 px-2 py-1 rounded text-[10.5px] bg-[#141c28] hover:bg-[#1e2a3b] text-sky-300 border border-[#2a384e] cursor-pointer"
                >
                  <Camera className="w-3 h-3" />
                  PNG
                </button>
              </div>
            </div>

            {/* Active tab body */}
            <div className="p-2.5 min-h-[58px] flex items-center gap-2 overflow-x-auto">
              {dockTab === 'create' && (
                <>
                  {CAD3D_CATALOG.map((item) => (
                    <button
                      key={item.kind}
                      type="button"
                      disabled={readOnly}
                      onClick={() => handleAddObject(item.kind)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#121926] hover:bg-[#1a2538] border border-[#243247] text-[11px] text-neutral-100 whitespace-nowrap cursor-pointer disabled:opacity-40"
                    >
                      <Plus className="w-3 h-3 text-sky-400" />
                      {item.label}
                    </button>
                  ))}
                </>
              )}

              {dockTab === 'extrude' && (
                <div className="flex items-center gap-2.5 w-full flex-wrap">
                  <input
                    ref={refInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') {
                          setRefImageUrl(reader.result);
                          setRefMode('image');
                          showToast(`Plano de referencia "${f.name}" cargado en el suelo 3D.`);
                        }
                      };
                      reader.readAsDataURL(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => refInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/40 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    Subir plano ref. (PNG/JPG)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRefMode((m) => (m === 'plan2d' ? 'none' : 'plan2d'));
                      showToast(refMode === 'plan2d' ? 'Base 2D oculta' : 'Plano 2D actual proyectado como base 3D');
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-[11px] cursor-pointer whitespace-nowrap ${
                      refMode === 'plan2d'
                        ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                        : 'bg-[#141c28] border-[#28354a] text-neutral-200 hover:border-sky-400/50'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5 text-sky-400" />
                    {refMode === 'plan2d' ? 'Ocultar plano 2D' : 'Usar plano 2D como base'}
                  </button>
                  {refMode !== 'none' && (
                    <>
                      <div className="flex items-center gap-1.5 text-[10.5px] text-neutral-300">
                        <span>Opac.</span>
                        <input
                          type="range"
                          min={0.15}
                          max={1}
                          step={0.05}
                          value={refOpacity}
                          onChange={(e) => setRefOpacity(Number(e.target.value))}
                          className="w-16 accent-sky-400 cursor-pointer"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 text-[10.5px] text-neutral-300">
                        <span>Tam.</span>
                        <input
                          type="range"
                          min={6}
                          max={40}
                          step={1}
                          value={refScale}
                          onChange={(e) => setRefScale(Number(e.target.value))}
                          className="w-16 accent-emerald-400 cursor-pointer"
                        />
                        <span className="font-mono text-emerald-300 w-7">{refScale}m</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRefMode('none')}
                        className="px-2 py-1 rounded text-[10.5px] text-red-300 hover:bg-red-500/15 border border-red-500/30 cursor-pointer"
                      >
                        Quitar
                      </button>
                    </>
                  )}
                  <span className="text-neutral-700">|</span>
                  <div className="flex items-center gap-1.5 text-[11px] text-neutral-300">
                    <span>Altura:</span>
                    <input
                      type="range"
                      min={0.4}
                      max={8}
                      step={0.2}
                      value={extrudeHeight}
                      onChange={(e) => setExtrudeHeight(Number(e.target.value))}
                      className="w-20 accent-sky-400 cursor-pointer"
                    />
                    <span className="font-mono text-sky-300 w-9">{extrudeHeight.toFixed(1)}m</span>
                  </div>
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={handleExtrudeFrom2D}
                    className="px-2.5 py-1.5 rounded bg-sky-400 hover:bg-sky-300 text-neutral-950 text-[11px] font-semibold cursor-pointer disabled:opacity-40 whitespace-nowrap"
                  >
                    Extrudir 2D → 3D
                  </button>
                </div>
              )}

              {dockTab === 'edit' && (
                selectedObj ? (
                  <div className="flex items-center gap-3 w-full flex-wrap">
                    <div className="flex items-center gap-1 bg-black p-0.5 rounded border border-[#243247]">
                      {(
                        [
                          {id: 'translate', icon: Move, label: 'Mover'},
                          {id: 'rotate', icon: RotateCw, label: 'Rotar'},
                          {id: 'scale', icon: Scale, label: 'Escalar'},
                        ] as const
                      ).map(({id, icon: Icon, label}) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setGizmoMode(id)}
                          className={`flex items-center gap-1 px-2 py-1 rounded text-[10.5px] cursor-pointer ${
                            gizmoMode === id ? 'bg-sky-500/25 text-sky-200' : 'text-neutral-400 hover:text-neutral-100'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          {label}
                        </button>
                      ))}
                    </div>

                    <label className="flex items-center gap-1.5 text-[10.5px] text-neutral-300">
                      Color
                      <input
                        type="color"
                        value={selectedObj.color}
                        onChange={(e) => handleUpdateSelected({color: e.target.value})}
                        className="w-6 h-6 rounded bg-transparent border border-[#2a3444] cursor-pointer"
                      />
                    </label>

                    <select
                      value={selectedObj.material}
                      onChange={(e) => handleUpdateSelected({material: e.target.value as Cad3DMaterialKind})}
                      className="h-7 px-2 text-[11px] bg-black border border-[#2a3444] rounded text-neutral-100 outline-none"
                    >
                      {CAD3D_MATERIALS.map((m) => (
                        <option key={m.id} value={m.id}>{m.label}</option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={handleDuplicateSelected}
                      className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#141c28] hover:bg-[#1e2a3b] text-neutral-200 border border-[#28354a] text-[11px] cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      Duplicar
                    </button>
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={handleDeleteSelected}
                      className="flex items-center gap-1 px-2.5 py-1 rounded bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/40 text-[11px] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Borrar
                    </button>
                    <span className="text-[10px] font-mono text-neutral-400 ml-auto">
                      X:{selectedObj.position[0].toFixed(1)} Y:{selectedObj.position[1].toFixed(1)} Z:{selectedObj.position[2].toFixed(1)}
                    </span>
                  </div>
                ) : (
                  <div className="text-[11px] text-neutral-400">
                    Haz clic sobre cualquier sólido 3D en el visor para moverlo, rotarlo, escalarlo o cambiar su textura/color.
                  </div>
                )
              )}

              {dockTab === 'view' && (
                <div className="flex items-center gap-2">
                  {(
                    [
                      {id: 'iso', label: 'Isométrica SE'},
                      {id: 'persp', label: 'Isométrica SO'},
                      {id: 'top', label: 'Planta (Superior)'},
                      {id: 'front', label: 'Frontal'},
                      {id: 'right', label: 'Derecha'},
                    ] as const
                  ).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => presetCam(v.id)}
                      className="px-3 py-1.5 rounded bg-[#121926] hover:bg-[#1a2538] border border-[#243247] text-[11px] text-neutral-100 cursor-pointer whitespace-nowrap"
                    >
                      {v.label}
                    </button>
                  ))}
                  <span className="text-[10.5px] text-neutral-500 pl-2">
                    Arrastra para orbitar · Rueda para zoom · Clic derecho para encuadrar
                  </span>
                </div>
              )}

              {dockTab === 'style' && (
                <div className="flex items-center gap-2">
                  {(
                    [
                      {id: 'shaded_edges', label: 'Sombreado con aristas (CAD)'},
                      {id: 'realistic', label: 'Realista PBR'},
                      {id: 'wireframe', label: 'Estructura alámbrica'},
                      {id: 'xray', label: 'Rayos X (translúcido)'},
                    ] as Array<{id: Cad3DVisualStyle; label: string}>
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setVisualStyle(s.id)}
                      className={`px-3 py-1.5 rounded text-[11px] border cursor-pointer whitespace-nowrap ${
                        visualStyle === s.id
                          ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                          : 'bg-[#121926] text-neutral-300 border-[#243247] hover:text-white'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
