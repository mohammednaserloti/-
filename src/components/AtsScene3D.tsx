import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ATS_CATALOG, ATS_ROLE_COLORS, getNodeTerminals, getRelayDims } from '../data/atsCatalog';
import {
  buildSculptedDeviceGroup,
  createOmegaDinRailMesh,
  createSlottedDuctMesh,
  makeDeviceScreenTexture,
  makeOrangePlateTexture,
  type DeviceScreenKind,
} from './atsDevice3DBuilder';
import type {
  AtsCameraView,
  AtsNode,
  AtsSimResult,
  AtsTerminalDef,
  AtsWire,
} from '../types/ats';

export interface AtsScene3DHandle {
  capturePngDataUrl: () => string | null;
  focusNode: (nodeId: string) => void;
  focusWire: (wireId: string) => void;
}

interface AtsScene3DProps {
  nodes: AtsNode[];
  wires: AtsWire[];
  ghostWires?: AtsWire[];
  showGhostComparison?: boolean;
  panelWidthCm?: number;
  panelHeightCm?: number;
  showDinRails?: boolean;
  showWiringDucts?: boolean;
  doorOpen?: boolean;
  orbitLocked?: boolean;
  simResult: AtsSimResult;
  isSimRunning: boolean;
  cameraView: AtsCameraView;
  wireMode: boolean;
  selectedNodeId: string | null;
  selectedWireId: string | null;
  pendingWireFrom: { nodeId: string; terminalId: string } | null;
  isDarkTheme: boolean;
  onSelectNode: (nodeId: string | null) => void;
  onSelectWire: (wireId: string | null) => void;
  onMoveNode: (nodeId: string, x: number, y: number) => void;
  onTapTerminal: (nodeId: string, terminalId: string) => void;
  onLongPressNode: (nodeId: string, clientX: number, clientY: number) => void;
  onToggleBreaker: (nodeId: string) => void;
  onSelectedNodeScreenPos?: (pos: { x: number; y: number } | null) => void;
  onSelectedWireScreenPos?: (pos: { x: number; y: number } | null) => void;
}

const CM_TO_WORLD = 0.055; // 60cm -> 3.30m, 70cm -> 3.85m
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.1);
const _planeHit = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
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

function makeLabelTexture(
  text: string,
  subText: string | undefined,
  bgColor: string,
  fgColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = subText ? 84 : 56;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
  ctx.fillStyle = fgColor;
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 18), canvas.width / 2, subText ? 30 : 28);
  if (subText) {
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(subText.slice(0, 18), canvas.width / 2, 61);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeTerminalTagTexture(
  text: string,
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.96)';
  ctx.beginPath();
  ctx.roundRect(3, 3, canvas.width - 6, canvas.height - 6, 16);
  ctx.fill();
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 52px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 6), canvas.width / 2, canvas.height / 2 + 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Build the industrial steel DB enclosure (pure procedural 3D CAD — zero photo decals) + orange mounting backplate + Omega DIN rails + slotted U-channel ducts */
function getDinRailYs(heightCm: number): number[] {
  const innerH = Math.max(2.6, Math.min(6.4, heightCm * CM_TO_WORLD));
  const railCount = heightCm >= 75 ? 4 : 3;
  const ys: number[] = [];
  for (let i = 0; i < railCount; i++) {
    const frac = i / Math.max(1, railCount - 1);
    ys.push(innerH * 0.26 - frac * (innerH * 0.56));
  }
  return ys;
}

function makeWarningStickerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.beginPath();
  ctx.moveTo(64, 12);
  ctx.lineTo(116, 108);
  ctx.lineTo(12, 108);
  ctx.closePath();
  ctx.fillStyle = '#facc15';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#111827';
  ctx.stroke();
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.moveTo(69, 38);
  ctx.lineTo(48, 72);
  ctx.lineTo(63, 72);
  ctx.lineTo(56, 98);
  ctx.lineTo(80, 64);
  ctx.lineTo(65, 64);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function buildPanelEnclosure(
  widthCm: number,
  heightCm: number,
  showDinRails: boolean,
  showWiringDucts: boolean,
  doorOpen: boolean,
  maxAnisotropy: number
): THREE.Group {
  const grp = new THREE.Group();
  const innerW = Math.max(2.2, Math.min(5.6, widthCm * CM_TO_WORLD));
  const innerH = Math.max(2.6, Math.min(6.4, heightCm * CM_TO_WORLD));
  const cabinetDepth = 0.78;
  const wallThick = 0.08;
  const backZ = -0.36;
  const frontZ = backZ + cabinetDepth;

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db, // Industrial RAL 7035 light grey steel
    roughness: 0.42,
    metalness: 0.62,
  });
  const doorSteelMat = new THREE.MeshStandardMaterial({
    color: 0xd5dae0,
    roughness: 0.38,
    metalness: 0.58,
  });
  const innerSteelMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    roughness: 0.55,
    metalness: 0.5,
  });
  const gasketMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    roughness: 0.85,
    metalness: 0.1,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.18,
    metalness: 0.94,
  });

  // Back steel cabinet shell
  const backShell = new THREE.Mesh(
    new THREE.BoxGeometry(innerW + 0.34, innerH + 0.34, 0.08),
    steelMat
  );
  backShell.position.set(0, 0, backZ);
  backShell.receiveShadow = true;
  backShell.castShadow = true;
  grp.add(backShell);

  // Rear 4 corner wall-mounting keyhole brackets (matching Page 18 BACK view!)
  [
    [-innerW / 2 - 0.04, innerH / 2 + 0.02],
    [innerW / 2 + 0.04, innerH / 2 + 0.02],
    [-innerW / 2 - 0.04, -innerH / 2 - 0.02],
    [innerW / 2 + 0.04, -innerH / 2 - 0.02],
  ].forEach(([mx, my]) => {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.03), innerSteelMat);
    pad.position.set(mx, my, backZ - 0.055);
    grp.add(pad);
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.035, 12), gasketMat);
    hole.rotation.x = Math.PI / 2;
    hole.position.set(mx, my, backZ - 0.058);
    grp.add(hole);
  });

  // Procedural rear stamped stiffening ribs & center seam (zero photo decals)
  [-innerH * 0.28, 0, innerH * 0.28].forEach((ry) => {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(innerW * 0.86, 0.055, 0.018), innerSteelMat);
    rib.position.set(0, ry, backZ - 0.044);
    grp.add(rib);
  });
  const backFrameTop = new THREE.Mesh(new THREE.BoxGeometry(innerW + 0.16, 0.04, 0.015), innerSteelMat);
  backFrameTop.position.set(0, innerH / 2 + 0.08, backZ - 0.042);
  grp.add(backFrameTop);
  const backFrameBot = backFrameTop.clone();
  backFrameBot.position.y = -innerH / 2 - 0.08;
  grp.add(backFrameBot);
  const rearGroundStud = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.04, 12), chromeMat);
  rearGroundStud.rotation.x = Math.PI / 2;
  rearGroundStud.position.set(innerW * 0.34, -innerH * 0.34, backZ - 0.05);
  grp.add(rearGroundStud);

  // Top, bottom, left, right steel walls
  const topWall = new THREE.Mesh(new THREE.BoxGeometry(innerW + 0.34, wallThick, cabinetDepth), steelMat);
  topWall.position.set(0, innerH / 2 + 0.13, backZ + cabinetDepth / 2);
  topWall.castShadow = true;
  topWall.receiveShadow = true;
  grp.add(topWall);

  const botWall = new THREE.Mesh(new THREE.BoxGeometry(innerW + 0.34, wallThick, cabinetDepth), steelMat);
  botWall.position.set(0, -innerH / 2 - 0.13, backZ + cabinetDepth / 2);
  botWall.castShadow = true;
  botWall.receiveShadow = true;
  grp.add(botWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, innerH + 0.34, cabinetDepth), steelMat);
  leftWall.position.set(-innerW / 2 - 0.13, 0, backZ + cabinetDepth / 2);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  grp.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, innerH + 0.34, cabinetDepth), steelMat);
  rightWall.position.set(innerW / 2 + 0.13, 0, backZ + cabinetDepth / 2);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  grp.add(rightWall);

  // Front dark rubber seal gasket rim
  const hRimGeo = new THREE.BoxGeometry(innerW + 0.32, 0.04, 0.03);
  const vRimGeo = new THREE.BoxGeometry(0.04, innerH + 0.32, 0.03);
  [innerH / 2 + 0.15, -innerH / 2 - 0.15].forEach((ry) => {
    const r = new THREE.Mesh(hRimGeo, gasketMat);
    r.position.set(0, ry, frontZ);
    grp.add(r);
  });
  [-innerW / 2 - 0.15, innerW / 2 + 0.15].forEach((rx) => {
    const r = new THREE.Mesh(vRimGeo, gasketMat);
    r.position.set(rx, 0, frontZ);
    grp.add(r);
  });

  // Left-side double hinge barrels (matching Page 18 LEFT SIDE view!)
  [-innerH * 0.32, innerH * 0.32].forEach((hy) => {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.28, 12), chromeMat);
    hinge.position.set(-innerW / 2 - 0.18, hy, frontZ + 0.01);
    grp.add(hinge);
  });

  // Top & Bottom embossed circular cable knockout rings (matching Page 18!)
  const glandCount = Math.max(5, Math.floor(widthCm / 9));
  for (let i = 0; i < glandCount; i++) {
    const gx = -innerW * 0.38 + (innerW * 0.76 * i) / Math.max(1, glandCount - 1);
    const botKo = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.028, 16), gasketMat);
    botKo.position.set(gx, -innerH / 2 - 0.174, -0.02);
    grp.add(botKo);
    const topKo = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.024, 16), innerSteelMat);
    topKo.position.set(gx, innerH / 2 + 0.174, -0.02);
    grp.add(topKo);
  }

  // ===== OPENABLE HINGED FRONT STEEL DOOR (pivots around left hinge!) =====
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-innerW / 2 - 0.16, 0, frontZ + 0.015);
  const doorW = innerW + 0.32;
  const doorH = innerH + 0.32;
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.055), doorSteelMat);
  doorPanel.position.set(doorW / 2, 0, 0.025);
  doorPanel.castShadow = true;
  doorPanel.receiveShadow = true;
  doorPivot.add(doorPanel);

  // Procedural stamped raised door frame ribs & ventilation louvers (zero photo decals)
  const bevelW = doorW * 0.88;
  const bevelH = doorH * 0.9;
  const bevelTop = new THREE.Mesh(new THREE.BoxGeometry(bevelW, 0.045, 0.016), innerSteelMat);
  bevelTop.position.set(doorW / 2, bevelH / 2, 0.055);
  doorPivot.add(bevelTop);
  const bevelBot = bevelTop.clone();
  bevelBot.position.y = -bevelH / 2;
  doorPivot.add(bevelBot);
  const bevelLeft = new THREE.Mesh(new THREE.BoxGeometry(0.045, bevelH, 0.016), innerSteelMat);
  bevelLeft.position.set(doorW / 2 - bevelW / 2, 0, 0.055);
  doorPivot.add(bevelLeft);
  const bevelRight = bevelLeft.clone();
  bevelRight.position.x = doorW / 2 + bevelW / 2;
  doorPivot.add(bevelRight);

  // Subtle top & bottom louver vents on steel door
  for (let i = 0; i < 4; i++) {
    const lv = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.28, 0.022, 0.014), gasketMat);
    lv.position.set(doorW / 2, -doorH * 0.34 + i * 0.055, 0.055);
    doorPivot.add(lv);
  }

  // Sculpted yellow high-voltage warning decal (procedural CanvasTexture icon, no photos)
  const warnTex = makeWarningStickerTexture(maxAnisotropy);
  const warnBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.36),
    new THREE.MeshStandardMaterial({ map: warnTex, transparent: true, roughness: 0.4, metalness: 0.05 })
  );
  warnBadge.position.set(doorW / 2, doorH * 0.14, 0.058);
  doorPivot.add(warnBadge);

  // Recessed quarter-turn cam lock + key escutcheon on right edge of door
  const lockPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.018), gasketMat);
  lockPlate.position.set(doorW - 0.2, 0, 0.054);
  doorPivot.add(lockPlate);
  const lockBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.032, 20), chromeMat);
  lockBezel.rotation.x = Math.PI / 2;
  lockBezel.position.set(doorW - 0.2, 0, 0.064);
  doorPivot.add(lockBezel);
  const lockSlot = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.088, 0.015), gasketMat);
  lockSlot.position.set(doorW - 0.2, 0, 0.08);
  doorPivot.add(lockSlot);

  doorPivot.rotation.y = doorOpen ? -Math.PI * 0.66 : 0;
  grp.userData = { doorPivot, doorW, doorH };
  grp.add(doorPivot);

  // ===== THE SIGNATURE ORANGE MOUNTING BACKPLATE (بليتة برتقالية RAL 2004) =====
  const plateTex = makeOrangePlateTexture(maxAnisotropy);
  const orangePlateMat = new THREE.MeshStandardMaterial({
    map: plateTex,
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.36,
  });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(innerW, innerH, 0.06), orangePlateMat);
  plate.position.set(0, 0, -0.06);
  plate.receiveShadow = true;
  plate.castShadow = true;
  grp.add(plate);

  // 4 corner M8 mounting bolts on the orange plate
  const boltGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.04, 6);
  [
    [-innerW / 2 + 0.14, innerH / 2 - 0.14],
    [innerW / 2 - 0.14, innerH / 2 - 0.14],
    [-innerW / 2 + 0.14, -innerH / 2 + 0.14],
    [innerW / 2 - 0.14, -innerH / 2 + 0.14],
  ].forEach(([bx, by]) => {
    const bolt = new THREE.Mesh(boltGeo, chromeMat);
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(bx, by, -0.02);
    grp.add(bolt);
  });

  // Pre-mounted real Omega-extruded DIN rails (سكة الجوزات)
  if (showDinRails) {
    const railYs = getDinRailYs(heightCm);
    const railSpan = innerW * (showWiringDucts ? 0.78 : 0.88);
    for (const ry of railYs) {
      const rail = createOmegaDinRailMesh(railSpan, 0.16, 0.055, maxAnisotropy);
      rail.position.set(0, ry, -0.012);
      grp.add(rail);
    }
  }

  // Pre-mounted real U-channel slotted PVC wiring ducts (دكت الأسلاك)
  if (showWiringDucts) {
    [-innerW / 2 + 0.16, innerW / 2 - 0.16].forEach((dx) => {
      const duct = createSlottedDuctMesh(innerH * 0.86, 0.18, 0.15, maxAnisotropy);
      duct.position.set(dx, 0, 0.04);
      grp.add(duct);
    });
    const topDuct = createSlottedDuctMesh(innerW * 0.82, 0.16, 0.14, maxAnisotropy);
    topDuct.rotation.z = Math.PI / 2;
    topDuct.position.set(0, innerH / 2 - 0.18, 0.03);
    grp.add(topDuct);
  }

  // Crisp 3D panel dimension badges
  const wBadgeTex = makeLabelTexture(`${widthCm} سم`, undefined, '#0f172a', '#fb923c', maxAnisotropy);
  const wSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: wBadgeTex, transparent: true, depthTest: false })
  );
  wSprite.scale.set(0.95, 0.24, 1);
  wSprite.position.set(0, innerH / 2 + 0.42, 0);
  grp.add(wSprite);

  const hBadgeTex = makeLabelTexture(`${heightCm} سم`, undefined, '#0f172a', '#38bdf8', maxAnisotropy);
  const hSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: hBadgeTex, transparent: true, depthTest: false })
  );
  hSprite.scale.set(0.88, 0.22, 1);
  hSprite.position.set(-innerW / 2 - 0.62, 0, 0);
  grp.add(hSprite);

  return grp;
}

