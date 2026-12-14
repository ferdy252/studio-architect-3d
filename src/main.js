import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  STUDIO_CONFIG,
  ROOM,
  getAddableProps,
  buildStageState,
  buildExportConfig,
  focalLengthToVFov
} from './configLoader.js';
import {
  buildRoomShell,
  buildStudioItemMesh,
  syncLightRigFromItem,
  updateCameraFrustumGeometry,
  inToFt,
  ftToIn
} from './roomBuilder.js';
import { createStudioDemoHook } from './demoHook.js';

const urlParams = new URLSearchParams(window.location.search);
const isDemoMode = urlParams.get('demo') === '1' || urlParams.get('demo') === 'true';

const FORMAT_PRESETS = STUDIO_CONFIG.formats || [];
const STAGES = STUDIO_CONFIG.stages || [];
const PLAN_DATA = STUDIO_CONFIG.plan || [];
const CAMERA_NAME = STUDIO_CONFIG.meta?.cameraName || 'Phone Camera';

// Apply meta titles from room.config.json
if (STUDIO_CONFIG.meta?.title) {
  document.title = STUDIO_CONFIG.meta.subtitle
    ? `${STUDIO_CONFIG.meta.title} · ${STUDIO_CONFIG.meta.subtitle}`
    : STUDIO_CONFIG.meta.title;
}
if (STUDIO_CONFIG.meta?.planSubtitle) {
  const planSub = document.getElementById('plan-subtitle');
  if (planSub) planSub.textContent = STUDIO_CONFIG.meta.planSubtitle;
}

// Compute ideal hero 3/4 orbit pose dynamically from room dimensions
const W_FT = inToFt(ROOM.widthIn);
const L_FT = inToFt(ROOM.lengthIn);
const H_FT = inToFt(ROOM.heightIn);
const MAX_SPAN_FT = Math.max(W_FT, L_FT);
const HERO_POSE = {
  pos: [W_FT + MAX_SPAN_FT * 0.65, Math.max(10.8, H_FT * 1.48), L_FT + MAX_SPAN_FT * 0.52],
  target: [W_FT * 0.5, 2.5, L_FT * 0.48]
};

// === Application State ===
const state = {
  stageId: STAGES[0]?.id || 'current',
  formatId: FORMAT_PRESETS[0]?.id || 'vertical_short',
  aspect: FORMAT_PRESETS[0]?.aspect || '9:16',
  lensMm: FORMAT_PRESETS[0]?.lensMm || 24,
  viewMode: '3d', // '3d' | 'walk' | 'top' | 'camera'
  showLabels: true,
  showFrustum: false,
  showLightCones: false,
  selectedId: null,
  env: { ceilingOn: false, curtainsClosed: {}, mannequinMode: 'seated' },
  items: []
};

function friendlyName(item) {
  return item.label || item.name || item.id;
}

function inchesToFeetText(inches) {
  const rounded = Math.round(inches);
  const ft = Math.floor(rounded / 12);
  const rem = rounded % 12;
  if (ft === 0) return `${rem} in`;
  if (rem === 0) return `${ft} ft`;
  return `${ft} ft ${rem} in`;
}

function kelvinToFriendlyWord(k) {
  if (k <= 2900) return 'Warm Golden';
  if (k <= 3700) return 'Soft Warm';
  if (k <= 4700) return 'Neutral';
  if (k <= 5700) return 'Clean White';
  return 'Cool Daylight';
}

let toastTimer = null;
function showToast(message) {
  const el = document.getElementById('toast-pill');
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 2600);
}

// === Three.js Setup + PBR RoomEnvironment ===
const wrap = document.getElementById('canvas-3d-wrap');
const labelsLayer = document.getElementById('labels-layer');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c0c0f);

const mainCamera = new THREE.PerspectiveCamera(42, 1, 0.1, 140);
mainCamera.position.set(...HERO_POSE.pos);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: isDemoMode ? 'high-performance' : 'default',
  preserveDrawingBuffer: isDemoMode
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isDemoMode ? 2 : 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
wrap.appendChild(renderer.domElement);

const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTex;
scene.environmentIntensity = 0.22;

const vfCanvas = document.getElementById('vf-canvas');
const vfCtx = vfCanvas.getContext('2d');
const studioCamera = new THREE.PerspectiveCamera(60, 9 / 16, 0.15, 60);

const controls = new OrbitControls(mainCamera, renderer.domElement);
controls.enableDamping = false;
controls.target.set(...HERO_POSE.target);
controls.maxDistance = Math.max(32, MAX_SPAN_FT * 2.8);
controls.minDistance = 3;

// First-Person Walk 360° state
const walkState = {
  pos: new THREE.Vector3(W_FT * 0.56, 5.4, L_FT * 0.74),
  yaw: 0.42,
  pitch: -0.08,
  dragging: false,
  lastX: 0,
  lastY: 0,
  glide: null
};

