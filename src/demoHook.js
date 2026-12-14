import * as THREE from 'three';

function toVec3(val, fallback) {
  if (Array.isArray(val) && val.length >= 3) {
    return new THREE.Vector3(Number(val[0]), Number(val[1]), Number(val[2]));
  }
  if (val && typeof val === 'object') {
    return new THREE.Vector3(
      val.x !== undefined ? Number(val.x) : fallback.x,
      val.y !== undefined ? Number(val.y) : fallback.y,
      val.z !== undefined ? Number(val.z) : fallback.z
    );
  }
  return fallback.clone();
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

export function createStudioDemoHook(ctx) {
  const {
    isDemoMode,
    state,
    walkState,
    mainCamera,
    studioCamera,
    controls,
    renderer,
    vfCanvas,
    heroPose,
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
  } = ctx;

  function withInstantUI(instant, fn) {
    const shouldToggle = instant && !document.documentElement.classList.contains('demo-instant');
    if (shouldToggle) document.documentElement.classList.add('demo-instant');
    try {
      return fn();
    } finally {
      if (shouldToggle) {
        void document.documentElement.offsetHeight;
        document.documentElement.classList.remove('demo-instant');
      }
    }
  }

  function getCamera() {
    const offset = mainCamera.position.clone().sub(controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    return {
      viewMode: state.viewMode,
      fov: round3(mainCamera.fov),
      pos: { x: round3(mainCamera.position.x), y: round3(mainCamera.position.y), z: round3(mainCamera.position.z) },
      target: { x: round3(controls.target.x), y: round3(controls.target.y), z: round3(controls.target.z) },
      spherical: {
        radius: round3(sph.radius),
        thetaDeg: round3(THREE.MathUtils.radToDeg(sph.theta)),
        phiDeg: round3(THREE.MathUtils.radToDeg(sph.phi))
      }
    };
  }

  function setCamera(opts = {}) {
    walkState.glide = null;
    if (opts.target) controls.target.copy(toVec3(opts.target, controls.target));
    if (opts.spherical) {
      const sph = new THREE.Spherical().setFromVector3(mainCamera.position.clone().sub(controls.target));
      if (opts.spherical.radius !== undefined) sph.radius = Math.max(controls.minDistance, Math.min(controls.maxDistance, Number(opts.spherical.radius)));
      if (opts.spherical.thetaDeg !== undefined) sph.theta = THREE.MathUtils.degToRad(Number(opts.spherical.thetaDeg));
      if (opts.spherical.phiDeg !== undefined) sph.phi = THREE.MathUtils.degToRad(Math.max(5, Math.min(86, Number(opts.spherical.phiDeg))));
      mainCamera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sph));
    } else if (opts.pos) {
      mainCamera.position.copy(toVec3(opts.pos, mainCamera.position));
    }
    if (opts.fov !== undefined) {
      mainCamera.fov = Number(opts.fov);
      mainCamera.updateProjectionMatrix();
    }
    controls.update();
    forceRenderNow(false);
    return getCamera();
  }

  function orbitBy({ dThetaDeg = 0, dPhiDeg = 0, dRadius = 0, zoomFactor = 1 } = {}) {
    const cur = getCamera().spherical;
    const nextRadius = Math.max(controls.minDistance, Math.min(controls.maxDistance, (cur.radius + Number(dRadius)) / (Number(zoomFactor) || 1)));
    return setCamera({
      spherical: {
        radius: nextRadius,
        thetaDeg: cur.thetaDeg + Number(dThetaDeg),
        phiDeg: cur.phiDeg + Number(dPhiDeg)
      }
    });
  }

  function getState() {
    return {
      isDemoMode,
      stageId: state.stageId,
      formatId: state.formatId,
      aspect: state.aspect,
      lensMm: state.lensMm,
      viewMode: state.viewMode,
      phoneExpanded: document.getElementById('phone-preview').classList.contains('expanded'),
      showLabels: state.showLabels,
      showLightCones: state.showLightCones,
      selectedId: state.selectedId,
      env: structuredClone(state.env),
      camera: getCamera(),
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        dpr: window.devicePixelRatio,
        rendererPixelRatio: renderer.getPixelRatio(),
        canvasWidth: renderer.domElement.width,
        canvasHeight: renderer.domElement.height,
        vfWidth: vfCanvas.width,
        vfHeight: vfCanvas.height
      }
    };
  }

  return {
    isDemoMode,
    renderNow: (dirtyScene = true) => { forceRenderNow(dirtyScene); return { rendered: true }; },
    getState,
    getCamera,
    setCamera,
    orbitBy,
    resetCamera: () => setCamera({ pos: heroPose.pos, target: heroPose.target, fov: 42 }),
    setStage: (stageId, { instant = true } = {}) => withInstantUI(instant, () => { loadStage(stageId); forceRenderNow(true); return getState(); }),
    setPreset: (stageId, opts) => withInstantUI(opts?.instant !== false, () => { loadStage(stageId); forceRenderNow(true); return getState(); }),
    setViewMode: (mode, { instant = true } = {}) => withInstantUI(instant, () => { setViewMode(mode); forceRenderNow(true); return getState(); }),
    setFormat: (formatId, { instant = true } = {}) => withInstantUI(instant, () => { applyFormatPreset(formatId); forceRenderNow(true); return getState(); }),
    setLens: (lensMm, { instant = true } = {}) => withInstantUI(instant, () => { state.lensMm = Number(lensMm); syncViewfinderUI(); forceRenderNow(true); return getState(); }),
    setPhoneExpanded: (expanded, { instant = true } = {}) => withInstantUI(instant, () => {
      document.getElementById('phone-preview').classList.toggle('expanded', !!expanded);
      forceRenderNow(false);
      return { expanded: !!expanded };
    }),
    setWalkPose: ({ x, y, z, yawDeg, pitchDeg } = {}) => {
      if (x !== undefined) walkState.pos.x = Number(x);
      if (y !== undefined) walkState.pos.y = Number(y);
      if (z !== undefined) walkState.pos.z = Number(z);
      if (yawDeg !== undefined) walkState.yaw = THREE.MathUtils.degToRad(Number(yawDeg));
      if (pitchDeg !== undefined) walkState.pitch = Math.max(-1.2, Math.min(1.1, THREE.MathUtils.degToRad(Number(pitchDeg))));
      if (state.viewMode === 'walk') { applyWalkCameraPose(); forceRenderNow(false); }
      return walkState;
    },
    setItem: (id, props = {}) => {
      const it = getItem(id);
      if (!it) throw new Error(`Unknown item "${id}"`);
      const prevY = it.y;
      ['x', 'y', 'z', 'rotDeg', 'camPitchDeg'].forEach((k) => { if (props[k] !== undefined) it[k] = Number(props[k]); });
      if (props.visible !== undefined) it.visible = !!props.visible;
      if (it.light) {
        if (props.on !== undefined) it.light.on = !!props.on;
        ['intensity', 'kelvin', 'tiltDeg', 'spread'].forEach((k) => { if (props[k] !== undefined) it.light[k] = Number(props[k]); });
      }
      const needsRebuild = (props.y !== undefined && Math.abs(it.y - prevY) > 0.01 && (it.category === 'light' || it.category === 'camera')) || (it.category === 'camera' && it._onDesk !== isOverMainDesk(it.x, it.z));
      if (needsRebuild) rebuildSingleItemMesh(it); else syncItemTransformAndVisuals(it);
      syncSidebarSwitches();
      if (state.selectedId === id) syncSelectedCardUI();
      forceRenderNow(true);
      return structuredClone(it);
    },
    selectItem: (id) => { selectItem(id || null); forceRenderNow(false); return { selectedId: state.selectedId }; },
    setSwitch: (name, value) => withInstantUI(true, () => {
      const on = !!value;
      if (name === 'ceiling') { state.env.ceilingOn = on; syncEnvironment(); syncSidebarSwitches(); }
      else if (name === 'curtains') {
        Object.keys(state.env.curtainsClosed).forEach((k) => { state.env.curtainsClosed[k] = on; });
        syncEnvironment(); syncSidebarSwitches();
      } else if (name === 'labels') {
        state.showLabels = on; document.getElementById('chk-labels').checked = on; document.getElementById('labels-layer').hidden = !on;
      } else if (name === 'cones') {
        state.showLightCones = on; document.getElementById('chk-light-cones').checked = on;
        state.items.filter((i) => i.category === 'light').forEach(syncItemTransformAndVisuals);
      }
      forceRenderNow(true);
      return getState();
    }),
    openMockups: async () => {
      await loadStudioMediaGallery();
      const d = document.getElementById('modal-mockups');
      if (!d.open) d.showModal();
      return { open: d.open };
    },
    closeMockups: () => { document.getElementById('modal-mockups').close(); },
    setCompareSlider: (pct) => { updateCompareClip(pct); },
    openPlan: () => { renderPlanModal(); document.getElementById('modal-plan').showModal(); },
    closePlan: () => { document.getElementById('modal-plan').close(); },
    exportConfigJson: () => getExportJson(),
    setInstantTransitions: (enabled) => document.documentElement.classList.toggle('demo-instant', !!enabled),
    setBottomHintVisible: (visible) => document.documentElement.classList.toggle('demo-hide-hint', !visible)
  };
}
