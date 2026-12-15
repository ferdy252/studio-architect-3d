import * as THREE from 'three';
import { kelvinToHex, parseColorHex } from './configLoader.js';

// 1 scene unit = 1 foot (12 inches)
export const IN_TO_FT = 1 / 12;
export const FT_TO_IN = 12;

export function inToFt(inches) {
  return inches * IN_TO_FT;
}

export function ftToIn(ft) {
  return ft * FT_TO_IN;
}

function shadeHex(hexStr, delta) {
  const c = new THREE.Color(parseColorHex(hexStr, 0xd8cec0));
  const hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0.05, Math.min(0.96, hsl.l + delta)));
  return `#${c.getHexString()}`;
}

// Connect two 3D points with a real cylinder rod
function makeStrut(pA, pB, rTop, rBot, mat) {
  const dir = new THREE.Vector3().subVectors(pB, pA);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, 10), mat);
  mesh.position.copy(pA).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  return mesh;
}

// Tapered 4-sided softbox hood flaring forward from rear socket to rectangular diffuser
function buildRectangularSoftboxHood(w, h, depth, mat) {
  const rw = 0.22;
  const rh = 0.22;
  const fw = w / 2;
  const fh = h / 2;
  const z0 = 0.06;
  const z1 = depth;

  const verts = new Float32Array([
    -rw, -rh, z0,   rw, -rh, z0,   rw,  rh, z0,  -rw,  rh, z0,
    -fw, -fh, z1,   fw, -fh, z1,   fw,  fh, z1,  -fw,  fh, z1
  ]);
  const indices = [
    0, 2, 1,  0, 3, 2,
    3, 6, 2,  3, 7, 6,
    0, 1, 5,  0, 5, 4,
    0, 4, 7,  0, 7, 3,
    1, 2, 6,  1, 6, 5
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

// Downward-splaying photographic tripod stand from y=-heightFt up to y=0
function buildTripodStand(heightFt, spreadFt, blackMetal, matteBlack) {
  const grp = new THREE.Group();
  const floorY = -heightFt;
  const hubY = floorY + Math.min(1.2, Math.max(0.35, heightFt * 0.34));
  const collarY = floorY + Math.min(0.28, heightFt * 0.14);

  const lowerLen = Math.max(0.25, heightFt * 0.52);
  const lowerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, lowerLen, 12), blackMetal);
  lowerPole.position.y = floorY + 0.18 + lowerLen / 2;
  lowerPole.castShadow = true;

  const upperStart = floorY + 0.18 + lowerLen;
  const upperLen = Math.max(0.12, -0.06 - upperStart);
  const upperPole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, upperLen, 12), blackMetal);
  upperPole.position.y = upperStart + upperLen / 2;
  upperPole.castShadow = true;

  const midCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.12, 12), matteBlack);
  midCollar.position.y = upperStart;

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.13, 12), matteBlack);
  hub.position.y = hubY;

  const lowCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.1, 12), matteBlack);
  lowCollar.position.y = collarY;

  grp.add(lowerPole, upperPole, midCollar, hub, lowCollar);

  const hubPt = new THREE.Vector3(0, hubY, 0);
  const collarPt = new THREE.Vector3(0, collarY, 0);
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3 + Math.PI / 6;
    const footPt = new THREE.Vector3(Math.cos(ang) * spreadFt, floorY + 0.022, Math.sin(ang) * spreadFt);
    grp.add(makeStrut(hubPt, footPt, 0.022, 0.02, blackMetal));

    const midLegPt = new THREE.Vector3().lerpVectors(hubPt, footPt, 0.55);
    grp.add(makeStrut(collarPt, midLegPt, 0.013, 0.013, blackMetal));

    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.044, 10), matteBlack);
    foot.position.set(footPt.x, floorY + 0.022, footPt.z);
    grp.add(foot);
  }
  return grp;
}