const walkReticle = new THREE.Group();
const retOuter = new THREE.Mesh(
  new THREE.RingGeometry(0.42, 0.52, 36),
  new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
);
retOuter.rotation.x = -Math.PI / 2;
const retInner = new THREE.Mesh(
  new THREE.CircleGeometry(0.14, 24),
  new THREE.MeshBasicMaterial({ color: 0xf5b449, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
);
retInner.rotation.x = -Math.PI / 2;
walkReticle.add(retOuter, retInner);
walkReticle.position.y = 0.03;
walkReticle.visible = false;
scene.add(walkReticle);

function applyWalkCameraPose() {
  mainCamera.position.copy(walkState.pos);
  const lookDir = new THREE.Vector3(
    -Math.sin(walkState.yaw) * Math.cos(walkState.pitch),
    Math.sin(walkState.pitch),
    -Math.cos(walkState.yaw) * Math.cos(walkState.pitch)
  );
  mainCamera.lookAt(walkState.pos.clone().add(lookDir));
}

function startSmoothGlide(toPos, toTarget = null, durationMs = 340) {
  walkState.glide = {
    mode: state.viewMode,
    fromPos: state.viewMode === 'walk' ? walkState.pos.clone() : mainCamera.position.clone(),
    toPos: toPos.clone(),
    fromTarget: toTarget ? controls.target.clone() : null,
    toTarget: toTarget ? toTarget.clone() : null,
    start: performance.now(),
    duration: durationMs
  };
  requestRender(false);
}

// On-Demand Render Scheduler (0% idle CPU/GPU)
let rafPending = false;
let sceneDirty = true;
let viewDirty = true;

function requestRender(dirtyScene = false) {
  viewDirty = true;
  if (dirtyScene) sceneDirty = true;
  if (document.hidden || rafPending) return;
  rafPending = true;
  requestAnimationFrame(renderFrame);
}

function forceRenderNow(dirtyScene = true) {
  viewDirty = true;
  if (dirtyScene) sceneDirty = true;
  renderFrame(true);
}

controls.addEventListener('change', () => {
  if (state.viewMode !== 'walk') requestRender(false);
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && (viewDirty || sceneDirty)) requestRender(false);
});

const shell = buildRoomShell(scene, STUDIO_CONFIG);

// Gentle planner visibility light active only in 3D/Map/Walk views (disabled for true camera viewfinder pass)
const plannerFillLight = new THREE.HemisphereLight(0xfafaf9, 0x3f3f46, 0.92);
scene.add(plannerFillLight);

const meshMap = new Map();
const itemsGroup = new THREE.Group();
scene.add(itemsGroup);

const labelElements = new Map();

function ensureLabelEl(key, text, isNew) {
  let el = labelElements.get(key);
  if (!el) {
    el = document.createElement('div');
    el.className = 'room-label';
    labelsLayer.appendChild(el);
    labelElements.set(key, el);
  }
  el.textContent = text;
  el.classList.toggle('is-new', !!isNew);
  return el;
}

function getItem(id) {
  return state.items.find((it) => it.id === id);
}

function getAspectNumber(aspectKey) {
  return aspectKey === '16:9' ? 16 / 9 : 9 / 16;
}

function syncSliderCss(input) {
  if (!input) return;
  input.style.setProperty('--attr-min', input.min || '0');
  input.style.setProperty('--attr-max', input.max || '100');
  input.style.setProperty('--control-value', input.value);
}

function syncAllSliders() {
  document.querySelectorAll('input[type="range"]').forEach(syncSliderCss);
}

function getFootprintHalfExtents(item) {
  if (item.category === 'desk_item') return { hx: 5, hz: 5, floorSolid: false };
  if (item.kind === 'softbox') return { hx: 10, hz: 10, floorSolid: true };
  if (item.kind === 'led_panel') return { hx: 7, hz: 7, floorSolid: true };
  if (item.kind === 'led_wand') return { hx: 2.5, hz: 2.5, floorSolid: true };
  if (item.kind === 'uplight') return { hx: 3, hz: 3, floorSolid: true };
  if (item.kind === 'camera') return { hx: item._onDesk ? 4 : 9, hz: item._onDesk ? 4 : 9, floorSolid: !item._onDesk };
  if (item.kind === 'plant') return { hx: 9, hz: 9, floorSolid: true };
  if (['desk_mat', 'wall_frames', 'sports_frames', 'wood_slats', 'practical_lamp', 'macro_lamp'].includes(item.kind)) {
    return { hx: 2, hz: 2, floorSolid: false };
  }
  const rad = THREE.MathUtils.degToRad(item.rotDeg || 0);
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  const w = item.w || 20;
  const d = item.d || 20;
  return {
    hx: (w * c + d * s) / 2,
    hz: (w * s + d * c) / 2,
    floorSolid: true
  };
}

function getMainDesk() {
  return getItem('main_desk') || state.items.find((it) => it.kind === 'wood_desk' && it.visible);
}

function clampToMainDesk(targetX, targetZ) {
  const desk = getMainDesk();
  if (!desk || !desk.visible) return { x: Math.round(targetX), z: Math.round(targetZ) };
  const { hx, hz } = getFootprintHalfExtents(desk);
  const padX = Math.max(2, hx - 3);
  const padZ = Math.max(2, hz - 3);
  return {
    x: Math.round(Math.max(desk.x - padX, Math.min(desk.x + padX, targetX))),
    z: Math.round(Math.max(desk.z - padZ, Math.min(desk.z + padZ, targetZ)))
  };
}

function isOverMainDesk(xIn, zIn) {
  const desk = getMainDesk();
  if (!desk || !desk.visible) return false;
  const { hx, hz } = getFootprintHalfExtents(desk);
  return Math.abs(xIn - desk.x) <= hx + 2 && Math.abs(zIn - desk.z) <= hz + 2;
}

function clampToRoomAndResolveCollisions(item, targetX, targetZ) {
  const fp = getFootprintHalfExtents(item);
  let nx = Math.max(2 + fp.hx, Math.min(ROOM.widthIn - 1.5 - fp.hx, targetX));
  let nz = Math.max(2 + fp.hz, Math.min(ROOM.lengthIn - 1.5 - fp.hz, targetZ));

  if (fp.floorSolid) {
    for (let pass = 0; pass < 3; pass++) {
      for (const other of state.items) {
        if (other.id === item.id || !other.visible) continue;
        const ofp = getFootprintHalfExtents(other);
        if (!ofp.floorSolid) continue;
        const pad = 1.5;
        const dx = nx - other.x;
        const dz = nz - other.z;
        const minX = fp.hx + ofp.hx + pad;
        const minZ = fp.hz + ofp.hz + pad;
        const penX = minX - Math.abs(dx);
        const penZ = minZ - Math.abs(dz);
        if (penX > 0 && penZ > 0) {
          if (penX < penZ) nx += dx >= 0 ? penX : -penX;
          else nz += dz >= 0 ? penZ : -penZ;
          nx = Math.max(2 + fp.hx, Math.min(ROOM.widthIn - 1.5 - fp.hx, nx));
          nz = Math.max(2 + fp.hz, Math.min(ROOM.lengthIn - 1.5 - fp.hz, nz));
        }
      }
    }
  }
  return { x: Math.round(nx), z: Math.round(nz) };
}

function rebuildAllItemMeshes() {
  while (itemsGroup.children.length) {
    itemsGroup.remove(itemsGroup.children[0]);
  }
  meshMap.clear();
  for (const item of state.items) {
    if (item.category === 'camera') {
      item._onDesk = isOverMainDesk(item.x, item.z);
    }
    const entry = buildStudioItemMesh(item);
    itemsGroup.add(entry.group);
    meshMap.set(item.id, entry);
    syncItemTransformAndVisuals(item);
  }
  refreshSelectionVisuals();
}

function rebuildSingleItemMesh(item) {
  const existing = meshMap.get(item.id);
  if (existing) itemsGroup.remove(existing.group);
  if (item.category === 'camera') {
    item._onDesk = isOverMainDesk(item.x, item.z);
  }
  const entry = buildStudioItemMesh(item);
  itemsGroup.add(entry.group);
  meshMap.set(item.id, entry);
  syncItemTransformAndVisuals(item);
  refreshSelectionVisuals();
}

function syncItemTransformAndVisuals(item) {
  const entry = meshMap.get(item.id);
  if (!entry) return;
  entry.group.visible = !!item.visible;
  entry.group.position.set(inToFt(item.x), inToFt(item.y), inToFt(item.z));
  entry.group.rotation.y = THREE.MathUtils.degToRad(item.rotDeg || 0);

  if (entry.selRing) {
    entry.selRing.position.y = item.category === 'desk_item' ? 0.03 : -inToFt(item.y) + 0.03;
  }

  if (item.category === 'light' && entry.lightBundle) {
    syncLightRigFromItem(item, entry.lightBundle, state.showLightCones);
  }

  if (item.category === 'camera' && entry.cameraFrustum) {
    const pitchRad = -THREE.MathUtils.degToRad(item.camPitchDeg || 0);
    entry.cameraFrustum.phonePivot.rotation.x = pitchRad;
    entry.cameraFrustum.frustumGroup.visible = state.showFrustum && item.visible;
    const vFov = focalLengthToVFov(state.lensMm, state.aspect);
    updateCameraFrustumGeometry(entry.cameraFrustum.frustumLines, vFov, getAspectNumber(state.aspect), 9.2);
    syncStudioCameraPose(item);
  }

  if (item.kind === 'exec_chair') {
    syncMannequinPose();
  }
}

function syncStudioCameraPose(camItem) {
  if (!camItem) return;
  const pos = new THREE.Vector3(inToFt(camItem.x), inToFt(camItem.y), inToFt(camItem.z));
  studioCamera.position.copy(pos);

  const yaw = THREE.MathUtils.degToRad(camItem.rotDeg || 0);
  const pitch = THREE.MathUtils.degToRad(camItem.camPitchDeg || 0);
  const dir = new THREE.Vector3(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch)
  );
  studioCamera.lookAt(pos.clone().add(dir.multiplyScalar(6)));
  studioCamera.fov = focalLengthToVFov(state.lensMm, state.aspect);
  studioCamera.aspect = getAspectNumber(state.aspect);
  studioCamera.updateProjectionMatrix();
}

function syncMannequinPose() {
  const m = shell.mannequinGroup;
  if (STUDIO_CONFIG.avatar?.visible === false) {
    m.visible = false;
    return;
  }
  m.visible = true;
  const chair = getItem('exec_chair') || state.items.find((it) => it.kind === 'exec_chair' && it.visible);
  const stand = STUDIO_CONFIG.avatar?.standingPos || { x: ROOM.widthIn * 0.62, z: ROOM.lengthIn * 0.55, rotDeg: -28 };

  if (state.env.mannequinMode === 'standing') {
    m.position.set(inToFt(stand.x), 2.55, inToFt(stand.z));
    m.rotation.y = THREE.MathUtils.degToRad(stand.rotDeg || -28);
  } else if (chair) {
    const yaw = THREE.MathUtils.degToRad(chair.rotDeg || -90);
    const fwdX = Math.sin(yaw) * 0.14;
    const fwdZ = Math.cos(yaw) * 0.14;
    m.position.set(inToFt(chair.x) + fwdX, 1.56, inToFt(chair.z) + fwdZ);
    m.rotation.y = yaw;
  }
}