function buildCompositeDeviceModel(
  node: AtsNode,
  maxAnisotropy: number
): {
  group: THREE.Group;
  ledMeshes: THREE.Mesh[];
  screenMesh?: THREE.Mesh;
  screenKind?: DeviceScreenKind;
  lastScreenKey?: string;
  leverMesh?: THREE.Object3D;
  rotaryKnob?: THREE.Object3D;
  armatureTab?: THREE.Object3D;
  beaconMesh: THREE.Mesh;
  selectionFrame: THREE.LineSegments;
  terminalMeshes: { def: AtsTerminalDef; dot: THREE.Mesh; collar: THREE.Mesh }[];
} {
  const def = ATS_CATALOG[node.type];
  const relayDims = node.type === 'relay' ? getRelayDims(node.relayPins) : null;
  const w = relayDims ? relayDims.w : def.width;
  const h = relayDims ? relayDims.h : def.height;
  const d = relayDims ? relayDims.d : def.depth;

  const rig = buildSculptedDeviceGroup(
    node.type,
    { w, h, d },
    {
      closed: node.closed,
      nodeId: node.id,
      ratedAmps: node.ratedAmps,
      powerWatts: node.powerWatts,
      label: node.label,
    },
    maxAnisotropy,
    { includeBeacon: true }
  );

  const group = rig.group;
  group.position.set(node.x, node.y, node.z);

  // Flat sticker nameplate glued directly onto the orange panel backplate BEHIND wires
  if (def.type !== 'din_rail' && def.type !== 'wiring_duct' && def.type !== 'cable_tray') {
    const sub = node.ratedAmps ? `${node.ratedAmps}A` : node.powerWatts ? `${node.powerWatts}W` : undefined;
    const tex = makeLabelTexture(
      node.label,
      sub,
      'rgba(15,23,42,0.88)',
      '#f8fafc',
      maxAnisotropy
    );
    const tagW = Math.max(0.46, Math.min(0.95, w * 0.88));
    const tagH = sub ? 0.14 : 0.1;
    const sticker = new THREE.Mesh(
      new THREE.PlaneGeometry(tagW, tagH),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: true })
    );
    // Sit flush against the orange mounting plate plane (world z ≈ -0.025) so wires never get hidden
    sticker.position.set(0, h / 2 + 0.085, -node.z - 0.024);
    sticker.raycast = () => {};
    group.add(sticker);
  }

  const beaconMesh =
    rig.beaconMesh ??
    new THREE.Mesh(
      new THREE.OctahedronGeometry(0.085, 0),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.9 })
    );
  beaconMesh.raycast = () => {};

  // Sleek tiny realistic terminal points + invisible generous touch hit target for easy mobile wiring
  const terminalMeshes: { def: AtsTerminalDef; dot: THREE.Mesh; collar: THREE.Mesh }[] = [];
  const collarGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.01, 10);
  const dotGeo = new THREE.SphereGeometry(0.013, 10, 8);
  const hitGeo = new THREE.SphereGeometry(0.045, 8, 6);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const nodeTerms = getNodeTerminals(node);
  for (const t of nodeTerms) {
    const tColor = t.role === 'any' ? '#cbd5e1' : ATS_ROLE_COLORS[t.role];
    const collar = new THREE.Mesh(
      collarGeo.clone(),
      new THREE.MeshStandardMaterial({
        color: 0xc8a24a,
        roughness: 0.3,
        metalness: 0.85,
      })
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(t.lx, t.ly, t.lz - 0.004);
    group.add(collar);

    const dot = new THREE.Mesh(
      dotGeo.clone(),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(tColor),
        emissive: new THREE.Color(tColor),
        emissiveIntensity: 0.22,
        roughness: 0.25,
        metalness: 0.3,
      })
    );
    dot.position.set(t.lx, t.ly, t.lz + 0.004);
    group.add(dot);

    // Generous invisible touch hit sphere so tiny sleek terminals remain effortless to tap on phones
    const hitSphere = new THREE.Mesh(hitGeo.clone(), hitMat.clone());
    hitSphere.position.set(t.lx, t.ly, t.lz + 0.008);
    hitSphere.userData = { nodeId: node.id, terminalId: t.id, kind: 'terminal' };
    group.add(hitSphere);

    // Compact high-contrast terminal label anchored flush to the screw point on the device
    const tagTex = makeTerminalTagTexture(t.label, tColor, maxAnisotropy);
    const tagW = Math.max(0.115, Math.min(0.19, 0.05 + t.label.length * 0.03));
    const tagH = 0.052;
    const tagMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(tagW, tagH),
      new THREE.MeshBasicMaterial({ map: tagTex, transparent: true, depthWrite: false })
    );
    const tagOffsetY = t.ly >= 0 ? 0.034 : -0.034;
    tagMesh.position.set(t.lx, t.ly + tagOffsetY, t.lz + 0.004);
    tagMesh.raycast = () => {};
    group.add(tagMesh);

    terminalMeshes.push({ def: t, dot, collar });
  }

  return {
    group,
    ledMeshes: rig.ledMeshes,
    screenMesh: rig.screenMesh,
    screenKind: rig.screenKind,
    leverMesh: rig.leverMesh,
    rotaryKnob: rig.rotaryKnob,
    armatureTab: rig.armatureTab,
    beaconMesh,
    selectionFrame: rig.selectionFrame,
    terminalMeshes,
  };
}

