import * as THREE from 'three';
import { ATS_CATALOG } from '../data/atsCatalog';
import type { AtsElementType, AtsNode } from '../types/ats';

/**
 * Pure procedural 3D CAD builder for Iraqi DB & ATS components.
 * ZERO external PNG photo textures on any 3D body — every housing, step profile,
 * toggle lever, rotary knob, screw tunnel, brass lug, DIN clip, omega rail,
 * slotted trunking, comb busbar, pilot lamp, and DB enclosure is sculpted from
 * real multi-part PBR Three.js geometries so it looks authentic from 360°.
 */

export type DeviceScreenKind = 'vp' | 'kwh' | 'kwh3' | 'volt' | 'amp' | 'ats_elec';

export interface SculptedDeviceRig {
  group: THREE.Group;
  ledMeshes: THREE.Mesh[];
  screenMesh?: THREE.Mesh;
  screenKind?: DeviceScreenKind;
  leverMesh?: THREE.Object3D;
  rotaryKnob?: THREE.Object3D;
  armatureTab?: THREE.Object3D;
  beaconMesh?: THREE.Mesh;
  selectionFrame: THREE.LineSegments;
}

export function makeDeviceScreenTexture(
  kind: DeviceScreenKind,
  opts: { on: boolean; voltage?: number; amps?: number; tripped?: boolean; label?: string },
  maxAnisotropy = 4
): THREE.CanvasTexture {
  if (!opts.on) {
    return makeEngravingTex(
      [
        {
          text:
            kind === 'kwh' || kind === 'kwh3'
              ? '88888.8'
              : kind === 'volt'
              ? '--- V'
              : kind === 'amp'
              ? '--.- A'
              : '---',
          y: 44,
          color: '#18202c',
          size: kind === 'kwh' || kind === 'kwh3' ? 44 : 48,
          mono: true,
        },
        {
          text:
            kind === 'vp' || kind === 'ats_elec'
              ? 'OFF'
              : kind === 'kwh3'
              ? '3PH kWh'
              : kind === 'kwh'
              ? 'kWh'
              : '',
          y: 94,
          color: '#1e293b',
          size: 24,
          mono: true,
        },
      ],
      '#090d12',
      256,
      128,
      maxAnisotropy
    );
  }
  const v = Math.round(opts.voltage ?? 0);
  const a = Number((opts.amps ?? 0).toFixed(1));
  if (kind === 'kwh') {
    return makeEngravingTex(
      [
        { text: '01428.6', y: 42, color: '#a7f3d0', size: 46, mono: true },
        { text: `kWh  ${v}V  50Hz`, y: 94, color: '#38bdf8', size: 22, mono: true },
      ],
      '#0b1420',
      256,
      128,
      maxAnisotropy
    );
  }
  if (kind === 'volt') {
    return makeEngravingTex(
      [
        { text: `${v} V`, y: 48, color: '#38bdf8', size: 54, mono: true },
        { text: '50 Hz AC', y: 96, color: '#94a3b8', size: 22, mono: true },
      ],
      '#070b11',
      256,
      128,
      maxAnisotropy
    );
  }
  if (kind === 'amp') {
    return makeEngravingTex(
      [
        { text: `${a} A`, y: 48, color: '#4ade80', size: 54, mono: true },
        { text: 'LOAD CURRENT', y: 96, color: '#94a3b8', size: 20, mono: true },
      ],
      '#070b11',
      256,
      128,
      maxAnisotropy
    );
  }
  if (kind === 'kwh3') {
    return makeEngravingTex(
      [
        { text: '04821.3', y: 42, color: '#a7f3d0', size: 46, mono: true },
        { text: `3P kWh  ${v}V  ${a}A`, y: 94, color: '#38bdf8', size: 20, mono: true },
      ],
      '#0b1420',
      256,
      128,
      maxAnisotropy
    );
  }
  if (kind === 'ats_elec') {
    const lineTag = opts.tripped ? 'CUT!' : opts.label ?? 'L1';
    return makeEngravingTex(
      [
        { text: `${v}V`, y: 42, color: opts.tripped ? '#ef4444' : '#38bdf8', size: 50, mono: true },
        {
          text: opts.tripped ? 'CUT!' : `LINE ${lineTag}`,
          y: 94,
          color: opts.tripped ? '#fbbf24' : '#22c55e',
          size: 30,
          mono: true,
        },
      ],
      '#070b11',
      256,
      128,
      maxAnisotropy
    );
  }
  // Voltage Protector (vp)
  return makeEngravingTex(
    [
      { text: `${v}V`, y: 42, color: opts.tripped ? '#ef4444' : '#f87171', size: 50, mono: true },
      {
        text: opts.tripped ? 'CUT!' : `${a > 0 ? a : opts.label ?? 'OK'}`,
        y: 94,
        color: opts.tripped ? '#fbbf24' : '#22c55e',
        size: 36,
        mono: true,
      },
    ],
    '#09090b',
    256,
    128,
    maxAnisotropy
  );
}

/** Crisp procedural CanvasTexture markings (small engravings/screens only — never product photos!) */
function makeEngravingTex(
  lines: { text: string; y: number; color: string; size: number; bold?: boolean; mono?: boolean }[],
  bg: string,
  w = 256,
  h = 128,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  for (const ln of lines) {
    ctx.fillStyle = ln.color;
    ctx.font = `${ln.bold === false ? '600' : '900'} ${ln.size}px ${
      ln.mono ? 'monospace' : 'system-ui, -apple-system, sans-serif'
    }`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ln.text, w / 2, ln.y);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Galvanized steel perforated DIN rail surface sheen */
export function makeDinRailTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, '#cbd5e1');
  grad.addColorStop(0.22, '#f8fafc');
  grad.addColorStop(0.5, '#94a3b8');
  grad.addColorStop(0.78, '#e2e8f0');
  grad.addColorStop(1, '#64748b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 64);
  ctx.fillStyle = '#334155';
  for (let x = 16; x < 512; x += 64) {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, 22, 34, 20, 8);
    } else {
      ctx.rect(x, 22, 34, 20);
    }
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Slotted grey PVC wiring trunking side finger pattern */
export function makeDuctTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(0, 0, 64, 512);
  ctx.fillStyle = '#334155';
  for (let y = 8; y < 512; y += 22) {
    ctx.fillRect(4, y, 18, 11);
    ctx.fillRect(42, y, 18, 11);
  }
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(24, 0, 16, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Powder-coated industrial orange mounting backplate texture (RAL 2004) */
export function makeOrangePlateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(0, 0, 512, 512);
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, 'rgba(255,200,140,0.16)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(120,20,0,0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(255,237,213,0.14)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Real Omega top-hat 35mm DIN rail cross-section extrusion */
export function createOmegaDinRailMesh(
  spanLength: number,
  railHeight: number,
  railDepth: number,
  maxAnisotropy: number
): THREE.Mesh {
  const h = railHeight / 2;
  const lip = railHeight * 0.16;
  const t = Math.max(0.01, railHeight * 0.09);
  const shape = new THREE.Shape();
  shape.moveTo(-h, railDepth);
  shape.lineTo(-h + lip, railDepth);
  shape.lineTo(-h + lip, t);
  shape.lineTo(h - lip, t);
  shape.lineTo(h - lip, railDepth);
  shape.lineTo(h, railDepth);
  shape.lineTo(h, railDepth - t);
  shape.lineTo(h - lip + t, railDepth - t);
  shape.lineTo(h - lip + t, 0);
  shape.lineTo(-h + lip - t, 0);
  shape.lineTo(-h + lip - t, railDepth - t);
  shape.lineTo(-h, railDepth - t);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: spanLength,
    bevelEnabled: false,
    curveSegments: 4,
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(-spanLength / 2, 0, -railDepth / 2);
  const tex = makeDinRailTexture(maxAnisotropy);
  tex.repeat.set(Math.max(2, Math.round(spanLength * 1.8)), 1);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    color: 0xe2e8f0,
    metalness: 0.88,
    roughness: 0.26,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Real slotted PVC wiring trunking U-channel */
export function createSlottedDuctMesh(
  length: number,
  width: number,
  depth: number,
  maxAnisotropy: number
): THREE.Group {
  const grp = new THREE.Group();
  const wall = Math.max(0.012, width * 0.08);
  const tex = makeDuctTexture(maxAnisotropy);
  tex.repeat.set(1, Math.max(2, Math.round(length * 1.4)));
  const pvcMat = new THREE.MeshStandardMaterial({
    map: tex,
    color: 0xcbd5e1,
    roughness: 0.56,
    metalness: 0.08,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.48,
    metalness: 0.1,
  });

  const back = new THREE.Mesh(new THREE.BoxGeometry(width, length, wall), capMat);
  back.position.z = -depth / 2 + wall / 2;
  grp.add(back);

  [-width / 2 + wall / 2, width / 2 - wall / 2].forEach((sx) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(wall, length, depth), pvcMat);
    side.position.x = sx;
    side.castShadow = true;
    side.receiveShadow = true;
    grp.add(side);
  });

  const lid = new THREE.Mesh(new THREE.BoxGeometry(width * 0.94, length, wall * 0.9), capMat);
  lid.position.z = depth / 2 - wall * 0.45;
  grp.add(lid);

  return grp;
}