function syncEnvironment() {
  const e = state.env;
  shell.gridOverlay.visible = false;

  const ceilEnabled = STUDIO_CONFIG.room?.ceilingLight?.enabled !== false;
  shell.ceilingLight.intensity = ceilEnabled && e.ceilingOn ? 15 : 0;
  shell.domeGlassMat.emissiveIntensity = ceilEnabled && e.ceilingOn ? 1.2 : 0.02;

  let openWindows = 0;
  for (const [winId, wc] of Object.entries(shell.windowControls)) {
    const closed = !!e.curtainsClosed?.[winId];
    wc.glassMat.color.setHex(0xdbeeff);
    wc.closedCurtain.visible = closed;
    wc.openGroup.visible = !closed;
    wc.dayLight.color.setHex(0xeaf4ff);
    wc.dayLight.intensity = closed ? 0 : 22;
    if (!closed) openWindows++;
  }

  shell.ambientLight.intensity = 0.14 + (ceilEnabled && e.ceilingOn ? 0.28 : 0) + openWindows * 0.12;
  syncMannequinPose();
}

function loadStage(stageId) {
  const built = buildStageState(STUDIO_CONFIG, stageId);
  state.stageId = built.stage?.id || stageId;
  state.env = built.env;
  state.items = built.items;
  state.selectedId = null;

  document.querySelectorAll('#stage-nav [data-preset]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.preset === state.stageId);
  });
  document.getElementById('stage-caption').innerHTML = built.stage?.caption || '';

  rebuildAllItemMeshes();
  syncEnvironment();
  syncSidebarSwitches();
  syncSelectedCardUI();
  requestRender(true);
}

function getMainCameraItem() {
  return getItem('camera_main') || state.items.find((it) => it.category === 'camera');
}

function applyFormatPreset(formatId) {
  const fmt = FORMAT_PRESETS.find((f) => f.id === formatId);
  if (!fmt) return;
  state.formatId = formatId;
  state.aspect = fmt.aspect;
  state.lensMm = fmt.lensMm;
  state.env.mannequinMode = fmt.mannequinMode || 'seated';

  const cam = getMainCameraItem();
  if (cam) {
    const dx = fmt.camTarget.x - fmt.camPos.x;
    const dy = fmt.camTarget.y - fmt.camPos.y;
    const dz = fmt.camTarget.z - fmt.camPos.z;
    const horiz = Math.hypot(dx, dz) || 1;
    cam.x = fmt.camPos.x;
    cam.y = fmt.camPos.y;
    cam.z = fmt.camPos.z;
    cam.rotDeg = Math.round(THREE.MathUtils.radToDeg(Math.atan2(dx, dz)));
    cam.camPitchDeg = Math.round(THREE.MathUtils.radToDeg(Math.atan2(dy, horiz)));
    const nowOnDesk = isOverMainDesk(cam.x, cam.z);
    if (cam._onDesk !== nowOnDesk) rebuildSingleItemMesh(cam);
    else syncItemTransformAndVisuals(cam);
  }

  const keyLight = getItem('softbox_key');
  const fillLight = getItem('softbox_fill');
  const macroLamp = getItem('macro_lamp');
  if (fmt.recommendedScene === 'warm_macro') {
    if (keyLight) keyLight.light.on = false;
    if (fillLight) fillLight.light.on = false;
    if (macroLamp) {
      macroLamp.visible = true;
      macroLamp.light.on = true;
      macroLamp.light.intensity = 130;
    }
  } else if (state.stageId !== STAGES[0]?.id) {
    if (keyLight) keyLight.light.on = true;
    if (macroLamp) macroLamp.light.on = false;
  }

  state.items.forEach(syncItemTransformAndVisuals);
  syncMannequinPose();
  syncViewfinderUI();
  syncSidebarSwitches();
  renderFormatList();
  syncSelectedCardUI();
  requestRender(true);
}

// === Selection & Dragging ===
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const dragHit = new THREE.Vector3();
let draggingItem = null;
let dragOffsetFt = new THREE.Vector3();
let pointerDownPos = { x: 0, y: 0 };

function refreshSelectionVisuals() {
  for (const [id, entry] of meshMap.entries()) {
    if (entry.selRing) entry.selRing.visible = id === state.selectedId;
  }
}

function selectItem(id) {
  state.selectedId = id;
  refreshSelectionVisuals();
  syncSelectedCardUI();
  requestRender(false);
}

function getPointerHitItem(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  const activeCam = state.viewMode === 'camera' ? studioCamera : mainCamera;
  raycaster.setFromCamera(pointerNdc, activeCam);
  const hits = raycaster.intersectObjects(itemsGroup.children, true);
  for (const h of hits) {
    if (h.object.name === '__selectionRing') continue;
    if (h.object.type === 'LineSegments' || (h.object.material && h.object.material.transparent && h.object.material.opacity < 0.25)) {
      continue;
    }
    const id = h.object.userData.itemId;
    if (id && getItem(id)?.visible) return { id, point: h.point };
  }
  return null;
}

const floorClickPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function getFloorHitFt(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, mainCamera);
  const pt = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(floorClickPlane, pt)) {
    if (pt.x >= 0.4 && pt.x <= W_FT - 0.4 && pt.z >= 0.4 && pt.z <= L_FT - 0.4) {
      return pt;
    }
  }
  return null;
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || state.viewMode === 'camera') return;
  pointerDownPos = { x: e.clientX, y: e.clientY };

  if (state.viewMode === 'walk') {
    walkState.dragging = true;
    walkState.lastX = e.clientX;
    walkState.lastY = e.clientY;
    walkState.glide = null;
    renderer.domElement.setPointerCapture(e.pointerId);
    renderer.domElement.style.cursor = 'grabbing';
    return;
  }

  const hit = getPointerHitItem(e);
  if (!hit) return;

  selectItem(hit.id);
  const item = getItem(hit.id);
  draggingItem = item;
  controls.enabled = false;
  dragPlane.constant = -inToFt(item.y);
  if (raycaster.ray.intersectPlane(dragPlane, dragHit)) {
    dragOffsetFt.set(inToFt(item.x) - dragHit.x, 0, inToFt(item.z) - dragHit.z);
  }
  renderer.domElement.setPointerCapture(e.pointerId);
  renderer.domElement.style.cursor = 'grabbing';
});

renderer.domElement.addEventListener('pointermove', (e) => {
  if (state.viewMode === 'walk') {
    if (walkState.dragging) {
      const dx = e.clientX - walkState.lastX;
      const dy = e.clientY - walkState.lastY;
      walkState.lastX = e.clientX;
      walkState.lastY = e.clientY;
      walkState.yaw -= dx * 0.0055;
      walkState.pitch = Math.max(-1.2, Math.min(1.1, walkState.pitch - dy * 0.0045));
      walkReticle.visible = false;
      requestRender(false);
    } else {
      const fHit = getFloorHitFt(e);
      if (fHit) {
        walkReticle.position.set(fHit.x, 0.03, fHit.z);
        walkReticle.visible = true;
        renderer.domElement.style.cursor = 'pointer';
      } else {
        walkReticle.visible = false;
        renderer.domElement.style.cursor = 'grab';
      }
      requestRender(false);
    }
    return;
  }

  if (!draggingItem) {
    if (state.viewMode !== 'camera') {
      const hover = getPointerHitItem(e);
      renderer.domElement.style.cursor = hover ? 'grab' : '';
    }
    return;
  }

  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, mainCamera);
  if (raycaster.ray.intersectPlane(dragPlane, dragHit)) {
    const rawX = ftToIn(dragHit.x + dragOffsetFt.x);
    const rawZ = ftToIn(dragHit.z + dragOffsetFt.z);
    const prevX = draggingItem.x;
    const prevZ = draggingItem.z;

    if (draggingItem.category === 'desk_item') {
      const clamped = clampToMainDesk(rawX, rawZ);
      draggingItem.x = clamped.x;
      draggingItem.z = clamped.z;
    } else {
      const resolved = clampToRoomAndResolveCollisions(draggingItem, rawX, rawZ);
      draggingItem.x = resolved.x;
      draggingItem.z = resolved.z;
    }

    const dxIn = draggingItem.x - prevX;
    const dzIn = draggingItem.z - prevZ;

    if (draggingItem.id === 'main_desk' && (dxIn !== 0 || dzIn !== 0)) {
      for (const child of state.items) {
        if (!child.visible) continue;
        if (child.category === 'desk_item' || child.kind === 'desk_mat' || (child.category === 'camera' && child._onDesk)) {
          child.x += dxIn;
          child.z += dzIn;
          syncItemTransformAndVisuals(child);
        }
      }
    }

    if (draggingItem.id === 'side_table' && (dxIn !== 0 || dzIn !== 0)) {
      const lamp = getItem('shelf_lamp');
      if (lamp && lamp.visible) {
        lamp.x += dxIn;
        lamp.z += dzIn;
        syncItemTransformAndVisuals(lamp);
      }
    }

    if (draggingItem.category === 'camera') {
      const onDesk = isOverMainDesk(draggingItem.x, draggingItem.z);
      if (draggingItem._onDesk !== onDesk) rebuildSingleItemMesh(draggingItem);
      else syncItemTransformAndVisuals(draggingItem);
    } else {
      syncItemTransformAndVisuals(draggingItem);
    }
    syncSelectedCardUI();
    requestRender(true);
  }
});

