import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  STUDIO_CONFIG,
  ROOM,
  parseColorHex,
  buildStageState,
  buildExportConfig,
  focalLengthToVFov
} from './configLoader.js';
import {
  CATALOG_TABS,
  LIGHT_COLOR_SWATCHES,
  WALL_MOUNTED_KINDS,
  getWallPaintSwatches,
  getCatalogItems
} from './catalog.js';
import {
  buildRoomShell,
  buildStudioItemMesh,
  syncLightRigFromItem,
  updateCameraFrustumGeometry,
  setRoomWallColor,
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

const CATALOG_ITEMS = getCatalogItems(STUDIO_CONFIG);
const BASE_WALL_HEX = STUDIO_CONFIG.room?.colors?.wall || '#e2d5c1';
const WALL_PAINT_SWATCHES = getWallPaintSwatches(BASE_WALL_HEX);

const BG_LIGHT_KINDS = new Set([
  'practical_lamp',
  'orb_lamp_fado',
  'edison_cage',
  'led_wand',
  'uplight',
  'corner_bar_lamp',
  'neon_sign'
]);
const SHELF_PROP_KINDS = new Set(['plant_pothos', 'pixel_clock', 'headphone_stand', 'display_box']);
const TABLE_LAMP_KINDS = new Set(['practical_lamp', 'orb_lamp_fado', 'edison_cage']);
const SIDE_TABLE_KINDS = new Set(['side_table', 'side_table_white']);
const FLOOR_PLANT_KINDS = new Set(['plant', 'plant_monstera', 'plant_fiddle']);

const BUILTIN_PRICE_BY_KIND = {
  led_wand: 24,
  side_table: 28,
  side_table_white: 20,
  wall_frames: 16,
  wood_slats: 90,
  practical_lamp: 14,
  orb_lamp_fado: 30,
  edison_cage: 28,
  macro_lamp: 28,
  uplight: 15,
  corner_bar_lamp: 65,
  neon_sign: 60,
  desk_mat: 18,
  plant: 20,
  plant_monstera: 35,
  plant_fiddle: 42,
  plant_pothos: 16,
  framed_jersey: 42,
  acoustic_hex: 32,
  pegboard_skadis: 24,
  floating_shelves: 28,
  pixel_clock: 26,
  headphone_stand: 16,
  display_box: 18
};

function getItemSlot(item) {
  if (!item) return null;
  if (item.slot) return item.slot;
  if (WALL_MOUNTED_KINDS.has(item.kind)) {
    return item.kind === 'neon_sign' ? 'wall_sign' : 'wall_right';
  }
  if (item.kind === 'led_wand') return 'back_accent';
  if (TABLE_LAMP_KINDS.has(item.kind)) return 'table_lamp';
  if (SIDE_TABLE_KINDS.has(item.kind)) return 'side_table';
  if (FLOOR_PLANT_KINDS.has(item.kind)) return 'floor_plant';
  if (item.kind === 'corner_bar_lamp' || item.kind === 'uplight') return 'corner_light';
  if (item.kind === 'plant_pothos') return 'shelf_plant';
  return null;
}

function isBackgroundAccentLight(item) {
  if (!item || !item.visible || !item.light) return false;
  if (BG_LIGHT_KINDS.has(item.kind)) return true;
  if (item.kind === 'led_panel' && (item.light.kelvin || 5200) <= 3500) return true;
  return false;
}

function getItemShopUrl(item) {
  if (!item) return null;
  if (item.shopUrl) return item.shopUrl;
  const match = CATALOG_ITEMS.find((c) => c.template?.kind === item.kind && c.shopUrl);
  return match ? match.shopUrl : null;
}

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
  wallColorId: 'current_wall',
  wallColorHex: BASE_WALL_HEX,
  catalogTab: 'wall',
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
  if (WALL_MOUNTED_KINDS.has(item.kind)) return { hx: 2, hz: 2, floorSolid: false };
  if (SHELF_PROP_KINDS.has(item.kind) || TABLE_LAMP_KINDS.has(item.kind)) {
    return { hx: 2, hz: 2, floorSolid: false };
  }
  if (item.kind === 'softbox') return { hx: 10, hz: 10, floorSolid: true };
  if (item.kind === 'led_panel') return { hx: 7, hz: 7, floorSolid: true };
  if (item.kind === 'led_wand') return { hx: 2.5, hz: 2.5, floorSolid: true };
  if (item.kind === 'corner_bar_lamp') return { hx: 4, hz: 4, floorSolid: true };
  if (item.kind === 'uplight') return { hx: 3, hz: 3, floorSolid: true };
  if (item.kind === 'camera') return { hx: item._onDesk ? 4 : 9, hz: item._onDesk ? 4 : 9, floorSolid: !item._onDesk };
  if (FLOOR_PLANT_KINDS.has(item.kind)) return { hx: 9, hz: 9, floorSolid: true };
  if (['desk_mat', 'macro_lamp'].includes(item.kind)) {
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

  if (state.stageId === STAGES[0]?.id && state.wallColorId !== 'current_wall') {
    state.wallColorId = 'current_wall';
    state.wallColorHex = BASE_WALL_HEX;
    setRoomWallColor(shell, BASE_WALL_HEX);
  }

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
    } else if (WALL_MOUNTED_KINDS.has(draggingItem.kind)) {
      const wall = getAttachedWall(draggingItem);
      const halfSpan = Math.min(40, (draggingItem.w || 24) / 2);
      if (wall === 'north' || wall === 'south') {
        draggingItem.x = Math.round(Math.max(8 + halfSpan, Math.min(ROOM.widthIn - 8 - halfSpan, rawX)));
      } else {
        const inset = draggingItem.kind === 'floating_shelves' ? 4.5 : 1.4;
        draggingItem.x = wall === 'west' ? inset : Number((ROOM.widthIn - inset).toFixed(1));
        draggingItem.z = Math.round(Math.max(8 + halfSpan, Math.min(ROOM.lengthIn - 8 - halfSpan, rawZ)));
      }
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

    if (SIDE_TABLE_KINDS.has(draggingItem.kind) && (dxIn !== 0 || dzIn !== 0)) {
      for (const lamp of state.items) {
        if (lamp.visible && TABLE_LAMP_KINDS.has(lamp.kind)) {
          lamp.x += dxIn;
          lamp.z += dzIn;
          syncItemTransformAndVisuals(lamp);
        }
      }
    }

    if (draggingItem.kind === 'bookshelf' && (dxIn !== 0 || dzIn !== 0)) {
      for (const prop of state.items) {
        if (prop.visible && SHELF_PROP_KINDS.has(prop.kind)) {
          prop.x += dxIn;
          prop.z += dzIn;
          syncItemTransformAndVisuals(prop);
        }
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

  document.getElementById('quick-key-on').checked = !!(key?.visible && key.light?.on);
  document.getElementById('quick-fill-on').checked = !!(fill?.visible && fill.light?.on);
  document.getElementById('quick-warm-on').checked = state.items.some((it) => isBackgroundAccentLight(it) && it.light.on);
  document.getElementById('quick-macro-on').checked = !!(macro?.visible && macro.light?.on);
}

function syncViewfinderUI() {
  const fmt = FORMAT_PRESETS.find((f) => f.id === state.formatId);
  document.getElementById('vf-label').textContent = fmt ? `${CAMERA_NAME} · ${fmt.name}` : CAMERA_NAME;

  const zoomText = state.lensMm <= 16 ? '.5× (13mm)' : state.lensMm >= 40 ? '2× (48mm)' : '1× (24mm)';
  const fullBadge = document.getElementById('fullcam-badge');
  if (fullBadge) {
    fullBadge.textContent = `${state.aspect === '16:9' ? '16:9 YOUTUBE' : '9:16 SHORTS'} · ${zoomText}`;
  }

  document.querySelectorAll('#lens-strip .lens-dot, #fullcam-lens-strip .lens-dot').forEach((btn) => {
    const mm = Number(btn.dataset.lens);
    const active =
      (mm === 13 && state.lensMm <= 16) ||
      (mm === 24 && state.lensMm > 16 && state.lensMm < 40) ||
      (mm === 48 && state.lensMm >= 40);
    btn.classList.toggle('active', active);
    btn.textContent = mm === 13 ? (active ? '.5×' : '.5') : mm === 24 ? (active ? '1×' : '1') : (active ? '2×' : '2');
  });

  document.querySelectorAll('[data-fullcam-aspect]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.fullcamAspect === state.aspect);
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

  const safeChecked = document.getElementById('chk-safe-zones').checked;
  const fullSafeChk = document.getElementById('chk-fullcam-safe');
  if (fullSafeChk) fullSafeChk.checked = safeChecked;

  const showSafe = safeChecked && state.aspect === '9:16';
  document.getElementById('vf-safe-zones').hidden = !showSafe;
  const fullSafeEl = document.getElementById('fullcam-safe-zones');
  if (fullSafeEl) fullSafeEl.hidden = !showSafe;

  const cam = getMainCameraItem();
  if (cam) syncItemTransformAndVisuals(cam);
  requestRender(true);
}

function syncSelectedCardUI() {
  const hintBar = document.getElementById('bottom-hint');
  const fullCamBar = document.querySelector('.fullcam-bar');
  const card = document.getElementById('selected-card');
  const item = state.selectedId ? getItem(state.selectedId) : null;

  if (!item) {
    card.hidden = true;
    hintBar.hidden = state.viewMode === 'camera';
    if (fullCamBar) fullCamBar.hidden = false;
    return;
  }

  hintBar.hidden = true;
  if (fullCamBar) fullCamBar.hidden = true;
  card.hidden = false;

  document.getElementById('sel-name').textContent = friendlyName(item);
  document.getElementById('sel-pos').textContent =
    `${item.isNew ? 'Suggested upgrade · ' : 'Existing item · '}${inchesToFeetText(item.x)} from west wall · ${inchesToFeetText(item.z)} from north wall`;

  document.getElementById('btn-aim-chair').hidden =
    item.category !== 'light' && item.category !== 'camera' && item.category !== 'desk_item';

  const shopBtn = document.getElementById('btn-shop-item');
  const shopUrl = getItemShopUrl(item);
  if (shopBtn) {
    if (shopUrl && item.isNew) {
      shopBtn.href = shopUrl;
      shopBtn.hidden = false;
    } else {
      shopBtn.hidden = true;
    }
  }

  document.getElementById('btn-delete-item').hidden = item.category === 'camera';

  document.getElementById('sel-light-row').hidden = item.category !== 'light';
  document.getElementById('sel-color-row').hidden = item.category !== 'light';
  document.getElementById('sel-size-row').hidden = item.category !== 'furniture' && item.category !== 'decor';
  document.getElementById('sel-cam-row').hidden = item.category !== 'camera';

  if (item.category === 'light' && item.light) {
    document.getElementById('insp-light-on').checked = !!item.light.on;
    document.getElementById('insp-intensity').value = item.light.intensity;
    document.getElementById('insp-intensity-val').textContent = `${item.light.intensity}%`;
    document.getElementById('insp-kelvin').value = item.light.kelvin || 5200;

    const currentCustomNum = item.light.customHex ? parseColorHex(item.light.customHex, 0) : null;
    const activeSwatch = currentCustomNum !== null
      ? LIGHT_COLOR_SWATCHES.find((s) => !s.kelvin && parseColorHex(s.hex, -1) === currentCustomNum)
      : null;

    document.getElementById('insp-kelvin-val').textContent = activeSwatch
      ? activeSwatch.name
      : kelvinToFriendlyWord(item.light.kelvin || 5200);
    document.getElementById('insp-y').value = Math.round(item.y);
    document.getElementById('insp-y-val').textContent = inchesToFeetText(item.y);
    document.getElementById('insp-tilt').value = Math.round(item.light.tiltDeg || 0);
    document.getElementById('insp-tilt-val').textContent = `${Math.round(item.light.tiltDeg || 0)}°`;

    const swatchWrap = document.getElementById('sel-color-swatches');
    swatchWrap.innerHTML = '';
    for (const sw of LIGHT_COLOR_SWATCHES) {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'color-dot';
      dot.style.background = sw.css;
      dot.title = sw.name;
      dot.setAttribute('aria-label', sw.name);
      const isMatch = sw.kelvin
        ? !item.light.customHex && Math.abs((item.light.kelvin || 5200) - sw.kelvin) <= 450
        : currentCustomNum !== null && parseColorHex(sw.hex, -1) === currentCustomNum;
      dot.classList.toggle('active', isMatch);
      dot.addEventListener('click', () => {
        item.light.on = true;
        if (sw.kelvin) {
          item.light.customHex = null;
          item.light.kelvin = sw.kelvin;
        } else {
          item.light.customHex = sw.hex;
        }
        if (item.kind === 'led_wand') {
          item.name = `RGB Wand (${sw.name})`;
          item.label = `RGB Wand`;
        }
        syncItemTransformAndVisuals(item);
        syncSidebarSwitches();
        syncSelectedCardUI();
        requestRender(true);
      });
      swatchWrap.appendChild(dot);
    }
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
  document.getElementById('fullcam-overlay').hidden = mode !== 'camera';

  const hint = document.getElementById('bottom-hint');
  if (mode === 'walk') {
    selectItem(null);
    controls.enabled = false;
    mainCamera.fov = 62;
    mainCamera.updateProjectionMatrix();
    applyWalkCameraPose();
    hint.textContent = 'Walk 360°: Click any spot on the floor to move there · Drag to look 360° · WASD keys also walk';
  } else if (mode === 'camera') {
    selectItem(null);
    controls.enabled = false;
    syncViewfinderUI();
  } else {
    controls.enabled = true;
    mainCamera.fov = 42;
    mainCamera.updateProjectionMatrix();
    hint.textContent = 'Drag to orbit · Double-click floor to focus · Click any light, camera, or furniture to move or edit';
    state.items.filter((i) => i.category === 'light').forEach(syncItemTransformAndVisuals);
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
  syncSelectedCardUI();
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

  document.querySelectorAll('#lens-strip .lens-dot, #fullcam-lens-strip .lens-dot').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lensMm = Number(btn.dataset.lens);
      syncViewfinderUI();
    });
  });
  document.querySelectorAll('[data-fullcam-aspect]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.aspect = btn.dataset.fullcamAspect;
      syncViewfinderUI();
    });
  });
  document.getElementById('chk-safe-zones').addEventListener('change', syncViewfinderUI);
  document.getElementById('chk-fullcam-safe').addEventListener('change', (e) => {
    document.getElementById('chk-safe-zones').checked = e.target.checked;
    syncViewfinderUI();
  });
  document.getElementById('btn-fullcam-exit').addEventListener('click', () => setViewMode('3d'));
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
      if (isBackgroundAccentLight(it)) {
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
    syncSelectedCardUI();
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

function buildCatalogSvg(entry) {
  const ps = entry.previewStyle || { bg: '#18181b', accent: '#ffffff', fg: '#ffffff', icon: 'box', text: '' };
  const a = ps.accent || '#ffffff';
  const f = ps.fg || '#ffffff';
  switch (ps.icon) {
    case 'jersey': {
      const j = entry.template?.jersey || {};
      const style = j.style || 'solid';
      const primary = j.primaryColor || '#1e3a5f';
      const accent = j.accentColor || a;
      const textCol = j.textColor || '#ffffff';
      const num = String(j.number || '24').slice(0, 3);
      const fill = style === 'pinstripe' ? '#f4f6f8' : primary;
      const numColor = style === 'pinstripe' ? primary : textCol;
      const stripes = style === 'pinstripe'
        ? `<g stroke="${primary}" stroke-width="1.4" opacity="0.75"><line x1="36" y1="16" x2="36" y2="70"/><line x1="44" y1="16" x2="44" y2="70"/><line x1="52" y1="16" x2="52" y2="70"/><line x1="60" y1="16" x2="60" y2="70"/><line x1="68" y1="16" x2="68" y2="70"/></g>`
        : style === 'basketball'
          ? `<rect x="33" y="34" width="3.5" height="36" fill="${accent}"/><rect x="67.5" y="34" width="3.5" height="36" fill="${accent}"/>`
          : `<rect x="19" y="29" width="14" height="5" fill="${accent}"/><rect x="71" y="29" width="14" height="5" fill="${accent}"/>`;
      const path = style === 'basketball'
        ? 'M37 14 L30 17 L30 34 L33 70 L71 70 L74 34 L74 17 L67 14 Q52 26 37 14 Z'
        : 'M37 14 L18 22 L14 40 L29 44 L31 36 L31 70 L73 70 L73 36 L75 44 L90 40 L86 22 L67 14 Q52 24 37 14 Z';
      return `<svg viewBox="0 0 104 84" aria-hidden="true">
        <rect x="8" y="4" width="88" height="76" rx="6" fill="#09090b" stroke="rgba(255,255,255,0.22)" stroke-width="2"/>
        <path d="${path}" fill="${fill}" stroke="${accent}" stroke-width="1.5"/>
        ${stripes}
        <text x="52" y="54" text-anchor="middle" fill="${numColor}" stroke="${accent}" stroke-width="1" font-size="22" font-weight="900" font-family="-apple-system,sans-serif">${num}</text>
      </svg>`;
    }
    case 'prints':
      return `<svg viewBox="0 0 104 84" aria-hidden="true">
        <rect x="10" y="14" width="36" height="56" rx="3" fill="#e5e5e0" stroke="#18181b" stroke-width="4"/>
        <circle cx="28" cy="42" r="10" fill="${a}"/>
        <rect x="58" y="14" width="36" height="56" rx="3" fill="#e5e5e0" stroke="#18181b" stroke-width="4"/>
        <rect x="67" y="28" width="18" height="28" rx="3" fill="#18181b"/>
      </svg>`;
    case 'slats':
      return `<svg viewBox="0 0 104 84" aria-hidden="true">
        <rect x="14" y="6" width="76" height="72" rx="4" fill="#121316"/>
        ${[19, 29, 39, 49, 59, 69, 79].map((x) => `<rect x="${x}" y="8" width="6" height="68" rx="1" fill="#8b5e3c"/>`).join('')}
      </svg>`;
    case 'hex':
      return `<svg viewBox="0 0 104 84" aria-hidden="true">
        <polygon points="36,16 48,23 48,37 36,44 24,37 24,23" fill="#27272a" stroke="#52525b" stroke-width="1.5"/>
        <polygon points="62,16 74,23 74,37 62,44 50,37 50,23" fill="#1f1f23" stroke="#52525b" stroke-width="1.5"/>
        <polygon points="49,38 61,45 61,59 49,66 37,59 37,45" fill="#2d2d34" stroke="#71717a" stroke-width="1.5"/>
        <polygon points="75,38 87,45 87,59 75,66 63,59 63,45" fill="#1c1c21" stroke="#52525b" stroke-width="1.5"/>
      </svg>`;
    case 'neon': {
      const label = (entry.template?.signText || ps.text || 'ON AIR').slice(0, 10);
      return `<svg viewBox="0 0 104 84" aria-hidden="true">
        <rect x="8" y="18" width="88" height="48" rx="8" fill="rgba(251,191,36,0.08)" stroke="${a}" stroke-width="2"/>
        <text x="52" y="48" text-anchor="middle" fill="${f}" font-size="16" font-weight="800" letter-spacing="1.5">${label}</text>
      </svg>`;
    }
    case 'wand':
      return `<svg viewBox="0 0 104 84" aria-hidden="true">
        <ellipse cx="52" cy="42" rx="28" ry="30" fill="${a}" opacity="0.22"/>
        <rect x="47" y="10" width="10" height="58" rx="5" fill="${a}" stroke="#ffffff" stroke-width="1.5"/>
        <rect x="40" y="68" width="24" height="6" rx="3" fill="#27272a"/>
      </svg>`;
    case 'orb':
    case 'orb_lg': {
      const r = ps.icon === 'orb_lg' ? 24 : 19;
      return `<svg viewBox="0 0 104 84" aria-hidden="true">
        <circle cx="52" cy="40" r="${r + 12}" fill="${a}" opacity="0.22"/>
        <circle cx="52" cy="40" r="${r}" fill="#fffbeb" stroke="${a}" stroke-width="2"/>
        <rect x="38" y="${40 + r - 3}" width="28" height="8" rx="3" fill="#27272a"/>
      </svg>`;
    }
    case 'cage':
      return `<svg viewBox="0 0 104 84" aria-hidden="true">
        <circle cx="52" cy="42" r="24" fill="${a}" opacity="0.2"/>
        <polygon points="36,16 68,16 74,64 30,64" fill="none" stroke="#71717a" stroke-width="2"/>
        <line x1="52" y1="16" x2="52" y2="64" stroke="#71717a" stroke-width="1.5"/>
        <ellipse cx="52" cy="40" rx="8" ry="13" fill="${a}"/>
        <rect x="34" y="64" width="36" height="8" rx="2" fill="#18181b"/>
      </svg>`;
    case 'bar':
      return `<svg viewBox="0 0 104 84" aria-hidden="true">
        <ellipse cx="52" cy="42" rx="30" ry="32" fill="${a}" opacity="0.2"/>
        <rect x="48" y="8" width="8" height="64" rx="4" fill="${a}"/>
        <ellipse cx="52" cy="73" rx="18" ry="4" fill="#27272a"/>
      </svg>`;
    case 'sunset':
      return `<svg viewBox="0 0 104 84" aria-hidden="true">
        <circle cx="52" cy="42" r="30" fill="${a}" opacity="0.35"/>
        <circle cx="52" cy="42" r="19" fill="${a}"/>
        <circle cx="52" cy="42" r="9" fill="${f}"/>
      </svg>`;
    case 'plant':
    case 'monstera':
    case 'tree':
    case 'pothos':
      return `<svg viewBox="0 0 104 84" aria-hidden="true">
        <path d="M52 54 C36 42 26 24 38 14 C46 22 48 36 52 54 Z" fill="${a}"/>
        <path d="M52 54 C68 42 78 24 66 14 C58 22 56 36 52 54 Z" fill="${a}" opacity="0.85"/>
        <path d="M52 54 C46 34 48 14 52 8 C56 14 58 34 52 54 Z" fill="${f}" opacity="0.7"/>
        <polygon points="36,52 68,52 63,76 41,76" fill="#27272a" stroke="rgba(255,255,255,0.18)"/>
      </svg>`;
    case 'table':
      return `<svg viewBox="0 0 104 84" aria-hidden="true">
        <rect x="24" y="18" width="56" height="36" rx="4" fill="${a}" stroke="rgba(255,255,255,0.2)"/>
        <rect x="30" y="26" width="44" height="12" rx="2" fill="#18181b" opacity="0.5"/>
        <line x1="30" y1="54" x2="28" y2="74" stroke="${a}" stroke-width="4" stroke-linecap="round"/>
        <line x1="74" y1="54" x2="76" y2="74" stroke="${a}" stroke-width="4" stroke-linecap="round"/>
      </svg>`;
    case 'pegboard':
      return `<svg viewBox="0 0 104 84" aria-hidden="true">
        <rect x="14" y="12" width="76" height="60" rx="5" fill="#18181b" stroke="${a}" stroke-width="2"/>
        <g fill="${a}" opacity="0.65">
          <rect x="24" y="22" width="4" height="8" rx="2"/><rect x="38" y="22" width="4" height="8" rx="2"/><rect x="52" y="22" width="4" height="8" rx="2"/><rect x="66" y="22" width="4" height="8" rx="2"/>
          <rect x="24" y="38" width="4" height="8" rx="2"/><rect x="38" y="38" width="4" height="8" rx="2"/><rect x="52" y="38" width="4" height="8" rx="2"/><rect x="66" y="38" width="4" height="8" rx="2"/>
          <rect x="24" y="54" width="4" height="8" rx="2"/><rect x="38" y="54" width="4" height="8" rx="2"/><rect x="52" y="54" width="4" height="8" rx="2"/><rect x="66" y="54" width="4" height="8" rx="2"/>
        </g>
      </svg>`;
    case 'shelves':
      return `<svg viewBox="0 0 104 84" aria-hidden="true">
        <rect x="16" y="26" width="72" height="8" rx="2" fill="${a}"/>
        <rect x="16" y="56" width="72" height="8" rx="2" fill="${a}"/>
        <rect x="26" y="44" width="16" height="12" rx="2" fill="#27272a"/><rect x="56" y="44" width="20" height="12" rx="2" fill="#3f3f46"/>
        <circle cx="68" cy="18" r="7" fill="#22c55e"/>
      </svg>`;
    case 'clock':
      return `<svg viewBox="0 0 104 84" aria-hidden="true">
        <rect x="14" y="22" width="76" height="40" rx="8" fill="#18181b" stroke="${a}" stroke-width="2"/>
        <text x="52" y="48" text-anchor="middle" fill="${a}" font-size="20" font-weight="800" font-family="monospace">12:45</text>
      </svg>`;
    case 'headphones':
      return `<svg viewBox="0 0 104 84" aria-hidden="true">
        <path d="M30 46 A22 22 0 0 1 74 46" fill="none" stroke="${f}" stroke-width="5" stroke-linecap="round"/>
        <rect x="24" y="42" width="12" height="22" rx="5" fill="${a}"/>
        <rect x="68" y="42" width="12" height="22" rx="5" fill="${a}"/>
        <rect x="38" y="70" width="28" height="5" rx="2" fill="#52525b"/>
      </svg>`;
    default:
      return `<svg viewBox="0 0 104 84" aria-hidden="true">
        <rect x="20" y="16" width="64" height="52" rx="6" fill="rgba(255,255,255,0.08)" stroke="${f}" stroke-width="2"/>
        <text x="52" y="47" text-anchor="middle" fill="${f}" font-size="11" font-weight="700">${ps.text || 'PROP'}</text>
      </svg>`;
  }
}

function isCatalogEntryActive(entry) {
  return state.items.some((it) => {
    if (!it.visible) return false;
    if (it._catalogId === entry.catalogId) return true;
    if (entry.catalogId === 'led_wand_blue' && it.id === 'led_wand' && (!it.light?.customHex || parseColorHex(it.light.customHex) === 0x3b82f6)) return true;
    if (entry.catalogId === 'orb_lamp_mini' && it.id === 'shelf_lamp') return true;
    if (entry.catalogId === 'wall_frames_geo' && it.id === 'wall_frames' && (it.artStyle || 'geometric') === 'geometric') return true;
    if (entry.catalogId === 'wood_slats' && it.id === 'acoustic_panels') return true;
    if (entry.catalogId === 'plant_snake' && it.id === 'studio_plant') return true;
    if (entry.catalogId === 'side_table_walnut' && it.id === 'side_table') return true;
    return false;
  });
}

function applyCatalogItem(entry) {
  const singleSlots = new Set(['wall_right', 'wall_sign', 'back_accent', 'table_lamp', 'side_table', 'floor_plant', 'corner_light']);
  let inheritPos = null;

  if (entry.slot && singleSlots.has(entry.slot)) {
    for (let i = state.items.length - 1; i >= 0; i--) {
      const it = state.items[i];
      if (!it.visible) continue;
      if (getItemSlot(it) === entry.slot) {
        if (entry.slot === 'side_table' || entry.slot === 'floor_plant') {
          inheritPos = { x: it.x, z: it.z };
        }
        if (it.id.startsWith('custom_')) {
          const oldEntry = meshMap.get(it.id);
          if (oldEntry) itemsGroup.remove(oldEntry.group);
          meshMap.delete(it.id);
          state.items.splice(i, 1);
        } else {
          it.visible = false;
          if (it.light) it.light.on = false;
          syncItemTransformAndVisuals(it);
        }
      }
    }
  }

  const newItem = structuredClone(entry.template);
  newItem.id = `custom_${entry.catalogId}_${Date.now()}`;
  newItem._catalogId = entry.catalogId;
  newItem.isNew = true;
  if (entry.slot) newItem.slot = entry.slot;
  if (typeof entry.price === 'number') newItem.price = entry.price;
  if (entry.shopUrl) newItem.shopUrl = entry.shopUrl;

  const shelf = state.items.find((it) => it.visible && it.kind === 'bookshelf');

  if (entry.slot === 'table_lamp') {
    let tbl = state.items.find((it) => it.visible && SIDE_TABLE_KINDS.has(it.kind));
    if (!tbl) {
      tbl = getItem('side_table');
      if (tbl) {
        tbl.visible = true;
        tbl._removedByUser = false;
        syncItemTransformAndVisuals(tbl);
      }
    }
    if (tbl) {
      newItem.x = tbl.x;
      newItem.z = tbl.z;
      newItem.y = (tbl.h || 24) + (newItem.kind === 'practical_lamp' ? 4 : 5);
    }
  } else if (entry.slot === 'side_table') {
    if (inheritPos) {
      newItem.x = inheritPos.x;
      newItem.z = inheritPos.z;
    }
    for (const lamp of state.items) {
      if (lamp.visible && TABLE_LAMP_KINDS.has(lamp.kind)) {
        lamp.x = newItem.x;
        lamp.z = newItem.z;
        lamp.y = (newItem.h || 24) + (lamp.kind === 'practical_lamp' ? 4 : 5);
        syncItemTransformAndVisuals(lamp);
      }
    }
  } else if (entry.slot === 'floor_plant' && inheritPos) {
    newItem.x = inheritPos.x;
    newItem.z = inheritPos.z;
  } else if (entry.slot === 'back_accent' && shelf) {
    newItem.x = Math.min(ROOM.widthIn - 3, shelf.x + 3);
    newItem.z = Math.max(10, Math.min(ROOM.lengthIn - 14, shelf.z + 16));
  } else if (SHELF_PROP_KINDS.has(newItem.kind) && shelf) {
    newItem.x = shelf.x - 1;
    if (newItem.kind === 'plant_pothos') {
      newItem.y = 45.9;
      newItem.z = shelf.z + 5.5;
    } else if (newItem.kind === 'pixel_clock') {
      newItem.y = 31.8;
      newItem.z = shelf.z + 5;
    } else if (newItem.kind === 'headphone_stand') {
      newItem.y = 31.8;
      newItem.z = shelf.z - 5;
    } else if (newItem.kind === 'display_box') {
      newItem.y = 17.6;
      newItem.z = shelf.z;
    }
  }

  state.items.push(newItem);
  rebuildSingleItemMesh(newItem);
  syncSidebarSwitches();
  selectItem(newItem.id);
  requestRender(true);
}

function renderCatalogCartBar() {
  const bar = document.getElementById('catalog-cart-bar');
  if (!bar) return;
  const upgrades = state.items.filter((it) => it.visible && it.isNew);
  let total = 0;
  const names = [];
  for (const it of upgrades) {
    const p = typeof it.price === 'number' ? it.price : BUILTIN_PRICE_BY_KIND[it.kind] || 0;
    total += p;
    names.push(friendlyName(it).replace(/^New · /, ''));
  }
  const activePaint = WALL_PAINT_SWATCHES.find((w) => w.id === state.wallColorId);
  if (activePaint && activePaint.price > 0) {
    total += activePaint.price;
    names.push(`${activePaint.name} Paint`);
  }

  if (names.length === 0) {
    bar.innerHTML = `<span><strong>Baseline Room ($0):</strong> Only existing gear is active. Click any item above to preview it live.</span><span class="cart-total-pill">Est. $0</span>`;
  } else {
    const previewList = names.slice(0, 4).join(', ') + (names.length > 4 ? ` + ${names.length - 4} more` : '');
    bar.innerHTML = `<span><strong>Active upgrades (${names.length}):</strong> ${previewList}</span><span class="cart-total-pill">Est. ~$${total}</span>`;
  }
}

function renderAddPropModal() {
  const dialog = document.getElementById('modal-add-prop');
  const tabBar = document.getElementById('catalog-tabs');
  const grid = document.getElementById('add-prop-grid');
  const removedItems = state.items.filter((it) => !it.visible && it._removedByUser);

  if (state.catalogTab === 'removed' && removedItems.length === 0) {
    state.catalogTab = 'wall';
  }

  tabBar.innerHTML = '';
  const allTabs = [...CATALOG_TABS];
  if (removedItems.length > 0) {
    allTabs.push({ id: 'removed', label: `Removed (${removedItems.length})` });
  }
  for (const tab of allTabs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.className = `cat-tab${state.catalogTab === tab.id ? ' active' : ''}`;
    btn.textContent = tab.label;
    btn.addEventListener('click', () => {
      state.catalogTab = tab.id;
      renderAddPropModal();
    });
    tabBar.appendChild(btn);
  }

  grid.innerHTML = '';

  if (state.catalogTab === 'walls') {
    for (const sw of WALL_PAINT_SWATCHES) {
      const active = state.wallColorId === sw.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `paint-card${active ? ' is-active' : ''}`;
      btn.innerHTML = `
        <div class="paint-chip" style="background:${sw.hex}">
          ${active ? '<span class="cat-inroom-pill">Active</span>' : ''}
        </div>
        <div class="paint-meta">
          <div class="cat-title-row">
            <strong>${sw.name}</strong>
            <span class="cat-price">${sw.price ? `~$${sw.price} gal` : '$0'}</span>
          </div>
          <span>${sw.note}</span>
        </div>
      `;
      btn.addEventListener('click', () => {
        state.wallColorId = sw.id;
        state.wallColorHex = sw.hex;
        setRoomWallColor(shell, sw.hex);
        requestRender(true);
        dialog.close();
      });
      grid.appendChild(btn);
    }
    renderCatalogCartBar();
    return;
  }

  if (state.catalogTab === 'removed') {
    for (const it of removedItems) {
      const card = document.createElement('article');
      card.className = 'catalog-card';
      card.innerHTML = `
        <div class="cat-info">
          <div class="cat-title-row"><strong>${friendlyName(it)}</strong><span class="cat-price">Restorable</span></div>
          <p class="cat-desc">Hidden from your room. Click below to put it right back where it was.</p>
          <div class="cat-actions">
            <button type="button" class="cat-btn-try">Bring Back to Room</button>
          </div>
        </div>
      `;
      card.querySelector('.cat-btn-try').addEventListener('click', () => {
        it.visible = true;
        it._removedByUser = false;
        syncItemTransformAndVisuals(it);
        syncSidebarSwitches();
        selectItem(it.id);
        requestRender(true);
        dialog.close();
      });
      grid.appendChild(card);
    }
    renderCatalogCartBar();
    return;
  }

  const items = CATALOG_ITEMS.filter((c) => c.tab === state.catalogTab);
  for (const entry of items) {
    const active = isCatalogEntryActive(entry);
    const ps = entry.previewStyle || { bg: '#18181b', accent: '#ffffff' };
    const card = document.createElement('article');
    card.className = `catalog-card${active ? ' is-active' : ''}`;
    const shopHtml = entry.shopUrl
      ? `<a class="cat-btn-shop" href="${entry.shopUrl}" target="_blank" rel="noopener noreferrer" title="${entry.shopLabel || 'Shop'}">Shop ↗</a>`
      : '';
    card.innerHTML = `
      <div class="cat-thumb" style="background:radial-gradient(circle at 50% 42%, ${ps.bg} 0%, #0b0b0f 100%)">
        ${buildCatalogSvg(entry)}
        ${entry.badge ? `<span class="cat-badge">${entry.badge}</span>` : ''}
        ${active ? '<span class="cat-inroom-pill">In Room ✓</span>' : ''}
      </div>
      <div class="cat-info">
        <div class="cat-title-row">
          <strong>${entry.name}</strong>
          <span class="cat-price">${entry.priceNote || (entry.price ? `~$${entry.price}` : '')}</span>
        </div>
        <p class="cat-desc">${entry.subtitle || ''}</p>
        <div class="cat-actions">
          <button type="button" class="cat-btn-try${active ? ' in-room' : ''}">${active ? 'Re-Apply in Room' : 'Swap in Room'}</button>
          ${shopHtml}
        </div>
      </div>
    `;
    card.querySelector('.cat-btn-try').addEventListener('click', () => {
      applyCatalogItem(entry);
      dialog.close();
    });
    grid.appendChild(card);
  }

  renderCatalogCartBar();
}

function getAttachedWall(item) {
  if (!WALL_MOUNTED_KINDS.has(item.kind)) return null;
  if (item.x <= 6) return 'west';
  if (item.x >= ROOM.widthIn - 6) return 'east';
  if (item.z <= 6) return 'north';
  if (item.z >= ROOM.lengthIn - 6) return 'south';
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

function getFullCamRect(mainW, mainH) {
  const aspectNum = getAspectNumber(state.aspect);
  const topPad = 94;
  const botPad = state.selectedId ? 184 : 74;
  const leftReserve = mainW > 760 ? 244 : 18;
  const rightPad = 24;
  const availH = Math.max(180, mainH - topPad - botPad);
  const availW = Math.max(180, mainW - leftReserve - rightPad);

  let vpW = availW;
  let vpH = vpW / aspectNum;
  if (vpH > availH) {
    vpH = availH;
    vpW = vpH * aspectNum;
  }
  vpW = Math.max(120, Math.floor(vpW));
  vpH = Math.max(120, Math.floor(vpH));

  const fullCenterX = Math.floor((mainW - vpW) / 2);
  const vpX = fullCenterX >= leftReserve ? fullCenterX : Math.floor(leftReserve + (availW - vpW) / 2);
  const vpY = Math.floor(topPad + (availH - vpH) / 2);
  return { x: vpX, y: vpY, w: vpW, h: vpH };
}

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

    const rect = getFullCamRect(mainW, mainH);
    const glY = mainH - rect.y - rect.h;
    studioCamera.aspect = rect.w / rect.h;
    studioCamera.updateProjectionMatrix();

    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, mainW, mainH);
    renderer.setClearColor(0x07070a, 1);
    renderer.clear();

    scene.background.setHex(0x09090b);
    renderer.setScissorTest(true);
    renderer.setViewport(rect.x, glY, rect.w, rect.h);
    renderer.setScissor(rect.x, glY, rect.w, rect.h);
    renderer.render(scene, studioCamera);
    renderer.setScissorTest(false);
    renderer.shadowMap.needsUpdate = false;

    const frameEl = document.getElementById('fullcam-frame');
    if (frameEl) {
      frameEl.style.left = `${rect.x}px`;
      frameEl.style.top = `${rect.y}px`;
      frameEl.style.width = `${rect.w}px`;
      frameEl.style.height = `${rect.h}px`;
    }
  } else {
    if (camEntry) camEntry.group.visible = !!camItem?.visible;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, mainW, mainH);
    renderer.render(scene, mainCam);
  }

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