// === Procedural PBR Textures ===
function createFloorTexture(baseHex = '#b8b0a6') {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 1024, 1024);

  const plankCount = 10;
  const plankW = 1024 / plankCount;
  const deltas = [0.02, -0.02, 0.04, -0.04, 0.01, -0.01, 0.03];

  for (let i = 0; i < plankCount; i++) {
    const x = i * plankW;
    ctx.fillStyle = shadeHex(baseHex, deltas[i % deltas.length]);
    ctx.fillRect(x + 1.5, 0, plankW - 3, 1024);

    for (let g = 0; g < 22; g++) {
      const gx = x + 4 + ((g * 13 + i * 19) % (plankW - 8));
      ctx.strokeStyle = g % 3 === 0 ? 'rgba(65, 56, 46, 0.11)' : 'rgba(245, 240, 232, 0.09)';
      ctx.lineWidth = g % 4 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.bezierCurveTo(gx + 3, 340, gx - 3, 680, gx + 1, 1024);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(48, 42, 36, 0.24)';
    ctx.fillRect(x, 0, 2, 1024);

    const seam1 = ((i * 271) % 700) + 120;
    const seam2 = (seam1 + 480) % 1024;
    ctx.fillStyle = 'rgba(48, 42, 36, 0.26)';
    ctx.fillRect(x, seam1, plankW, 2.5);
    ctx.fillRect(x, seam2, plankW, 2.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.0, 3.6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createWallTexture(baseHex = '#e2d5c1') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, shadeHex(baseHex, -0.05));
  grad.addColorStop(0.14, baseHex);
  grad.addColorStop(0.84, shadeHex(baseHex, -0.01));
  grad.addColorStop(1, shadeHex(baseHex, -0.06));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4500; i++) {
    const x = (i * 97) % 512;
    const y = (i * 193 + Math.floor(i / 5) * 17) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(90,70,50,0.025)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function setRoomWallColor(shell, baseHex = '#e2d5c1') {
  if (!shell || !shell.wallMaterials || shell.wallMaterials.length === 0) return;
  const prevMaps = new Set();
  for (const mat of shell.wallMaterials) {
    if (mat.map) prevMaps.add(mat.map);
  }
  const newTex = createWallTexture(baseHex);
  for (const mat of shell.wallMaterials) {
    mat.map = newTex;
    mat.needsUpdate = true;
  }
  prevMaps.forEach((tex) => tex.dispose());
}

// Generic customizable framed sports jersey canvas texture (team, number, colors, style)
function createCustomJerseyTexture(cfg = {}) {
  const team = (cfg.team || 'STUDIO').toUpperCase().slice(0, 12);
  const number = String(cfg.number || '24').slice(0, 3);
  const primary = cfg.primaryColor || '#1e3a5f';
  const accent = cfg.accentColor || '#f59e0b';
  const textCol = cfg.textColor || '#ffffff';
  const style = cfg.style || 'solid';

  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');

  // Matte black velvet shadowbox backing
  ctx.fillStyle = '#111216';
  ctx.fillRect(0, 0, 360, 480);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;

  if (style === 'basketball') {
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(114, 54); ctx.lineTo(84, 62); ctx.lineTo(84, 165); ctx.lineTo(94, 424);
    ctx.lineTo(266, 424); ctx.lineTo(276, 165); ctx.lineTo(276, 62); ctx.lineTo(246, 54);
    ctx.quadraticCurveTo(180, 118, 114, 54);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.clip();
    ctx.fillStyle = accent;
    ctx.fillRect(82, 165, 16, 260);
    ctx.fillRect(262, 165, 16, 260);
    ctx.fillStyle = textCol;
    ctx.fillRect(98, 165, 5, 260);
    ctx.fillRect(257, 165, 5, 260);
    ctx.restore();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(114, 56);
    ctx.quadraticCurveTo(180, 120, 246, 56);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '900 32px -apple-system, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = accent;
    ctx.fillStyle = textCol;
    ctx.strokeText(team, 180, 186);
    ctx.fillText(team, 180, 186);

    ctx.font = '900 108px -apple-system, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText(number, 180, 326);
    ctx.fillText(number, 180, 326);
  } else if (style === 'pinstripe') {
    ctx.fillStyle = '#f4f6f8';
    ctx.beginPath();
    ctx.moveTo(118, 54); ctx.lineTo(50, 96); ctx.lineTo(24, 182); ctx.lineTo(78, 204);
    ctx.lineTo(92, 168); ctx.lineTo(92, 424); ctx.lineTo(268, 424); ctx.lineTo(268, 168);
    ctx.lineTo(282, 204); ctx.lineTo(336, 182); ctx.lineTo(310, 96); ctx.lineTo(242, 54);
    ctx.quadraticCurveTo(180, 96, 118, 54);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.clip();
    ctx.fillStyle = primary;
    for (let x = 24; x < 340; x += 14) {
      ctx.fillRect(x, 50, 2.5, 390);
    }
    ctx.fillStyle = '#f4f6f8';
    ctx.fillRect(172, 74, 16, 360);
    ctx.fillStyle = primary;
    ctx.fillRect(171, 74, 3, 360);
    ctx.fillRect(187, 74, 3, 360);
    ctx.fillRect(20, 170, 80, 10);
    ctx.fillRect(260, 170, 80, 10);
    ctx.fillStyle = accent;
    ctx.fillRect(20, 180, 80, 6);
    ctx.fillRect(260, 180, 80, 6);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.font = 'italic 900 42px Georgia, serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = accent;
    ctx.fillStyle = primary;
    ctx.strokeText(team, 180, 182);
    ctx.fillText(team, 180, 182);

    ctx.font = '900 92px -apple-system, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText(number, 180, 315);
    ctx.fillText(number, 180, 315);
  } else {
    // Football / Classic Solid Jersey
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(116, 54); ctx.lineTo(44, 88); ctx.lineTo(22, 186); ctx.lineTo(86, 206);
    ctx.lineTo(90, 174); ctx.lineTo(88, 424); ctx.lineTo(272, 424); ctx.lineTo(270, 174);
    ctx.lineTo(274, 206); ctx.lineTo(338, 186); ctx.lineTo(316, 88); ctx.lineTo(244, 54);
    ctx.quadraticCurveTo(180, 102, 116, 54);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.clip();
    ctx.fillStyle = accent;
    ctx.fillRect(22, 146, 72, 16);
    ctx.fillRect(266, 146, 72, 16);
    ctx.fillStyle = textCol;
    ctx.fillRect(22, 162, 72, 10);
    ctx.fillRect(266, 162, 72, 10);
    ctx.fillStyle = accent;
    ctx.fillRect(88, 198, 12, 230);
    ctx.fillRect(260, 198, 12, 230);
    ctx.restore();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(116, 56);
    ctx.lineTo(180, 106);
    ctx.lineTo(244, 56);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '800 20px -apple-system, sans-serif';
    ctx.fillStyle = textCol;
    ctx.fillText(team, 180, 144);

    ctx.font = '900 120px -apple-system, sans-serif';
    ctx.lineWidth = 7;
    ctx.strokeStyle = accent;
    ctx.fillStyle = textCol;
    ctx.strokeText(number, 180, 305);
    ctx.fillText(number, 180, 305);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Generic customizable glowing LED neon sign canvas texture
function createCustomNeonTexture(signText = 'ON AIR', signSubtext = 'STUDIO · LIVE') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 256);

  ctx.save();
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 22;
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 6;

  // Sleek rounded neon border frame
  ctx.beginPath();
  ctx.roundRect(24, 32, 464, 192, 26);
  ctx.stroke();

  const mainText = (signText || 'ON AIR').toUpperCase().slice(0, 14);
  const subText = (signSubtext || '').toUpperCase().slice(0, 26);
  const fontSize = mainText.length > 9 ? 54 : 74;

  ctx.textAlign = 'center';
  ctx.font = `800 ${fontSize}px -apple-system, sans-serif`;
  ctx.fillText(mainText, 256, subText ? 132 : 150);

  if (subText) {
    ctx.font = '600 22px -apple-system, sans-serif';
    ctx.globalAlpha = 0.85;
    ctx.fillText(subText, 256, 178);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createOakTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#c8aa82';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 72; i++) {
    const y = i * 7.2;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(115, 78, 38, 0.16)' : 'rgba(240, 218, 186, 0.12)';
    ctx.fillRect(0, y, 512, 3.5);
  }
  ctx.fillStyle = 'rgba(96, 62, 28, 0.22)';
  ctx.beginPath();
  ctx.ellipse(140, 180, 24, 8, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(380, 340, 18, 6, -0.05, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createDiffuserTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 150);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.7, '#f4f2ee');
  grad.addColorStop(1, '#dedad4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(0,0,0,0.03)';
  for (let i = 0; i < 256; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0); ctx.lineTo(i, 256);
    ctx.moveTo(0, i); ctx.lineTo(256, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Clean minimalist geometric prints for top of bookshelf
function createShelfArtTexture(variant) {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 200;
  const ctx = canvas.getContext('2d');

  if (variant === 'arch') {
    ctx.fillStyle = '#ebe5dc';
    ctx.fillRect(0, 0, 160, 200);
    ctx.fillStyle = '#c46c47';
    ctx.beginPath();
    ctx.arc(80, 92, 42, Math.PI, 0);
    ctx.lineTo(122, 174);
    ctx.lineTo(38, 174);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1f242c';
    ctx.beginPath();
    ctx.arc(80, 62, 18, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#1b1f26';
    ctx.fillRect(0, 0, 160, 200);
    ctx.fillStyle = '#d9c6ad';
    ctx.beginPath();
    ctx.arc(80, 96, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1b1f26';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(30, 130);
    ctx.lineTo(130, 62);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Clean minimalist museum-matted wall prints
function createWallPrintTexture(artStyle = 'geometric', idx = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ece8e1';
  ctx.fillRect(0, 0, 256, 320);
  ctx.fillStyle = '#d8d2c7';
  ctx.fillRect(28, 32, 200, 256);

  ctx.save();
  ctx.translate(128, 160);
  if (artStyle === 'botanical') {
    ctx.strokeStyle = '#26382b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 92);
    ctx.quadraticCurveTo(idx === 0 ? -12 : 12, 0, 0, -86);
    ctx.stroke();
    ctx.fillStyle = '#334d39';
    for (let i = -3; i <= 3; i++) {
      const y = i * 24;
      const side = i % 2 === 0 ? 1 : -1;
      ctx.beginPath();
      ctx.ellipse(side * 28, y, 26, 11, side * -0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (artStyle === 'minimal') {
    ctx.fillStyle = idx === 0 ? '#272a30' : '#a86443';
    ctx.beginPath();
    ctx.arc(0, idx === 0 ? -18 : 22, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#18181b';
    ctx.fillRect(-72, 64, 144, 6);
  } else {
    // Editorial Bauhaus geometric balance
    if (idx === 0) {
      ctx.fillStyle = '#1c1e22';
      ctx.beginPath();
      ctx.arc(0, -10, 56, Math.PI, 0);
      ctx.lineTo(56, 86);
      ctx.lineTo(-56, 86);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d8d2c7';
      ctx.beginPath();
      ctx.arc(0, 20, 24, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#1c1e22';
      ctx.beginPath();
      ctx.arc(-14, -26, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1c1e22';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(22, 34, 42, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createScreenTexture(label, accent = '#38bdf8') {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 200;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#111318';
  ctx.fillRect(0, 0, 320, 200);
  ctx.fillStyle = '#1a1e26';
  ctx.fillRect(10, 10, 300, 22);
  ctx.fillStyle = accent;
  ctx.fillRect(18, 17, 52, 7);
  ctx.fillStyle = '#181c24';
  ctx.fillRect(10, 40, 82, 150);
  ctx.fillStyle = '#141820';
  ctx.fillRect(100, 40, 210, 150);
  ctx.fillStyle = '#f3f4f6';
  ctx.font = 'bold 15px -apple-system, sans-serif';
  ctx.fillText(label || 'Studio', 114, 72);
  ctx.fillStyle = '#6b7280';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(114, 88 + i * 15, 162 - (i % 3) * 34, 7);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBlueprintGridTexture(widthIn, lengthIn) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(widthIn / 12, lengthIn / 12);
  return tex;
}

function tagSelectable(root, itemId) {
  root.userData.itemId = itemId;
  root.traverse((obj) => {
    obj.userData.itemId = itemId;
  });
}

// Generic stylized creator avatar with optional reflective eyeglasses for lighting-angle previews
function buildCreatorAvatar(avatarCfg = {}) {
  const grp = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: parseColorHex(avatarCfg.skinColor || '#c99672', 0xc99672),
    roughness: 0.56,
    metalness: 0.02
  });
  const teeMat = new THREE.MeshStandardMaterial({
    color: parseColorHex(avatarCfg.shirtColor || '#3f434a', 0x3f434a),
    roughness: 0.88,
    metalness: 0.0
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: parseColorHex(avatarCfg.hairColor || '#2b2522', 0x2b2522),
    roughness: 0.84
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.28, metalness: 0.65 });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0xeef6ff,
    transparent: true,
    opacity: 0.24,
    roughness: 0.06,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04
  });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.54, 0.96, 10, 20), teeMat);
  torso.scale.set(1.2, 1.0, 0.65);
  torso.position.y = 1.08;
  torso.castShadow = true;
  torso.receiveShadow = true;

  const shoulderL = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 14), teeMat);
  shoulderL.scale.set(0.88, 0.86, 0.78);
  shoulderL.position.set(-0.46, 1.48, 0.0);
  shoulderL.castShadow = true;
  const shoulderR = shoulderL.clone();
  shoulderR.position.x = 0.46;

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.042, 10, 20), teeMat);
  collar.rotation.x = Math.PI / 2 + 0.14;
  collar.position.set(0, 1.84, 0.04);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.36, 16), skinMat);
  neck.position.set(0, 2.02, 0.01);
  neck.castShadow = true;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.35, 26, 22), skinMat);
  head.scale.set(0.86, 1.08, 0.94);
  head.position.set(0, 2.44, 0.02);
  head.castShadow = true;
  head.receiveShadow = true;

  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), skinMat);
  earL.scale.set(0.45, 1.0, 0.7);
  earL.position.set(-0.3, 2.41, 0.01);
  const earR = earL.clone();
  earR.position.x = 0.3;

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.13, 12), skinMat);
  nose.rotation.x = Math.PI / 2 - 0.12;
  nose.position.set(0, 2.41, 0.35);
  nose.castShadow = true;

  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.028), hairMat);
  browL.position.set(-0.105, 2.54, 0.31);
  const browR = browL.clone();
  browR.position.x = 0.105;

  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.3 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x262220, roughness: 0.22 });
  [-0.105, 0.105].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 10), scleraMat);
    eye.position.set(ex, 2.47, 0.305);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 10), irisMat);
    pupil.position.set(ex, 2.47, 0.328);
    grp.add(eye, pupil);
  });

  // Clean sculpted neutral hair cap
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.362, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.54),
    hairMat
  );
  hairCap.scale.set(0.89, 1.06, 0.96);
  hairCap.position.set(0, 2.48, -0.005);
  hairCap.castShadow = true;

  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.29, 18, 14), hairMat);
  hairCrown.scale.set(1.06, 0.44, 0.98);
  hairCrown.position.set(0, 2.74, 0.04);
  hairCrown.castShadow = true;

  grp.add(torso, shoulderL, shoulderR, collar, neck, head, earL, earR, nose, browL, browR, hairCap, hairCrown);

  if (avatarCfg.glasses !== false) {
    const glasses = new THREE.Group();
    glasses.position.set(0, 2.465, 0.355);
    const buildLensRim = (cx) => {
      const g = new THREE.Group();
      const w = 0.15;
      const h = 0.092;
      const t = 0.013;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(w, t, 0.018), frameMat);
      topBar.position.y = h / 2;
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(w, t * 0.8, 0.018), frameMat);
      botBar.position.y = -h / 2;
      const leftBar = new THREE.Mesh(new THREE.BoxGeometry(t * 0.85, h, 0.018), frameMat);
      leftBar.position.x = -w / 2;
      const rightBar = new THREE.Mesh(new THREE.BoxGeometry(t * 0.85, h, 0.018), frameMat);
      rightBar.position.x = w / 2;
      const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(w - t, h - t), lensMat);
      g.add(topBar, botBar, leftBar, rightBar, glassPane);
      g.position.x = cx;
      return g;
    };
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.013, 0.018), frameMat);
    bridge.position.y = 0.022;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.016, 0.33), frameMat);
    armL.position.set(-0.21, 0.022, -0.16);
    armL.rotation.y = -0.22;
    const armR = armL.clone();
    armR.position.x = 0.21;
    armR.rotation.y = 0.22;
    glasses.add(buildLensRim(-0.112), buildLensRim(0.112), bridge, armL, armR);
    grp.add(glasses);
  }

  return grp;
}