function endDrag(e) {
  if (state.viewMode === 'walk') {
    if (!walkState.dragging) return;
    walkState.dragging = false;
    renderer.domElement.style.cursor = 'grab';
    if (e.pointerId !== undefined) {
      try { renderer.domElement.releasePointerCapture(e.pointerId); } catch (_) {}
    }
    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (dist < 6) {
      const fHit = getFloorHitFt(e);
      if (fHit) {
        const targetPos = new THREE.Vector3(
          Math.max(1.0, Math.min(W_FT - 1.0, fHit.x)),
          walkState.pos.y,
          Math.max(1.0, Math.min(L_FT - 1.0, fHit.z))
        );
        startSmoothGlide(targetPos, null, 340);
      }
    }
    return;
  }

  if (!draggingItem) {
    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (dist < 4 && !getPointerHitItem(e)) selectItem(null);
    return;
  }
  draggingItem = null;
  controls.enabled = true;
  renderer.domElement.style.cursor = '';
  if (e.pointerId !== undefined) {
    try { renderer.domElement.releasePointerCapture(e.pointerId); } catch (_) {}
  }
}

renderer.domElement.addEventListener('dblclick', (e) => {
  if (state.viewMode !== '3d') return;
  const fHit = getFloorHitFt(e);
  if (!fHit) return;
  const newTarget = new THREE.Vector3(fHit.x, 2.5, fHit.z);
  const offset = mainCamera.position.clone().sub(controls.target).clampLength(5.5, 15);
  startSmoothGlide(newTarget.clone().add(offset), newTarget, 320);
});

renderer.domElement.addEventListener('pointerup', endDrag);
renderer.domElement.addEventListener('pointercancel', endDrag);

// === Dynamic UI Rendering ===
function renderStageButtons() {
  const nav = document.getElementById('stage-nav');
  nav.innerHTML = '';
  for (const stage of STAGES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `seg-btn${stage.id === state.stageId ? ' active' : ''}`;
    btn.dataset.preset = stage.id;
    btn.textContent = stage.label;
    btn.addEventListener('click', () => loadStage(stage.id));
    nav.appendChild(btn);
  }
}

function renderWindowSwitches() {
  const list = document.getElementById('window-switches-list');
  const windows = STUDIO_CONFIG.room?.windows || [];
  document.getElementById('row-curtains-all').hidden = windows.length === 0;
  document.getElementById('row-ceiling-on').hidden = STUDIO_CONFIG.room?.ceilingLight?.enabled === false;
  list.innerHTML = '';

  for (const win of windows) {
    const label = document.createElement('label');
    label.className = 'ios-row slim';
    const span = document.createElement('span');
    span.textContent = win.label || `Window ${win.id}`;
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.className = 'ios-toggle sm';
    input.dataset.windowId = win.id;
    input.addEventListener('change', (e) => {
      state.env.curtainsClosed[win.id] = e.target.checked;
      syncEnvironment();
      syncSidebarSwitches();
      requestRender(true);
    });
    label.append(span, input);
    list.appendChild(label);
  }
}

function renderFormatList() {
  const container = document.getElementById('format-list');
  container.innerHTML = '';
  for (const fmt of FORMAT_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.format = fmt.id;
    btn.className = `shot-btn${fmt.id === state.formatId ? ' active' : ''}`;
    btn.innerHTML = `<span>${fmt.name}</span><span class="shot-tag">${fmt.tag}</span>`;
    btn.title = fmt.desc || '';
    btn.addEventListener('click', () => applyFormatPreset(fmt.id));
    container.appendChild(btn);
  }
}

function syncSidebarSwitches() {
  const e = state.env;
  document.getElementById('env-ceiling-on').checked = !!e.ceilingOn;

  const winIds = Object.keys(shell.windowControls);
  const allClosed = winIds.length > 0 && winIds.every((id) => !!e.curtainsClosed?.[id]);
  document.getElementById('env-curtains-all').checked = allClosed;
  document.querySelectorAll('#window-switches-list input[data-window-id]').forEach((inp) => {
    inp.checked = !!e.curtainsClosed?.[inp.dataset.windowId];
  });

  const key = getItem('softbox_key');
  const fill = getItem('softbox_fill');
  const macro = getItem('macro_lamp');
  const accentLights = state.items.filter((it) =>
    it.category === 'light' && ['practical_lamp', 'led_wand', 'uplight', 'led_panel'].includes(it.kind)
  );

  document.getElementById('quick-key-on').checked = !!(key?.visible && key.light?.on);
  document.getElementById('quick-fill-on').checked = !!(fill?.visible && fill.light?.on);
  document.getElementById('quick-warm-on').checked = accentLights.some((it) => it.visible && it.light?.on);
  document.getElementById('quick-macro-on').checked = !!(macro?.visible && macro.light?.on);
}

function syncViewfinderUI() {
  const fmt = FORMAT_PRESETS.find((f) => f.id === state.formatId);
  document.getElementById('vf-label').textContent = fmt ? `${CAMERA_NAME} · ${fmt.name}` : CAMERA_NAME;

  document.querySelectorAll('#lens-strip .lens-dot').forEach((btn) => {
    const mm = Number(btn.dataset.lens);
    const active =
      (mm === 13 && state.lensMm <= 16) ||
      (mm === 24 && state.lensMm > 16 && state.lensMm < 40) ||
      (mm === 48 && state.lensMm >= 40);
    btn.classList.toggle('active', active);
    btn.textContent = mm === 13 ? (active ? '.5×' : '.5') : mm === 24 ? (active ? '1×' : '1') : (active ? '2×' : '2');
  });

  const frameWrap = document.getElementById('vf-frame-wrap');
  frameWrap.classList.remove('aspect-9-16', 'aspect-16-9');
  frameWrap.classList.add(`aspect-${state.aspect.replace(':', '-')}`);

  const vfScale = isDemoMode ? 2 : 1;
  if (state.aspect === '16:9') {
    vfCanvas.width = 480 * vfScale;
    vfCanvas.height = 270 * vfScale;
  } else {
    vfCanvas.width = 270 * vfScale;
    vfCanvas.height = 480 * vfScale;
  }

  const showSafe = document.getElementById('chk-safe-zones').checked && state.aspect === '9:16';
  document.getElementById('vf-safe-zones').hidden = !showSafe;

  const cam = getMainCameraItem();
  if (cam) syncItemTransformAndVisuals(cam);
  requestRender(true);
}