export const AtsScene3D = forwardRef<AtsScene3DHandle, AtsScene3DProps>(
  (
    {
      nodes,
      wires,
      ghostWires = [],
      showGhostComparison = false,
      panelWidthCm = 60,
      panelHeightCm = 70,
      showDinRails = false,
      showWiringDucts = false,
      doorOpen = true,
      orbitLocked = false,
      simResult,
      isSimRunning,
      cameraView,
      wireMode,
      selectedNodeId,
      selectedWireId,
      pendingWireFrom,
      isDarkTheme,
      onSelectNode,
      onSelectWire,
      onMoveNode,
      onTapTerminal,
      onLongPressNode,
      onToggleBreaker,
      onSelectedNodeScreenPos,
      onSelectedWireScreenPos,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const propsRef = useRef({
      nodes,
      wires,
      ghostWires,
      showGhostComparison,
      panelWidthCm,
      panelHeightCm,
      showDinRails,
      showWiringDucts,
      doorOpen,
      orbitLocked,
      simResult,
      isSimRunning,
      cameraView,
      wireMode,
      selectedNodeId,
      selectedWireId,
      pendingWireFrom,
      isDarkTheme,
      onSelectNode,
      onSelectWire,
      onMoveNode,
      onTapTerminal,
      onLongPressNode,
      onToggleBreaker,
      onSelectedNodeScreenPos,
      onSelectedWireScreenPos,
    });
    propsRef.current = {
      nodes,
      wires,
      ghostWires,
      showGhostComparison,
      panelWidthCm,
      panelHeightCm,
      showDinRails,
      showWiringDucts,
      doorOpen,
      orbitLocked,
      simResult,
      isSimRunning,
      cameraView,
      wireMode,
      selectedNodeId,
      selectedWireId,
      pendingWireFrom,
      isDarkTheme,
      onSelectNode,
      onSelectWire,
      onMoveNode,
      onTapTerminal,
      onLongPressNode,
      onToggleBreaker,
      onSelectedNodeScreenPos,
      onSelectedWireScreenPos,
    };

    const sceneApiRef = useRef<{
      requestRender: () => void;
      rebuildEnclosure: () => void;
      rebuildSceneObjects: () => void;
      applySimVisuals: () => void;
      applyCameraPreset: (view: AtsCameraView) => void;
      focusPoint: (x: number, y: number, z: number, dist?: number) => void;
      capturePng: () => string | null;
      updateTheme: (dark: boolean) => void;
      updateOrbitLock: (locked: boolean) => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      capturePngDataUrl: () => sceneApiRef.current?.capturePng() ?? null,
      focusNode: (nodeId: string) => {
        const n = propsRef.current.nodes.find((x) => x.id === nodeId);
        if (n) sceneApiRef.current?.focusPoint(n.x, n.y, n.z, 2.4);
      },
      focusWire: (wireId: string) => {
        const w = propsRef.current.wires.find((x) => x.id === wireId);
        if (!w) return;
        const a = propsRef.current.nodes.find((x) => x.id === w.fromNodeId);
        const b = propsRef.current.nodes.find((x) => x.id === w.toNodeId);
        if (a && b) {
          sceneApiRef.current?.focusPoint((a.x + b.x) / 2, (a.y + b.y) / 2, 0.25, 2.9);
        }
      },
    }));

    useEffect(() => {
      const mount = containerRef.current;
      if (!mount) return;

      const isSoftwareGl = detectSoftwareGl();
      const width = Math.max(240, mount.clientWidth || window.innerWidth);
      const height = Math.max(240, mount.clientHeight || window.innerHeight);

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: false,
        });
      } catch {
        mount.innerHTML =
          '<div dir="rtl" style="height:100%;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;font-size:14px;font-weight:700;color:#cbd5e1;background:#131821;">تعذّر تشغيل العرض ثلاثي الأبعاد على هذا المتصفح — جرّب تفعيل WebGL أو تحديث المتصفح أو فتح الرابط من Chrome.</div>';
        return;
      }
      renderer.setSize(width, height);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.84;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'none';
      mount.innerHTML = '';
      mount.appendChild(renderer.domElement);

      const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

      const scene = new THREE.Scene();
      const initialBg = propsRef.current.isDarkTheme ? 0x131821 : 0xe2e8f0;
      scene.background = new THREE.Color(initialBg);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
      camera.position.set(1.6, 0.65, 6.4);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.minDistance = 1.4;
      controls.maxDistance = 13;
      controls.maxPolarAngle = Math.PI * 0.92;
      controls.target.set(0, 0, 0);
      controls.enableRotate = !propsRef.current.orbitLocked;
      controls.touches = {
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      };

      // Balanced studio lighting without whitening/washing out dark/colored housings
      const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x1e293b, 0.56);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff1e6, 1.08);
      keyLight.position.set(4, 5.5, 6.5);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.36);
      fillLight.position.set(-4.5, 2.5, 3.5);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight(0xe2e8f0, 0.25);
      rimLight.position.set(0, 3.5, -5);
      scene.add(rimLight);

      // Groups
      const enclosureGroup = new THREE.Group();
      const nodesGroup = new THREE.Group();
      const wiresGroup = new THREE.Group();
      const ghostGroup = new THREE.Group();
      scene.add(enclosureGroup);
      scene.add(nodesGroup);
      scene.add(wiresGroup);
      scene.add(ghostGroup);

      const nodeRigMap = new Map<
        string,
        {
          group: THREE.Group;
          ledMeshes: THREE.Mesh[];
          screenMesh?: THREE.Mesh;
          screenKind?: DeviceScreenKind;
          lastScreenKey?: string;
          leverMesh?: THREE.Object3D;
          rotaryKnob?: THREE.Object3D;
          armatureTab?: THREE.Object3D;
          beaconMesh: THREE.Mesh;
          selectionFrame: THREE.LineSegments;
          terminalMeshes: { def: AtsTerminalDef; dot: THREE.Mesh; collar: THREE.Mesh }[];
        }
      >();
      let draggingNodeId: string | null = null;
      const wireMeshMap = new Map<string, THREE.Mesh>();
      const wireMidpointMap = new Map<string, THREE.Vector3>();
      let selectedWireAnchor: { wireId: string; point: THREE.Vector3 } | null = null;
      const rayTargets: THREE.Object3D[] = [];

      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      const camGoalPos = new THREE.Vector3();
      const camGoalTarget = new THREE.Vector3();
      let hasCamGoal = false;

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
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
      };

      const _projVec = new THREE.Vector3();
      let lastScreenPosKey = '';
      const emitSelectedNodeScreenPos = () => {
        const cb = propsRef.current.onSelectedNodeScreenPos;
        if (!cb) return;
        const selId = propsRef.current.selectedNodeId;
        if (!selId) {
          if (lastScreenPosKey !== 'null') {
            lastScreenPosKey = 'null';
            cb(null);
          }
          return;
        }
        const node = propsRef.current.nodes.find((n) => n.id === selId);
        const rig = nodeRigMap.get(selId);
        if (!node || !rig) {
          if (lastScreenPosKey !== 'null') {
            lastScreenPosKey = 'null';
            cb(null);
          }
          return;
        }
        const def = ATS_CATALOG[node.type];
        if (!def) return;
        rig.group.getWorldPosition(_projVec);
        _projVec.y += def.height / 2 + 0.14;
        _projVec.project(camera);
        if (_projVec.z < -1 || _projVec.z > 1) {
          if (lastScreenPosKey !== 'null') {
            lastScreenPosKey = 'null';
            cb(null);
          }
          return;
        }
        const cw = mount.clientWidth || 1;
        const ch = mount.clientHeight || 1;
        const sx = Math.round((_projVec.x * 0.5 + 0.5) * cw);
        const sy = Math.round((-_projVec.y * 0.5 + 0.5) * ch);
        const key = `${sx},${sy}`;
        if (key !== lastScreenPosKey) {
          lastScreenPosKey = key;
          cb({ x: sx, y: sy });
        }
      };

      let lastWireScreenPosKey = '';
      const emitSelectedWireScreenPos = () => {
        const cb = propsRef.current.onSelectedWireScreenPos;
        if (!cb) return;
        const selWireId = propsRef.current.selectedWireId;
        if (!selWireId) {
          selectedWireAnchor = null;
          if (lastWireScreenPosKey !== 'null') {
            lastWireScreenPosKey = 'null';
            cb(null);
          }
          return;
        }
        const anchor =
          selectedWireAnchor && selectedWireAnchor.wireId === selWireId
            ? selectedWireAnchor.point
            : wireMidpointMap.get(selWireId);
        if (!anchor) {
          if (lastWireScreenPosKey !== 'null') {
            lastWireScreenPosKey = 'null';
            cb(null);
          }
          return;
        }
        _projVec.copy(anchor);
        _projVec.project(camera);
        if (_projVec.z < -1 || _projVec.z > 1) {
          if (lastWireScreenPosKey !== 'null') {
            lastWireScreenPosKey = 'null';
            cb(null);
          }
          return;
        }
        const cw = mount.clientWidth || 1;
        const ch = mount.clientHeight || 1;
        const sx = Math.round((_projVec.x * 0.5 + 0.5) * cw);
        const sy = Math.round((-_projVec.y * 0.5 + 0.5) * ch);
        const key = `${sx},${sy}`;
        if (key !== lastWireScreenPosKey) {
          lastWireScreenPosKey = key;
          cb({ x: sx, y: sy });
        }
      };

      const requestRender = () => {
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = window.requestAnimationFrame(() => {
          renderDirty = false;
          if (hasCamGoal) {
            const dt = isSoftwareGl ? 1 : 0.016;
            const k = isSoftwareGl ? 1 : 1 - Math.exp(-7 * dt);
            camera.position.lerp(camGoalPos, k);
            controls.target.lerp(camGoalTarget, k);
            if (
              camera.position.distanceTo(camGoalPos) < 0.04 &&
              controls.target.distanceTo(camGoalTarget) < 0.04
            ) {
              hasCamGoal = false;
            } else {
              renderDirty = true;
            }
          }
          controls.update();
          renderer.render(scene, camera);
          emitSelectedNodeScreenPos();
          emitSelectedWireScreenPos();
          const done = () => {
            renderBusy = false;
            if (renderDirty) requestRender();
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      };

      controls.addEventListener('change', requestRender);
      controls.addEventListener('start', () => {
        hasCamGoal = false;
      });

      const disposeGroup = (grp: THREE.Group) => {
        while (grp.children.length > 0) {
          const child = grp.children[0];
          grp.remove(child);
          child.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const m = obj as THREE.Mesh;
              m.geometry?.dispose();
              const mats = Array.isArray(m.material) ? m.material : [m.material];
              mats.forEach((mt) => {
                const std = mt as THREE.MeshStandardMaterial;
                if (std?.map) std.map.dispose();
                mt?.dispose();
              });
            }
            if ((obj as THREE.LineSegments).isLineSegments) {
              const ls = obj as THREE.LineSegments;
              ls.geometry?.dispose();
              const mats = Array.isArray(ls.material) ? ls.material : [ls.material];
              mats.forEach((mt) => mt?.dispose());
            }
            if ((obj as THREE.Sprite).isSprite) {
              const sp = obj as THREE.Sprite;
              sp.material.map?.dispose();
              sp.material.dispose();
            }
          });
        }
      };

      let activeDoorPivot: THREE.Group | null = null;
      let activeDoorW = 3;
      let activeDoorH = 3.5;

      const rebuildEnclosure = () => {
        disposeGroup(enclosureGroup);
        const built = buildPanelEnclosure(
          propsRef.current.panelWidthCm,
          propsRef.current.panelHeightCm,
          propsRef.current.showDinRails,
          propsRef.current.showWiringDucts,
          propsRef.current.doorOpen,
          maxAnisotropy
        );
        activeDoorPivot = (built.userData?.doorPivot as THREE.Group) ?? null;
        activeDoorW = typeof built.userData?.doorW === 'number' ? built.userData.doorW : 3;
        activeDoorH = typeof built.userData?.doorH === 'number' ? built.userData.doorH : 3.5;
        enclosureGroup.add(built);
        requestRender();
      };

      const getTerminalWorldPos = (nodeId: string, terminalId: string): THREE.Vector3 | null => {
        const node = propsRef.current.nodes.find((n) => n.id === nodeId);
        if (!node) return null;
        const def = ATS_CATALOG[node.type];
        if (!def || def.mountZone === 'door' || node.mount === 'door') return null;
        const nodeTerms = getNodeTerminals(node);
        const t = nodeTerms.find((x) => x.id === terminalId);
        if (!t) return null;
        return new THREE.Vector3(node.x + t.lx, node.y + t.ly, node.z + t.lz);
      };

      type Box2D = { minX: number; maxX: number; minY: number; maxY: number };

      const segIntersectsBox = (
        ax: number,
        ay: number,
        bx: number,
        by: number,
        box: Box2D
      ): boolean => {
        const steps = 10;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const x = ax + (bx - ax) * t;
          const y = ay + (by - ay) * t;
          if (x > box.minX && x < box.maxX && y > box.minY && y < box.maxY) {
            return true;
          }
        }
        return false;
      };

      const polyHitsBoxes = (pts: [number, number][], boxes: Box2D[]): boolean => {
        for (let i = 0; i < pts.length - 1; i++) {
          const [ax, ay] = pts[i];
          const [bx, by] = pts[i + 1];
          for (const box of boxes) {
            if (segIntersectsBox(ax, ay, bx, by, box)) return true;
          }
        }
        return false;
      };

      const polyLength = (pts: [number, number][]): number => {
        let len = 0;
        for (let i = 0; i < pts.length - 1; i++) {
          len += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        }
        return len;
      };

      const dedupePoints = (pts: THREE.Vector3[]): THREE.Vector3[] => {
        const out: THREE.Vector3[] = [];
        for (const p of pts) {
          if (out.length === 0 || out[out.length - 1].distanceTo(p) > 0.02) {
            out.push(p);
          }
        }
        return out;
      };

      const buildWireCurve = (
        w: AtsWire,
        zBias = 0,
        laneIdx = 0
      ): THREE.CatmullRomCurve3 | null => {
        const p1 = getTerminalWorldPos(w.fromNodeId, w.fromTerminalId);
        const p2 = getTerminalWorldPos(w.toNodeId, w.toTerminalId);
        if (!p1 || !p2) return null;

        const fromNode = propsRef.current.nodes.find((n) => n.id === w.fromNodeId);
        const toNode = propsRef.current.nodes.find((n) => n.id === w.toNodeId);
        const offX = (w.routeOffset ?? 0) * 0.6;
        const offY = (w.routeLift ?? 0) * 0.5;
        const laneShift = ((laneIdx % 7) - 3) * 0.026;
        const baseZ = Math.max(p1.z, p2.z) + 0.08 + laneShift * 0.18 + zBias;
        const mode = w.routeMode ?? 'auto';

        // Direct smooth arch when user explicitly requests it
        if (mode === 'direct') {
          const midX = (p1.x + p2.x) / 2 + offX;
          const midY = (p1.y + p2.y) / 2 + offY;
          const archZ = baseZ + 0.12 + Math.min(0.22, p1.distanceTo(p2) * 0.045);
          return new THREE.CatmullRomCurve3([
            p1,
            new THREE.Vector3(p1.x, (p1.y + midY) / 2, archZ * 0.88),
            new THREE.Vector3(midX, midY, archZ),
            new THREE.Vector3(p2.x, (p2.y + midY) / 2, archZ * 0.88),
            p2,
          ]);
        }

        // Gather obstacle boxes for all other devices (exclude din_rail & the 2 endpoint devices)
        const boxes: Box2D[] = [];
        const pad = 0.1;
        for (const n of propsRef.current.nodes) {
          if (n.type === 'din_rail' || n.id === w.fromNodeId || n.id === w.toNodeId) continue;
          const def = ATS_CATALOG[n.type];
          if (!def) continue;
          boxes.push({
            minX: n.x - def.width / 2 - pad,
            maxX: n.x + def.width / 2 + pad,
            minY: n.y - def.height / 2 - pad,
            maxY: n.y + def.height / 2 + pad,
          });
        }

        const dir1 = !fromNode || p1.y >= fromNode.y ? 1 : -1;
        const dir2 = !toNode || p2.y >= toNode.y ? 1 : -1;
        const exit1Y = p1.y + dir1 * 0.15;
        const exit2Y = p2.y + dir2 * 0.15;

        const halfW = Math.max(1.2, (propsRef.current.panelWidthCm * CM_TO_WORLD) / 2 - 0.18);
        const halfH = Math.max(1.4, (propsRef.current.panelHeightCm * CM_TO_WORLD) / 2 - 0.18);

        let allMinX = Math.min(p1.x, p2.x);
        let allMaxX = Math.max(p1.x, p2.x);
        let allMinY = Math.min(exit1Y, exit2Y);
        let allMaxY = Math.max(exit1Y, exit2Y);
        for (const b of boxes) {
          allMinX = Math.min(allMinX, b.minX);
          allMaxX = Math.max(allMaxX, b.maxX);
          allMinY = Math.min(allMinY, b.minY);
          allMaxY = Math.max(allMaxY, b.maxY);
        }

        const leftCorridor = Math.max(-halfW, Math.min(allMinX - 0.1, -halfW * 0.88)) + laneShift + offX;
        const rightCorridor = Math.min(halfW, Math.max(allMaxX + 0.1, halfW * 0.88)) + laneShift + offX;
        const topCorridor = Math.min(halfH, Math.max(allMaxY + 0.08, Math.max(exit1Y, exit2Y) + 0.18)) + laneShift * 0.6 + offY;
        const botCorridor = Math.max(-halfH, Math.min(allMinY - 0.08, Math.min(exit1Y, exit2Y) - 0.18)) + laneShift * 0.6 + offY;

        const makeSidePath = (sideX: number): [number, number][] => [
          [p1.x, p1.y],
          [p1.x, exit1Y],
          [sideX, exit1Y],
          [sideX, exit2Y],
          [p2.x, exit2Y],
          [p2.x, p2.y],
        ];

        const makeHorizPath = (chanY: number): [number, number][] => [
          [p1.x, p1.y],
          [p1.x, chanY],
          [p2.x, chanY],
          [p2.x, p2.y],
        ];

        // Choose side/top/bottom corridor when forced by user
        let chosen: [number, number][] | null = null;
        if (mode === 'left') {
          chosen = makeSidePath(leftCorridor);
        } else if (mode === 'right') {
          chosen = makeSidePath(rightCorridor);
        } else if (mode === 'top') {
          chosen = makeHorizPath(topCorridor);
        } else if (mode === 'bottom') {
          chosen = makeHorizPath(botCorridor);
        } else {
          // Auto obstacle-avoiding orthogonal routing
          const midY = (exit1Y + exit2Y) / 2 + offY;
          const midX = (p1.x + p2.x) / 2 + offX;
          const candidates: [number, number][][] = [
            // Clean horizontal mid-alley
            [
              [p1.x, p1.y],
              [p1.x, exit1Y],
              [p1.x, midY],
              [p2.x, midY],
              [p2.x, exit2Y],
              [p2.x, p2.y],
            ],
            // Clean vertical mid-alley beside devices
            [
              [p1.x, p1.y],
              [p1.x, exit1Y],
              [midX, exit1Y],
              [midX, exit2Y],
              [p2.x, exit2Y],
              [p2.x, p2.y],
            ],
            // Step around endpoint bounding boxes on their near side
            makeSidePath(leftCorridor),
            makeSidePath(rightCorridor),
            makeHorizPath(topCorridor),
            makeHorizPath(botCorridor),
          ];

          // Also generate tight side lanes directly beside each blocking box's left/right edge
          const nearLeft =
            boxes.length > 0
              ? Math.max(-halfW, Math.min(...boxes.map((b) => b.minX)) - 0.08 + laneShift + offX)
              : leftCorridor;
          const nearRight =
            boxes.length > 0
              ? Math.min(halfW, Math.max(...boxes.map((b) => b.maxX)) + 0.08 + laneShift + offX)
              : rightCorridor;
          candidates.push(makeSidePath(nearLeft), makeSidePath(nearRight));

          // Pick the shortest path that does NOT cross over any other device
          let bestClear: [number, number][] | null = null;
          let bestClearLen = Infinity;
          let bestFallback: [number, number][] = candidates[0];
          let bestFallbackLen = Infinity;

          for (const cand of candidates) {
            const len = polyLength(cand);
            if (!polyHitsBoxes(cand, boxes)) {
              if (len < bestClearLen) {
                bestClearLen = len;
                bestClear = cand;
              }
            }
            if (len < bestFallbackLen) {
              bestFallbackLen = len;
              bestFallback = cand;
            }
          }
          chosen = bestClear ?? bestFallback;
        }

        // Convert 2D polyline to 3D points staying close to the backplate plane
        // Anchor exact terminal coordinates at start/end with short orthogonal exit stubs
        const pts3 = dedupePoints(
          chosen.map(([x, y], i) => {
            if (i === 0) return p1.clone();
            if (i === chosen!.length - 1) return p2.clone();
            return new THREE.Vector3(x, y, baseZ);
          })
        );
        if (pts3.length < 2) return null;
        if (pts3.length >= 2) {
          // Insert subtle perpendicular lift off terminal face so wire enters screw squarely
          const startStub = p1.clone().add(new THREE.Vector3(0, 0, Math.min(0.055, Math.max(0.02, baseZ - p1.z))));
          const endStub = p2.clone().add(new THREE.Vector3(0, 0, Math.min(0.055, Math.max(0.02, baseZ - p2.z))));
          pts3.splice(1, 0, startStub);
          pts3.splice(pts3.length - 1, 0, endStub);
        }
        return new THREE.CatmullRomCurve3(pts3, false, 'centripetal', 0.08);
      };

      const rebuildSceneObjects = () => {
        disposeGroup(nodesGroup);
        disposeGroup(wiresGroup);
        disposeGroup(ghostGroup);
        nodeRigMap.clear();
        wireMeshMap.clear();
        wireMidpointMap.clear();
        rayTargets.length = 0;

        // Remove any previously mounted door node rigs from doorPivot
        if (activeDoorPivot) {
          const prevDoorNodes = activeDoorPivot.getObjectByName('doorNodesContainer');
          if (prevDoorNodes) {
            disposeGroup(prevDoorNodes as THREE.Group);
            activeDoorPivot.remove(prevDoorNodes);
          }
        }
        const doorNodesContainer = new THREE.Group();
        doorNodesContainer.name = 'doorNodesContainer';
        if (activeDoorPivot) {
          activeDoorPivot.add(doorNodesContainer);
        }

        for (const node of propsRef.current.nodes) {
          const def = ATS_CATALOG[node.type];
          if (!def) continue;
          const isDoorNode = def.mountZone === 'door' || node.mount === 'door';
          const rig = buildCompositeDeviceModel(node, maxAnisotropy);
          if (isDoorNode && activeDoorPivot) {
            rig.group.position.set(activeDoorW / 2 + node.x, node.y, 0.055 + def.depth / 2);
            rig.group.userData = { ...rig.group.userData, isDoorNode: true };
            doorNodesContainer.add(rig.group);
          } else {
            nodesGroup.add(rig.group);
          }
          nodeRigMap.set(node.id, rig);
          rayTargets.push(rig.group);
        }

        propsRef.current.wires.forEach((w, idx) => {
          const curve = buildWireCurve(w, ((idx % 5) - 2) * 0.012, idx);
          if (!curve) return;
          const radius = 0.0062 + Math.sqrt(w.mm2) * 0.002;
          const geo = new THREE.TubeGeometry(curve, 28, radius, 6, false);
          const baseColor = w.colorHex ?? ATS_ROLE_COLORS[w.role] ?? '#f97316';
          const mat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(baseColor),
            emissive: new THREE.Color(baseColor),
            emissiveIntensity: 0.03,
            roughness: 0.45,
            metalness: 0.14,
          });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.userData = { wireId: w.id, kind: 'wire' };
          wiresGroup.add(mesh);
          wireMeshMap.set(w.id, mesh);
          wireMidpointMap.set(w.id, curve.getPointAt(0.5));
          rayTargets.push(mesh);

          // Slim invisible hit tube so tapping beside a wire doesn't steal nearby element taps
          const hitGeo = new THREE.TubeGeometry(curve, 24, 0.032, 6, false);
          const hitMat = new THREE.MeshBasicMaterial({
            transparent: true,
            opacity: 0,
            depthWrite: false,
          });
          const hitMesh = new THREE.Mesh(hitGeo, hitMat);
          hitMesh.userData = { wireId: w.id, kind: 'wire' };
          wiresGroup.add(hitMesh);
          rayTargets.push(hitMesh);
        });

        if (propsRef.current.showGhostComparison && propsRef.current.ghostWires.length > 0) {
          propsRef.current.ghostWires.forEach((gw, idx) => {
            const curve = buildWireCurve(gw, 0.05, idx);
            if (!curve) return;
            const geo = new THREE.TubeGeometry(curve, 20, 0.0068, 5, false);
            const mat = new THREE.MeshBasicMaterial({
              color: 0x38bdf8,
              transparent: true,
              opacity: 0.46,
            });
            ghostGroup.add(new THREE.Mesh(geo, mat));
          });
        }

        applySimVisuals();
      };

      const applySimVisuals = () => {
        const {
          simResult: sr,
          isSimRunning: simOn,
          selectedNodeId: selN,
          selectedWireId: selW,
          pendingWireFrom: pf,
          wireMode: wm,
          nodes: curNodes,
          wires: curWires,
        } = propsRef.current;

        const faultNodes = new Set<string>();
        const faultWires = new Set<string>();
        sr.issues.forEach((i) => {
          if (i.severity === 'critical' || i.severity === 'warning') {
            if (i.targetNodeId) faultNodes.add(i.targetNodeId);
            if (i.targetWireId) faultWires.add(i.targetWireId);
          }
        });

        const LAMP_ON_HEX: Record<string, number> = {
          green: 0x22c55e,
          red: 0xef4444,
          yellow: 0xfacc15,
          blue: 0x38bdf8,
        };
        const LAMP_OFF_HEX: Record<string, number> = {
          green: 0x14532d,
          red: 0x450a0a,
          yellow: 0x422006,
          blue: 0x172554,
        };

        for (const node of curNodes) {
          const rig = nodeRigMap.get(node.id);
          if (!rig) continue;
          const def = ATS_CATALOG[node.type];
          const st = sr.nodeStates[node.id];
          const nodeV = Math.max(st?.voltageL1 ?? 0, st?.voltageL2 ?? 0, st?.voltageL3 ?? 0);
          const powered = Boolean(simOn && (st?.energized || nodeV > 0));
          const isTripped = Boolean(st?.tripped);

          rig.beaconMesh.visible = Boolean(simOn && (faultNodes.has(node.id) || st?.hasFault));
          rig.selectionFrame.visible = selN === node.id || draggingNodeId === node.id;
          if (rig.leverMesh) {
            rig.leverMesh.rotation.x = node.closed === false || isTripped ? 0.5 : -0.45;
          }
          if (rig.rotaryKnob) {
            rig.rotaryKnob.rotation.z =
              st?.atsPosition === 'S1' ? -0.72 : st?.atsPosition === 'S2' ? 0.72 : 0;
          }
          if (rig.armatureTab) {
            const baseZ = def.depth / 2 + 0.032;
            rig.armatureTab.position.z =
              simOn && (st?.coilEnergized || st?.energized) ? baseZ - 0.018 : baseZ;
          }

          // Update live LCD screens (strictly OFF/dark until powered!)
          if (rig.screenMesh && rig.screenKind) {
            const screenOn = powered;
            const liveAmps =
              typeof st?.currentAmps === 'number' && st.currentAmps > 0
                ? st.currentAmps
                : sr.totalAmps || 0;
            const liveLabel =
              node.type === 'ats_home_elec'
                ? st?.atsPosition === 'S3'
                  ? 'L3'
                  : st?.atsPosition === 'S2'
                  ? 'L2'
                  : 'L1'
                : node.label;
            const key = `${screenOn}_${Math.round(nodeV)}_${liveAmps.toFixed(1)}_${isTripped}_${liveLabel}`;
            if (key !== rig.lastScreenKey) {
              const mat = rig.screenMesh.material as THREE.MeshStandardMaterial;
              const prevMap = mat.map;
              const nextTex = makeDeviceScreenTexture(
                rig.screenKind,
                {
                  on: screenOn,
                  voltage: nodeV,
                  amps: liveAmps,
                  tripped: isTripped,
                  label: liveLabel,
                },
                maxAnisotropy
              );
              mat.map = nextTex;
              mat.emissiveMap = nextTex;
              mat.emissive.setHex(screenOn ? 0xffffff : 0x000000);
              mat.emissiveIntensity = screenOn ? 0.65 : 0;
              mat.needsUpdate = true;
              if (prevMap && prevMap !== nextTex) prevMap.dispose();
              rig.lastScreenKey = key;
            }
          }

          // Update indicator LEDs & pilot lamps (strictly OFF/dark until powered!)
          rig.ledMeshes.forEach((led, idx) => {
            const mat = led.material as THREE.MeshStandardMaterial;
            if (!mat.emissive) return;
            if (node.type === 'pilot_lamps') {
              const colName = node.lampColor ?? 'green';
              if (powered) {
                const hex = LAMP_ON_HEX[colName] ?? 0x22c55e;
                mat.color.setHex(hex);
                mat.emissive.setHex(hex);
                mat.emissiveIntensity = 1.25;
              } else {
                mat.color.setHex(LAMP_OFF_HEX[colName] ?? 0x14532d);
                mat.emissive.setHex(0x000000);
                mat.emissiveIntensity = 0;
              }
            } else if (node.type === 'ats_home_elec') {
              const activeIdx = st?.atsPosition === 'S3' ? 2 : st?.atsPosition === 'S2' ? 1 : st?.atsPosition === 'S1' ? 0 : -1;
              const on = powered && !isTripped && activeIdx === idx;
              const colors = [0x22c55e, 0xf59e0b, 0x38bdf8];
              mat.color.setHex(on ? colors[idx] ?? 0x22c55e : 0x1f2937);
              mat.emissive.setHex(on ? colors[idx] ?? 0x22c55e : 0x000000);
              mat.emissiveIntensity = on ? 1.25 : 0;
            } else if (node.type === 'energy_meter_3ph') {
              const vArr = [st?.voltageL1 ?? 0, st?.voltageL2 ?? 0, st?.voltageL3 ?? 0];
              const on = simOn && vArr[idx] > 0;
              const colors = [0xef4444, 0xfacc15, 0x38bdf8];
              mat.color.setHex(on ? colors[idx] ?? 0x22c55e : 0x1f2937);
              mat.emissive.setHex(on ? colors[idx] ?? 0x22c55e : 0x000000);
              mat.emissiveIntensity = on ? 1.15 : 0;
            } else if (def.category === 'ats') {
              const on = powered && (idx === 0 ? st?.atsPosition === 'S1' : st?.atsPosition === 'S2');
              mat.color.setHex(on ? (idx === 0 ? 0x22c55e : 0xf59e0b) : 0x1f2937);
              mat.emissive.setHex(on ? (idx === 0 ? 0x22c55e : 0xf59e0b) : 0x000000);
              mat.emissiveIntensity = on ? 1.2 : 0;
            } else if (node.type === 'voltage_protector' || node.type === 'phase_monitor') {
              if (!powered) {
                mat.color.setHex(0x1f2937);
                mat.emissive.setHex(0x000000);
                mat.emissiveIntensity = 0;
              } else if (isTripped) {
                mat.color.setHex(0xef4444);
                mat.emissive.setHex(0xef4444);
                mat.emissiveIntensity = 1.2;
              } else {
                mat.color.setHex(0x22c55e);
                mat.emissive.setHex(0x22c55e);
                mat.emissiveIntensity = 1.1;
              }
            } else if (node.type === 'relay') {
              const coilOn = Boolean(simOn && st?.coilEnergized);
              mat.color.setHex(coilOn ? 0xef4444 : 0x1f2937);
              mat.emissive.setHex(coilOn ? 0xef4444 : 0x000000);
              mat.emissiveIntensity = coilOn ? 1.25 : 0;
            } else {
              if (powered) {
                mat.emissive.setHex(isTripped ? 0xef4444 : 0x22c55e);
                mat.emissiveIntensity = 1.0;
              } else {
                mat.emissive.setHex(0x000000);
                mat.emissiveIntensity = 0;
              }
            }
          });

          rig.terminalMeshes.forEach(({ def: td, dot, collar }) => {
            const mat = dot.material as THREE.MeshStandardMaterial;
            const isPending = pf?.nodeId === node.id && pf?.terminalId === td.id;
            const scale = isPending ? 1.85 : wm ? 1.45 : selN === node.id ? 1.25 : 1.0;
            dot.scale.setScalar(scale);
            collar.scale.setScalar(isPending ? 1.45 : wm ? 1.25 : 1.0);
            mat.emissiveIntensity = isPending ? 1.65 : wm ? 0.85 : 0.22;
          });
        }

        for (const w of curWires) {
          const mesh = wireMeshMap.get(w.id);
          if (!mesh) continue;
          const mat = mesh.material as THREE.MeshStandardMaterial;
          const ws = sr.wireStates[w.id];
          const isSel = selW === w.id;
          const isFault = faultWires.has(w.id);
          if (ws?.heatState === 'short' || isFault) {
            mat.color.setHex(0xef4444);
            mat.emissive.setHex(0xef4444);
            mat.emissiveIntensity = 0.85;
          } else if (ws?.heatState === 'danger') {
            mat.color.setHex(0xdc2626);
            mat.emissive.setHex(0xf97316);
            mat.emissiveIntensity = 0.6;
          } else if (ws?.heatState === 'warm') {
            mat.color.setHex(0xf59e0b);
            mat.emissive.setHex(0xd97706);
            mat.emissiveIntensity = 0.35;
          } else {
            const base = w.colorHex ?? ATS_ROLE_COLORS[w.role] ?? '#f97316';
            mat.color.set(base);
            mat.emissive.set(isSel ? '#38bdf8' : base);
            mat.emissiveIntensity = isSel ? 0.85 : ws?.energized ? 0.24 : 0.04;
          }
        }

        requestRender();
      };

      const applyCameraPreset = (view: AtsCameraView) => {
        const spanH = Math.max(2.6, propsRef.current.panelHeightCm * CM_TO_WORLD);
        const dist = spanH * 1.62;
        hasCamGoal = true;
        camGoalTarget.set(0, 0, 0);
        if (view === 'orbit360') {
          camGoalPos.set(dist * 0.36, dist * 0.14, dist);
        } else if (view === 'front') {
          camGoalPos.set(0, 0, dist * 1.04);
        } else if (view === 'top') {
          camGoalPos.set(0, dist * 0.95, dist * 0.38);
        } else {
          // Close-up straight into the orange backplate & wiring
          camGoalPos.set(0, 0.15, dist * 0.56);
          camGoalTarget.set(0, 0.15, 0.1);
        }
        requestRender();
      };

      const focusPoint = (x: number, y: number, z: number, dist = 2.6) => {
        hasCamGoal = true;
        camGoalTarget.set(x, y, z);
        camGoalPos.set(x + 0.2, y + 0.25, z + dist);
        requestRender();
      };

      const updateTheme = (dark: boolean) => {
        const bg = dark ? 0x131821 : 0xe2e8f0;
        (scene.background as THREE.Color).setHex(bg);
        requestRender();
      };

      const updateOrbitLock = (locked: boolean) => {
        controls.enableRotate = !locked;
        if (locked) hasCamGoal = false;
        requestRender();
      };

      const raycaster = new THREE.Raycaster();
      raycaster.params.Line.threshold = 0.02;
      const pointer = new THREE.Vector2();
      let downPos: { x: number; y: number } | null = null;
      let longPressTimer: number | null = null;
      let longPressDragArmed = false;
      let candidateDragZ = 0.08;
      let dragMoved = false;

      const setPointerFromEvent = (e: PointerEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      };

      const clearLP = () => {
        if (longPressTimer !== null) {
          window.clearTimeout(longPressTimer);
          longPressTimer = null;
        }
      };

      const isObjectChainVisible = (obj: THREE.Object3D): boolean => {
        let cur: THREE.Object3D | null = obj;
        while (cur) {
          if (!cur.visible) return false;
          cur = cur.parent;
        }
        return true;
      };

      const resolveHitData = (obj: THREE.Object3D): Record<string, unknown> | null => {
        let cur: THREE.Object3D | null = obj;
        while (cur) {
          if (cur.userData && cur.userData.kind && cur.userData.kind !== 'preview') {
            return cur.userData;
          }
          cur = cur.parent;
        }
        return null;
      };

      const overlapsOtherNode = (nodeId: string, cx: number, cy: number): boolean => {
        const dragged = propsRef.current.nodes.find((n) => n.id === nodeId);
        if (!dragged || dragged.type === 'din_rail') return false;
        const dDef = ATS_CATALOG[dragged.type];
        if (!dDef) return false;
        const draggedMount = dDef.mountZone === 'door' || dragged.mount === 'door' ? 'door' : 'plate';
        const pad = 0.03;
        for (const other of propsRef.current.nodes) {
          if (other.id === nodeId || other.type === 'din_rail') continue;
          const oDef = ATS_CATALOG[other.type];
          if (!oDef) continue;
          const otherMount = oDef.mountZone === 'door' || other.mount === 'door' ? 'door' : 'plate';
          if (otherMount !== draggedMount) continue;
          const dx = Math.abs(cx - other.x);
          const dy = Math.abs(cy - other.y);
          if (dx < (dDef.width + oDef.width) / 2 + pad && dy < (dDef.height + oDef.height) / 2 + pad) {
            return true;
          }
        }
        return false;
      };

      const findHitWithPoint = (e: PointerEvent): { ud: Record<string, unknown>; point: THREE.Vector3 } | null => {
        setPointerFromEvent(e);
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster
          .intersectObjects(rayTargets, true)
          .filter((h) => isObjectChainVisible(h.object));
        if (hits.length === 0) return null;
        for (const h of hits) {
          const ud = resolveHitData(h.object);
          if (ud?.kind === 'terminal') return { ud, point: h.point.clone() };
        }
        for (const h of hits) {
          const ud = resolveHitData(h.object);
          if (ud?.kind === 'breaker_lever') return { ud, point: h.point.clone() };
        }
        for (const h of hits) {
          const ud = resolveHitData(h.object);
          if (ud?.kind === 'wire') return { ud, point: h.point.clone() };
        }
        for (const h of hits) {
          const ud = resolveHitData(h.object);
          if (ud) return { ud, point: h.point.clone() };
        }
        return null;
      };
      const findHit = (e: PointerEvent) => findHitWithPoint(e)?.ud ?? null;

      const onPointerDown = (e: PointerEvent) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        downPos = { x: e.clientX, y: e.clientY };
        longPressDragArmed = false;
        dragMoved = false;
        clearLP();

        const hit = findHit(e);
        if (!hit) return;

        // Direct drag without selecting when pressing any component while orbit is locked
        if (!propsRef.current.wireMode && hit.kind === 'node' && hit.nodeId) {
          const nid = hit.nodeId as string;
          const node = propsRef.current.nodes.find((n) => n.id === nid);
          const rig = nodeRigMap.get(nid);
          const baseZ = node?.z ?? 0.08;

          if (propsRef.current.orbitLocked) {
            draggingNodeId = nid;
            candidateDragZ = baseZ;
            controls.enabled = false;
            if (rig) {
              rig.group.position.z = baseZ + 0.09;
              requestRender();
            }
            return;
          }

          // Long-press (~260ms) on ANY component lifts it forward so you can drag it WITHOUT selecting it!
          longPressTimer = window.setTimeout(() => {
            longPressDragArmed = true;
            draggingNodeId = nid;
            candidateDragZ = baseZ;
            controls.enabled = false;
            try {
              navigator.vibrate?.(16);
            } catch {
              // ignore
            }
            if (rig) {
              rig.group.position.z = baseZ + 0.09;
              requestRender();
            }
          }, 260);
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        if (!downPos) return;
        const dx = e.clientX - downPos.x;
        const dy = e.clientY - downPos.y;
        if (dx * dx + dy * dy > 64) {
          if (!longPressDragArmed) clearLP();
          dragMoved = true;
        }
        if (draggingNodeId && (dragMoved || longPressDragArmed)) {
          setPointerFromEvent(e);
          raycaster.setFromCamera(pointer, camera);
          if (raycaster.ray.intersectPlane(_dragPlane, _planeHit)) {
            const halfW = Math.max(0.8, (propsRef.current.panelWidthCm * CM_TO_WORLD) / 2 - 0.34);
            const halfH = Math.max(0.9, (propsRef.current.panelHeightCm * CM_TO_WORLD) / 2 - 0.34);
            const clampedX = Math.max(-halfW, Math.min(halfW, _planeHit.x));
            let targetY = Math.max(-halfH, Math.min(halfH, _planeHit.y));
            // Gentle magnetic snap to DIN rail heights when rails are enabled
            if (propsRef.current.showDinRails) {
              const railYs = getDinRailYs(propsRef.current.panelHeightCm);
              for (const ry of railYs) {
                if (Math.abs(targetY - ry) < 0.14) {
                  targetY = ry;
                  break;
                }
              }
            }
            const rig = nodeRigMap.get(draggingNodeId);
            if (rig) {
              const isDoorRig = Boolean(rig.group.userData?.isDoorNode);
              if (isDoorRig && propsRef.current.doorOpen) {
                return;
              }
              if (isDoorRig) {
                const doorHalfW = Math.max(0.6, activeDoorW / 2 - 0.28);
                const doorHalfH = Math.max(0.6, activeDoorH / 2 - 0.28);
                const dxDoor = Math.max(-doorHalfW, Math.min(doorHalfW, _planeHit.x));
                const dyDoor = Math.max(-doorHalfH, Math.min(doorHalfH, _planeHit.y));
                rig.group.position.x = activeDoorW / 2 + dxDoor;
                rig.group.position.y = dyDoor;
                rig.group.position.z = candidateDragZ + 0.04;
                requestRender();
                return;
              }
              const prevX = rig.group.position.x;
              const prevY = rig.group.position.y;
              if (!overlapsOtherNode(draggingNodeId, clampedX, targetY)) {
                rig.group.position.x = clampedX;
                rig.group.position.y = targetY;
              } else if (!overlapsOtherNode(draggingNodeId, clampedX, prevY)) {
                rig.group.position.x = clampedX;
              } else if (!overlapsOtherNode(draggingNodeId, prevX, targetY)) {
                rig.group.position.y = targetY;
              }
              rig.group.position.z = candidateDragZ + 0.09;
              requestRender();
            }
          }
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        clearLP();
        if (draggingNodeId) {
          const nid = draggingNodeId;
          const rig = nodeRigMap.get(nid);
          draggingNodeId = null;
          controls.enabled = true;
          if (rig) {
            rig.group.position.z = candidateDragZ;
          }
          if (dragMoved && rig) {
            const isDoorRig = Boolean(rig.group.userData?.isDoorNode);
            const emitX = isDoorRig ? rig.group.position.x - activeDoorW / 2 : rig.group.position.x;
            propsRef.current.onMoveNode(nid, emitX, rig.group.position.y);
            longPressDragArmed = false;
            downPos = null;
            requestRender();
            return;
          }
          if (longPressDragArmed) {
            longPressDragArmed = false;
            downPos = null;
            requestRender();
            return;
          }
        }
        if (!downPos || dragMoved) {
          downPos = null;
          return;
        }
        downPos = null;

        const hitRes = findHitWithPoint(e);
        if (!hitRes) {
          selectedWireAnchor = null;
          propsRef.current.onSelectNode(null);
          propsRef.current.onSelectWire(null);
          return;
        }
        const hit = hitRes.ud;

        const SWITCHABLE_TYPES = new Set([
          'mcb_1p',
          'mcb_2p',
          'mcb_3p',
          'mccb_3p',
          'rccb_2p',
          'rccb_4p',
          'rcbo_1p',
          'contactor',
          'fuse_holder',
          'selector_switch',
        ]);

        if (hit.kind === 'terminal') {
          propsRef.current.onTapTerminal(hit.nodeId as string, hit.terminalId as string);
        } else if (hit.kind === 'breaker_lever') {
          const nid = hit.nodeId as string;
          propsRef.current.onToggleBreaker(nid);
          propsRef.current.onSelectNode(nid);
        } else if (hit.kind === 'wire') {
          const wid = hit.wireId as string;
          selectedWireAnchor = { wireId: wid, point: hitRes.point };
          propsRef.current.onSelectWire(wid);
          emitSelectedWireScreenPos();
        } else if (hit.kind === 'node') {
          const nid = hit.nodeId as string;
          const node = propsRef.current.nodes.find((n) => n.id === nid);
          if (node && SWITCHABLE_TYPES.has(node.type)) {
            propsRef.current.onToggleBreaker(nid);
          }
          propsRef.current.onSelectNode(nid);
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);

      const onResize = () => {
        if (!mount) return;
        const w = Math.max(200, mount.clientWidth);
        const h = Math.max(200, mount.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      };
      const resizeObs = new ResizeObserver(onResize);
      resizeObs.observe(mount);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      sceneApiRef.current = {
        requestRender,
        rebuildEnclosure,
        rebuildSceneObjects,
        applySimVisuals,
        applyCameraPreset,
        focusPoint,
        capturePng: () => {
          try {
            renderer.render(scene, camera);
            return renderer.domElement.toDataURL('image/png');
          } catch {
            return null;
          }
        },
        updateTheme,
        updateOrbitLock,
      };

      rebuildEnclosure();
      rebuildSceneObjects();
      applyCameraPreset(propsRef.current.cameraView);
      requestRender();

      return () => {
        clearLP();
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        resizeObs.disconnect();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        controls.dispose();
        disposeGroup(enclosureGroup);
        disposeGroup(nodesGroup);
        disposeGroup(wiresGroup);
        disposeGroup(ghostGroup);
        envTex.dispose();
        renderer.dispose();
        sceneApiRef.current = null;
      };
    }, []);

    useEffect(() => {
      sceneApiRef.current?.rebuildEnclosure();
      sceneApiRef.current?.rebuildSceneObjects();
    }, [panelWidthCm, panelHeightCm, showDinRails, showWiringDucts, doorOpen]);

    useEffect(() => {
      sceneApiRef.current?.rebuildSceneObjects();
    }, [nodes, wires, ghostWires, showGhostComparison, panelWidthCm, panelHeightCm]);

    useEffect(() => {
      sceneApiRef.current?.applySimVisuals();
    }, [simResult, isSimRunning, selectedNodeId, selectedWireId, pendingWireFrom, wireMode]);

    useEffect(() => {
      sceneApiRef.current?.applyCameraPreset(cameraView);
    }, [cameraView]);

    useEffect(() => {
      sceneApiRef.current?.updateTheme(isDarkTheme);
    }, [isDarkTheme]);

    useEffect(() => {
      sceneApiRef.current?.updateOrbitLock(orbitLocked);
    }, [orbitLocked]);

    return (
      <div
        ref={containerRef}
        className="w-full h-full overflow-hidden select-none touch-none"
        aria-label="مشهد 360° للوحة التحويل الأوتوماتيكي ATS ذات البليتة البرتقالية"
      />
    );
  }
);

AtsScene3D.displayName = 'AtsScene3D';