// Build complete data-driven architectural room shell from room.config.json
export function buildRoomShell(scene, config) {
  const roomCfg = config.room || {};
  const colors = roomCfg.colors || {};
  const W = inToFt(roomCfg.widthIn || 120);
  const L = inToFt(roomCfg.lengthIn || 144);
  const H = inToFt(roomCfg.heightIn || 96);
  const wallThick = 0.24;

  const wallTex = createWallTexture(colors.wall || '#e2d5c1');
  const wallMaterials = [];
  const wallMatBase = () => {
    const m = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.92,
      metalness: 0.0
    });
    wallMaterials.push(m);
    return m;
  };

  const trimMat = new THREE.MeshStandardMaterial({
    color: parseColorHex(colors.trim || '#f4f3ef', 0xf4f3ef),
    roughness: 0.48,
    metalness: 0.02
  });

  const floorTex = createFloorTexture(colors.floor || '#b8b0a6');
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.64,
    metalness: 0.05
  });

  const curtainHex = parseColorHex(colors.curtain || '#18191e', 0x18191e);

  const roomGroup = new THREE.Group();
  roomGroup.name = 'RoomShell';

  // Floor
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W + wallThick * 2, 0.22, L + wallThick * 2), floorMat);
  floor.position.set(W / 2, -0.11, L / 2);
  floor.receiveShadow = true;
  roomGroup.add(floor);

  const gridOverlay = new THREE.Mesh(
    new THREE.PlaneGeometry(W, L),
    new THREE.MeshBasicMaterial({
      map: createBlueprintGridTexture(roomCfg.widthIn || 120, roomCfg.lengthIn || 144),
      transparent: true,
      depthWrite: false
    })
  );
  gridOverlay.rotation.x = -Math.PI / 2;
  gridOverlay.position.set(W / 2, 0.012, L / 2);
  roomGroup.add(gridOverlay);

  // Ceiling + optional flush-mount dome light
  const ceilingGroup = new THREE.Group();
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: parseColorHex(colors.ceiling || '#f2f1ed', 0xf2f1ed),
    roughness: 0.94
  });
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(W + wallThick * 2, 0.16, L + wallThick * 2), ceilingMat);
  ceiling.position.set(W / 2, H + 0.08, L / 2);
  ceiling.receiveShadow = true;
  ceilingGroup.add(ceiling);

  const ceilCfg = roomCfg.ceilingLight || { enabled: true };
  const ceilX = ceilCfg.x !== undefined ? inToFt(ceilCfg.x) : W / 2;
  const ceilZ = ceilCfg.z !== undefined ? inToFt(ceilCfg.z) : L / 2;

  const domeGlassMat = new THREE.MeshStandardMaterial({
    color: 0xf7f2e8,
    emissive: 0xffe4b8,
    emissiveIntensity: 0.0,
    roughness: 0.32
  });

  if (ceilCfg.enabled !== false) {
    const domeTrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.68, 0.12, 28),
      new THREE.MeshStandardMaterial({ color: 0xbcb6ac, metalness: 0.65, roughness: 0.3 })
    );
    domeTrim.position.set(ceilX, H - 0.06, ceilZ);
    const domeGlass = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 24, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      domeGlassMat
    );
    domeGlass.scale.set(1, 0.5, 1);
    domeGlass.position.set(ceilX, H - 0.1, ceilZ);
    ceilingGroup.add(domeTrim, domeGlass);
  }

  const ceilingLight = new THREE.PointLight(0xffebd0, 0, Math.max(W, L) * 1.6, 1.7);
  ceilingLight.position.set(ceilX, H - 0.45, ceilZ);
  ceilingLight.castShadow = true;
  ceilingLight.shadow.mapSize.set(512, 512);
  ceilingLight.shadow.bias = -0.002;
  roomGroup.add(ceilingLight);
  roomGroup.add(ceilingGroup);

  // Build the 4 walls (north=Z:0, south=Z:L, west=X:0, east=X:W) with optional door on any wall!
  const wallGroups = {
    north: new THREE.Group(),
    south: new THREE.Group(),
    west: new THREE.Group(),
    east: new THREE.Group()
  };

  const doorCfg = roomCfg.door || null;
  let doorLandmark = null;

  function buildWall(wallKey) {
    const parent = wallGroups[wallKey];
    const isHorizontal = wallKey === 'north' || wallKey === 'south';
    const span = isHorizontal ? W : L;
    const hasDoor = doorCfg && doorCfg.wall === wallKey;

    // Local wall-space helper: local X runs 0..span along wall, local +Z points INTO room
    const wallContainer = new THREE.Group();
    if (wallKey === 'north') {
      wallContainer.position.set(0, 0, 0);
      wallContainer.rotation.y = 0;
    } else if (wallKey === 'south') {
      wallContainer.position.set(0, 0, L);
      wallContainer.rotation.y = Math.PI;
      // Note: with rotY = PI around (0,0,L), local +X goes to -X, so instead position at (W, 0, L)
      wallContainer.position.set(W, 0, L);
    } else if (wallKey === 'west') {
      wallContainer.position.set(0, 0, L);
      wallContainer.rotation.y = Math.PI / 2;
    } else if (wallKey === 'east') {
      wallContainer.position.set(W, 0, 0);
      wallContainer.rotation.y = -Math.PI / 2;
    }

    // Convert world along-wall offset (X for north/south, Z for west/east) into local wall X
    const toLocalX = (worldAlong) => {
      if (wallKey === 'north') return worldAlong;
      if (wallKey === 'south') return W - worldAlong;
      if (wallKey === 'west') return L - worldAlong;
      return worldAlong; // east
    };

    if (hasDoor && doorCfg.open !== false) {
      const doorW = inToFt(doorCfg.widthIn || 34);
      const doorH = Math.min(H - 0.5, inToFt(doorCfg.heightIn || 81));
      const dCenterLocal = Math.max(doorW / 2 + 0.4, Math.min(span - doorW / 2 - 0.4, toLocalX(inToFt(doorCfg.centerIn || 72))));
      const dLeft = dCenterLocal - doorW / 2;
      const dRight = dCenterLocal + doorW / 2;

      if (dLeft > 0.05) {
        const segL = new THREE.Mesh(new THREE.BoxGeometry(dLeft, H, wallThick), wallMatBase());
        segL.position.set(dLeft / 2, H / 2, -wallThick / 2);
        segL.receiveShadow = true;
        wallContainer.add(segL);

        const baseL = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.05, dLeft - 0.24), 0.46, 0.08), trimMat);
        baseL.position.set(Math.max(0.05, dLeft - 0.24) / 2, 0.23, 0.04);
        wallContainer.add(baseL);
      }

      const rightW = span - dRight;
      if (rightW > 0.05) {
        const segR = new THREE.Mesh(new THREE.BoxGeometry(rightW, H, wallThick), wallMatBase());
        segR.position.set(dRight + rightW / 2, H / 2, -wallThick / 2);
        segR.receiveShadow = true;
        wallContainer.add(segR);

        const baseR = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.05, rightW - 0.24), 0.46, 0.08), trimMat);
        baseR.position.set(dRight + 0.24 + Math.max(0.05, rightW - 0.24) / 2, 0.23, 0.04);
        wallContainer.add(baseR);
      }

      const headerH = Math.max(0.1, H - doorH);
      const segTop = new THREE.Mesh(new THREE.BoxGeometry(doorW, headerH, wallThick), wallMatBase());
      segTop.position.set(dCenterLocal, doorH + headerH / 2, -wallThick / 2);
      segTop.receiveShadow = true;
      wallContainer.add(segTop);

      // Door trim casing
      const dtL = new THREE.Mesh(new THREE.BoxGeometry(0.24, doorH + 0.22, 0.12), trimMat);
      dtL.position.set(dLeft - 0.12, (doorH + 0.22) / 2, 0.04);
      const dtR = new THREE.Mesh(new THREE.BoxGeometry(0.24, doorH + 0.22, 0.12), trimMat);
      dtR.position.set(dRight + 0.12, (doorH + 0.22) / 2, 0.04);
      const dtT = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.48, 0.24, 0.12), trimMat);
      dtT.position.set(dCenterLocal, doorH + 0.12, 0.04);
      wallContainer.add(dtL, dtR, dtT);

      // Subtle hallway depth behind open doorway
      const hallBack = new THREE.Mesh(
        new THREE.BoxGeometry(doorW + 1.4, H, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x9c968d, roughness: 0.95 })
      );
      hallBack.position.set(dCenterLocal, H / 2, -2.5);
      const hallFloor = new THREE.Mesh(
        new THREE.BoxGeometry(doorW + 1.4, 0.14, 2.6),
        new THREE.MeshStandardMaterial({ color: 0x453b34, roughness: 0.85 })
      );
      hallFloor.position.set(dCenterLocal, -0.07, -1.3);
      wallContainer.add(hallBack, hallFloor);

      // Wall light switch beside doorway
      const swX = dLeft > 1.2 ? dLeft - 0.62 : Math.min(span - 0.4, dRight + 0.62);
      const lightSwitch = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.36, 0.05), trimMat);
      lightSwitch.position.set(swX, 3.85, 0.03);
      wallContainer.add(lightSwitch);

      const lmPos = new THREE.Vector3(dCenterLocal, doorH + 0.15, 0.2);
      wallContainer.updateMatrixWorld(true);
      lmPos.applyMatrix4(wallContainer.matrixWorld);
      doorLandmark = { id: '__door', text: 'Doorway', wall: wallKey, pos: lmPos };
    } else {
      // Solid wall (plus optional closed paneled door!)
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(span + wallThick * 2, H, wallThick), wallMatBase());
      mesh.position.set(span / 2, H / 2, -wallThick / 2);
      mesh.receiveShadow = true;
      wallContainer.add(mesh);

      const base = new THREE.Mesh(new THREE.BoxGeometry(span, 0.46, 0.08), trimMat);
      base.position.set(span / 2, 0.23, 0.04);
      wallContainer.add(base);

      if (hasDoor && doorCfg.open === false) {
        const doorW = inToFt(doorCfg.widthIn || 34);
        const doorH = Math.min(H - 0.5, inToFt(doorCfg.heightIn || 81));
        const dCenterLocal = Math.max(doorW / 2 + 0.4, Math.min(span - doorW / 2 - 0.4, toLocalX(inToFt(doorCfg.centerIn || 72))));
        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(doorW, doorH, 0.1),
          new THREE.MeshStandardMaterial({ color: 0xedeae4, roughness: 0.55 })
        );
        slab.position.set(dCenterLocal, doorH / 2, 0.05);
        const knob = new THREE.Mesh(
          new THREE.SphereGeometry(0.08, 12, 12),
          new THREE.MeshStandardMaterial({ color: 0x2a2d34, metalness: 0.78, roughness: 0.28 })
        );
        knob.position.set(dCenterLocal + doorW * 0.38, 3.1, 0.15);
        const trimTop = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.44, 0.22, 0.13), trimMat);
        trimTop.position.set(dCenterLocal, doorH + 0.11, 0.06);
        const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.22, doorH + 0.22, 0.13), trimMat);
        trimL.position.set(dCenterLocal - doorW / 2 - 0.11, (doorH + 0.22) / 2, 0.06);
        const trimR = trimL.clone();
        trimR.position.x = dCenterLocal + doorW / 2 + 0.11;
        wallContainer.add(slab, knob, trimTop, trimL, trimR);

        const lmPos = new THREE.Vector3(dCenterLocal, doorH + 0.15, 0.2);
        wallContainer.updateMatrixWorld(true);
        lmPos.applyMatrix4(wallContainer.matrixWorld);
        doorLandmark = { id: '__door', text: 'Door', wall: wallKey, pos: lmPos };
      }
    }

    parent.add(wallContainer);
    roomGroup.add(parent);
  }

  ['north', 'south', 'west', 'east'].forEach(buildWall);

  // Dynamic Windows on ANY of the 4 walls!
  const windowControls = {};
  const curtainMat = new THREE.MeshStandardMaterial({ color: curtainHex, roughness: 0.94, metalness: 0.02 });
  const rodMat = new THREE.MeshStandardMaterial({ color: 0x191b20, metalness: 0.72, roughness: 0.3 });

  for (const win of roomCfg.windows || []) {
    const winW = inToFt(win.widthIn || 36);
    const winH = inToFt(win.heightIn || 54);
    const sillY = inToFt(win.sillIn !== undefined ? win.sillIn : 28);
    const centerY = sillY + winH / 2;
    const centerFt = inToFt(win.centerIn || 48);
    const wallKey = win.wall || 'north';
    const parent = wallGroups[wallKey] || wallGroups.north;

    const grp = new THREE.Group();
    const dayLight = new THREE.SpotLight(0xdcebff, 0, Math.max(W, L) * 1.4, Math.PI / 2.6, 0.85, 1.5);
    const lightTarget = new THREE.Object3D();

    if (wallKey === 'north') {
      grp.position.set(centerFt, centerY, 0.02);
      grp.rotation.y = 0;
      dayLight.position.set(centerFt, centerY, 0.45);
      lightTarget.position.set(centerFt, 2.2, Math.min(L - 1, 6.0));
    } else if (wallKey === 'south') {
      grp.position.set(centerFt, centerY, L - 0.02);
      grp.rotation.y = Math.PI;
      dayLight.position.set(centerFt, centerY, L - 0.45);
      lightTarget.position.set(centerFt, 2.2, Math.max(1, L - 6.0));
    } else if (wallKey === 'west') {
      grp.position.set(0.02, centerY, centerFt);
      grp.rotation.y = Math.PI / 2;
      dayLight.position.set(0.45, centerY, centerFt);
      lightTarget.position.set(Math.min(W - 1, 6.0), 2.2, centerFt);
    } else {
      grp.position.set(W - 0.02, centerY, centerFt);
      grp.rotation.y = -Math.PI / 2;
      dayLight.position.set(W - 0.45, centerY, centerFt);
      lightTarget.position.set(Math.max(1, W - 6.0), 2.2, centerFt);
    }

    const glassMat = new THREE.MeshBasicMaterial({ color: 0xd8ecff });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.28, winH - 0.28), glassMat);
    glass.position.z = 0.03;
    grp.add(glass);

    // Outer trim + sill + muntin bar
    const topTrim = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.34, 0.22, 0.14), trimMat);
    topTrim.position.set(0, winH / 2 + 0.04, 0.06);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.44, 0.15, 0.24), trimMat);
    sill.position.set(0, -winH / 2 - 0.04, 0.1);
    const leftTrim = new THREE.Mesh(new THREE.BoxGeometry(0.2, winH, 0.12), trimMat);
    leftTrim.position.set(-winW / 2 - 0.03, 0, 0.06);
    const rightTrim = new THREE.Mesh(new THREE.BoxGeometry(0.2, winH, 0.12), trimMat);
    rightTrim.position.set(winW / 2 + 0.03, 0, 0.06);
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.2, 0.1, 0.08), trimMat);
    midBar.position.set(0, 0.05, 0.06);
    grp.add(topTrim, sill, leftTrim, rightTrim, midBar);

    // Curtain rod + finials
    const rodGroup = new THREE.Group();
    const rodLen = winW + 1.1;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, rodLen, 12), rodMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, winH / 2 + 0.26, 0.2);
    const finL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), rodMat);
    finL.position.set(-rodLen / 2, winH / 2 + 0.26, 0.2);
    const finR = finL.clone();
    finR.position.x = rodLen / 2;
    rodGroup.add(rod, finL, finR);
    grp.add(rodGroup);

    // Closed pleated blackout curtain
    const closedCurtain = new THREE.Group();
    const pleatCount = 9;
    const totalW = winW + 0.65;
    const pleatW = totalW / pleatCount;
    for (let p = 0; p < pleatCount; p++) {
      const px = -totalW / 2 + (p + 0.5) * pleatW;
      const fold = new THREE.Mesh(
        new THREE.CylinderGeometry(pleatW * 0.52, pleatW * 0.56, winH + 0.48, 10),
        curtainMat
      );
      fold.scale.set(1.0, 1.0, 0.34);
      fold.position.set(px, 0.04, 0.2 + (p % 2 === 0 ? 0.035 : -0.02));
      fold.castShadow = true;
      fold.receiveShadow = true;
      closedCurtain.add(fold);
    }
    grp.add(closedCurtain);

    // Open state: draped side curtains, half-raised venetian blinds, or bare window
    const openGroup = new THREE.Group();
    const openStyle = win.openStyle || 'curtains_open';
    if (openStyle === 'blinds') {
      const blindMat = new THREE.MeshStandardMaterial({ color: 0xf0eee9, roughness: 0.6 });
      const slats = 10;
      for (let s = 0; s < slats; s++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.32, 0.09, 0.05), blindMat);
        slat.position.set(0, winH * 0.44 - s * 0.16, 0.11);
        slat.rotation.x = 0.25;
        openGroup.add(slat);
      }
    } else if (openStyle === 'curtains_open') {
      [-1, 1].forEach((side) => {
        const panel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.3, winH + 0.44, 10),
          curtainMat
        );
        panel.scale.set(1.0, 1.0, 0.38);
        panel.position.set(side * (winW / 2 + 0.2), 0.04, 0.2);
        openGroup.add(panel);
      });
    }
    grp.add(openGroup);

    dayLight.target = lightTarget;
    roomGroup.add(dayLight, lightTarget);
    parent.add(grp);

    windowControls[win.id] = {
      id: win.id,
      label: win.label || `Window ${win.id}`,
      wall: wallKey,
      glassMat,
      closedCurtain,
      openGroup,
      rod: rodGroup,
      dayLight
    };
  }

  // Generic Creator Avatar
  const mannequinGroup = buildCreatorAvatar(config.avatar || {});
  mannequinGroup.visible = config.avatar?.visible !== false;
  roomGroup.add(mannequinGroup);

  const ambientLight = new THREE.HemisphereLight(0xf3ece1, 0x3b3630, 0.16);
  roomGroup.add(ambientLight);

  scene.add(roomGroup);

  return {
    roomGroup,
    gridOverlay,
    walls: {
      north: wallGroups.north,
      south: wallGroups.south,
      west: wallGroups.west,
      east: wallGroups.east,
      ceilingGroup
    },
    wallMaterials,
    ceilingLight,
    domeGlassMat,
    windowControls,
    mannequinGroup,
    ambientLight,
    doorLandmark
  };
}