function syncSelectedCardUI() {
  const hintBar = document.getElementById('bottom-hint');
  const card = document.getElementById('selected-card');
  const item = state.selectedId ? getItem(state.selectedId) : null;

  if (!item) {
    card.hidden = true;
    hintBar.hidden = false;
    return;
  }

  hintBar.hidden = true;
  card.hidden = false;

  document.getElementById('sel-name').textContent = friendlyName(item);
  document.getElementById('sel-pos').textContent =
    `${item.isNew ? 'Suggested upgrade · ' : 'Existing item · '}${inchesToFeetText(item.x)} from west wall · ${inchesToFeetText(item.z)} from north wall`;

  document.getElementById('btn-aim-chair').hidden =
    item.category !== 'light' && item.category !== 'camera' && item.category !== 'desk_item';
  document.getElementById('btn-delete-item').hidden = item.category === 'camera';

  document.getElementById('sel-light-row').hidden = item.category !== 'light';
  document.getElementById('sel-size-row').hidden = item.category !== 'furniture' && item.category !== 'decor';
  document.getElementById('sel-cam-row').hidden = item.category !== 'camera';

  if (item.category === 'light' && item.light) {
    document.getElementById('insp-light-on').checked = !!item.light.on;
    document.getElementById('insp-intensity').value = item.light.intensity;
    document.getElementById('insp-intensity-val').textContent = `${item.light.intensity}%`;
    document.getElementById('insp-kelvin').value = item.light.kelvin;
    document.getElementById('insp-kelvin-val').textContent = kelvinToFriendlyWord(item.light.kelvin);
    document.getElementById('insp-y').value = Math.round(item.y);
    document.getElementById('insp-y-val').textContent = inchesToFeetText(item.y);
    document.getElementById('insp-tilt').value = Math.round(item.light.tiltDeg || 0);
    document.getElementById('insp-tilt-val').textContent = `${Math.round(item.light.tiltDeg || 0)}°`;
  }

  if (item.category === 'furniture' || item.category === 'decor') {
    document.getElementById('insp-w').value = Math.round(item.w || 24);
    document.getElementById('insp-d').value = Math.round(item.d || 24);
    document.getElementById('insp-h').value = Math.round(item.h || 24);
  }

  if (item.category === 'camera') {
    document.getElementById('insp-cam-y').value = Math.round(item.y);
    document.getElementById('insp-cam-y-val').textContent = inchesToFeetText(item.y);
    document.getElementById('insp-cam-pitch').value = Math.round(item.camPitchDeg || 0);
    document.getElementById('insp-cam-pitch-val').textContent = `${Math.round(item.camPitchDeg || 0)}°`;
  }

  const tipEl = document.getElementById('sel-tip');
  tipEl.textContent = item.tip || '';
  tipEl.hidden = !item.tip;
  syncAllSliders();
}

function setViewMode(mode) {
  state.viewMode = mode;
  walkState.glide = null;
  walkReticle.visible = false;
  document.getElementById('btn-view-3d').classList.toggle('active', mode === '3d');
  document.getElementById('btn-view-walk').classList.toggle('active', mode === 'walk');
  document.getElementById('btn-view-top').classList.toggle('active', mode === 'top');
  document.getElementById('btn-view-camera').classList.toggle('active', mode === 'camera');
  document.getElementById('phone-preview').hidden = mode === 'camera';

  const hint = document.getElementById('bottom-hint');
  if (mode === 'walk') {
    selectItem(null);
    controls.enabled = false;
    mainCamera.fov = 62;
    mainCamera.updateProjectionMatrix();
    applyWalkCameraPose();
    hint.textContent = 'Walk 360°: Click any spot on the floor to move there · Drag to look 360° · WASD keys also walk';
  } else {
    controls.enabled = mode !== 'camera';
    mainCamera.fov = 42;
    mainCamera.updateProjectionMatrix();
    hint.textContent = 'Drag to orbit · Double-click floor to focus · Click any light, camera, or furniture to move or edit';
    if (mode === 'top') {
      controls.target.set(W_FT * 0.5, 0, L_FT * 0.5);
      mainCamera.position.set(W_FT * 0.5, Math.max(18, MAX_SPAN_FT * 1.55), L_FT * 0.5 + 0.01);
      controls.update();
    } else if (mode === '3d') {
      controls.target.set(...HERO_POSE.target);
      mainCamera.position.set(...HERO_POSE.pos);
      controls.update();
    }
  }
  requestRender(true);
}

function updateCompareClip(nextPct) {
  const compareRange = document.getElementById('compare-range');
  const pct = nextPct !== undefined ? Math.max(0, Math.min(100, Number(nextPct))) : Number(compareRange.value);
  if (nextPct !== undefined) compareRange.value = String(pct);
  const sliderBar = document.querySelector('.compare-slider-bar');
  if (sliderBar && !sliderBar.hidden) {
    document.getElementById('compare-after-clip').style.clipPath = `inset(0 0 0 ${pct}%)`;
    document.getElementById('compare-divider').style.left = `${pct}%`;
  }
  syncSliderCss(compareRange);
}

function getExportJson() {
  return JSON.stringify(buildExportConfig(STUDIO_CONFIG, state), null, 2);
}

async function copyConfigToClipboard() {
  const json = getExportJson();
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(json);
    } else {
      throw new Error('Clipboard API unavailable');
    }
  } catch {
    const ta = document.createElement('textarea');
    ta.value = json;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
  showToast('Copied room.config.json · Paste back to your AI agent');
}