/** Shared helper: add realistic recessed circular screw tunnel + cross-head bolt */
function addScrewLug(
  parent: THREE.Group,
  x: number,
  y: number,
  zFront: number,
  radius: number,
  metalMat: THREE.Material,
  darkMat: THREE.Material
) {
  const tunnel = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 0.92, 0.032, 16),
    darkMat
  );
  tunnel.rotation.x = Math.PI / 2;
  tunnel.position.set(x, y, zFront - 0.01);
  parent.add(tunnel);

  const head = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.72, radius * 0.72, 0.022, 14),
    metalMat
  );
  head.rotation.x = Math.PI / 2;
  head.position.set(x, y, zFront - 0.008);
  parent.add(head);

  // Phillips cross slot
  const s1 = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.0, radius * 0.16, 0.01), darkMat);
  s1.position.set(x, y, zFront + 0.004);
  parent.add(s1);
  const s2 = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.16, radius * 1.0, 0.01), darkMat);
  s2.position.set(x, y, zFront + 0.004);
  parent.add(s2);
}

/** Shared helper: add realistic stepped DIN modular plastic body (rear notch + mid step + front fascia) */
function addSteppedDinBody(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  bodyMat: THREE.Material,
  darkClipMat: THREE.Material,
  userData: Record<string, unknown>,
  frontStepHeightRatio = 0.56
) {
  // Main rear-to-mid rectangular block
  const backD = d * 0.72;
  const main = new THREE.Mesh(new THREE.BoxGeometry(w, h, backD), bodyMat);
  main.position.z = -d / 2 + backD / 2;
  main.castShadow = true;
  main.receiveShadow = true;
  main.userData = userData;
  parent.add(main);

  // Raised center DIN fascia nose
  const frontD = d * 0.3;
  const fascia = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.99, h * frontStepHeightRatio, frontD),
    bodyMat
  );
  fascia.position.z = d / 2 - frontD / 2;
  fascia.castShadow = true;
  fascia.receiveShadow = true;
  fascia.userData = userData;
  parent.add(fascia);

  // Upper & lower DIN rail mounting rear groove lip + dark spring release clip tab
  const rearHook = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, h * 0.08, 0.036), bodyMat);
  rearHook.position.set(0, h * 0.16, -d / 2 - 0.016);
  parent.add(rearHook);

  const springClip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, h * 0.11, 0.044), darkClipMat);
  springClip.position.set(0, -h * 0.51, -d * 0.3);
  parent.add(springClip);

  // Side heat-vent grooves (looks awesome when rotated 90°)
  const ventGeo = new THREE.BoxGeometry(0.012, h * 0.09, backD * 0.12);
  [-w / 2 - 0.002, w / 2 + 0.002].forEach((vx) => {
    for (let i = -2; i <= 2; i++) {
      const vTop = new THREE.Mesh(ventGeo, darkClipMat);
      vTop.position.set(vx, h * 0.34, -d * 0.12 + i * backD * 0.15);
      parent.add(vTop);
      const vBot = new THREE.Mesh(ventGeo, darkClipMat);
      vBot.position.set(vx, -h * 0.34, -d * 0.12 + i * backD * 0.15);
      parent.add(vBot);
    }
  });
}