function normalizeKind(kind) {
  if (kind === 'monitor_hp') return 'monitor_secondary';
  if (kind === 'macbook_air') return 'laptop';
  if (kind === 'sports_frames') return 'wall_frames';
  return kind;
}

// Build interactive selectable studio item
export function buildStudioItemMesh(item) {
  const group = new THREE.Group();
  group.name = `Item_${item.id}`;
  const kind = normalizeKind(item.kind);

  const w = inToFt(item.w || 24);
  const d = inToFt(item.d || 24);
  const h = inToFt(item.h || 24);

  const blackMetal = new THREE.MeshStandardMaterial({ color: 0x1e2026, roughness: 0.38, metalness: 0.72 });
  const matteBlack = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.76, metalness: 0.14 });
  const oakTex = createOakTexture();
  const oakMat = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.56, metalness: 0.04 });

  const selRing = new THREE.Mesh(
    new THREE.RingGeometry(Math.max(w, d) * 0.46, Math.max(w, d) * 0.52, 48),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  selRing.rotation.x = -Math.PI / 2;
  selRing.position.y = 0.03;
  selRing.visible = false;
  selRing.name = '__selectionRing';
  group.add(selRing);

  const body = new THREE.Group();
  body.name = '__body';
  group.add(body);

  let lightBundle = null;
  let cameraFrustum = null;

  if (kind === 'wood_desk') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.13, d), oakMat);
    top.position.y = h - 0.065;
    top.castShadow = true;
    top.receiveShadow = true;
    body.add(top);

    const apron = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, 0.08, d - 0.2), blackMetal);
    apron.position.y = h - 0.16;
    body.add(apron);

    const legGeo = new THREE.BoxGeometry(0.14, h - 0.13, 0.14);
    [
      [-w / 2 + 0.16, -d / 2 + 0.16],
      [w / 2 - 0.16, -d / 2 + 0.16],
      [-w / 2 + 0.16, d / 2 - 0.16],
      [w / 2 - 0.16, d / 2 - 0.16]
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, blackMetal);
      leg.position.set(lx, (h - 0.13) / 2, lz);
      leg.castShadow = true;
      body.add(leg);
    });

    const whiteKeyMat = new THREE.MeshStandardMaterial({ color: 0xe7e8ec, roughness: 0.35, metalness: 0.15 });
    const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.024, 0.88), whiteKeyMat);
    keyboard.position.set(w * 0.24, h + 0.012, -d * 0.18);
    const mouse = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.09, 6, 10), matteBlack);
    mouse.rotation.x = Math.PI / 2;
    mouse.scale.set(1, 0.55, 1);
    mouse.position.set(w * 0.25, h + 0.028, -d * 0.02);
    body.add(keyboard, mouse);

    const deskPhone = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.032, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x262b35, metalness: 0.65, roughness: 0.22 })
    );
    deskPhone.position.set(w * 0.04, h + 0.038, d * 0.36);
    deskPhone.rotation.y = 0.22;
    const phoneScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.25, 0.5),
      new THREE.MeshBasicMaterial({ map: createScreenTexture('STUDIO', '#fbbf24') })
    );
    phoneScreen.rotation.x = -Math.PI / 2;
    phoneScreen.rotation.z = -0.22;
    phoneScreen.position.set(w * 0.04, h + 0.056, d * 0.36);
    body.add(deskPhone, phoneScreen);
  } else if (kind === 'monitor_main' || kind === 'monitor_secondary') {
    const isMain = kind === 'monitor_main';
    const monW = inToFt(item.w || 22);
    const monH = inToFt(item.h || 18) * 0.62;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.045, 0.44), isMain ? blackMetal : matteBlack);
    base.position.y = 0.023;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 0.11), isMain ? blackMetal : matteBlack);
    post.position.set(0, 0.34, -0.06);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(monW, monH, 0.075), matteBlack);
    panel.position.set(0, 0.92, 0);
    panel.castShadow = true;
    panel.receiveShadow = true;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(monW - 0.09, monH - 0.09),
      new THREE.MeshBasicMaterial({
        map: createScreenTexture(item.screenLabel || (isMain ? 'Teleprompter' : 'Studio Notes'), isMain ? '#f59e0b' : '#38bdf8')
      })
    );
    screen.position.set(0, 0.92, 0.042);
    body.add(base, post, panel, screen);
  } else if (kind === 'laptop') {
    const alumMat = new THREE.MeshStandardMaterial({ color: 0x3f4652, metalness: 0.78, roughness: 0.24 });
    const mbBase = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.035, 0.68), alumMat);
    mbBase.position.y = 0.018;
    mbBase.castShadow = true;
    const mbLid = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.66, 0.025), alumMat);
    mbLid.position.set(0, 0.33, -0.34);
    mbLid.rotation.x = -0.22;
    mbLid.castShadow = true;
    const mbDisp = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.59),
      new THREE.MeshBasicMaterial({ map: createScreenTexture(item.screenLabel || 'Studio App', '#34d399') })
    );
    mbDisp.position.set(0, 0.33, -0.323);
    mbDisp.rotation.x = -0.22;
    body.add(mbBase, mbLid, mbDisp);
  } else if (kind === 'boom_mic') {
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.18), matteBlack);
    clamp.position.set(0, 0.03, 0);
    const clampPt = new THREE.Vector3(0, 0.06, 0);
    const elbowPt = new THREE.Vector3(0.08, 0.85, 0.15);
    const tipPt = new THREE.Vector3(0.12, 0.5, 0.62);
    body.add(
      clamp,
      makeStrut(clampPt, elbowPt, 0.026, 0.026, blackMetal),
      makeStrut(elbowPt, tipPt, 0.022, 0.022, blackMetal)
    );
    const micHead = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.1, 0.22, 8, 14),
      new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.96 })
    );
    micHead.position.copy(tipPt).add(new THREE.Vector3(0, -0.04, 0.09));
    micHead.rotation.x = 1.1;
    body.add(micHead);
  } else if (kind === 'exec_chair') {
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x1d2026, roughness: 0.42, metalness: 0.1 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xb0b8c5, metalness: 0.84, roughness: 0.2 });

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.2, 14), blackMetal);
    hub.position.y = 0.26;
    body.add(hub);
    for (let i = 0; i < 5; i++) {
      const ang = (i * Math.PI * 2) / 5;
      const spoke = makeStrut(
        new THREE.Vector3(0, 0.26, 0),
        new THREE.Vector3(Math.cos(ang) * 0.96, 0.16, Math.sin(ang) * 0.96),
        0.04,
        0.035,
        chromeMat
      );
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 12), matteBlack);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(Math.cos(ang) * 0.96, 0.08, Math.sin(ang) * 0.96);
      body.add(spoke, wheel);
    }

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.15, 14), blackMetal);
    stem.position.y = 0.88;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.34, d * 0.84), leatherMat);
    seat.position.y = 1.54;
    seat.castShadow = true;
    seat.receiveShadow = true;

    const backrest = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, h - 1.9, 0.32), leatherMat);
    backrest.position.set(0, 1.7 + (h - 1.9) / 2, -d * 0.35);
    backrest.rotation.x = -0.09;
    backrest.castShadow = true;

    const headrest = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, 0.62, 0.38), leatherMat);
    headrest.position.set(0, h - 0.34, -d * 0.38);
    headrest.castShadow = true;

    const lumbar = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, w * 0.56, 8, 12), leatherMat);
    lumbar.rotation.z = Math.PI / 2;
    lumbar.position.set(0, 2.25, -d * 0.24);

    [-w * 0.46, w * 0.46].forEach((ax) => {
      const armTop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, d * 0.68), leatherMat);
      armTop.position.set(ax, 2.28, 0.02);
      const armFront = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.66, 0.12), chromeMat);
      armFront.position.set(ax, 1.92, d * 0.24);
      const armBack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.66, 0.12), chromeMat);
      armBack.position.set(ax, 1.92, -d * 0.22);
      body.add(armTop, armFront, armBack);
    });

    body.add(stem, seat, backrest, headrest, lumbar);
  } else if (kind === 'l_desk') {
    const darkTop = new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.52, metalness: 0.22 });
    const wingDepth = Math.min(1.6, Math.min(w, d) * 0.45);
    const wingX = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, wingDepth), darkTop);
    wingX.position.set(0, h - 0.05, d / 2 - wingDepth / 2);
    wingX.castShadow = true;
    wingX.receiveShadow = true;

    const wingZ = new THREE.Mesh(new THREE.BoxGeometry(wingDepth, 0.1, d), darkTop);
    wingZ.position.set(-w / 2 + wingDepth / 2, h - 0.05, 0);
    wingZ.castShadow = true;
    wingZ.receiveShadow = true;
    body.add(wingX, wingZ);

    [
      [-w / 2 + 0.12, -d / 2 + 0.12],
      [-w / 2 + wingDepth - 0.12, -d / 2 + 0.12],
      [w / 2 - 0.12, d / 2 - 0.12],
      [w / 2 - 0.12, d / 2 - wingDepth + 0.12],
      [-w / 2 + 0.12, d / 2 - 0.12]
    ].forEach(([lx, lz]) => {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.09, h - 0.1, 0.09), blackMetal);
      l.position.set(lx, (h - 0.1) / 2, lz);
      body.add(l);
    });

    const pc = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.48, 1.38), matteBlack);
    pc.position.set(-w / 2 + 0.72, h + 0.74, -d / 2 + 0.92);
    pc.castShadow = true;
    const secondaryMon = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.96, 0.09), matteBlack);
    secondaryMon.position.set(-w / 2 + 1.05, h + 0.86, d / 2 - 1.0);
    secondaryMon.rotation.y = Math.PI * 0.75;
    const router = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.64, 18),
      new THREE.MeshStandardMaterial({ color: 0xf4f5f8, roughness: 0.3 })
    );
    router.position.set(w / 2 - 1.1, h + 0.64, d / 2 - 0.7);
    const storageBox = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 0.78), matteBlack);
    storageBox.position.set(w / 2 - 1.1, h + 0.16, d / 2 - 0.7);
    body.add(pc, secondaryMon, router, storageBox);
  } else if (kind === 'bookshelf') {
    const shelfWood = new THREE.MeshStandardMaterial({ color: 0x5c4230, roughness: 0.62 });
    [
      [-w / 2 + 0.05, -d / 2 + 0.05],
      [w / 2 - 0.05, -d / 2 + 0.05],
      [-w / 2 + 0.05, d / 2 - 0.05],
      [w / 2 - 0.05, d / 2 - 0.05]
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.075, h, 0.075), blackMetal);
      post.position.set(px, h / 2, pz);
      post.castShadow = true;
      body.add(post);
    });

    body.add(
      makeStrut(new THREE.Vector3(-w / 2 + 0.08, 1.4, -d / 2 + 0.05), new THREE.Vector3(w / 2 - 0.08, h - 1.2, -d / 2 + 0.05), 0.02, 0.02, blackMetal),
      makeStrut(new THREE.Vector3(w / 2 - 0.08, 1.4, -d / 2 + 0.05), new THREE.Vector3(-w / 2 + 0.08, h - 1.2, -d / 2 + 0.05), 0.02, 0.02, blackMetal)
    );

    const tiers = 5;
    for (let i = 0; i < tiers; i++) {
      const sy = 0.25 + (i * (h - 0.45)) / (tiers - 1);
      const board = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.075, d - 0.08), shelfWood);
      board.position.y = sy;
      board.castShadow = true;
      board.receiveShadow = true;
      body.add(board);
    }

    // Stacked minimalist books on shelf 4
    const bookColors = [0x1f2937, 0xd97706, 0xe5e7eb, 0x374151];
    bookColors.forEach((c, idx) => {
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(0.72, 0.09, 0.52),
        new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 })
      );
      b.position.set(-0.35, 3.85 + idx * 0.092, 0.04);
      body.add(b);
    });

    // Small ceramic plant accent on shelf 4
    const miniPot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.14, 0.26, 14),
      new THREE.MeshStandardMaterial({ color: 0xe6e1d8, roughness: 0.75 })
    );
    miniPot.position.set(0.54, 3.95, 0.05);
    const miniLeaf = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x3b673a, roughness: 0.7 })
    );
    miniLeaf.scale.set(1.0, 0.78, 0.9);
    miniLeaf.position.set(0.54, 4.18, 0.05);
    body.add(miniPot, miniLeaf);

    // Two clean framed abstract art prints on top shelf
    const art1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.94, 0.06),
      new THREE.MeshStandardMaterial({ map: createShelfArtTexture('arch'), roughness: 0.55 })
    );
    art1.position.set(-0.44, h + 0.22, -0.08);
    const art2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.94, 0.06),
      new THREE.MeshStandardMaterial({ map: createShelfArtTexture('circle'), roughness: 0.55 })
    );
    art2.position.set(0.44, h + 0.22, -0.08);
    body.add(art1, art2);
  } else if (kind === 'side_chair') {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.11, d), oakMat);
    seat.position.y = 1.45;
    seat.castShadow = true;
    const backTop = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, 0.09), blackMetal);
    backTop.position.set(0, h - 0.12, -d / 2 + 0.05);
    body.add(seat, backTop);
    for (let s = -2; s <= 2; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, h - 1.55, 0.06), blackMetal);
      slat.position.set(s * (w * 0.2), 1.48 + (h - 1.55) / 2, -d / 2 + 0.05);
      body.add(slat);
    }
    [
      [-w / 2 + 0.08, -d / 2 + 0.08],
      [w / 2 - 0.08, -d / 2 + 0.08],
      [-w / 2 + 0.08, d / 2 - 0.08],
      [w / 2 - 0.08, d / 2 - 0.08]
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1.45, 0.085), blackMetal);
      leg.position.set(lx, 0.72, lz);
      body.add(leg);
    });
  } else if (kind === 'side_table') {
    const walnutMat = new THREE.MeshStandardMaterial({ color: 0x61422c, roughness: 0.58 });
    const legH = h * 0.32;
    const cabH = h - legH;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(w, cabH, d), matteBlack);
    cab.position.y = legH + cabH / 2;
    cab.castShadow = true;
    cab.receiveShadow = true;
    const drawerFront = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, cabH * 0.34, 0.04), walnutMat);
    drawerFront.position.set(0, legH + cabH * 0.72, d / 2 + 0.015);
    body.add(cab, drawerFront);
    [
      [-w / 2 + 0.14, -d / 2 + 0.14],
      [w / 2 - 0.14, -d / 2 + 0.14],
      [-w / 2 + 0.14, d / 2 - 0.14],
      [w / 2 - 0.14, d / 2 - 0.14]
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.032, legH, 10), walnutMat);
      leg.position.set(lx, legH / 2, lz);
      leg.castShadow = true;
      body.add(leg);
    });
  } else if (kind === 'side_table_white') {
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xefeff2, roughness: 0.48 });
    const outer = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), whiteMat);
    outer.position.y = h / 2;
    outer.castShadow = true;
    outer.receiveShadow = true;
    const cubby = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.78, h * 0.72, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.85 })
    );
    cubby.position.set(0, h * 0.5, d / 2 - 0.01);
    const bin = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.74, h * 0.68, d * 0.14),
      new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 })
    );
    bin.position.set(0, h * 0.48, d / 2 - 0.02);
    body.add(outer, cubby, bin);
  } else if (kind === 'framed_jersey') {
    const frameDepth = 0.16;
    const caseBox = new THREE.Mesh(new THREE.BoxGeometry(w, h, frameDepth), matteBlack);
    caseBox.position.set(0, h / 2, frameDepth / 2);
    caseBox.castShadow = true;
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 0.18, h - 0.18),
      new THREE.MeshStandardMaterial({ map: createCustomJerseyTexture(item.jersey || {}), roughness: 0.52 })
    );
    art.position.set(0, h / 2, frameDepth + 0.006);
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 0.16, h - 0.16),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, roughness: 0.1, clearcoat: 0.8 })
    );
    glass.position.set(0, h / 2, frameDepth + 0.014);
    body.add(caseBox, art, glass);
  } else if (kind === 'acoustic_hex') {
    const feltMat = new THREE.MeshStandardMaterial({ color: 0x1c1e24, roughness: 0.94 });
    const feltHi = new THREE.MeshStandardMaterial({ color: 0x262932, roughness: 0.9 });
    const cols = 4;
    const rows = 3;
    const rad = Math.min(w / (cols * 1.7), h / (rows * 1.7));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hex = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 0.94, 0.1, 6), (r + c) % 2 === 0 ? feltMat : feltHi);
        hex.rotation.x = Math.PI / 2;
        hex.position.set(
          (c - (cols - 1) / 2) * rad * 1.85 + (r % 2 ? rad * 0.5 : 0),
          h * 0.2 + r * rad * 1.65,
          0.05
        );
        hex.castShadow = true;
        body.add(hex);
      }
    }
  } else if (kind === 'pegboard_skadis') {
    const board = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), matteBlack);
    board.position.set(0, h / 2, 0.05);
    board.castShadow = true;
    const shelfLip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 0.06, 0.35), blackMetal);
    shelfLip.position.set(-w * 0.22, h * 0.28, 0.22);
    const propBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.3, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xf4f4f5, roughness: 0.4 })
    );
    propBox.position.set(-w * 0.22, h * 0.28 + 0.18, 0.22);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 8, 18, Math.PI), blackMetal);
    band.position.set(w * 0.22, h * 0.62, 0.14);
    const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 14), matteBlack);
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(w * 0.22 - 0.22, h * 0.56, 0.14);
    const cupR = cupL.clone();
    cupR.position.x = w * 0.22 + 0.22;
    body.add(board, shelfLip, propBox, band, cupL, cupR);
  } else if (kind === 'floating_shelves') {
    const walnutMat = new THREE.MeshStandardMaterial({ color: 0x6b472e, roughness: 0.56 });
    [h * 0.25, h * 0.78].forEach((sy, idx) => {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), walnutMat);
      plank.position.set(0, sy, d / 2);
      plank.castShadow = true;
      plank.receiveShadow = true;
      body.add(plank);
      if (idx === 0) {
        const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.24), matteBlack);
        camBody.position.set(-w * 0.24, sy + 0.2, d * 0.5);
        const camLens = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 14), blackMetal);
        camLens.rotation.x = Math.PI / 2;
        camLens.position.set(-w * 0.24, sy + 0.2, d * 0.64);
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.22, 0.4), new THREE.MeshStandardMaterial({ color: 0x272a32, roughness: 0.5 }));
        box.position.set(w * 0.2, sy + 0.17, d * 0.5);
        body.add(camBody, camLens, box);
      } else {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.26, 12), matteBlack);
        pot.position.set(w * 0.25, sy + 0.19, d * 0.5);
        const bush = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), new THREE.MeshStandardMaterial({ color: 0x2f6b3a, roughness: 0.75 }));
        bush.position.set(w * 0.25, sy + 0.42, d * 0.5);
        body.add(pot, bush);
      }
    });
  } else if (kind === 'plant_monstera') {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.3, w * 0.25, 1.05, 20), matteBlack);
    pot.position.y = 0.52;
    pot.castShadow = true;
    body.add(pot);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x265c32, roughness: 0.55, side: THREE.DoubleSide });
    for (let i = 0; i < 12; i++) {
      const ang = (i * Math.PI * 2) / 12 + (i % 2) * 0.25;
      const reach = 0.45 + (i % 3) * 0.26;
      const topY = 1.55 + (i % 4) * 0.42;
      const stem = makeStrut(new THREE.Vector3(0, 0.9, 0), new THREE.Vector3(Math.cos(ang) * reach, topY, Math.sin(ang) * reach), 0.02, 0.025, leafMat);
      const blade = new THREE.Mesh(new THREE.SphereGeometry(0.36 + (i % 2) * 0.1, 10, 8), leafMat);
      blade.scale.set(1.0, 0.12, 1.25);
      blade.position.set(Math.cos(ang) * (reach + 0.16), topY, Math.sin(ang) * (reach + 0.16));
      blade.rotation.y = -ang;
      blade.rotation.x = 0.35;
      blade.castShadow = true;
      body.add(stem, blade);
    }
  } else if (kind === 'plant_fiddle') {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.28, w * 0.23, 1.15, 20), matteBlack);
    pot.position.y = 0.58;
    pot.castShadow = true;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, h * 0.72, 10), new THREE.MeshStandardMaterial({ color: 0x5c4330, roughness: 0.9 }));
    trunk.position.y = 0.9 + (h * 0.72) / 2;
    body.add(pot, trunk);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2a5e2f, roughness: 0.52, side: THREE.DoubleSide });
    for (let i = 0; i < 16; i++) {
      const t = i / 16;
      const ang = i * 2.3;
      const ly = 2.0 + t * (h - 2.3);
      const r = 0.28 + Math.sin(t * Math.PI) * 0.45;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), leafMat);
      leaf.scale.set(0.85, 0.12, 1.35);
      leaf.position.set(Math.cos(ang) * r, ly, Math.sin(ang) * r);
      leaf.rotation.y = -ang;
      leaf.rotation.x = 0.25;
      leaf.castShadow = true;
      body.add(leaf);
    }
  } else if (kind === 'plant_pothos') {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.42, 16), new THREE.MeshStandardMaterial({ color: 0xe5e5e0, roughness: 0.6 }));
    pot.position.y = 0.21;
    body.add(pot);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x357a3c, roughness: 0.58 });
    for (let i = 0; i < 10; i++) {
      const ang = (i * Math.PI * 2) / 10;
      const lf = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), leafMat);
      lf.scale.set(1, 0.3, 1.2);
      lf.position.set(Math.cos(ang) * 0.2, 0.45 + (i % 2) * 0.08, Math.sin(ang) * 0.2);
      body.add(lf);
    }
    for (let v = 0; v < 4; v++) {
      const vx = (v - 1.5) * 0.14;
      for (let k = 0; k < 5; k++) {
        const lf = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), leafMat);
        lf.scale.set(0.9, 0.25, 1.2);
        lf.position.set(vx + Math.sin(k) * 0.04, 0.35 - k * 0.18, 0.26 + k * 0.02);
        body.add(lf);
      }
    }
  } else if (kind === 'pixel_clock') {
    const clk = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matteBlack);
    clk.position.y = h / 2;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.88, h * 0.78),
      new THREE.MeshBasicMaterial({ map: createScreenTexture('12:45', '#38bdf8') })
    );
    face.position.set(0, h / 2, d / 2 + 0.006);
    body.add(clk, face);
  } else if (kind === 'headphone_stand') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.05, 16), matteBlack);
    base.position.y = 0.025;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, h * 0.85, 10), blackMetal);
    post.position.y = h * 0.44;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.036, 10, 20, Math.PI), matteBlack);
    band.position.y = h * 0.7;
    const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 14), matteBlack);
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(-0.24, h * 0.62, 0);
    const cupR = cupL.clone();
    cupR.position.x = 0.24;
    body.add(base, post, band, cupL, cupR);
  } else if (kind === 'display_box') {
    const glassBox = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, roughness: 0.12, clearcoat: 1 })
    );
    glassBox.position.y = h / 2;
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), matteBlack);
    base.position.y = 0.025;
    const obj = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.42, metalness: 0.3 })
    );
    obj.scale.set(1.2, 0.8, 0.9);
    obj.position.y = 0.25;
    body.add(base, obj, glassBox);
  } else if (kind === 'wall_frames') {
    const frameW = w * 0.46;
    const frameH = h;
    const gap = w * 0.08;
    const style = item.artStyle || 'geometric';
    [-1, 1].forEach((side, idx) => {
      const fx = side * (frameW / 2 + gap / 2);
      const outer = new THREE.Mesh(new THREE.BoxGeometry(frameW, frameH, 0.09), matteBlack);
      outer.position.set(fx, frameH / 2, 0.045);
      outer.castShadow = true;
      const print = new THREE.Mesh(
        new THREE.PlaneGeometry(frameW - 0.14, frameH - 0.14),
        new THREE.MeshStandardMaterial({ map: createWallPrintTexture(style, idx), roughness: 0.45 })
      );
      print.position.set(fx, frameH / 2, 0.095);
      body.add(outer, print);
    });
  } else if (kind === 'wood_slats') {
    const felt = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x121316, roughness: 0.96 })
    );
    felt.position.y = h / 2;
    felt.receiveShadow = true;
    body.add(felt);

    const walnutMat = new THREE.MeshStandardMaterial({ color: 0x6e492e, roughness: 0.58, metalness: 0.04 });
    const slatCount = Math.max(10, Math.round(w * 6.5));
    const spacing = w / slatCount;
    for (let i = 0; i < slatCount; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(spacing * 0.58, h, 0.085), walnutMat);
      slat.position.set(-w / 2 + spacing * (i + 0.5), h / 2, 0.055);
      slat.castShadow = true;
      slat.receiveShadow = true;
      body.add(slat);
    }
  } else if (kind === 'plant') {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.44, w * 0.38, 1.15, 22),
      new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.72 })
    );
    pot.position.y = 0.58;
    pot.castShadow = true;
    const soil = new THREE.Mesh(
      new THREE.CircleGeometry(w * 0.41, 18),
      new THREE.MeshStandardMaterial({ color: 0x2c221b, roughness: 0.98 })
    );
    soil.rotation.x = -Math.PI / 2;
    soil.position.y = 1.12;
    body.add(pot, soil);

    const leafMat = new THREE.MeshStandardMaterial({ color: 0x355f34, roughness: 0.62, side: THREE.DoubleSide });
    for (let i = 0; i < 14; i++) {
      const ang = (i * Math.PI * 2) / 14;
      const leafH = h * (0.52 + (i % 3) * 0.15);
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.15, leafH, 5), leafMat);
      leaf.scale.set(1.05, 1, 0.16);
      leaf.position.set(Math.cos(ang) * 0.24, 1.05 + leafH / 2, Math.sin(ang) * 0.24);
      leaf.rotation.y = -ang;
      leaf.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.07;
      leaf.castShadow = true;
      body.add(leaf);
    }
  } else if (kind === 'desk_mat') {
    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.024, d),
      new THREE.MeshStandardMaterial({ color: 0x20232a, roughness: 0.94 })
    );
    mat.receiveShadow = true;
    body.add(mat);
  } else if (kind === 'custom_box') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: 0x3f4756, roughness: 0.68 })
    );
    box.position.y = h / 2;
    box.castShadow = true;
    box.receiveShadow = true;
    body.add(box);
  } else if (item.category === 'light') {
    lightBundle = buildLightRig(item, body, blackMetal, matteBlack);
  } else if (item.category === 'camera') {
    cameraFrustum = buildCameraRig(item, body, blackMetal, matteBlack);
  }

  tagSelectable(group, item.id);
  return { group, selRing, lightBundle, cameraFrustum };
}