function downloadConfigJson() {
  const json = getExportJson();
  const blob = new Blob([json + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'room.config.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Downloaded room.config.json');
}

// === Event Bindings ===
function bindEvents() {
  document.getElementById('btn-view-3d').addEventListener('click', () => setViewMode('3d'));
  document.getElementById('btn-view-walk').addEventListener('click', () => setViewMode('walk'));
  document.getElementById('btn-view-top').addEventListener('click', () => setViewMode('top'));
  document.getElementById('btn-view-camera').addEventListener('click', () => setViewMode('camera'));

  document.getElementById('btn-copy-config').addEventListener('click', copyConfigToClipboard);
  document.getElementById('btn-download-config').addEventListener('click', downloadConfigJson);

  window.addEventListener('keydown', (e) => {
    if (state.viewMode !== 'walk' || e.target.matches('input, select, textarea')) return;
    const step = 0.65;
    const fwdX = -Math.sin(walkState.yaw);
    const fwdZ = -Math.cos(walkState.yaw);
    const rightX = Math.cos(walkState.yaw);
    const rightZ = -Math.sin(walkState.yaw);
    let dx = 0, dz = 0;
    if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') { dx += fwdX * step; dz += fwdZ * step; }
    if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') { dx -= fwdX * step; dz -= fwdZ * step; }
    if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') { dx += rightX * step; dz += rightZ * step; }
    if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') { dx -= rightX * step; dz -= rightZ * step; }
    if (dx !== 0 || dz !== 0) {
      e.preventDefault();
      walkState.pos.x = Math.max(1.0, Math.min(W_FT - 1.0, walkState.pos.x + dx));
      walkState.pos.z = Math.max(1.0, Math.min(L_FT - 1.0, walkState.pos.z + dz));
      requestRender(false);
    }
  });

  document.querySelectorAll('#lens-strip .lens-dot').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lensMm = Number(btn.dataset.lens);
      syncViewfinderUI();
    });
  });
  document.getElementById('chk-safe-zones').addEventListener('change', syncViewfinderUI);
  document.getElementById('btn-vf-size').addEventListener('click', () => {
    document.getElementById('phone-preview').classList.toggle('expanded');
  });

  document.getElementById('env-ceiling-on').addEventListener('change', (e) => {
    state.env.ceilingOn = e.target.checked;
    syncEnvironment();
    requestRender(true);
  });

  document.getElementById('env-curtains-all').addEventListener('change', (e) => {
    for (const winId of Object.keys(shell.windowControls)) {
      state.env.curtainsClosed[winId] = e.target.checked;
    }
    syncEnvironment();
    syncSidebarSwitches();
    requestRender(true);
  });

  document.getElementById('chk-labels').addEventListener('change', (e) => {
    state.showLabels = e.target.checked;
    labelsLayer.hidden = !state.showLabels;
    requestRender(false);
  });

  document.getElementById('chk-light-cones').addEventListener('change', (e) => {
    state.showLightCones = e.target.checked;
    state.items.filter((i) => i.category === 'light').forEach(syncItemTransformAndVisuals);
    requestRender(false);
  });

  document.getElementById('chk-frustum').addEventListener('change', (e) => {
    state.showFrustum = e.target.checked;
    const cam = getMainCameraItem();
    if (cam) syncItemTransformAndVisuals(cam);
    requestRender(false);
  });

  document.getElementById('quick-key-on').addEventListener('change', (e) => {
    const it = getItem('softbox_key');
    if (!it) return;
    it.visible = true;
    it.light.on = e.target.checked;
    syncItemTransformAndVisuals(it);
    syncSelectedCardUI();
    requestRender(true);
  });

  document.getElementById('quick-fill-on').addEventListener('change', (e) => {
    const it = getItem('softbox_fill');
    if (!it) return;
    it.visible = e.target.checked;
    it.light.on = e.target.checked;
    syncItemTransformAndVisuals(it);
    syncSelectedCardUI();
    requestRender(true);
  });

  document.getElementById('quick-warm-on').addEventListener('change', (e) => {
    const on = e.target.checked;
    state.items.forEach((it) => {
      if (it.category === 'light' && it.visible && ['practical_lamp', 'led_wand', 'uplight', 'led_panel'].includes(it.kind)) {
        it.light.on = on;
        syncItemTransformAndVisuals(it);
      }
    });
    syncSelectedCardUI();
    requestRender(true);
  });

  document.getElementById('quick-macro-on').addEventListener('change', (e) => {
    const it = getItem('macro_lamp');
    if (!it) return;
    if (e.target.checked) it.visible = true;
    it.light.on = e.target.checked;
    syncItemTransformAndVisuals(it);
    syncSelectedCardUI();
    requestRender(true);
  });

  document.getElementById('btn-deselect').addEventListener('click', () => selectItem(null));

  document.getElementById('btn-rot-left').addEventListener('click', () => {
    const it = getItem(state.selectedId);
    if (!it) return;
    it.rotDeg = Math.round((((it.rotDeg || 0) - 20 + 180) % 360 + 360) % 360 - 180);
    syncItemTransformAndVisuals(it);
    requestRender(true);
  });

  document.getElementById('btn-rot-right').addEventListener('click', () => {
    const it = getItem(state.selectedId);
    if (!it) return;
    it.rotDeg = Math.round((((it.rotDeg || 0) + 20 + 180) % 360 + 360) % 360 - 180);
    syncItemTransformAndVisuals(it);
    requestRender(true);
  });

  document.getElementById('btn-aim-chair').addEventListener('click', () => {
    const it = getItem(state.selectedId);
    const chair = getItem('exec_chair') || state.items.find((x) => x.kind === 'exec_chair');
    if (!it || !chair) return;
    it.rotDeg = Math.round(THREE.MathUtils.radToDeg(Math.atan2(chair.x - it.x, chair.z - it.z)));
    syncItemTransformAndVisuals(it);
    requestRender(true);
  });

  document.getElementById('btn-delete-item').addEventListener('click', () => {
    const idx = state.items.findIndex((i) => i.id === state.selectedId);
    if (idx === -1) return;
    const item = state.items[idx];
    if (item.category === 'camera') return;

    if (item.id.startsWith('custom_')) {
      state.items.splice(idx, 1);
      const entry = meshMap.get(item.id);
      if (entry) itemsGroup.remove(entry.group);
      meshMap.delete(item.id);
    } else {
      item.visible = false;
      item._removedByUser = true;
      if (item.light) item.light.on = false;
      syncItemTransformAndVisuals(item);
      syncSidebarSwitches();
    }
    selectItem(null);
    requestRender(true);
  });

  document.getElementById('insp-light-on').addEventListener('change', (e) => {
    const it = getItem(state.selectedId);
    if (!it?.light) return;
    it.light.on = e.target.checked;
    syncItemTransformAndVisuals(it);
    syncSidebarSwitches();
    requestRender(true);
  });

  document.getElementById('insp-intensity').addEventListener('input', (e) => {
    const it = getItem(state.selectedId);
    if (!it?.light) return;
    it.light.intensity = Number(e.target.value);
    document.getElementById('insp-intensity-val').textContent = `${it.light.intensity}%`;
    syncSliderCss(e.target);
    syncItemTransformAndVisuals(it);
    requestRender(true);
  });

  document.getElementById('insp-kelvin').addEventListener('input', (e) => {
    const it = getItem(state.selectedId);
    if (!it?.light) return;
    it.light.kelvin = Number(e.target.value);
    it.light.customHex = null;
    document.getElementById('insp-kelvin-val').textContent = kelvinToFriendlyWord(it.light.kelvin);
    syncSliderCss(e.target);
    syncItemTransformAndVisuals(it);
    requestRender(true);
  });

  document.getElementById('insp-y').addEventListener('input', (e) => {
    const it = getItem(state.selectedId);
    if (!it) return;
    it.y = Number(e.target.value);
    document.getElementById('insp-y-val').textContent = inchesToFeetText(it.y);
    syncSliderCss(e.target);
    rebuildSingleItemMesh(it);
    requestRender(true);
  });

  document.getElementById('insp-tilt').addEventListener('input', (e) => {
    const it = getItem(state.selectedId);
    if (!it?.light) return;
    it.light.tiltDeg = Number(e.target.value);
    document.getElementById('insp-tilt-val').textContent = `${it.light.tiltDeg}°`;
    syncSliderCss(e.target);
    syncItemTransformAndVisuals(it);
    requestRender(true);
  });

  ['w', 'd', 'h'].forEach((dim) => {
    document.getElementById(`insp-${dim}`).addEventListener('change', (e) => {
      const it = getItem(state.selectedId);
      const val = Number(e.target.value);
      if (!it || !Number.isFinite(val) || val < 1) return;
      it[dim] = val;
      rebuildSingleItemMesh(it);
      requestRender(true);
    });
  });

  document.getElementById('insp-cam-y').addEventListener('input', (e) => {
    const it = getItem(state.selectedId);
    if (!it) return;
    it.y = Number(e.target.value);
    document.getElementById('insp-cam-y-val').textContent = inchesToFeetText(it.y);
    syncSliderCss(e.target);
    rebuildSingleItemMesh(it);
    requestRender(true);
  });

  document.getElementById('insp-cam-pitch').addEventListener('input', (e) => {
    const it = getItem(state.selectedId);
    if (!it) return;
    it.camPitchDeg = Number(e.target.value);
    document.getElementById('insp-cam-pitch-val').textContent = `${it.camPitchDeg}°`;
    syncSliderCss(e.target);
    syncItemTransformAndVisuals(it);
    requestRender(true);
  });

  // Modals
  document.getElementById('btn-open-mockups').addEventListener('click', async () => {
    await loadStudioMediaGallery();
    document.getElementById('modal-mockups').showModal();
  });

  document.getElementById('btn-open-plan').addEventListener('click', () => {
    renderPlanModal();
    document.getElementById('modal-plan').showModal();
  });

  document.getElementById('btn-add-item').addEventListener('click', () => {
    renderAddPropModal();
    document.getElementById('modal-add-prop').showModal();
  });

  // Before / After Slider + Direct Photo Drag
  const compareRange = document.getElementById('compare-range');
  compareRange.addEventListener('input', () => updateCompareClip());
  updateCompareClip();

  const compareBox = document.querySelector('.compare-box');
  let draggingCompare = false;
  const setCompareFromPointer = (clientX) => {
    const r = compareBox.getBoundingClientRect();
    if (r.width <= 0) return;
    updateCompareClip(((clientX - r.left) / r.width) * 100);
  };
  compareBox.addEventListener('pointerdown', (e) => {
    if (!compareBox.classList.contains('is-slider') || e.button !== 0) return;
    draggingCompare = true;
    compareBox.setPointerCapture(e.pointerId);
    setCompareFromPointer(e.clientX);
  });
  compareBox.addEventListener('pointermove', (e) => {
    if (!draggingCompare) return;
    setCompareFromPointer(e.clientX);
  });
  const endCompareDrag = (e) => {
    if (!draggingCompare) return;
    draggingCompare = false;
    try { compareBox.releasePointerCapture(e.pointerId); } catch (_) {}
  };
  compareBox.addEventListener('pointerup', endCompareDrag);
  compareBox.addEventListener('pointercancel', endCompareDrag);

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, dialog); });
      dialog.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e, dialog)) dialog.close(); });
    }
  }
}

