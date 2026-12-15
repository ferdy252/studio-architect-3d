import rawConfig from '../room.config.json';

export const STUDIO_CONFIG = rawConfig;

export const ROOM = {
  widthIn: rawConfig.room?.widthIn || 120,
  lengthIn: rawConfig.room?.lengthIn || 144,
  heightIn: rawConfig.room?.heightIn || 96
};

export function parseColorHex(value, fallback = 0xffffff) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/^#/, '').replace(/^0x/i, '');
    const parsed = Number.parseInt(cleaned, 16);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export function kelvinToHex(kelvin) {
  const temp = Math.max(1800, Math.min(9000, kelvin)) / 100;
  let r, g, b;
  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return (clamp(r) << 16) | (clamp(g) << 8) | clamp(b);
}

export function focalLengthToVFov(focalMm, aspectKey) {
  let sensorHeightMm = 36;
  if (aspectKey === '16:9') sensorHeightMm = 20.25;
  else if (aspectKey === '4:5') sensorHeightMm = 30;
  const vFovRad = 2 * Math.atan(sensorHeightMm / (2 * focalMm));
  return (vFovRad * 180) / Math.PI;
}

export function getDefaultAddableProps(room = ROOM) {
  const cx = Math.round(room.widthIn * 0.88);
  const cz = Math.round(room.lengthIn * 0.72);
  const wallX = Number((room.widthIn - 1.2).toFixed(1));
  return [
    {
      label: 'Warm Orb Table Lamp',
      desc: '2700K frosted accent lamp (8" × 8" × 9")',
      template: {
        name: 'Extra Warm Lamp',
        label: 'Warm Lamp',
        isNew: true,
        category: 'light',
        kind: 'practical_lamp',
        x: Math.max(12, cx - 8),
        y: 28,
        z: cz,
        rotDeg: 0,
        w: 8,
        d: 8,
        h: 9,
        visible: true,
        light: { on: true, intensity: 75, kelvin: 2700, spread: 85, tiltDeg: 0, shadows: false },
        tip: 'Warm 2700K practical orb lamp for cozy background glow.'
      }
    },
    {
      label: 'RGB LED Light Wand',
      desc: 'Slim vertical wand for cool blue or amber wall wash',
      template: {
        name: 'Extra LED Wand',
        label: 'LED Wand',
        isNew: true,
        category: 'light',
        kind: 'led_wand',
        x: Math.max(12, cx),
        y: 26,
        z: Math.round(room.lengthIn * 0.45),
        rotDeg: 110,
        w: 3,
        d: 3,
        h: 24,
        visible: true,
        light: { on: true, intensity: 95, kelvin: 7500, customHex: '#3b82f6', spread: 75, tiltDeg: 18, shadows: false },
        tip: 'Tuck near the back wall to wash deep slate-blue or warm amber behind you.'
      }
    },
    {
      label: 'Walnut Wood-Slat Panel',
      desc: 'Acoustic accent wall section (24" W × 82" H)',
      template: {
        name: 'Wood-Slat Panel',
        label: 'Wood Wall',
        isNew: true,
        category: 'decor',
        kind: 'wood_slats',
        x: wallX,
        y: 8,
        z: Math.round(room.lengthIn * 0.58),
        rotDeg: -90,
        w: 24,
        d: 1.8,
        h: 82,
        visible: true,
        tip: 'Drag along the back wall to test width and placement in the live camera preview.'
      }
    },
    {
      label: 'Tall Potted Plant',
      desc: 'Adds clean green depth in a corner (18" × 18" × 44")',
      template: {
        name: 'Studio Plant',
        label: 'Plant',
        isNew: true,
        category: 'decor',
        kind: 'plant',
        x: Math.max(14, cx - 6),
        y: 0,
        z: Math.round(room.lengthIn * 0.2),
        rotDeg: 0,
        w: 18,
        d: 18,
        h: 44,
        visible: true,
        tip: 'Adds natural depth and catches subtle cool/warm rim light.'
      }
    },
    {
      label: 'Compact Side Table',
      desc: 'Modern matte-black & walnut lamp table (16" × 16" × 24")',
      template: {
        name: 'Side Table',
        label: 'Side Table',
        isNew: true,
        category: 'furniture',
        kind: 'side_table',
        x: Math.max(14, cx - 8),
        y: 0,
        z: cz,
        rotDeg: -90,
        w: 16,
        d: 16,
        h: 24,
        visible: true,
        tip: 'Holds a warm orb lamp cleanly on the side of frame.'
      }
    },
    {
      label: 'Custom Furniture Box',
      desc: 'Editable inch box to test any desk, rack, or shelf',
      template: {
        name: 'Custom Furniture',
        label: 'Custom Box',
        isNew: true,
        category: 'furniture',
        kind: 'custom_box',
        x: Math.round(room.widthIn * 0.65),
        y: 0,
        z: Math.round(room.lengthIn * 0.72),
        rotDeg: 0,
        w: 30,
        d: 18,
        h: 32,
        visible: true,
        tip: 'Click to edit Width, Depth, and Height in inches to test any piece before buying.'
      }
    }
  ];
}