function buildLightRig(item, body, blackMetal, matteBlack) {
  const headPivot = new THREE.Group();
  headPivot.name = '__lightHeadPivot';
  const yFt = inToFt(item.y || 60);

  if (item.kind === 'softbox' || item.kind === 'led_panel') {
    if (item.mountStyle === 'clamp') {
      const poleLen = Math.max(0.5, yFt - 2.45);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.04, poleLen, 12), blackMetal);
      pole.position.y = -poleLen / 2 - 0.06;
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.26), matteBlack);
      clamp.position.y = -poleLen - 0.06;
      body.add(pole, clamp);
    } else {
      const spread = item.kind === 'softbox' ? 0.84 : 0.58;
      body.add(buildTripodStand(yFt, spread, blackMetal, matteBlack));
    }
    const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.18), matteBlack);
    knuckle.position.set(0, -0.02, 0);
    body.add(knuckle);
  } else if (item.kind === 'led_wand') {
    const baseY = -yFt;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.08, 16), matteBlack);
    base.position.y = baseY + 0.04;
    const stemLen = Math.max(0.2, yFt - 1.0);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, stemLen, 10), blackMetal);
    stem.position.y = baseY + 0.08 + stemLen / 2;
    body.add(base, stem);
  } else if (item.kind === 'macro_lamp') {
    const deskDeltaY = 2.5 - yFt;
    const clampPt = new THREE.Vector3(0, deskDeltaY, -0.18);
    const bendPt = new THREE.Vector3(0, 0.12, -0.22);
    const headPt = new THREE.Vector3(0, 0, 0);
    body.add(
      makeStrut(clampPt, bendPt, 0.024, 0.028, blackMetal),
      makeStrut(bendPt, headPt, 0.022, 0.024, blackMetal)
    );
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.22), matteBlack);
    clamp.position.copy(clampPt);
    body.add(clamp);
  }

  const diffuserTex = createDiffuserTexture();
  const diffuserMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: diffuserTex,
    emissive: 0xfff3de,
    emissiveIntensity: 1.0,
    roughness: 0.35
  });

  let lightOriginZ = 0.14;
  let extraSignMat = null;

  if (item.kind === 'softbox') {
    const w = inToFt(item.w || 20);
    const h = inToFt(item.h || 28);
    const depth = inToFt(item.d || 14);

    const socketBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.2), matteBlack);
    socketBox.position.set(0, 0, -0.02);

    const hood = buildRectangularSoftboxHood(w, h, depth, matteBlack);

    const lipT = 0.05;
    const topLip = new THREE.Mesh(new THREE.BoxGeometry(w + lipT, lipT, 0.06), matteBlack);
    topLip.position.set(0, h / 2, depth);
    const botLip = topLip.clone();
    botLip.position.y = -h / 2;
    const leftLip = new THREE.Mesh(new THREE.BoxGeometry(lipT, h + lipT, 0.06), matteBlack);
    leftLip.position.set(-w / 2, 0, depth);
    const rightLip = leftLip.clone();
    rightLip.position.x = w / 2;

    const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, h - 0.02), diffuserMat);
    face.position.z = depth + 0.012;

    headPivot.add(socketBox, hood, topLip, botLip, leftLip, rightLip, face);
    lightOriginZ = depth + 0.08;
  } else if (item.kind === 'led_panel') {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.56, 0.1), matteBlack);
    panel.position.z = 0.08;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.48), diffuserMat);
    face.position.z = 0.135;
    headPivot.add(panel, face);
    lightOriginZ = 0.18;
  } else if (item.kind === 'led_wand') {
    const tubeBack = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 1.95, 14), matteBlack);
    const tubeGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 1.82, 14), diffuserMat);
    tubeGlow.position.z = 0.032;
    headPivot.add(tubeBack, tubeGlow);
    lightOriginZ = 0.12;
  } else if (item.kind === 'orb_lamp_fado') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.09, 20), blackMetal);
    base.position.y = -0.37;
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 20), diffuserMat);
    globe.position.y = 0.04;
    headPivot.add(base, globe);
  } else if (item.kind === 'edison_cage') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.12, 18), matteBlack);
    base.position.y = -0.36;
    const bulb = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.18, 8, 12), diffuserMat);
    bulb.position.y = 0.05;
    const cage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.72, 8, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x16181c, wireframe: true })
    );
    cage.position.y = 0.04;
    headPivot.add(base, bulb, cage);
  } else if (item.kind === 'corner_bar_lamp') {
    const baseY = -yFt;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.08, 18), matteBlack);
    foot.position.y = baseY + 0.04;
    const barBack = new THREE.Mesh(new THREE.BoxGeometry(0.09, 4.4, 0.08), matteBlack);
    barBack.position.set(0, baseY + 2.25, 0);
    const barGlow = new THREE.Mesh(new THREE.BoxGeometry(0.065, 4.3, 0.04), diffuserMat);
    barGlow.position.set(0, baseY + 2.25, 0.05);
    headPivot.add(foot, barBack, barGlow);
    lightOriginZ = 0.14;
  } else if (item.kind === 'neon_sign') {
    const w = inToFt(item.w || 22);
    const h = inToFt(item.h || 11);
    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, 0.05),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, roughness: 0.1 })
    );
    const signTex = createCustomNeonTexture(item.signText || 'ON AIR', item.signSubtext || 'STUDIO · LIVE');
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, transparent: true });
    extraSignMat = signMat;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), signMat);
    face.position.z = 0.032;
    headPivot.add(backing, face);
  } else if (item.kind === 'practical_lamp') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.1, 20), blackMetal);
    base.position.y = -0.28;
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 22, 18), diffuserMat);
    globe.position.y = 0.02;
    headPivot.add(base, globe);
  } else if (item.kind === 'macro_lamp') {
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.36, 18, 1, true), matteBlack);
    shade.rotation.x = Math.PI / 2;
    shade.position.z = 0.16;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), diffuserMat);
    bulb.position.z = 0.14;
    headPivot.add(shade, bulb);
    lightOriginZ = 0.34;
  } else if (item.kind === 'uplight') {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, 0.42, 16), matteBlack);
    can.rotation.x = Math.PI / 2;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.17, 16), diffuserMat);
    lens.position.z = 0.22;
    headPivot.add(can, lens);
    lightOriginZ = 0.26;
  }

  body.add(headPivot);

  const isOmni = item.kind === 'practical_lamp' || item.kind === 'orb_lamp_fado' || item.kind === 'edison_cage' || item.kind === 'neon_sign';
  let threeLight;
  let targetObj = null;
  let beamCone = null;

  if (isOmni) {
    threeLight = new THREE.PointLight(0xffb974, 2.2, 12, 1.8);
    headPivot.add(threeLight);
  } else {
    threeLight = new THREE.SpotLight(0xfff4e2, 4.0, 22, Math.PI / 3.4, 0.75, 1.6);
    threeLight.position.set(0, 0, lightOriginZ);
    threeLight.castShadow = !!item.light?.shadows;
    threeLight.shadow.mapSize.set(512, 512);
    threeLight.shadow.bias = -0.0018;
    threeLight.shadow.normalBias = 0.03;

    targetObj = new THREE.Object3D();
    targetObj.position.set(0, 0, lightOriginZ + 6.0);
    threeLight.target = targetObj;
    headPivot.add(threeLight, targetObj);

    const coneLen = 6.5;
    const coneGeo = new THREE.ConeGeometry(1, coneLen, 24, 1, true);
    coneGeo.translate(0, -coneLen / 2, 0);
    coneGeo.rotateX(-Math.PI / 2);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xffd28e,
      transparent: true,
      opacity: 0.06,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    beamCone = new THREE.Mesh(coneGeo, coneMat);
    beamCone.position.set(0, 0, lightOriginZ + 0.02);
    headPivot.add(beamCone);
  }

  return { headPivot, diffuserMat, threeLight, targetObj, beamCone, isOmni, extraSignMat };
}

