import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Crosshair,
  Lightbulb,
  Move,
  Plus,
  RotateCcw,
  RotateCw,
  Ruler,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CEILING_ELEMENTS, resolveCeilingElementDef } from '../data/ceilingCatalog';
import { AnyCeilingElementType, CeilingElement, CeilingRoom, CeilingWall, PipePath } from '../types/ceiling';
import { useSubBackHandler } from '../utils/subBackRegistry';

interface Ceiling360ViewerProps {
  room: CeilingRoom;
  walls: CeilingWall[];
  elements: CeilingElement[];
  pipes: PipePath[];
  onUpdateRoomDimensions: (roomId: string, patch: Partial<CeilingRoom>) => void;
  onAddWall: (wall: CeilingWall) => void;
  onDeleteWall: (wallId: string) => void;
  onAddElement?: (el: CeilingElement) => void;
  onUpdateElement?: (elId: string, patch: Partial<CeilingElement>) => void;
  onDeleteElement?: (elId: string) => void;
  onClose: () => void;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const Ceiling360Viewer: React.FC<Ceiling360ViewerProps> = ({
  room,
  walls,
  elements,
  pipes,
  onUpdateRoomDimensions,
  onAddWall,
  onDeleteWall,
  onAddElement,
  onUpdateElement,
  onDeleteElement,
  onClose,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stageSize, setStageSize] = useState({ w: 1280, h: 720 });

  const [yawDeg, setYawDeg] = useState(25);
  const [pitchDeg, setPitchDeg] = useState(34);
  const [fovDeg, setFovDeg] = useState(78);
  const [ceilingHeightM, setCeilingHeightM] = useState(room.heightM ?? 3.2);
  const [autoRotate, setAutoRotate] = useState(false);

  // Selected element state inside 360° (move / resize height / delete)
  const [selectedElId, setSelectedElId] = useState<string | null>(null);
  const [moveElTouchMode, setMoveElTouchMode] = useState(false);
  const projectedElsRef = useRef<{ id: string; sx: number; sy: number; r: number }[]>([]);

  // Collapsible numeric wall editor panel & add equipment drawer inside 360°
  const [showWallPanel, setShowWallPanel] = useState(false);
  const [showDevicePanel, setShowDevicePanel] = useState(false);
  const [newWallName, setNewWallName] = useState('حائط فاصل');
  const [newWallLen, setNewWallLen] = useState(3.5);
  const [newWallHeight, setNewWallHeight] = useState(ceilingHeightM);
  const [newWallOri, setNewWallOri] = useState<'horizontal' | 'vertical'>('horizontal');
  const [newWallX, setNewWallX] = useState(Number((room.xM + 0.5).toFixed(1)));
  const [newWallY, setNewWallY] = useState(Number((room.yM + room.lengthM / 2).toFixed(1)));

  const dragRef = useRef<
    | {
        mode: 'camera';
        startX: number;
        startY: number;
        origYaw: number;
        origPitch: number;
        moved: boolean;
      }
    | {
        mode: 'element';
        elId: string;
        startX: number;
        startY: number;
        origXM: number;
        origYM: number;
        origH: number;
        isWall: boolean;
        moved: boolean;
      }
    | null
  >(null);
  const pinchRef = useRef<{ startDist: number; startFov: number } | null>(null);

  useSubBackHandler(true, () => {
    if (showDevicePanel) {
      setShowDevicePanel(false);
      return true;
    }
    if (showWallPanel) {
      setShowWallPanel(false);
      return true;
    }
    if (selectedElId) {
      setSelectedElId(null);
      setMoveElTouchMode(false);
      return true;
    }
    onClose();
    return true;
  });

  // Full-screen ResizeObserver
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 100 && rect.height > 100) {
        setStageSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keyboard arrow rotation support
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        setAutoRotate(false);
        setYawDeg((y) => (y - 12 + 360) % 360);
      } else if (e.key === 'ArrowRight') {
        setAutoRotate(false);
        setYawDeg((y) => (y + 12) % 360);
      } else if (e.key === 'ArrowUp') {
        setPitchDeg((p) => Math.min(85, p + 8));
      } else if (e.key === 'ArrowDown') {
        setPitchDeg((p) => Math.max(-85, p - 8));
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!autoRotate) return;
    const id = window.setInterval(() => {
      setYawDeg((y) => (y + 0.55) % 360);
    }, 30);
    return () => window.clearInterval(id);
  }, [autoRotate]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = stageSize.w;
    const h = stageSize.h;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const eyeY = 1.5;
    const cx = room.xM + room.widthM / 2;
    const cz = room.yM + room.lengthM / 2;

    const yaw = (yawDeg * Math.PI) / 180;
    const pitch = (pitchDeg * Math.PI) / 180;
    const focal = (Math.max(w, h) / 2) / Math.tan(((fovDeg * Math.PI) / 180) / 2);

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const toCam = (p: Vec3): Vec3 => {
      const dx = p.x - cx;
      const dy = p.y - eyeY;
      const dz = p.z - cz;
      const rx = dx * cosY - dz * sinY;
      const rz1 = dx * sinY + dz * cosY;
      const ry = dy * cosP - rz1 * sinP;
      const rz = dy * sinP + rz1 * cosP;
      return { x: rx, y: ry, z: rz };
    };

    const project = (c: Vec3): { sx: number; sy: number } | null => {
      if (c.z <= 0.12) return null;
      return {
        sx: w / 2 + (c.x / c.z) * focal,
        sy: h / 2 - (c.y / c.z) * focal,
      };
    };

    const drawSegment3D = (
      p1: Vec3,
      p2: Vec3,
      color: string,
      lineWidth = 1.5,
      dashed = false
    ) => {
      let c1 = toCam(p1);
      let c2 = toCam(p2);
      const near = 0.15;
      if (c1.z < near && c2.z < near) return;
      if (c1.z < near) {
        const t = (near - c1.z) / (c2.z - c1.z);
        c1 = {
          x: c1.x + (c2.x - c1.x) * t,
          y: c1.y + (c2.y - c1.y) * t,
          z: near,
        };
      } else if (c2.z < near) {
        const t = (near - c2.z) / (c1.z - c2.z);
        c2 = {
          x: c2.x + (c1.x - c2.x) * t,
          y: c2.y + (c1.y - c2.y) * t,
          z: near,
        };
      }
      const s1 = project(c1);
      const s2 = project(c2);
      if (!s1 || !s2) return;

      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      if (dashed) ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(s1.sx, s1.sy);
      ctx.lineTo(s2.sx, s2.sy);
      ctx.stroke();
      ctx.restore();
    };

    const fillPoly3D = (
      pts: Vec3[],
      fillStyle: string,
      strokeStyle?: string,
      lineWidth = 1.5
    ) => {
      const NEAR = 0.15;
      const camPts = pts.map(toCam);
      const clipped: Vec3[] = [];
      for (let i = 0; i < camPts.length; i++) {
        const curr = camPts[i];
        const prev = camPts[(i + camPts.length - 1) % camPts.length];
        const currIn = curr.z >= NEAR;
        const prevIn = prev.z >= NEAR;
        if (currIn !== prevIn) {
          const t = (NEAR - prev.z) / (curr.z - prev.z);
          clipped.push({
            x: prev.x + (curr.x - prev.x) * t,
            y: prev.y + (curr.y - prev.y) * t,
            z: NEAR,
          });
        }
        if (currIn) clipped.push(curr);
      }
      if (clipped.length < 3) return;

      ctx.save();
      ctx.beginPath();
      let started = false;
      for (const v of clipped) {
        const s = project(v);
        if (!s) continue;
        if (!started) {
          ctx.moveTo(s.sx, s.sy);
          started = true;
        } else {
          ctx.lineTo(s.sx, s.sy);
        }
      }
      if (!started) {
        ctx.restore();
        return;
      }
      ctx.closePath();
      ctx.fillStyle = fillStyle;
      ctx.fill();
      if (strokeStyle) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      }
      ctx.restore();
    };

    // Light architectural backdrop behind interior
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, w, h);

    const x0 = room.xM;
    const x1 = room.xM + room.widthM;
    const z0 = room.yM;
    const z1 = room.yM + room.lengthM;
    const H = ceilingHeightM;

    const cornersFloor: Vec3[] = [
      { x: x0, y: 0, z: z0 },
      { x: x1, y: 0, z: z0 },
      { x: x1, y: 0, z: z1 },
      { x: x0, y: 0, z: z1 },
    ];
    const cornersCeil: Vec3[] = [
      { x: x0, y: H, z: z0 },
      { x: x1, y: H, z: z0 },
      { x: x1, y: H, z: z1 },
      { x: x0, y: H, z: z1 },
    ];

    // 1. Solid Floor (light architectural slate) & Solid Pure White Ceiling
    fillPoly3D(cornersFloor, '#cbd5e1', '#94a3b8', 1.5);
    fillPoly3D(cornersCeil, '#ffffff', '#94a3b8', 1.5);

    // 2. Four Solid White Perimeter Walls (subtle shading between N/S and E/W for 3D depth)
    // North wall (z = z0)
    fillPoly3D(
      [cornersFloor[0], cornersFloor[1], cornersCeil[1], cornersCeil[0]],
      '#f8fafc',
      '#64748b',
      1.5
    );
    // South wall (z = z1)
    fillPoly3D(
      [cornersFloor[2], cornersFloor[3], cornersCeil[3], cornersCeil[2]],
      '#f8fafc',
      '#64748b',
      1.5
    );
    // East wall (x = x1)
    fillPoly3D(
      [cornersFloor[1], cornersFloor[2], cornersCeil[2], cornersCeil[1]],
      '#f1f5f9',
      '#64748b',
      1.5
    );
    // West wall (x = x0)
    fillPoly3D(
      [cornersFloor[3], cornersFloor[0], cornersCeil[0], cornersCeil[3]],
      '#f1f5f9',
      '#64748b',
      1.5
    );

    // 3. Ceiling & Floor 1m Grid Lines (subtle dark lines over white ceiling)
    for (let gx = Math.ceil(x0); gx <= Math.floor(x1); gx++) {
      drawSegment3D({ x: gx, y: H, z: z0 }, { x: gx, y: H, z: z1 }, 'rgba(15, 23, 42, 0.10)', 1);
      drawSegment3D({ x: gx, y: 0, z: z0 }, { x: gx, y: 0, z: z1 }, 'rgba(15, 23, 42, 0.16)', 1);
    }
    for (let gz = Math.ceil(z0); gz <= Math.floor(z1); gz++) {
      drawSegment3D({ x: x0, y: H, z: gz }, { x: x1, y: H, z: gz }, 'rgba(15, 23, 42, 0.10)', 1);
      drawSegment3D({ x: x0, y: 0, z: gz }, { x: x1, y: 0, z: gz }, 'rgba(15, 23, 42, 0.16)', 1);
    }

    // 4. Crisp Structural Room Edges (Ceiling border, floor border, vertical wall corners)
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      drawSegment3D(cornersCeil[i], cornersCeil[next], '#334155', 2.4);
      drawSegment3D(cornersFloor[i], cornersFloor[next], '#475569', 2);
      drawSegment3D(cornersFloor[i], cornersCeil[i], '#64748b', 2);
    }

    // Wall Height Reference Lines (0.35m sockets, 1.2m switches)
    drawSegment3D({ x: x0, y: 0.35, z: z0 }, { x: x1, y: 0.35, z: z0 }, 'rgba(5, 150, 105, 0.32)', 1, true);
    drawSegment3D({ x: x0, y: 1.2, z: z0 }, { x: x1, y: 1.2, z: z0 }, 'rgba(2, 132, 199, 0.32)', 1, true);

    // 5. Custom Partition / Interior Walls (solid white panels sorted back-to-front)
    const sortedWalls = [...walls]
      .map((wall) => {
        const wx0 = wall.xM;
        const wz0 = wall.yM;
        const wx1 = wall.orientation === 'horizontal' ? wall.xM + wall.lengthM : wall.xM;
        const wz1 = wall.orientation === 'vertical' ? wall.yM + wall.lengthM : wall.yM;
        const wh = wall.heightM || H;
        const midCam = toCam({ x: (wx0 + wx1) / 2, y: wh / 2, z: (wz0 + wz1) / 2 });
        return { wall, wx0, wz0, wx1, wz1, wh, distZ: midCam.z };
      })
      .sort((a, b) => b.distZ - a.distZ);

    for (const { wall, wx0, wz0, wx1, wz1, wh } of sortedWalls) {
      fillPoly3D(
        [
          { x: wx0, y: 0, z: wz0 },
          { x: wx1, y: 0, z: wz1 },
          { x: wx1, y: wh, z: wz1 },
          { x: wx0, y: wh, z: wz0 },
        ],
        'rgba(255, 255, 255, 0.94)',
        '#d97706',
        2.2
      );

      const midLabel = project(toCam({ x: (wx0 + wx1) / 2, y: wh * 0.6, z: (wz0 + wz1) / 2 }));
      if (midLabel) {
        const labelStr = `${wall.nameAr} (${wall.lengthM}×${wh}م)`;
        ctx.font = 'bold 12px IBM Plex Sans Arabic, Tajawal, Arial';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.lineWidth = 3.5;
        ctx.strokeText(labelStr, midLabel.sx, midLabel.sy);
        ctx.fillStyle = '#92400e';
        ctx.fillText(labelStr, midLabel.sx, midLabel.sy);
      }
    }

    // 6. Outer Wall Labels (dark high-contrast text on white walls)
    const wallLabels: { pos: Vec3; text: string }[] = [
      { pos: { x: cx, y: H * 0.62, z: z0 }, text: `جدار شمال (${room.widthM}م)` },
      { pos: { x: x1, y: H * 0.62, z: cz }, text: `جدار شرق (${room.lengthM}م)` },
      { pos: { x: cx, y: H * 0.62, z: z1 }, text: `جدار جنوب (${room.widthM}م)` },
      { pos: { x: x0, y: H * 0.62, z: cz }, text: `جدار غرب (${room.lengthM}م)` },
    ];
    for (const wl of wallLabels) {
      const p = project(toCam(wl.pos));
      if (p) {
        ctx.font = 'bold 12px IBM Plex Sans Arabic, Tajawal, Arial';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 3;
        ctx.strokeText(wl.text, p.sx, p.sy);
        ctx.fillStyle = '#334155';
        ctx.fillText(wl.text, p.sx, p.sy);
      }
    }

    // 7. Ceiling Pipe Paths
    for (const pipe of pipes) {
      for (let i = 0; i < pipe.points.length - 1; i++) {
        const a = pipe.points[i];
        const b = pipe.points[i + 1];
        drawSegment3D(
          { x: a.xM, y: H - 0.02, z: a.yM },
          { x: b.xM, y: H - 0.02, z: b.yM },
          pipe.kind === 'power' ? '#dc2626' : '#9333ea',
          3.2,
          pipe.kind === 'signal'
        );
      }
    }

    // 8. Ceiling, Wall Finishing, and Closure Elements
    const sortedEls = [...elements]
      .map((el) => {
        const def = resolveCeilingElementDef(el);
        const isWallStage = def.stage === 'finishing' || def.stage === 'closure';
        const isCeilingDrop =
          el.type === 'power_drop' ||
          el.type === 'sub_board' ||
          el.type === 'main_panel' ||
          el.type === 'ac_pipe';

        let elY = H;
        if (isWallStage) {
          elY = Math.min(H - 0.05, el.mountHeightM ?? def.defaultHeightM ?? 1.2);
        } else if (el.type === 'main_panel' || el.type === 'sub_board') {
          elY = 1.55;
        } else if (isCeilingDrop) {
          elY = H - 0.55;
        }

        const pos: Vec3 = { x: el.xM, y: elY, z: el.yM };
        const cam = toCam(pos);
        return { el, def, pos, cam, isWallMounted: isWallStage || isCeilingDrop };
      })
      .filter((item) => item.cam.z > 0.15)
      .sort((a, b) => b.cam.z - a.cam.z);

    const newProjectedHits: { id: string; sx: number; sy: number; r: number }[] = [];

    for (const { el, def, pos, cam, isWallMounted } of sortedEls) {
      // Draw vertical drop conduit from ceiling down to wall/drop element
      if (isWallMounted && pos.y < H - 0.1) {
        drawSegment3D({ x: el.xM, y: H, z: el.yM }, pos, def.color, 2.2, true);
      }

      // Draw LED profile strip in 3D
      if (el.type === 'profile_led') {
        const halfL = (el.lengthM ?? 3) / 2;
        drawSegment3D(
          { x: el.xM - halfL, y: H - 0.01, z: el.yM },
          { x: el.xM + halfL, y: H - 0.01, z: el.yM },
          '#d97706',
          6
        );
      }

      const scr = project(cam);
      if (!scr) continue;
      const radius = Math.max(9, Math.min(24, (0.28 / cam.z) * focal));
      const isSelected = el.id === selectedElId;
      newProjectedHits.push({ id: el.id, sx: scr.sx, sy: scr.sy, r: radius });

      if (
        el.type === 'lighting_junction' ||
        el.type === 'profile_led' ||
        el.type === 'wall_sconce' ||
        el.type === 'trim_fixture'
      ) {
        const radGrad = ctx.createRadialGradient(scr.sx, scr.sy, 2, scr.sx, scr.sy, radius * 2.5);
        radGrad.addColorStop(0, 'rgba(245, 158, 11, 0.45)');
        radGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = radGrad;
        ctx.beginPath();
        ctx.arc(scr.sx, scr.sy, radius * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      if (isSelected) {
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(scr.sx, scr.sy, radius + 7, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = def.color;
      ctx.strokeStyle = isSelected ? '#ffffff' : '#0f172a';
      ctx.lineWidth = isSelected ? 2.5 : 2;
      ctx.beginPath();
      if (def.stage === 'finishing') {
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(scr.sx - radius, scr.sy - radius, radius * 2, radius * 2, 4);
        } else {
          ctx.rect(scr.sx - radius, scr.sy - radius, radius * 2, radius * 2);
        }
      } else {
        ctx.arc(scr.sx, scr.sy, radius, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.max(8, Math.round(radius * 0.58))}px IBM Plex Sans Arabic, Arial`;
      ctx.textAlign = 'center';
      ctx.fillText(def.shortCode, scr.sx, scr.sy + 3.5);

      const heightTag = def.stage === 'finishing' ? ` (${pos.y.toFixed(2)}م)` : '';
      const elLabel = `${el.label}${heightTag}`;
      ctx.font = 'bold 11px IBM Plex Sans Arabic, Arial';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.lineWidth = 3.5;
      ctx.strokeText(elLabel, scr.sx, scr.sy + radius + 14);
      ctx.fillStyle = '#0f172a';
      ctx.fillText(elLabel, scr.sx, scr.sy + radius + 14);
    }

    projectedElsRef.current = newProjectedHits;

    // Center crosshair
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 9, 0, Math.PI * 2);
    ctx.stroke();
  }, [room, walls, elements, pipes, yawDeg, pitchDeg, fovDeg, ceilingHeightM, stageSize, selectedElId]);

  const handleAddWallSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAddWall({
      id: `wall_${Date.now()}`,
      nameAr: newWallName.trim() || 'حائط',
      xM: Number(newWallX) || 0,
      yM: Number(newWallY) || 0,
      lengthM: Math.max(0.5, Number(newWallLen) || 3),
      orientation: newWallOri,
      heightM: Math.max(1, Number(newWallHeight) || ceilingHeightM),
    });
  };

  const computeTargetCoordsAtView = (elOrType: CeilingElement | AnyCeilingElementType) => {
    const def =
      typeof elOrType === 'string'
        ? resolveCeilingElementDef({ id: '', type: elOrType, xM: 0, yM: 0, label: '' })
        : resolveCeilingElementDef(elOrType);
    const type = typeof elOrType === 'string' ? elOrType : elOrType.type;
    const cx = room.xM + room.widthM / 2;
    const cz = room.yM + room.lengthM / 2;
    const x0 = room.xM;
    const x1 = room.xM + room.widthM;
    const z0 = room.yM;
    const z1 = room.yM + room.lengthM;
    const eyeY = 1.5;

    const yaw = (yawDeg * Math.PI) / 180;
    const pitch = (pitchDeg * Math.PI) / 180;
    const cosP = Math.cos(pitch);
    const vx = cosP * Math.sin(yaw);
    const vy = Math.sin(pitch);
    const vz = cosP * Math.cos(yaw);

    let px = cx;
    let pz = cz;
    const isWallStage =
      def.stage === 'finishing' ||
      type === 'main_panel' ||
      type === 'sub_board' ||
      type === 'ac_pipe';

    if (!isWallStage && vy > 0.12) {
      const t = (ceilingHeightM - eyeY) / vy;
      px = cx + t * vx;
      pz = cz + t * vz;
      px = Math.max(x0 + 0.35, Math.min(x1 - 0.35, px));
      pz = Math.max(z0 + 0.35, Math.min(z1 - 0.35, pz));
    } else if (isWallStage) {
      const hvx = Math.sin(yaw);
      const hvz = Math.cos(yaw);
      const candidates: number[] = [];
      if (Math.abs(hvx) > 0.001) {
        const tx0 = (x0 - cx) / hvx;
        const tx1 = (x1 - cx) / hvx;
        if (tx0 > 0) candidates.push(tx0);
        if (tx1 > 0) candidates.push(tx1);
      }
      if (Math.abs(hvz) > 0.001) {
        const tz0 = (z0 - cz) / hvz;
        const tz1 = (z1 - cz) / hvz;
        if (tz0 > 0) candidates.push(tz0);
        if (tz1 > 0) candidates.push(tz1);
      }
      const bestT = candidates.length > 0 ? Math.min(...candidates) : 2;
      px = Math.max(x0 + 0.05, Math.min(x1 - 0.05, cx + bestT * hvx));
      pz = Math.max(z0 + 0.05, Math.min(z1 - 0.05, cz + bestT * hvz));
    } else {
      px = Math.max(x0 + 0.4, Math.min(x1 - 0.4, cx + Math.sin(yaw) * (room.widthM * 0.25)));
      pz = Math.max(z0 + 0.4, Math.min(z1 - 0.4, cz + Math.cos(yaw) * (room.lengthM * 0.25)));
    }
    return { xM: Number(px.toFixed(2)), yM: Number(pz.toFixed(2)) };
  };

  const handlePlaceDeviceAtView = (type: AnyCeilingElementType) => {
    if (!onAddElement) return;
    const def = resolveCeilingElementDef({ id: '', type, xM: 0, yM: 0, label: '' });
    const target = computeTargetCoordsAtView(type);
    const countSame = elements.filter((el) => el.type === type).length;
    const newId = `el_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    onAddElement({
      id: newId,
      type,
      xM: target.xM,
      yM: target.yM,
      label: `${def.shortCode}${countSame + 1}`,
      lengthM: type === 'profile_led' ? 3 : undefined,
      mountHeightM: def.defaultHeightM,
      stage: def.stage,
    });
    setSelectedElId(newId);
    setShowDevicePanel(false);
  };

  const selectedEl = elements.find((e) => e.id === selectedElId) ?? null;

  const nudgeSelectedEl = (rightStep: number, forwardStep: number) => {
    if (!selectedEl || !onUpdateElement) return;
    const yaw = (yawDeg * Math.PI) / 180;
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const nx = selectedEl.xM + rightStep * rx + forwardStep * fx;
    const nz = selectedEl.yM + rightStep * rz + forwardStep * fz;
    onUpdateElement(selectedEl.id, {
      xM: Number(Math.max(room.xM, Math.min(room.xM + room.widthM, nx)).toFixed(2)),
      yM: Number(Math.max(room.yM, Math.min(room.yM + room.lengthM, nz)).toFixed(2)),
    });
  };

  return (
    <div className="fixed inset-0 z-50 w-screen h-dvh bg-[#e2e8f0] flex flex-col overflow-hidden select-none">
      {/* Compact Icon-First Fullscreen Top HUD */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-1.5 bg-white/95 dark:bg-[#222831]/95 border-b border-blue-200/80 dark:border-[#303947] shrink-0 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <Compass className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
          <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
            {room.nameAr} · {room.widthM}×{room.lengthM}م ({ceilingHeightM.toFixed(1)}م)
          </h3>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onAddElement && (
            <button
              type="button"
              onClick={() => {
                setShowDevicePanel((v) => !v);
                setShowWallPanel(false);
              }}
              title="إضافة أجهزة أو نقاط داخل الغرفة"
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                showDevicePanel
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300'
              }`}
            >
              <Lightbulb className="w-4 h-4" />
              <span className="hidden sm:inline">إضافة جهاز</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowWallPanel((v) => !v);
              setShowDevicePanel(false);
            }}
            title="أبعاد الحوائط وإضافة حائط"
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              showWallPanel
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300'
            }`}
          >
            <Ruler className="w-4 h-4" />
            <span className="hidden sm:inline">الحوائط</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            title="إغلاق المعاينة"
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-red-600 hover:bg-red-500 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Fullscreen 360° Canvas Stage (keeps white room walls & white ceiling inside renderer) */}
      <div ref={stageRef} className="relative flex-1 w-full h-full overflow-hidden touch-none">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            setAutoRotate(false);
            e.currentTarget.setPointerCapture(e.pointerId);
            const rect = e.currentTarget.getBoundingClientRect();
            const px = e.clientX - rect.left;
            const py = e.clientY - rect.top;

            if (moveElTouchMode && selectedEl) {
              const def = resolveCeilingElementDef(selectedEl);
              const isWall = def.stage === 'finishing' || def.stage === 'closure';
              dragRef.current = {
                mode: 'element',
                elId: selectedEl.id,
                startX: e.clientX,
                startY: e.clientY,
                origXM: selectedEl.xM,
                origYM: selectedEl.yM,
                origH: selectedEl.mountHeightM ?? def.defaultHeightM ?? 1.2,
                isWall,
                moved: false,
              };
              return;
            }

            // Hit-test existing projected elements for 1-tap select
            const hit = [...projectedElsRef.current]
              .reverse()
              .find((h) => Math.hypot(h.sx - px, h.sy - py) <= Math.max(22, h.r + 12));

            if (hit) {
              const elObj = elements.find((x) => x.id === hit.id);
              if (elObj && selectedElId === hit.id && onUpdateElement) {
                const def = resolveCeilingElementDef(elObj);
                const isWall = def.stage === 'finishing' || def.stage === 'closure';
                dragRef.current = {
                  mode: 'element',
                  elId: elObj.id,
                  startX: e.clientX,
                  startY: e.clientY,
                  origXM: elObj.xM,
                  origYM: elObj.yM,
                  origH: elObj.mountHeightM ?? def.defaultHeightM ?? 1.2,
                  isWall,
                  moved: false,
                };
                return;
              }
            }

            dragRef.current = {
              mode: 'camera',
              startX: e.clientX,
              startY: e.clientY,
              origYaw: yawDeg,
              origPitch: pitchDeg,
              moved: false,
            };
          }}
          onPointerMove={(e) => {
            if (pinchRef.current) return;
            const d = dragRef.current;
            if (!d) return;
            const dx = e.clientX - d.startX;
            const dy = e.clientY - d.startY;
            if (Math.hypot(dx, dy) > 4) d.moved = true;

            if (d.mode === 'element' && onUpdateElement) {
              const yaw = (yawDeg * Math.PI) / 180;
              const rx = Math.cos(yaw);
              const rz = -Math.sin(yaw);
              const fx = Math.sin(yaw);
              const fz = Math.cos(yaw);
              const stepRight = dx * 0.014;
              const stepForward = -dy * 0.014;
              const nx = d.origXM + stepRight * rx + (d.isWall ? 0 : stepForward * fx);
              const nz = d.origYM + stepRight * rz + (d.isWall ? 0 : stepForward * fz);
              onUpdateElement(d.elId, {
                xM: Number(Math.max(room.xM, Math.min(room.xM + room.widthM, nx)).toFixed(2)),
                yM: Number(Math.max(room.yM, Math.min(room.yM + room.lengthM, nz)).toFixed(2)),
                ...(d.isWall
                  ? {
                      mountHeightM: Number(
                        Math.max(0.15, Math.min(ceilingHeightM - 0.05, d.origH - dy * 0.01)).toFixed(2)
                      ),
                    }
                  : {}),
              });
              return;
            }

            if (d.mode === 'camera') {
              setYawDeg((d.origYaw - dx * 0.28 + 360) % 360);
              setPitchDeg(Math.max(-85, Math.min(85, d.origPitch + dy * 0.24)));
            }
          }}
          onPointerUp={(e) => {
            const d = dragRef.current;
            if (d && d.mode === 'camera' && !d.moved) {
              const rect = e.currentTarget.getBoundingClientRect();
              const px = e.clientX - rect.left;
              const py = e.clientY - rect.top;
              const hit = [...projectedElsRef.current]
                .reverse()
                .find((h) => Math.hypot(h.sx - px, h.sy - py) <= Math.max(24, h.r + 14));
              setSelectedElId(hit ? hit.id : null);
              if (!hit) setMoveElTouchMode(false);
            }
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            dragRef.current = null;
          }}
          onWheel={(e) => {
            setFovDeg((f) => Math.max(35, Math.min(115, f + (e.deltaY > 0 ? 5 : -5))));
          }}
          onTouchStart={(e) => {
            if (e.touches.length === 2) {
              dragRef.current = null;
              const dist = Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
              );
              pinchRef.current = { startDist: Math.max(10, dist), startFov: fovDeg };
            }
          }}
          onTouchMove={(e) => {
            if (e.touches.length === 2 && pinchRef.current) {
              const dist = Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
              );
              const ratio = pinchRef.current.startDist / Math.max(10, dist);
              setFovDeg(Math.max(35, Math.min(115, Math.round(pinchRef.current.startFov * ratio))));
            }
          }}
          onTouchEnd={() => {
            pinchRef.current = null;
          }}
          className={`block w-full h-full ${
            moveElTouchMode ? 'cursor-move' : 'cursor-grab active:cursor-grabbing'
          }`}
        />

        {/* Selected Element Floating Controls in 360° (Move, Snap to Gaze, Height, Delete) */}
        {selectedEl && (
          <div className="absolute bottom-4 right-3 z-30 bg-white/95 dark:bg-[#222831]/95 border border-blue-200 dark:border-[#303947] rounded-2xl p-2.5 shadow-2xl backdrop-blur-sm space-y-2 max-w-[260px]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  style={{ backgroundColor: resolveCeilingElementDef(selectedEl).color }}
                  className="w-6 h-6 rounded-lg text-white font-mono-tech text-[9px] font-extrabold flex items-center justify-center shrink-0"
                >
                  {resolveCeilingElementDef(selectedEl).shortCode}
                </span>
                <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                  {selectedEl.label}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {onDeleteElement && (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteElement(selectedEl.id);
                      setSelectedElId(null);
                      setMoveElTouchMode(false);
                    }}
                    title="إزالة العنصر"
                    className="p-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedElId(null);
                    setMoveElTouchMode(false);
                  }}
                  title="إلغاء التحديد"
                  className="p-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {onUpdateElement && (
              <>
                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => setMoveElTouchMode((m) => !m)}
                    title="سحب وتحريك العنصر مباشرة بالإصبع"
                    className={`flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-bold cursor-pointer ${
                      moveElTouchMode
                        ? 'bg-blue-600 text-white'
                        : 'bg-[#f4f8ff] dark:bg-[#191f28] text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-[#303947]'
                    }`}
                  >
                    <Move className="w-3.5 h-3.5" />
                    <span>{moveElTouchMode ? 'اسحب الآن' : 'تحريك'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const pos = computeTargetCoordsAtView(selectedEl);
                      onUpdateElement(selectedEl.id, pos);
                    }}
                    title="نقل لنقطة النظر"
                    className="p-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1">
                  <button
                    type="button"
                    onClick={() => nudgeSelectedEl(-0.25, 0)}
                    title="تحريك لليسار"
                    className="py-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeSelectedEl(0, 0.25)}
                    title="تحريك للأمام"
                    className="py-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeSelectedEl(0, -0.25)}
                    title="تحريك للخلف"
                    className="py-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeSelectedEl(0.25, 0)}
                    title="تحريك لليمين"
                    className="py-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>

                {(resolveCeilingElementDef(selectedEl).stage === 'finishing' ||
                  resolveCeilingElementDef(selectedEl).stage === 'closure') && (
                  <div className="flex items-center justify-between gap-1.5 text-[11px] font-bold">
                    <span className="text-slate-600 dark:text-slate-300">الارتفاع:</span>
                    <div className="flex items-center gap-1 font-mono-tech">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateElement(selectedEl.id, {
                            mountHeightM: Number(
                              Math.max(
                                0.15,
                                (selectedEl.mountHeightM ??
                                  resolveCeilingElementDef(selectedEl).defaultHeightM ??
                                  1.2) - 0.1
                              ).toFixed(2)
                            ),
                          })
                        }
                        className="px-2 py-0.5 rounded bg-[#f4f8ff] dark:bg-[#191f28] cursor-pointer"
                      >
                        -
                      </button>
                      <span className="text-slate-900 dark:text-white">
                        {(
                          selectedEl.mountHeightM ??
                          resolveCeilingElementDef(selectedEl).defaultHeightM ??
                          1.2
                        ).toFixed(2)}
                        م
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateElement(selectedEl.id, {
                            mountHeightM: Number(
                              Math.min(
                                ceilingHeightM - 0.05,
                                (selectedEl.mountHeightM ??
                                  resolveCeilingElementDef(selectedEl).defaultHeightM ??
                                  1.2) + 0.1
                              ).toFixed(2)
                            ),
                          })
                        }
                        className="px-2 py-0.5 rounded bg-[#f4f8ff] dark:bg-[#191f28] cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Easy Right / Left / Up / Down Directional Pad */}
        <div className="absolute bottom-4 left-4 z-20 flex flex-col items-center gap-1 bg-white/95 dark:bg-[#222831]/95 border border-blue-200 dark:border-[#303947] rounded-2xl p-2 shadow-xl backdrop-blur-sm">
          <button
            type="button"
            onClick={() => {
              setAutoRotate(false);
              setPitchDeg((p) => Math.min(85, p + 10));
            }}
            title="للسقف (أعلى)"
            className="w-9 h-9 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white text-slate-800 dark:text-white flex items-center justify-center cursor-pointer"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setAutoRotate(false);
                setYawDeg((y) => (y + 18) % 360);
              }}
              title="تحريك لليمين"
              className="w-9 h-9 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white text-slate-800 dark:text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setAutoRotate((a) => !a)}
              title="تدوير تلقائي"
              className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer ${
                autoRotate ? 'bg-blue-600 text-white' : 'bg-[#f4f8ff] dark:bg-[#191f28] text-slate-700 dark:text-slate-300 hover:bg-blue-100 dark:hover:bg-[#2a323e]'
              }`}
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setAutoRotate(false);
                setYawDeg((y) => (y - 18 + 360) % 360);
              }}
              title="تحريك لليسار"
              className="w-9 h-9 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white text-slate-800 dark:text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setAutoRotate(false);
              setPitchDeg((p) => Math.max(-85, p - 10));
            }}
            title="للأسفل"
            className="w-9 h-9 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white text-slate-800 dark:text-white flex items-center justify-center cursor-pointer"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>

        {/* Zoom Controls */}
        <div className="absolute bottom-4 left-40 z-20 flex items-center gap-1 bg-white/95 dark:bg-[#222831]/95 border border-blue-200 dark:border-[#303947] rounded-xl p-1 shadow-xl backdrop-blur-sm">
          <button
            type="button"
            onClick={() => setFovDeg((f) => Math.max(35, f - 10))}
            className="p-2 rounded-lg hover:bg-blue-50 dark:hover:bg-[#2a323e] text-slate-800 dark:text-white cursor-pointer"
            title="تكبير"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setFovDeg((f) => Math.min(115, f + 10))}
            className="p-2 rounded-lg hover:bg-blue-50 dark:hover:bg-[#2a323e] text-slate-800 dark:text-white cursor-pointer"
            title="تصغير"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setAutoRotate(false);
              setYawDeg(25);
              setPitchDeg(34);
              setFovDeg(78);
            }}
            className="p-2 rounded-lg hover:bg-blue-50 dark:hover:bg-[#2a323e] text-blue-600 dark:text-blue-400 cursor-pointer"
            title="إعادة ضبط المنظور"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* Floating Add Equipment / Devices Panel in 360° */}
        {showDevicePanel && onAddElement && (
          <div className="absolute top-3 right-3 z-30 w-72 max-w-[calc(100vw-24px)] max-h-[calc(100%-80px)] overflow-y-auto bg-white/95 dark:bg-[#222831]/95 border border-blue-200 dark:border-[#303947] rounded-2xl p-3 space-y-2.5 shadow-2xl backdrop-blur-sm">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                <Plus className="w-4 h-4" />
                <span>إضافة جهاز / نقطة أمامك</span>
              </h4>
              <button
                type="button"
                onClick={() => setShowDevicePanel(false)}
                className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {Object.values(CEILING_ELEMENTS).map((def) => (
                <button
                  key={def.type}
                  type="button"
                  onClick={() => handlePlaceDeviceAtView(def.type)}
                  className="flex items-center gap-1.5 p-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-50 dark:hover:bg-[#2a323e] border border-blue-200/80 dark:border-[#303947] text-right cursor-pointer"
                >
                  <span
                    style={{ backgroundColor: def.color }}
                    className={`w-6 h-6 ${
                      def.stage === 'finishing' ? 'rounded-md' : 'rounded-full'
                    } text-white font-mono-tech text-[9px] font-extrabold flex items-center justify-center shrink-0`}
                  >
                    {def.shortCode}
                  </span>
                  <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 leading-tight truncate">
                    {def.nameAr}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Floating Wall Dimensions & Add Custom Wall Panel */}
        {showWallPanel && (
          <div className="absolute top-3 right-3 z-30 w-84 max-w-[calc(100vw-24px)] max-h-[calc(100%-80px)] overflow-y-auto bg-white/95 dark:bg-[#222831]/95 border border-blue-200 dark:border-[#303947] rounded-2xl p-4 space-y-4 shadow-2xl backdrop-blur-sm">
            <div className="flex items-center justify-between">
              <h4 className="text-xs sm:text-sm font-extrabold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                <Ruler className="w-4 h-4" />
                <span>تعديل أبعاد الحوائط بالأرقام</span>
              </h4>
              <button
                type="button"
                onClick={() => setShowWallPanel(false)}
                className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs font-bold">
              <label className="text-slate-700 dark:text-slate-300">
                شمال/جنوب (م)
                <input
                  type="number"
                  min={0.5}
                  max={100}
                  step="any"
                  value={room.widthM}
                  onChange={(e) =>
                    onUpdateRoomDimensions(room.id, {
                      widthM: Math.max(0.5, Number(e.target.value)),
                    })
                  }
                  className="w-full mt-1 px-2 py-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech"
                />
              </label>
              <label className="text-slate-700 dark:text-slate-300">
                شرق/غرب (م)
                <input
                  type="number"
                  min={0.5}
                  max={100}
                  step="any"
                  value={room.lengthM}
                  onChange={(e) =>
                    onUpdateRoomDimensions(room.id, {
                      lengthM: Math.max(0.5, Number(e.target.value)),
                    })
                  }
                  className="w-full mt-1 px-2 py-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech"
                />
              </label>
              <label className="text-slate-700 dark:text-slate-300">
                ارتفاع السقف (م)
                <input
                  type="number"
                  min={2.2}
                  max={12}
                  step={0.1}
                  value={ceilingHeightM}
                  onChange={(e) => {
                    const hVal = Math.max(2.2, Number(e.target.value));
                    setCeilingHeightM(hVal);
                    onUpdateRoomDimensions(room.id, { heightM: hVal });
                  }}
                  className="w-full mt-1 px-2 py-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech"
                />
              </label>
            </div>

            <form onSubmit={handleAddWallSubmit} className="pt-3 border-t border-blue-200/80 dark:border-[#303947] space-y-2.5">
              <div className="text-xs sm:text-sm font-extrabold text-blue-700 dark:text-blue-300">إضافة حائط جديد بالأرقام</div>
              <input
                type="text"
                value={newWallName}
                onChange={(e) => setNewWallName(e.target.value)}
                placeholder="اسم الحائط (مثلاً: قاطع صالة)"
                className="w-full px-3 py-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs sm:text-sm text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                <label className="text-slate-700 dark:text-slate-300">
                  طول الحائط (م)
                  <input
                    type="number"
                    min={0.5}
                    max={50}
                    step="any"
                    value={newWallLen}
                    onChange={(e) => setNewWallLen(Math.max(0.5, Number(e.target.value)))}
                    className="w-full mt-0.5 px-2 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech"
                  />
                </label>
                <label className="text-slate-700 dark:text-slate-300">
                  ارتفاع الحائط (م)
                  <input
                    type="number"
                    min={1}
                    max={12}
                    step={0.1}
                    value={newWallHeight}
                    onChange={(e) => setNewWallHeight(Math.max(1, Number(e.target.value)))}
                    className="w-full mt-0.5 px-2 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech"
                  />
                </label>
                <label className="text-slate-700 dark:text-slate-300">
                  بداية X (م)
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.25}
                    value={newWallX}
                    onChange={(e) => setNewWallX(Number(e.target.value))}
                    className="w-full mt-0.5 px-2 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech"
                  />
                </label>
                <label className="text-slate-700 dark:text-slate-300">
                  بداية Y (م)
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.25}
                    value={newWallY}
                    onChange={(e) => setNewWallY(Number(e.target.value))}
                    className="w-full mt-0.5 px-2 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setNewWallOri('horizontal')}
                  className={`py-1.5 rounded-xl font-bold cursor-pointer ${
                    newWallOri === 'horizontal' ? 'bg-blue-600 text-white' : 'bg-[#f4f8ff] dark:bg-[#191f28] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  أفقي (يمين-يسار)
                </button>
                <button
                  type="button"
                  onClick={() => setNewWallOri('vertical')}
                  className={`py-1.5 rounded-xl font-bold cursor-pointer ${
                    newWallOri === 'vertical' ? 'bg-blue-600 text-white' : 'bg-[#f4f8ff] dark:bg-[#191f28] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  عمودي (شمال-جنوب)
                </button>
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة الحائط الآن</span>
              </button>
            </form>

            {walls.length > 0 && (
              <div className="pt-2 border-t border-blue-200/80 dark:border-[#303947] space-y-1.5">
                <div className="text-xs font-bold text-slate-600 dark:text-slate-400">الحوائط المضافة ({walls.length}):</div>
                {walls.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between text-xs bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947] px-2.5 py-1.5 rounded-lg"
                  >
                    <span className="text-slate-800 dark:text-slate-200 truncate font-semibold">
                      {w.nameAr} ({w.lengthM}م × {w.heightM}م)
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteWall(w.id)}
                      className="text-red-500 hover:text-red-400 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Quick Angles & Ceiling Height Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-white/95 dark:bg-[#222831] border-t border-blue-200/80 dark:border-[#303947] text-xs sm:text-sm shrink-0 z-20">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { lbl: 'السقف بالكامل', yaw: 20, pitch: 68 },
            { lbl: 'شمال', yaw: 0, pitch: 18 },
            { lbl: 'شرق', yaw: 90, pitch: 18 },
            { lbl: 'جنوب', yaw: 180, pitch: 18 },
            { lbl: 'غرب', yaw: 270, pitch: 18 },
          ].map((v) => (
            <button
              key={v.lbl}
              type="button"
              onClick={() => {
                setAutoRotate(false);
                setYawDeg(v.yaw);
                setPitchDeg(v.pitch);
              }}
              className="px-3 py-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white text-slate-800 dark:text-slate-200 border border-blue-200 dark:border-[#303947] font-bold cursor-pointer transition-colors"
            >
              {v.lbl}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-bold">
          <span>ارتفاع السقف:</span>
          <input
            type="range"
            min={2.6}
            max={6.5}
            step={0.1}
            value={ceilingHeightM}
            onChange={(e) => {
              const hVal = Number(e.target.value);
              setCeilingHeightM(hVal);
              onUpdateRoomDimensions(room.id, { heightM: hVal });
            }}
            className="accent-blue-600 w-28 cursor-pointer"
          />
          <span className="font-mono-tech text-blue-600 dark:text-blue-400">{ceilingHeightM.toFixed(1)}م</span>
        </label>
      </div>
    </div>
  );
};