/** Main entry point — pure procedural 3D CAD geometry, ZERO photo textures */
export function buildSculptedDeviceGroup(
  type: AtsElementType,
  dimensions: { w: number; h: number; d: number },
  nodeState: { closed?: boolean; nodeId?: string; ratedAmps?: number; powerWatts?: number; label?: string },
  maxAnisotropy: number,
  options?: { includeBeacon?: boolean }
): SculptedDeviceRig {
  const def = ATS_CATALOG[type];
  const { w, h, d } = dimensions;
  const group = new THREE.Group();
  const userData: Record<string, unknown> = nodeState.nodeId
    ? { nodeId: nodeState.nodeId, kind: 'node' }
    : { kind: 'preview' };
  group.userData = userData;

  const ledMeshes: THREE.Mesh[] = [];
  let screenMesh: THREE.Mesh | undefined;
  let screenKind: DeviceScreenKind | undefined;
  let leverMesh: THREE.Object3D | undefined;
  let rotaryKnob: THREE.Object3D | undefined;
  let armatureTab: THREE.Object3D | undefined;

  // Shared industrial PBR materials
  const whiteDinMat = new THREE.MeshStandardMaterial({
    color: 0xe8ecf0,
    roughness: 0.42,
    metalness: 0.05,
  });
  const lightGreyMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.46,
    metalness: 0.1,
  });
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: 0x2c3035,
    roughness: 0.56,
    metalness: 0.14,
  });
  const darkClipMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.72,
    metalness: 0.2,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.24,
    metalness: 0.88,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc89d46,
    roughness: 0.25,
    metalness: 0.88,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xd97736,
    roughness: 0.22,
    metalness: 0.92,
  });
  const orangeMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    roughness: 0.36,
    metalness: 0.08,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.32,
    metalness: 0.1,
  });
  const blueBreakerMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    roughness: 0.32,
    metalness: 0.12,
  });
  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.38,
    metalness: 0.06,
  });
  const greenPlasticMat = new THREE.MeshStandardMaterial({
    color: 0x15803d,
    roughness: 0.42,
    metalness: 0.08,
  });

  // ===== 1. MCB 1P / 2P / 3P (جوزة أحادية / ثنائية / ثلاثية) =====
  if (type === 'mcb_1p' || type === 'mcb_2p' || type === 'mcb_3p') {
    const poles = type === 'mcb_1p' ? 1 : type === 'mcb_2p' ? 2 : 3;
    addSteppedDinBody(group, w, h, d, whiteDinMat, darkClipMat, userData, 0.52);

    // Subtle vertical pole seam dividers
    for (let i = 1; i < poles; i++) {
      const sx = -w / 2 + (w * i) / poles;
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.008, h * 0.98, d + 0.005), lightGreyMat);
      seam.position.set(sx, 0, 0);
      group.add(seam);
    }

    // Upper & lower recessed terminal screw bays
    for (let i = 0; i < poles; i++) {
      const px = poles === 1 ? 0 : -w / 2 + (w * (i + 0.5)) / poles;
      const r = Math.min(0.055, (w / poles) * 0.28);
      addScrewLug(group, px, h * 0.37, d * 0.22, r, steelMat, darkClipMat);
      addScrewLug(group, px, -h * 0.37, d * 0.22, r, steelMat, darkClipMat);
    }

    // Front rating decal (e.g. C16 / C32)
    const ampsTxt = nodeState.ratedAmps ? `C${nodeState.ratedAmps}` : `C${def.defaultAmps ?? 20}`;
    const engTex = makeEngravingTex(
      [
        { text: ampsTxt, y: 42, color: '#0f172a', size: 42, mono: true },
        { text: '230/400V~', y: 88, color: '#475569', size: 22, bold: false },
      ],
      '#e8ecf0',
      180,
      110,
      maxAnisotropy
    );
    const labelPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.84, h * 0.16),
      new THREE.MeshStandardMaterial({ map: engTex, roughness: 0.45 })
    );
    labelPlate.position.set(0, h * 0.14, d / 2 + 0.003);
    group.add(labelPlate);

    // Status flag window (dark when unpowered; energized color handled by simulation)
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.26, 0.026, 0.012),
      new THREE.MeshStandardMaterial({
        color: 0x1f2937,
        emissive: 0x000000,
        emissiveIntensity: 0,
      })
    );
    flag.position.set(-w * 0.22, h * 0.04, d / 2 + 0.004);
    group.add(flag);
    ledMeshes.push(flag);

    // Coupled 3D pivoting blue toggle handle
    const pivot = new THREE.Group();
    pivot.position.set(0, -h * 0.1, d / 2 - 0.01);
    const camDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(h * 0.085, h * 0.085, w * 0.72, 16),
      blueBreakerMat
    );
    camDrum.rotation.z = Math.PI / 2;
    pivot.add(camDrum);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(w * 0.74, 0.036, 0.095), blueBreakerMat);
    arm.position.set(0, 0, 0.048);
    arm.castShadow = true;
    arm.userData = { ...userData, kind: nodeState.nodeId ? 'breaker_lever' : 'preview' };
    pivot.add(arm);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.046, 0.034), blueBreakerMat);
    tip.position.set(0, 0, 0.092);
    tip.userData = { ...userData, kind: nodeState.nodeId ? 'breaker_lever' : 'preview' };
    pivot.add(tip);
    pivot.rotation.x = nodeState.closed === false ? 0.55 : -0.48;
    group.add(pivot);
    leverMesh = pivot;
  }

  // ===== 2. MCCB 3P (قاطع رئيسي مقولب) =====
  else if (type === 'mccb_3p') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d * 0.86), charcoalMat);
    body.position.z = -d * 0.07;
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData = userData;
    group.add(body);

    // Raised molded front fascia cover
    const cover = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, h * 0.62, d * 0.16), charcoalMat);
    cover.position.z = d * 0.42;
    cover.castShadow = true;
    group.add(cover);

    // Phase barrier fins between the 3 upper & lower brass lug bays
    [-w * 0.17, w * 0.17].forEach((bx) => {
      [h * 0.41, -h * 0.41].forEach((by) => {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.022, h * 0.18, d * 0.78), charcoalMat);
        fin.position.set(bx, by, 0.02);
        group.add(fin);
      });
    });

    // 6 heavy hexagonal brass lug bolts
    [-w * 0.33, 0, w * 0.33].forEach((lx) => {
      [h * 0.4, -h * 0.4].forEach((ly) => {
        const lugBlock = new THREE.Mesh(new THREE.BoxGeometry(w * 0.18, h * 0.13, d * 0.2), brassMat);
        lugBlock.position.set(lx, ly, d * 0.28);
        group.add(lugBlock);
        addScrewLug(group, lx, ly, d * 0.39, Math.min(0.046, w * 0.068), brassMat, darkClipMat);
      });
    });

    // Recessed center switch well + sculpted rocker toggle
    const well = new THREE.Mesh(new THREE.BoxGeometry(w * 0.28, h * 0.32, 0.04), darkClipMat);
    well.position.set(0, 0, d * 0.49);
    group.add(well);

    const pivot = new THREE.Group();
    pivot.position.set(0, 0, d * 0.48);
    const toggle = new THREE.Mesh(new THREE.BoxGeometry(w * 0.18, h * 0.12, 0.12), darkClipMat);
    toggle.position.z = 0.05;
    toggle.castShadow = true;
    toggle.userData = { ...userData, kind: nodeState.nodeId ? 'breaker_lever' : 'preview' };
    pivot.add(toggle);
    pivot.rotation.x = nodeState.closed === false ? 0.44 : -0.44;
    group.add(pivot);
    leverMesh = pivot;

    // Front MCCB rating label
    const mccbTex = makeEngravingTex(
      [
        { text: `MCCB ${nodeState.ratedAmps ?? def.defaultAmps ?? 100}A`, y: 42, color: '#f8fafc', size: 28, mono: true },
        { text: 'Icu 25kA  3P', y: 82, color: '#fbbf24', size: 20, bold: false },
      ],
      '#2c3035',
      220,
      110,
      maxAnisotropy
    );
    const lbl = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.3, h * 0.16),
      new THREE.MeshStandardMaterial({ map: mccbTex, roughness: 0.5 })
    );
    lbl.position.set(w * 0.31, h * 0.04, d * 0.502);
    group.add(lbl);

    // 2 cover screws
    addScrewLug(group, -w * 0.18, h * 0.24, d * 0.505, 0.022, steelMat, darkClipMat);
    addScrewLug(group, w * 0.18, h * 0.24, d * 0.505, 0.022, steelMat, darkClipMat);

    // Status LED (OFF until energized)
    const led = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.016, 12),
      new THREE.MeshStandardMaterial({ color: 0x14532d, emissive: 0x22c55e, emissiveIntensity: 0 })
    );
    led.rotation.x = Math.PI / 2;
    led.position.set(-w * 0.3, h * 0.08, d * 0.505);
    group.add(led);
    ledMeshes.push(led);
  }

  // ===== 3. RCCB 2P / 4P / RCBO (جوزة إيرث ليكج) =====
  else if (type === 'rccb_2p' || type === 'rccb_4p' || type === 'rcbo_1p') {
    const poles = type === 'rccb_4p' ? 4 : 2;
    addSteppedDinBody(group, w, h, d, whiteDinMat, darkClipMat, userData, 0.54);

    for (let i = 0; i < poles; i++) {
      const px = -w / 2 + (w * (i + 0.5)) / poles;
      const r = Math.min(0.052, (w / poles) * 0.28);
      addScrewLug(group, px, h * 0.37, d * 0.22, r, brassMat, darkClipMat);
      addScrewLug(group, px, -h * 0.37, d * 0.22, r, brassMat, darkClipMat);
    }

    // Yellow oval Test (T) push button
    const testBtn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.044, 0.036, 18),
      yellowMat
    );
    testBtn.rotation.x = Math.PI / 2;
    testBtn.scale.set(1.25, 1, 0.85);
    testBtn.position.set(-w * 0.22, h * 0.14, d / 2 + 0.018);
    testBtn.castShadow = true;
    group.add(testBtn);

    const tLabel = makeEngravingTex(
      [{ text: 'T  TEST', y: 34, color: '#475569', size: 28 }],
      '#e8ecf0',
      160,
      68,
      maxAnisotropy
    );
    const tPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.36, 0.055),
      new THREE.MeshStandardMaterial({ map: tLabel, roughness: 0.45 })
    );
    tPlane.position.set(-w * 0.2, h * 0.045, d / 2 + 0.004);
    group.add(tPlane);

    // Status window (OFF until energized)
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.16, 0.026, 0.012),
      new THREE.MeshStandardMaterial({ color: 0x14532d, emissive: 0x22c55e, emissiveIntensity: 0 })
    );
    flag.position.set(w * 0.22, h * 0.14, d / 2 + 0.005);
    group.add(flag);
    ledMeshes.push(flag);

    // Coupled black toggle lever
    const pivot = new THREE.Group();
    pivot.position.set(0, -h * 0.11, d / 2 - 0.01);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, 0.038, 0.095), charcoalMat);
    bar.position.z = 0.048;
    bar.castShadow = true;
    bar.userData = { ...userData, kind: nodeState.nodeId ? 'breaker_lever' : 'preview' };
    pivot.add(bar);
    pivot.rotation.x = nodeState.closed === false ? 0.52 : -0.45;
    group.add(pivot);
    leverMesh = pivot;
  }

  // ===== 4. ATS 100A (جهاز تحويل أوتوماتيكي 2P / 3P / 4P / منزلي) =====
  else if (
    type === 'ats_home_iq' ||
    type === 'ats_2p_cb' ||
    type === 'ats_3p_cb' ||
    type === 'ats_4p_cb'
  ) {
    // Deep stepped dark-grey rear base + white front housing (matching Page 9!)
    const rear = new THREE.Mesh(new THREE.BoxGeometry(w, h, d * 0.3), darkClipMat);
    rear.position.z = -d * 0.35;
    rear.castShadow = true;
    group.add(rear);
    addSteppedDinBody(group, w * 0.99, h * 0.98, d * 0.86, whiteDinMat, darkClipMat, userData, 0.56);

    // 6 upper & 6 lower recessed screw lugs with molded barriers
    const lugCount = 6;
    for (let i = 0; i < lugCount; i++) {
      const lx = -w * 0.4 + (w * 0.8 * i) / (lugCount - 1);
      addScrewLug(group, lx, h * 0.4, d * 0.18, Math.min(0.036, w * 0.045), steelMat, darkClipMat);
      addScrewLug(group, lx, -h * 0.4, d * 0.18, Math.min(0.036, w * 0.045), steelMat, darkClipMat);
      if (i < lugCount - 1) {
        const ribX = lx + (w * 0.8) / (lugCount - 1) / 2;
        [h * 0.4, -h * 0.4].forEach((ry) => {
          const rib = new THREE.Mesh(new THREE.BoxGeometry(0.012, h * 0.17, d * 0.24), lightGreyMat);
          rib.position.set(ribX, ry, d * 0.14);
          group.add(rib);
        });
      }
    }

    // Left & right green 3-pin plug-in control connectors
    [-w / 2 - 0.042, w / 2 + 0.042].forEach((gx) => {
      const plug = new THREE.Mesh(new THREE.BoxGeometry(0.084, h * 0.2, d * 0.3), greenPlasticMat);
      plug.position.set(gx, 0, -d * 0.04);
      plug.castShadow = true;
      group.add(plug);
      [-h * 0.055, 0, h * 0.055].forEach((py) => {
        const pScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 10), steelMat);
        pScrew.rotation.x = Math.PI / 2;
        pScrew.position.set(gx, py, d * 0.115);
        group.add(pScrew);
      });
    });

    // Dual S1 / S2 LED indicator slits on each side of the knob
    [-w * 0.33, w * 0.33].forEach((lx, idx) => {
      const topLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.068, 0.026, 0.014),
        new THREE.MeshStandardMaterial({
          color: idx === 0 ? 0x14532d : 0x78350f,
          emissive: idx === 0 ? 0x22c55e : 0xf59e0b,
          emissiveIntensity: 0,
        })
      );
      topLed.position.set(lx, h * 0.12, d * 0.44);
      group.add(topLed);
      ledMeshes.push(topLed);
      const botLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.068, 0.022, 0.012),
        darkClipMat
      );
      botLed.position.set(lx, -h * 0.12, d * 0.44);
      group.add(botLed);
    });

    // Center white raised collar ring
    const bezel = new THREE.Mesh(
      new THREE.CylinderGeometry(Math.min(w, h) * 0.24, Math.min(w, h) * 0.25, 0.032, 32),
      lightGreyMat
    );
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(0, 0, d * 0.44);
    group.add(bezel);

    // Sculpted rotating RED selector knob (S1 / 0 / S2)
    const knobPivot = new THREE.Group();
    knobPivot.position.set(0, 0, d * 0.46);
    const kR = Math.min(w, h) * 0.21;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(kR, kR * 1.05, 0.055, 28), redMat);
    base.rotation.x = Math.PI / 2;
    base.castShadow = true;
    base.userData = { ...userData, kind: nodeState.nodeId ? 'breaker_lever' : 'preview' };
    knobPivot.add(base);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(kR * 0.42, kR * 1.85, 0.085), redMat);
    fin.position.z = 0.042;
    fin.castShadow = true;
    fin.userData = { ...userData, kind: nodeState.nodeId ? 'breaker_lever' : 'preview' };
    knobPivot.add(fin);
    const pointer = new THREE.Mesh(new THREE.BoxGeometry(kR * 0.1, kR * 0.42, 0.02), whiteDinMat);
    pointer.position.set(0, kR * 0.56, 0.086);
    knobPivot.add(pointer);
    group.add(knobPivot);
    rotaryKnob = knobPivot;
  }

  // ===== 5. MANUAL CHANGEOVER 1-0-2 / SELECTOR SWITCH (Page 10!) =====
  else if (type === 'changeover_manual' || type === 'selector_switch') {
    const rearSwitch = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, h * 0.88, d * 0.72), charcoalMat);
    rearSwitch.position.z = -d * 0.14;
    rearSwitch.castShadow = true;
    rearSwitch.userData = userData;
    group.add(rearSwitch);

    // Bright yellow beveled faceplate bezel
    const rim = new THREE.Mesh(new THREE.BoxGeometry(w, h, d * 0.12), charcoalMat);
    rim.position.z = d * 0.24;
    group.add(rim);
    const faceTex = makeEngravingTex(
      [
        { text: '1      0      2', y: 42, color: '#0f172a', size: 46 },
        { text: 'I-0-II', y: 196, color: '#334155', size: 28, mono: true },
      ],
      '#facc15',
      256,
      256,
      maxAnisotropy
    );
    const yellowPlate = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.94, h * 0.94, 0.028),
      [
        yellowMat,
        yellowMat,
        yellowMat,
        yellowMat,
        new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.36 }),
        yellowMat,
      ]
    );
    yellowPlate.position.z = d * 0.31;
    yellowPlate.userData = userData;
    group.add(yellowPlate);

    // 4 corner chrome screws
    [-w * 0.38, w * 0.38].forEach((sx) => {
      [-h * 0.38, h * 0.38].forEach((sy) => {
        addScrewLug(group, sx, sy, d * 0.326, 0.026, steelMat, darkClipMat);
      });
    });

    // Sculpted black rotary handle
    const handlePivot = new THREE.Group();
    handlePivot.position.set(0, 0, d * 0.34);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(w, h) * 0.26, Math.min(w, h) * 0.28, 0.045, 24), charcoalMat);
    hub.rotation.x = Math.PI / 2;
    hub.userData = { ...userData, kind: nodeState.nodeId ? 'breaker_lever' : 'preview' };
    handlePivot.add(hub);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.072, Math.min(w, h) * 0.56, 0.105), charcoalMat);
    grip.position.z = 0.055;
    grip.castShadow = true;
    grip.userData = { ...userData, kind: nodeState.nodeId ? 'breaker_lever' : 'preview' };
    handlePivot.add(grip);
    const marker = new THREE.Mesh(new THREE.BoxGeometry(0.016, Math.min(w, h) * 0.14, 0.018), whiteDinMat);
    marker.position.set(0, Math.min(w, h) * 0.18, 0.11);
    handlePivot.add(marker);
    group.add(handlePivot);
    rotaryKnob = handlePivot;
  }

  // ===== 6. AC CONTACTOR 3P (كونتاكتور ثلاثي — Page 11!) =====
  else if (type === 'contactor' || type === 'ats_3p_contactor' || type === 'ats_4p_contactor') {
    // Dark charcoal coil base
    const coilBase = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.94, d * 0.44), charcoalMat);
    coilBase.position.z = -d * 0.28;
    coilBase.castShadow = true;
    coilBase.userData = userData;
    group.add(coilBase);

    // Light grey stepped arc-chute front housing
    const frontDeck = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, h, d * 0.54), lightGreyMat);
    frontDeck.position.z = d * 0.2;
    frontDeck.castShadow = true;
    frontDeck.receiveShadow = true;
    frontDeck.userData = userData;
    group.add(frontDeck);

    // 4 upper & lower power/auxiliary screw cages
    const cnt = 4;
    for (let i = 0; i < cnt; i++) {
      const lx = -w * 0.34 + (w * 0.68 * i) / (cnt - 1);
      addScrewLug(group, lx, h * 0.36, d * 0.46, Math.min(0.04, w * 0.056), steelMat, darkClipMat);
      addScrewLug(group, lx, -h * 0.36, d * 0.46, Math.min(0.04, w * 0.056), steelMat, darkClipMat);
    }

    // Center dark coil cover + protruding ORANGE magnetic armature indicator tab
    const midPlate = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, h * 0.32, 0.03), whiteDinMat);
    midPlate.position.set(0, 0, d * 0.475);
    group.add(midPlate);

    const tab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.22, h * 0.16, 0.072), orangeMat);
    tab.position.set(0, 0, d * 0.5);
    tab.castShadow = true;
    group.add(tab);
    armatureTab = tab;

    // Rear DIN clip latch
    const clip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.38, h * 0.1, 0.04), steelMat);
    clip.position.set(0, -h * 0.5, -d * 0.42);
    group.add(clip);

    // Small status LED (OFF until energized)
    const led = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.015, 10),
      new THREE.MeshStandardMaterial({ color: 0x14532d, emissive: 0x22c55e, emissiveIntensity: 0 })
    );
    led.rotation.x = Math.PI / 2;
    led.position.set(w * 0.24, 0, d * 0.495);
    group.add(led);
    ledMeshes.push(led);
  }

  // ===== 7. VOLTAGE PROTECTOR, ELECTRONIC 3-LINE ATS & ENERGY METERS (1P / 3P) =====
  else if (
    type === 'voltage_protector' ||
    type === 'ats_home_elec' ||
    type === 'meter_volt' ||
    type === 'energy_meter' ||
    type === 'energy_meter_3ph' ||
    type === 'meter_amp'
  ) {
    const isKwh = type === 'energy_meter' || type === 'energy_meter_3ph' || type === 'meter_amp';
    const is3PhMeter = type === 'energy_meter_3ph';
    const isAtsElec = type === 'ats_home_elec';
    addSteppedDinBody(group, w, h, d, whiteDinMat, darkClipMat, userData, 0.6);

    const lugs = is3PhMeter || isAtsElec ? 4 : isKwh ? 4 : 2;
    const botLugs = isAtsElec ? 2 : lugs;
    for (let i = 0; i < lugs; i++) {
      const lx = -w * 0.34 + (w * 0.68 * i) / Math.max(1, lugs - 1);
      addScrewLug(group, lx, h * 0.39, d * 0.2, 0.036, steelMat, darkClipMat);
    }
    for (let i = 0; i < botLugs; i++) {
      const lx =
        -w * (isAtsElec ? 0.22 : 0.34) + (w * (isAtsElec ? 0.44 : 0.68) * i) / Math.max(1, botLugs - 1);
      addScrewLug(group, lx, -h * 0.39, d * 0.2, 0.036, steelMat, darkClipMat);
    }

    // Glossy recessed digital screen bezel
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, h * 0.38, 0.024), darkClipMat);
    bezel.position.set(0, h * 0.06, d / 2 + 0.004);
    group.add(bezel);

    const kind: DeviceScreenKind =
      type === 'energy_meter_3ph'
        ? 'kwh3'
        : type === 'energy_meter'
        ? 'kwh'
        : type === 'ats_home_elec'
        ? 'ats_elec'
        : type === 'meter_amp'
        ? 'amp'
        : type === 'meter_volt'
        ? 'volt'
        : 'vp';
    screenKind = kind;
    const screenTex = makeDeviceScreenTexture(kind, { on: false }, maxAnisotropy);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.7, h * 0.32),
      new THREE.MeshStandardMaterial({
        map: screenTex,
        emissiveMap: screenTex,
        emissive: 0xffffff,
        emissiveIntensity: 0,
        roughness: 0.16,
      })
    );
    screen.position.set(0, h * 0.06, d / 2 + 0.018);
    screen.userData = userData;
    group.add(screen);
    screenMesh = screen;

    // 3 line/phase status LEDs on electronic changeover & 3-phase meter (strictly OFF until powered!)
    if (isAtsElec || is3PhMeter) {
      [-w * 0.24, 0, w * 0.24].forEach((lx) => {
        const led = new THREE.Mesh(
          new THREE.CylinderGeometry(0.024, 0.024, 0.02, 12),
          new THREE.MeshStandardMaterial({
            color: 0x1f2937,
            emissive: 0x000000,
            emissiveIntensity: 0,
            roughness: 0.25,
          })
        );
        led.rotation.x = Math.PI / 2;
        led.position.set(lx, h * 0.29, d / 2 + 0.014);
        group.add(led);
        ledMeshes.push(led);
      });
    }

    // 3 tiny front setup tactile buttons
    [-w * 0.2, 0, w * 0.2].forEach((bx, idx) => {
      const btn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.024, 0.02, 12),
        idx === 0 ? orangeMat : lightGreyMat
      );
      btn.rotation.x = Math.PI / 2;
      btn.position.set(bx, -h * 0.18, d / 2 + 0.012);
      group.add(btn);
    });
  }

  // ===== 8. SPD 2P (مانع صواعق — Page 7!) =====
  else if (type === 'spd_2p') {
    addSteppedDinBody(group, w, h, d, whiteDinMat, darkClipMat, userData, 0.56);
    addScrewLug(group, -w * 0.24, h * 0.38, d * 0.2, 0.036, brassMat, darkClipMat);
    addScrewLug(group, w * 0.24, h * 0.38, d * 0.2, 0.036, brassMat, darkClipMat);
    addScrewLug(group, 0, -h * 0.38, d * 0.2, 0.04, brassMat, darkClipMat);

    // Twin protruding removable orange varistor cartridges
    [-w * 0.23, w * 0.23].forEach((cx) => {
      const cart = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, h * 0.48, 0.09), orangeMat);
      cart.position.set(cx, 0, d / 2 + 0.036);
      cart.castShadow = true;
      group.add(cart);
      const flag = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.2, 0.038, 0.014),
        new THREE.MeshStandardMaterial({ color: 0x14532d, emissive: 0x22c55e, emissiveIntensity: 0 })
      );
      flag.position.set(cx, h * 0.14, d / 2 + 0.084);
      group.add(flag);
      ledMeshes.push(flag);
    });
  }

  // ===== 9. DELAY TIMER (تايمر تأخير زمني — Page 12!) =====
  else if (type === 'delay_timer') {
    addSteppedDinBody(group, w, h, d, whiteDinMat, darkClipMat, userData, 0.56);
    addScrewLug(group, -w * 0.24, h * 0.38, d * 0.2, 0.032, steelMat, darkClipMat);
    addScrewLug(group, w * 0.24, h * 0.38, d * 0.2, 0.032, steelMat, darkClipMat);
    addScrewLug(group, -w * 0.24, -h * 0.38, d * 0.2, 0.032, steelMat, darkClipMat);
    addScrewLug(group, w * 0.24, -h * 0.38, d * 0.2, 0.032, steelMat, darkClipMat);

    // 2 raised orange rotary timing potentiometer dials
    [h * 0.06, -h * 0.12].forEach((dy) => {
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.24, w * 0.26, 0.034, 20), orangeMat);
      dial.rotation.x = Math.PI / 2;
      dial.position.set(0, dy, d / 2 + 0.016);
      group.add(dial);
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.012, w * 0.28, 0.012), whiteDinMat);
      slot.position.set(0, dy, d / 2 + 0.036);
      slot.rotation.z = 0.5;
      group.add(slot);
    });

    const led = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.016, 12),
      new THREE.MeshStandardMaterial({ color: 0x14532d, emissive: 0x22c55e, emissiveIntensity: 0 })
    );
    led.rotation.x = Math.PI / 2;
    led.position.set(w * 0.24, h * 0.2, d / 2 + 0.008);
    group.add(led);
    ledMeshes.push(led);
  }

  // ===== 10. FUSE HOLDER (حامل فيوز على السكة — Page 8!) =====
  else if (type === 'fuse_holder') {
    addSteppedDinBody(group, w, h, d, lightGreyMat, darkClipMat, userData, 0.52);
    addScrewLug(group, -w * 0.34, 0, d * 0.26, 0.034, steelMat, darkClipMat);
    addScrewLug(group, w * 0.34, 0, d * 0.26, 0.034, steelMat, darkClipMat);
    const cartridge = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, w * 0.42, 16), whiteDinMat);
    cartridge.rotation.z = Math.PI / 2;
    cartridge.position.set(0, 0, d / 2 + 0.018);
    group.add(cartridge);
    [-w * 0.16, w * 0.16].forEach((cx) => {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.045, 16), steelMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(cx, 0, d / 2 + 0.018);
      group.add(cap);
    });
  }

  // ===== 11. PILOT LAMP 22mm (LatheGeometry — Page 13!) =====
  else if (type === 'pilot_lamps') {
    const radius = Math.min(w, h) * 0.42;
    const pts = [
      new THREE.Vector2(0.001, -d * 0.55),
      new THREE.Vector2(radius * 0.66, -d * 0.55),
      new THREE.Vector2(radius * 0.68, -d * 0.1),
      new THREE.Vector2(radius * 0.85, -d * 0.08),
      new THREE.Vector2(radius * 0.85, d * 0.1),
      new THREE.Vector2(radius * 0.72, d * 0.12),
      new THREE.Vector2(radius * 0.72, d * 0.34),
      new THREE.Vector2(radius * 0.98, d * 0.36),
      new THREE.Vector2(radius * 0.98, d * 0.46),
      new THREE.Vector2(radius * 0.88, d * 0.48),
      new THREE.Vector2(radius * 0.86, d * 0.5),
    ];
    const barrelGeo = new THREE.LatheGeometry(pts, 28);
    barrelGeo.rotateX(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, darkClipMat);
    barrel.castShadow = true;
    barrel.userData = userData;
    group.add(barrel);

    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0x14532d,
      emissive: 0x22c55e,
      emissiveIntensity: 0,
      roughness: 0.18,
      metalness: 0.05,
      clearcoat: 1.0,
    });
    const lens = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.88, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
      lensMat
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.z = d * 0.36;
    lens.scale.set(1, 0.72, 1);
    lens.userData = userData;
    group.add(lens);
    ledMeshes.push(lens);

    [-radius * 0.36, radius * 0.36].forEach((ly) => {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.16, radius * 0.16, d * 0.24, 12), brassMat);
      screw.rotation.x = Math.PI / 2;
      screw.position.set(0, ly, -d * 0.62);
      group.add(screw);
    });
  }

  // ===== 12. DIN RAIL 35mm (Omega Top-Hat — Page 14!) =====
  else if (type === 'din_rail') {
    const rail = createOmegaDinRailMesh(w, h, Math.max(0.08, d), maxAnisotropy);
    rail.userData = userData;
    group.add(rail);
  }

  // ===== 13. WIRING DUCT (Slotted PVC U-Channel — Page 15!) =====
  else if (type === 'wiring_duct') {
    const duct = createSlottedDuctMesh(h, w, Math.max(0.14, d), maxAnisotropy);
    duct.traverse((o) => {
      o.userData = userData;
    });
    group.add(duct);
  }

  // ===== 14. COMB BUSBAR (L-shaped Red Insulated + Copper Teeth — Page 16!) =====
  else if (
    type === 'busbar_copper' ||
    type === 'busbar_l1' ||
    type === 'busbar_l2' ||
    type === 'busbar_l3'
  ) {
    const insColor =
      type === 'busbar_l2' ? 0xca8a04 : type === 'busbar_l3' ? 0x334155 : 0xc22727;
    const insMat = new THREE.MeshStandardMaterial({ color: insColor, roughness: 0.42, metalness: 0.08 });
    const backBar = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.48, d * 0.55), insMat);
    backBar.position.set(0, h * 0.18, -d * 0.12);
    backBar.castShadow = true;
    backBar.userData = userData;
    group.add(backBar);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.16, d * 0.9), insMat);
    lip.position.set(0, -h * 0.04, d * 0.08);
    group.add(lip);
    const spine = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, h * 0.1, d * 0.5), copperMat);
    spine.position.set(0, -h * 0.04, -d * 0.04);
    group.add(spine);
    const pinCount = Math.max(6, Math.round(w * 10));
    for (let i = 0; i < pinCount; i++) {
      const px = -w * 0.45 + (w * 0.9 * i) / (pinCount - 1);
      const pin = new THREE.Mesh(new THREE.BoxGeometry(0.022, h * 0.42, 0.018), copperMat);
      pin.position.set(px, -h * 0.28, d * 0.14);
      pin.castShadow = true;
      group.add(pin);
    }
  }

  // ===== 15. BRASS N / PE BAR (Page 17!) =====
  else if (type === 'busbar_brass' || type === 'busbar_n' || type === 'busbar_pe') {
    const standMat = new THREE.MeshStandardMaterial({
      color: type === 'busbar_pe' ? 0x16a34a : 0x0284c7,
      roughness: 0.45,
      metalness: 0.06,
    });
    [-w * 0.4, w * 0.4].forEach((sx) => {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.34, h * 0.38, d * 0.85, 16), standMat);
      foot.position.set(sx, -h * 0.24, -d * 0.06);
      foot.castShadow = true;
      group.add(foot);
    });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.42, d * 0.56), brassMat);
    bar.position.set(0, h * 0.12, d * 0.04);
    bar.castShadow = true;
    bar.userData = userData;
    group.add(bar);
    const holeCount = Math.max(6, Math.round(w * 9));
    for (let i = 0; i < holeCount; i++) {
      const hx = -w * 0.43 + (w * 0.86 * i) / (holeCount - 1);
      const bore = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.11, h * 0.11, d * 0.58, 10), darkClipMat);
      bore.rotation.x = Math.PI / 2;
      bore.position.set(hx, h * 0.1, d * 0.05);
      group.add(bore);
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.1, h * 0.1, h * 0.18, 10), brassMat);
      screw.position.set(hx, h * 0.38, d * 0.04);
      group.add(screw);
    }
  }

  // ===== 16. COLOR-CODED INCOMING / OUTGOING TERMINAL BLOCKS =====
  else if (
    type === 'grid_source' ||
    type === 'solar_inverter' ||
    type === 'term_single' ||
    type === 'term_multi' ||
    type === 'term_neutral' ||
    type === 'term_earth'
  ) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lightGreyMat);
    base.castShadow = true;
    base.receiveShadow = true;
    base.userData = userData;
    group.add(base);

    const roleColors =
      type === 'term_neutral'
        ? [0x0284c7]
        : type === 'term_earth'
        ? [0x16a34a]
        : type === 'solar_inverter'
        ? [0xdc2626, 0x0284c7, 0x16a34a]
        : [0xdc2626, 0xeab308, 0x334155, 0x0284c7, 0x16a34a];
    const segW = w / roleColors.length;
    roleColors.forEach((col, idx) => {
      const rx = -w / 2 + segW * (idx + 0.5);
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(segW * 0.86, h * 0.86, d * 0.25),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.42 })
      );
      seg.position.set(rx, 0, d * 0.44);
      group.add(seg);
      addScrewLug(group, rx, h * 0.2, d * 0.58, Math.min(0.032, segW * 0.26), brassMat, darkClipMat);
      addScrewLug(group, rx, -h * 0.2, d * 0.58, Math.min(0.032, segW * 0.26), brassMat, darkClipMat);
    });
  }

  // ===== 17. AUX RELAY / OVERLOAD / TRANSFORMER / ALL OTHER PANEL HARDWARE =====
  else {
    const mainColor = new THREE.Color(def.colorHex);
    const accentColor = new THREE.Color(def.accentHex);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: mainColor,
      roughness: 0.44,
      metalness: type === 'cable_tray' || type === 'control_transformer' ? 0.65 : 0.14,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.34,
      metalness: 0.22,
    });

    if (type === 'relay') {
      // Vertically mounted relay: dark plastic DIN socket base flush on the backplate (+Z forward)
      const baseD = d * 0.42;
      const baseZ = -d * 0.28;
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, baseD), darkClipMat);
      base.position.set(0, 0, baseZ);
      base.castShadow = true;
      base.receiveShadow = true;
      base.userData = userData;
      group.add(base);

      // Molded top & bottom screw-terminal deck ledges on the plastic socket base
      [-h * 0.42, h * 0.42].forEach((ly) => {
        const ledge = new THREE.Mesh(new THREE.BoxGeometry(w * 1.01, h * 0.14, baseD * 0.72), charcoalMat);
        ledge.position.set(0, ly, baseZ + baseD * 0.2);
        ledge.userData = userData;
        group.add(ledge);
      });

      // Retaining wire clips hugging the glass cube onto the socket base
      [-w * 0.44, w * 0.44].forEach((cx) => {
        const clip = new THREE.Mesh(new THREE.BoxGeometry(0.014, h * 0.08, d * 0.54), steelMat);
        clip.position.set(cx, 0, d * 0.14);
        group.add(clip);
      });

      // Clear translucent glass/polycarbonate cube projecting OUTWARD (+Z) from the socket base
      const cubeW = w * 0.84;
      const cubeH = h * 0.66;
      const cubeD = d * 0.78;
      const cubeZ = baseZ + baseD / 2 + cubeD / 2 - 0.01;
      const shell = new THREE.Mesh(
        new THREE.BoxGeometry(cubeW, cubeH, cubeD),
        new THREE.MeshPhysicalMaterial({
          color: 0xdbeafe,
          transparent: true,
          opacity: 0.44,
          roughness: 0.08,
          metalness: 0.05,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
          depthWrite: false,
        })
      );
      shell.position.set(0, 0, cubeZ);
      shell.userData = userData;
      group.add(shell);

      // Subtle rim edges around glass relay cube for crisp 3D depth reading
      const edgeFrame = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(cubeW, cubeH, cubeD)),
        new THREE.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.55 })
      );
      edgeFrame.position.set(0, 0, cubeZ);
      edgeFrame.raycast = () => {};
      group.add(edgeFrame);

      // Internal wound copper electromagnetic coil projecting perpendicularly along Z
      const coil = new THREE.Mesh(
        new THREE.CylinderGeometry(Math.min(cubeW, cubeH) * 0.24, Math.min(cubeW, cubeH) * 0.24, cubeD * 0.58, 16),
        copperMat
      );
      coil.rotation.x = Math.PI / 2;
      coil.position.set(0, -cubeH * 0.1, cubeZ - cubeD * 0.04);
      group.add(coil);

      // Internal laminated steel core + armature crossbar + brass contact blades
      const core = new THREE.Mesh(
        new THREE.BoxGeometry(cubeW * 0.18, cubeH * 0.18, cubeD * 0.68),
        steelMat
      );
      core.position.set(0, -cubeH * 0.1, cubeZ);
      group.add(core);
      const bladeCount = w > 0.6 ? 3 : w > 0.48 ? 2 : 1;
      for (let i = 0; i < bladeCount; i++) {
        const bx = bladeCount === 1 ? 0 : -cubeW * 0.28 + (i * cubeW * 0.56) / (bladeCount - 1);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.022, cubeH * 0.34, cubeD * 0.52), brassMat);
        blade.position.set(bx, cubeH * 0.22, cubeZ - cubeD * 0.06);
        group.add(blade);
      }

      // Tiny coil status LED on the front glass face (strictly OFF until energized!)
      const led = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.022, 12),
        new THREE.MeshStandardMaterial({ color: 0x1f2937, emissive: 0x000000, emissiveIntensity: 0 })
      );
      led.rotation.x = Math.PI / 2;
      led.position.set(cubeW * 0.24, cubeH * 0.3, cubeZ + cubeD * 0.44);
      group.add(led);
      ledMeshes.push(led);
    } else if (type === 'overload_relay') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.8, d), charcoalMat);
      box.castShadow = true;
      box.userData = userData;
      group.add(box);
      // 3 upper copper connection prongs
      [-w * 0.3, 0, w * 0.3].forEach((px) => {
        const prong = new THREE.Mesh(new THREE.BoxGeometry(0.028, h * 0.22, 0.028), copperMat);
        prong.position.set(px, h * 0.48, 0);
        group.add(prong);
      });
      // Blue reset & red stop push buttons + orange amp dial
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.14, w * 0.15, 0.032, 16), orangeMat);
      dial.rotation.x = Math.PI / 2;
      dial.position.set(-w * 0.18, 0, d / 2 + 0.015);
      group.add(dial);
      const resetBtn = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.035), blueBreakerMat);
      resetBtn.position.set(w * 0.2, h * 0.12, d / 2 + 0.015);
      group.add(resetBtn);
      const stopBtn = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.035), redMat);
      stopBtn.position.set(w * 0.2, -h * 0.12, d / 2 + 0.015);
      group.add(stopBtn);
    } else if (type === 'control_transformer') {
      // Laminated iron EI core + twin copper coil bobbins
      const core = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.72, d * 0.65), steelMat);
      core.castShadow = true;
      core.userData = userData;
      group.add(core);
      const bobbin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, h * 0.56, d * 0.92), copperMat);
      bobbin.castShadow = true;
      group.add(bobbin);
      const topTerm = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h * 0.16, d * 0.5), charcoalMat);
      topTerm.position.set(0, h * 0.42, 0.02);
      group.add(topTerm);
      [-w * 0.3, -w * 0.1, w * 0.1, w * 0.3].forEach((tx) => {
        addScrewLug(group, tx, h * 0.42, d * 0.28, 0.024, brassMat, darkClipMat);
      });
    } else if (type === 'door_filter') {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lightGreyMat);
      frame.castShadow = true;
      frame.receiveShadow = true;
      frame.userData = userData;
      group.add(frame);
      const back = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, h * 0.84, d * 0.4), charcoalMat);
      back.position.z = d * 0.1;
      group.add(back);
      const slatCount = 6;
      for (let i = 0; i < slatCount; i++) {
        const sy = -h * 0.34 + (h * 0.68 * i) / (slatCount - 1);
        const slat = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, 0.042, 0.025), whiteDinMat);
        slat.rotation.x = 0.35;
        slat.position.set(0, sy, d * 0.42);
        group.add(slat);
      }
    } else if (type === 'door_fan') {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), charcoalMat);
      frame.castShadow = true;
      frame.receiveShadow = true;
      frame.userData = userData;
      group.add(frame);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.42, d * 0.45, 24), steelMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.z = d * 0.34;
      group.add(ring);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.1, w * 0.1, d * 0.55, 16), lightGreyMat);
      hub.rotation.x = Math.PI / 2;
      hub.position.z = d * 0.42;
      group.add(hub);
      for (let i = 0; i < 5; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(w * 0.11, w * 0.28, 0.014), blueBreakerMat);
        const angle = (i * Math.PI * 2) / 5;
        blade.position.set(Math.sin(angle) * w * 0.2, Math.cos(angle) * w * 0.2, d * 0.4);
        blade.rotation.z = -angle;
        group.add(blade);
      }
    } else if (type === 'door_lamp') {
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.48, w * 0.5, d * 0.5, 20), steelMat);
      bezel.rotation.x = Math.PI / 2;
      bezel.userData = userData;
      group.add(bezel);
      const lens = new THREE.Mesh(
        new THREE.SphereGeometry(w * 0.36, 18, 12),
        new THREE.MeshStandardMaterial({
          color: 0x22c55e,
          emissive: 0x22c55e,
          emissiveIntensity: 0.2,
          roughness: 0.2,
          metalness: 0.05,
        })
      );
      lens.scale.set(1, 1, 0.65);
      lens.position.z = d * 0.26;
      lens.userData = userData;
      group.add(lens);
      ledMeshes.push(lens);
    } else if (type === 'door_estop') {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(w, h, d * 0.35), yellowMat);
      plate.userData = userData;
      group.add(plate);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.18, w * 0.18, d * 0.45, 16), charcoalMat);
      stem.rotation.x = Math.PI / 2;
      stem.position.z = d * 0.22;
      group.add(stem);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.34, w * 0.3, d * 0.36, 22), redMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.z = d * 0.48;
      cap.userData = userData;
      group.add(cap);
    } else if (type === 'door_selector') {
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.44, w * 0.46, d * 0.45, 20), charcoalMat);
      bezel.rotation.x = Math.PI / 2;
      bezel.userData = userData;
      group.add(bezel);
      const knob = new THREE.Mesh(new THREE.BoxGeometry(w * 0.18, h * 0.72, d * 0.5), whiteDinMat);
      knob.position.z = d * 0.38;
      knob.rotation.z = nodeState.closed === false ? 0.65 : -0.65;
      knob.userData = userData;
      group.add(knob);
      rotaryKnob = knob;
    } else if (type === 'door_meter') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), charcoalMat);
      body.castShadow = true;
      body.userData = userData;
      group.add(body);
      const dispTex = makeEngravingTex(
        [
          { text: '230V', y: 42, color: '#22d3ee', size: 42, mono: true },
          { text: 'ATS-M', y: 76, color: '#34d399', size: 22, mono: true },
        ],
        '#020617',
        180,
        104,
        maxAnisotropy
      );
      const disp = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 0.8, h * 0.56),
        new THREE.MeshStandardMaterial({ map: dispTex, emissive: 0x0e7490, emissiveIntensity: 0.25, roughness: 0.2 })
      );
      disp.position.set(0, 0, d / 2 + 0.008);
      group.add(disp);
      screenMesh = disp;
    } else {
      // Clean multi-part molded industrial unit (load feeders, sub-panel, cable gland, heavy connector)
      const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d * 0.84), bodyMat);
      shell.position.z = -d * 0.08;
      shell.castShadow = true;
      shell.receiveShadow = true;
      shell.userData = userData;
      group.add(shell);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h * 0.18, d * 0.2), accentMat);
      trim.position.set(0, h * 0.32, d * 0.36);
      group.add(trim);

      const codeTex = makeEngravingTex(
        [{ text: def.shortCode, y: 44, color: '#f8fafc', size: 42, mono: true }],
        '#0f172a',
        180,
        88,
        maxAnisotropy
      );
      const plate = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 0.68, h * 0.26),
        new THREE.MeshStandardMaterial({ map: codeTex, roughness: 0.4 })
      );
      plate.position.set(0, -h * 0.04, d * 0.36);
      group.add(plate);

      const led = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.018, 10),
        new THREE.MeshStandardMaterial({ color: 0x14532d, emissive: 0x22c55e, emissiveIntensity: 0 })
      );
      led.rotation.x = Math.PI / 2;
      led.position.set(w * 0.32, h * 0.32, d * 0.47);
      group.add(led);
      ledMeshes.push(led);
    }
  }

  // Crisp subtle orange wireframe box shown only when THIS component is selected
  // CRITICAL: disable raycasting on selectionFrame so LineSegments default threshold NEVER intercepts taps!
  const selGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.06, h + 0.06, d + 0.08));
  const selectionFrame = new THREE.LineSegments(
    selGeo,
    new THREE.LineBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.95 })
  );
  selectionFrame.visible = false;
  selectionFrame.raycast = () => {};
  group.add(selectionFrame);

  // Optional red fault beacon (used in live ATS panel simulation)
  let beaconMesh: THREE.Mesh | undefined;
  if (options?.includeBeacon) {
    beaconMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.075, 0),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.9, roughness: 0.2 })
    );
    beaconMesh.position.set(w / 2 - 0.02, h / 2 + 0.04, d / 2 + 0.14);
    beaconMesh.visible = false;
    beaconMesh.raycast = () => {};
    group.add(beaconMesh);
  }

  return { group, ledMeshes, screenMesh, screenKind, leverMesh, rotaryKnob, armatureTab, beaconMesh, selectionFrame };
}

export function getPart360SupportedTypes(node?: AtsNode): boolean {
  return Boolean(node);
}