async function loadStudioMediaGallery() {
  const compareWrap = document.getElementById('mockups-compare-wrap');
  const emptyMockups = document.getElementById('mockups-empty-state');
  const photoGrid = document.getElementById('original-photos-grid');
  const emptyPhotos = document.getElementById('photos-empty-state');

  try {
    const res = await fetch('/api/studio-media');
    const data = await res.json();
    const mockups = data.mockups || [];
    const photos = data.photos || [];

    const beforeMockup = mockups.find((m) => /before/i.test(m.name));
    const afterMockups = mockups.filter((m) => m !== beforeMockup);

    if (afterMockups.length === 0 && !beforeMockup) {
      compareWrap.hidden = true;
      emptyMockups.hidden = false;
    } else {
      compareWrap.hidden = false;
      emptyMockups.hidden = true;

      const beforeUrl = beforeMockup ? beforeMockup.url : photos[0]?.url || '';
      const beforeImg = document.getElementById('compare-before-img');
      if (beforeUrl) beforeImg.src = beforeUrl;

      const displayList = afterMockups.length > 0 ? afterMockups : [beforeMockup];
      const selector = document.getElementById('mockup-selector');
      selector.innerHTML = '';

      const prettyLabel = (name) =>
        name
          .replace(/\.[^.]+$/, '')
          .replace(/^\d+[-_]+/, '')
          .replace(/[-_]+/g, ' ')
          .replace(/\b\w/g, (ch) => ch.toUpperCase());

      displayList.forEach((m, i) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `seg-btn${i === 0 ? ' active' : ''}`;
        btn.dataset.mockupName = m.name;
        btn.textContent = prettyLabel(m.name);

        const activate = () => {
          const isVert = /vertical|9x16|shorts/i.test(m.name);
          const isWide = /wide|16x9|youtube/i.test(m.name);
          const hasBefore = Boolean(beforeUrl) && m !== beforeMockup && !isVert && !isWide;

          const box = document.querySelector('.compare-box');
          const afterImg = document.getElementById('compare-after-img');
          const clip = document.getElementById('compare-after-clip');
          const divider = document.getElementById('compare-divider');
          const sliderBar = document.querySelector('.compare-slider-bar');
          const leftTag = document.querySelector('.tag-left');

          afterImg.src = m.url;
          document.getElementById('compare-after-label').textContent = prettyLabel(m.name).toUpperCase();
          selector.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));

          if (!hasBefore) {
            box.classList.remove('is-slider');
            box.style.aspectRatio = isVert ? '9 / 16' : isWide ? '16 / 9' : '4 / 3';
            box.style.width = isVert ? 'min(340px, calc(56dvh * 9 / 16))' : '100%';
            box.style.maxWidth = isVert ? '340px' : '100%';
            box.style.margin = '0 auto';
            beforeImg.hidden = true;
            leftTag.hidden = true;
            divider.hidden = true;
            sliderBar.hidden = true;
            clip.style.clipPath = 'none';
          } else {
            box.classList.add('is-slider');
            box.style.aspectRatio = '4 / 3';
            box.style.width = '100%';
            box.style.maxWidth = '';
            box.style.margin = '';
            beforeImg.hidden = false;
            leftTag.hidden = false;
            divider.hidden = false;
            sliderBar.hidden = false;
            updateCompareClip();
          }
        };
        btn.addEventListener('click', activate);
        selector.appendChild(btn);
        if (i === 0) activate();
      });
    }

    photoGrid.innerHTML = '';
    if (photos.length === 0) {
      emptyPhotos.hidden = false;
    } else {
      emptyPhotos.hidden = true;
      for (const p of photos) {
        const card = document.createElement('div');
        card.className = 'photo-card';
        const img = document.createElement('img');
        img.src = p.url;
        img.alt = p.name;
        img.loading = 'lazy';
        const cap = document.createElement('p');
        cap.textContent = p.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
        card.append(img, cap);
        photoGrid.appendChild(card);
      }
    }
  } catch (err) {
    compareWrap.hidden = true;
    emptyMockups.hidden = false;
    emptyPhotos.hidden = false;
    console.error('Could not load studio media', err);
  }
}

function renderPlanModal() {
  const el = document.getElementById('plan-content');
  el.innerHTML = '';
  for (const phase of PLAN_DATA) {
    const card = document.createElement('article');
    card.className = `plan-card${phase.highlight ? ' highlight' : ''}`;
    card.innerHTML = `
      <span class="plan-budget">${phase.budget}</span>
      <h2>${phase.title}</h2>
      <ul class="plan-list">${(phase.items || []).map((li) => `<li>${li}</li>`).join('')}</ul>
    `;
    el.appendChild(card);
  }
}

function renderAddPropModal() {
  const grid = document.getElementById('add-prop-grid');
  grid.innerHTML = '';
  const dialog = document.getElementById('modal-add-prop');
  for (const prop of getAddableProps(STUDIO_CONFIG)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'prop-option-btn';
    btn.innerHTML = `<strong>${prop.label}</strong><span>${prop.desc}</span>`;
    btn.addEventListener('click', () => {
      const newItem = structuredClone(prop.template);
      newItem.id = `custom_${Date.now()}`;
      state.items.push(newItem);
      rebuildSingleItemMesh(newItem);
      selectItem(newItem.id);
      requestRender(true);
      dialog.close();
    });
    grid.appendChild(btn);
  }

  const removedItems = state.items.filter((it) => !it.visible && it._removedByUser);
  const restoreSec = document.getElementById('restore-section');
  const restoreGrid = document.getElementById('restore-prop-grid');
  restoreGrid.innerHTML = '';
  restoreSec.hidden = removedItems.length === 0;
  for (const it of removedItems) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'prop-option-btn';
    btn.innerHTML = `<strong>Bring Back · ${friendlyName(it)}</strong><span>Restore to your room</span>`;
    btn.addEventListener('click', () => {
      it.visible = true;
      it._removedByUser = false;
      syncItemTransformAndVisuals(it);
      syncSidebarSwitches();
      selectItem(it.id);
      requestRender(true);
      dialog.close();
    });
    restoreGrid.appendChild(btn);
  }
}

function getAttachedWall(item) {
  if (!['wall_frames', 'sports_frames', 'wood_slats'].includes(item.kind)) return null;
  if (item.x <= 4) return 'west';
  if (item.x >= ROOM.widthIn - 4) return 'east';
  if (item.z <= 4) return 'north';
  if (item.z >= ROOM.lengthIn - 4) return 'south';
  return null;
}

function updateWallCutaway(camPos, isTrueCamera) {
  const syncWallDecor = () => {
    for (const it of state.items) {
      const wallKey = getAttachedWall(it);
      if (!wallKey) continue;
      const entry = meshMap.get(it.id);
      if (entry) entry.group.visible = !!it.visible && shell.walls[wallKey].visible;
    }
  };

  if (isTrueCamera) {
    shell.walls.north.visible = true;
    shell.walls.south.visible = true;
    shell.walls.west.visible = true;
    shell.walls.east.visible = true;
    shell.walls.ceilingGroup.visible = true;
    syncWallDecor();
    return;
  }

  shell.walls.ceilingGroup.visible = camPos.y < H_FT - 0.5;
  if (state.viewMode === 'top') {
    shell.walls.north.visible = true;
    shell.walls.south.visible = true;
    shell.walls.west.visible = true;
    shell.walls.east.visible = true;
    syncWallDecor();
    return;
  }

  shell.walls.north.visible = camPos.z > -0.2;
  shell.walls.south.visible = camPos.z < L_FT + 0.2;
  shell.walls.west.visible = camPos.x > -0.2;
  shell.walls.east.visible = camPos.x < W_FT + 0.2;
  syncWallDecor();
}