export function getAddableProps(config = STUDIO_CONFIG) {
  if (Array.isArray(config.addableProps) && config.addableProps.length > 0) {
    return config.addableProps;
  }
  return getDefaultAddableProps(config.room || ROOM);
}

export function buildStageState(config, stageId) {
  const stages = config.stages || [];
  const stage = stages.find((s) => s.id === stageId) || stages[0];
  const baseItems = structuredClone(config.items || []);
  const overrides = stage?.overrides || {};

  const items = baseItems.map((it) => {
    const ov = overrides[it.id];
    if (!ov) return it;
    const merged = { ...it, ...ov };
    if (it.light || ov.light) {
      merged.light = { ...(it.light || {}), ...(ov.light || {}) };
    }
    return merged;
  });

  const curtainsClosed = {};
  for (const win of config.room?.windows || []) {
    curtainsClosed[win.id] = !!stage?.env?.curtainsClosed?.[win.id];
  }

  const env = {
    ceilingOn: !!stage?.env?.ceilingOn,
    curtainsClosed,
    mannequinMode: 'seated'
  };

  return { stage, env, items };
}

function cleanItemForExport(item) {
  const out = {};
  const keys = [
    'id', 'name', 'label', 'showLabel', 'isNew', 'category', 'kind',
    'screenLabel', 'artStyle', 'signText', 'signSubtext', 'jersey',
    'slot', 'price', 'shopUrl',
    'x', 'y', 'z', 'rotDeg', 'w', 'd', 'h',
    'visible', 'mountStyle', 'camPitchDeg', 'tip'
  ];
  for (const k of keys) {
    if (item[k] !== undefined) out[k] = structuredClone(item[k]);
  }
  if (item.light) {
    out.light = { ...item.light };
  }
  return out;
}

// Merge live dragged coordinates, rotations, wall paint color, light settings, and catalog items back into a clean room.config.json!
export function buildExportConfig(config, liveState) {
  const exported = structuredClone(config);
  if (liveState.wallColorHex) {
    exported.room = exported.room || {};
    exported.room.colors = exported.room.colors || {};
    exported.room.colors.wall = liveState.wallColorHex;
  }
  const baseById = new Map((exported.items || []).map((it) => [it.id, it]));
  const stageIdx = (exported.stages || []).findIndex((s) => s.id === liveState.stageId);
  if (stageIdx === -1) return exported;

  const stage = exported.stages[stageIdx];
  stage.env = {
    ceilingOn: !!liveState.env.ceilingOn,
    curtainsClosed: { ...(liveState.env.curtainsClosed || {}) }
  };

  const nextOverrides = {};
  const diffFields = ['x', 'y', 'z', 'rotDeg', 'w', 'd', 'h', 'visible', 'mountStyle', 'camPitchDeg'];

  for (const item of liveState.items) {
    const base = baseById.get(item.id);
    if (!base) {
      // User added a new item via "+ Add" — append cleanly to items[] (hidden by default) and reveal in active stage!
      const clean = cleanItemForExport(item);
      exported.items.push({ ...clean, visible: false });
      nextOverrides[item.id] = { visible: !!item.visible, x: item.x, y: item.y, z: item.z, rotDeg: item.rotDeg || 0 };
      if (item.light) nextOverrides[item.id].light = { ...item.light };
      continue;
    }

    const ov = {};
    for (const f of diffFields) {
      if (item[f] !== undefined && item[f] !== base[f]) {
        ov[f] = item[f];
      }
    }
    if (item.light) {
      const baseLight = base.light || {};
      const lightOv = {};
      for (const [lk, lv] of Object.entries(item.light)) {
        if (lv !== baseLight[lk]) lightOv[lk] = lv;
      }
      if (Object.keys(lightOv).length > 0) ov.light = lightOv;
    }
    if (Object.keys(ov).length > 0) {
      nextOverrides[item.id] = ov;
    }
  }

  stage.overrides = nextOverrides;
  return exported;
}