function buildCameraRig(item, body, blackMetal, matteBlack) {
  const yFt = inToFt(item.y || 47);

  if (item._onDesk) {
    const deskTopFt = 2.5;
    const standH = Math.max(0.45, yFt - deskTopFt);
    body.add(buildTripodStand(standH, 0.34, blackMetal, matteBlack));
  } else if (item.mountStyle === 'clamp') {
    const poleLen = Math.max(0.5, yFt - 2.5);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, poleLen, 10), blackMetal);
    pole.position.y = -poleLen / 2 - 0.05;
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.22), matteBlack);
    clamp.position.y = -poleLen - 0.05;
    body.add(pole, clamp);
  } else {
    body.add(buildTripodStand(yFt, 0.72, blackMetal, matteBlack));
  }

  const phonePivot = new THREE.Group();
  const magRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 18), blackMetal);
  magRing.position.z = -0.035;
  const phoneBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.56, 0.038),
    new THREE.MeshStandardMaterial({ color: 0x3b404c, metalness: 0.72, roughness: 0.24 })
  );
  const lensBump = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.03), matteBlack);
  lensBump.position.set(0.05, 0.16, 0.026);
  const recDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.026, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  recDot.position.set(-0.08, 0.22, -0.024);
  phonePivot.add(magRing, phoneBody, lensBump, recDot);

  const frustumGroup = new THREE.Group();
  const lineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.7 });
  const frustumLines = new THREE.LineSegments(new THREE.BufferGeometry(), lineMat);
  frustumGroup.add(frustumLines);
  phonePivot.add(frustumGroup);

  body.add(phonePivot);
  return { phonePivot, frustumGroup, frustumLines };
}