const projVec = new THREE.Vector3();
function updateFloatingLabels(mainW, mainH) {
  const show = state.showLabels && state.viewMode !== 'camera' && state.viewMode !== 'walk';
  labelsLayer.hidden = !show;
  if (!show) return;

  const activeKeys = new Set();
  const place = (key, text, worldPos, isNew = false) => {
    activeKeys.add(key);
    const el = ensureLabelEl(key, text, isNew);
    projVec.copy(worldPos).project(mainCamera);
    if (projVec.z > 1 || projVec.x < -0.92 || projVec.x > 0.92 || projVec.y < -0.88 || projVec.y > 0.88) {
      el.style.display = 'none';
      return;
    }
    el.style.display = 'block';
    el.style.left = `${(projVec.x * 0.5 + 0.5) * mainW}px`;
    el.style.top = `${(-projVec.y * 0.5 + 0.5) * mainH}px`;
  };

  if (shell.doorLandmark && shell.walls[shell.doorLandmark.wall]?.visible) {
    place(shell.doorLandmark.id, shell.doorLandmark.text, shell.doorLandmark.pos);
  }

  for (const it of state.items) {
    if (!it.showLabel) continue;
    const entry = meshMap.get(it.id);
    if (!it.visible || (entry && !entry.group.visible)) continue;
    const labelY = it.category === 'light' || it.category === 'camera'
      ? inToFt(it.y) + 1.1
      : inToFt(it.h || 30) + 0.65;
    place(it.id, friendlyName(it), new THREE.Vector3(inToFt(it.x), labelY, inToFt(it.z)), !!it.isNew);
  }

  for (const [k, el] of labelElements.entries()) {
    if (!activeKeys.has(k)) el.style.display = 'none';
  }
}

function handleResize() {
  const w = wrap.clientWidth;
  const h = wrap.clientHeight;
  if (!w || !h) return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isDemoMode ? 2 : 1.5));
  mainCamera.aspect = w / h;
  mainCamera.updateProjectionMatrix();
  renderer.setSize(w, h);
  requestRender(true);
}
window.addEventListener('resize', handleResize);
new ResizeObserver(handleResize).observe(wrap);

function renderFrame(force = false) {
  const isForced = force === true;
  if (!isForced) {
    rafPending = false;
    if (document.hidden || (!viewDirty && !sceneDirty && !walkState.glide)) return;
  }

  if (walkState.glide) {
    const g = walkState.glide;
    const t = Math.min(1, (performance.now() - g.start) / g.duration);
    const ease = 1 - Math.pow(1 - t, 3);
    if (g.mode === 'walk' && state.viewMode === 'walk') {
      walkState.pos.lerpVectors(g.fromPos, g.toPos, ease);
    } else if (g.mode === '3d' && state.viewMode === '3d') {
      mainCamera.position.lerpVectors(g.fromPos, g.toPos, ease);
      if (g.fromTarget && g.toTarget) controls.target.lerpVectors(g.fromTarget, g.toTarget, ease);
      controls.update();
    }
    if (t >= 1) walkState.glide = null;
    else {
      rafPending = true;
      requestAnimationFrame(renderFrame);
    }
  }

  if (state.viewMode === 'walk') applyWalkCameraPose();

  const mainW = wrap.clientWidth;
  const mainH = wrap.clientHeight;
  if (!mainW || !mainH) return;

  const camItem = getMainCameraItem();
  const camEntry = camItem ? meshMap.get(camItem.id) : null;
  const shouldRedrawPhone = sceneDirty && state.viewMode !== 'camera';

  if (sceneDirty) renderer.shadowMap.needsUpdate = true;

  const savedCones = [];

  // 1. Live Camera Viewfinder Pass
  if (shouldRedrawPhone) {
    const prevReticle = walkReticle.visible;
    walkReticle.visible = false;
    plannerFillLight.intensity = 0;
    scene.environmentIntensity = 0.14;
    scene.background.setHex(0x09090b);
    updateWallCutaway(studioCamera.position, true);

    for (const [id, entry] of meshMap.entries()) {
      if (entry.selRing) entry.selRing.visible = false;
      if (entry.lightBundle?.beamCone) {
        savedCones.push([entry.lightBundle.beamCone, entry.lightBundle.beamCone.visible]);
        entry.lightBundle.beamCone.visible = false;
      }
      if (camItem && id === camItem.id) entry.group.visible = false;
    }

    const aspectNum = getAspectNumber(state.aspect);
    const maxSub = Math.min(mainW, mainH, isDemoMode ? 720 : 360);
    let subW = maxSub;
    let subH = subW / aspectNum;
    if (subH > maxSub) {
      subH = maxSub;
      subW = subH * aspectNum;
    }
    subW = Math.max(64, Math.floor(subW));
    subH = Math.max(64, Math.floor(subH));

    renderer.setScissorTest(true);
    renderer.setViewport(0, 0, subW, subH);
    renderer.setScissor(0, 0, subW, subH);
    renderer.render(scene, studioCamera);

    const dpr = renderer.getPixelRatio();
    const srcW = Math.min(renderer.domElement.width, Math.round(subW * dpr));
    const srcH = Math.min(renderer.domElement.height, Math.round(subH * dpr));
    const srcY = Math.max(0, renderer.domElement.height - srcH);
    vfCtx.imageSmoothingEnabled = true;
    vfCtx.imageSmoothingQuality = 'high';
    vfCtx.clearRect(0, 0, vfCanvas.width, vfCanvas.height);
    vfCtx.drawImage(renderer.domElement, 0, srcY, srcW, srcH, 0, 0, vfCanvas.width, vfCanvas.height);

    for (const [cone, vis] of savedCones) cone.visible = vis;
    if (camEntry) camEntry.group.visible = !!camItem?.visible;
    walkReticle.visible = prevReticle;
    refreshSelectionVisuals();
    renderer.shadowMap.needsUpdate = false;
  }

  // 2. Main Full-Bleed Pass
  const isFullCam = state.viewMode === 'camera';
  const isWalk = state.viewMode === 'walk';
  plannerFillLight.intensity = isFullCam ? 0 : isWalk ? 0.65 : 0.92;
  scene.environmentIntensity = isFullCam ? 0.14 : 0.24;
  scene.background.setHex(0x0c0c0f);
  const mainCam = isFullCam ? studioCamera : mainCamera;

  updateWallCutaway(mainCam.position, isFullCam || isWalk);

  if (isFullCam) {
    if (camEntry) camEntry.group.visible = false;
    for (const entry of meshMap.values()) {
      if (entry.selRing) entry.selRing.visible = false;
      if (entry.lightBundle?.beamCone) entry.lightBundle.beamCone.visible = false;
    }
  } else if (camEntry) {
    camEntry.group.visible = !!camItem?.visible;
  }

  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, mainW, mainH);
  renderer.render(scene, mainCam);

  updateFloatingLabels(mainW, mainH);

  viewDirty = false;
  sceneDirty = false;
}

// === Boot ===
renderStageButtons();
renderWindowSwitches();
bindEvents();
loadStage(state.stageId);
renderFormatList();
syncViewfinderUI();
handleResize();
requestRender(true);

window.__studioDemo = createStudioDemoHook({
  isDemoMode,
  state,
  walkState,
  mainCamera,
  studioCamera,
  controls,
  renderer,
  vfCanvas,
  heroPose: HERO_POSE,
  getItem,
  loadStage,
  applyFormatPreset,
  setViewMode,
  selectItem,
  syncItemTransformAndVisuals,
  rebuildSingleItemMesh,
  syncEnvironment,
  syncSidebarSwitches,
  syncViewfinderUI,
  syncSelectedCardUI,
  applyWalkCameraPose,
  isOverMainDesk,
  loadStudioMediaGallery,
  updateCompareClip,
  renderPlanModal,
  getExportJson,
  forceRenderNow
});