export function updateCameraFrustumGeometry(frustumLines, vFovDeg, aspectRatio, depthFt = 9.0) {
  const halfH = Math.tan(THREE.MathUtils.degToRad(vFovDeg / 2)) * depthFt;
  const halfW = halfH * aspectRatio;
  const o = [0, 0, 0.05];
  const tl = [-halfW, halfH, depthFt];
  const tr = [halfW, halfH, depthFt];
  const br = [halfW, -halfH, depthFt];
  const bl = [-halfW, -halfH, depthFt];

  const pts = [
    ...o, ...tl, ...o, ...tr, ...o, ...br, ...o, ...bl,
    ...tl, ...tr, ...tr, ...br, ...br, ...bl, ...bl, ...tl
  ];

  frustumLines.geometry.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  frustumLines.geometry = geo;
}

export function syncLightRigFromItem(item, lightBundle, showLightCones) {
  if (!lightBundle || !item.light) return;
  const l = item.light;
  const hex = l.customHex ? parseColorHex(l.customHex, kelvinToHex(l.kelvin || 5200)) : kelvinToHex(l.kelvin || 5200);
  const on = item.visible && l.on;

  lightBundle.threeLight.color.setHex(hex);
  lightBundle.diffuserMat.emissive.setHex(hex);

  if (lightBundle.extraSignMat) {
    lightBundle.extraSignMat.color.setHex(on ? hex : 0x52525b);
    lightBundle.extraSignMat.opacity = on ? Math.max(0.55, Math.min(1, (l.intensity || 60) / 70)) : 0.28;
  }

  if (lightBundle.isOmni) {
    lightBundle.threeLight.intensity = on ? (l.intensity / 100) * 5.2 : 0;
    lightBundle.diffuserMat.emissiveIntensity = on ? Math.max(0.4, (l.intensity / 100) * 1.6) : 0.02;
  } else {
    const spreadRad = THREE.MathUtils.degToRad(Math.max(12, Math.min(86, l.spread || 55)));
    lightBundle.threeLight.angle = spreadRad * 0.72;
    lightBundle.threeLight.penumbra = 0.72;
    lightBundle.threeLight.castShadow = !!l.shadows;
    const mult = item.kind === 'softbox' ? 28 : item.kind === 'corner_bar_lamp' ? 26 : item.kind === 'led_wand' ? 22 : item.kind === 'uplight' ? 16 : 14;
    lightBundle.threeLight.intensity = on ? (l.intensity / 100) * mult : 0;
    lightBundle.diffuserMat.emissiveIntensity = on ? Math.max(0.3, (l.intensity / 100) * 1.5) : 0.02;

    lightBundle.headPivot.rotation.x = -THREE.MathUtils.degToRad(l.tiltDeg || 0);

    if (lightBundle.beamCone) {
      lightBundle.beamCone.visible = on && showLightCones;
      const coneLen = 6.5;
      const coneRadius = Math.tan(lightBundle.threeLight.angle) * coneLen;
      lightBundle.beamCone.scale.set(coneRadius, coneRadius, 1);
      lightBundle.beamCone.material.color.setHex(hex);
      lightBundle.beamCone.material.opacity = Math.min(0.08, 0.02 + (l.intensity / 100) * 0.04);
    }
  }
}
