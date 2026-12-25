import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { X, RotateCw, Pause, Plus, Power } from 'lucide-react';
import { ATS_CATALOG } from '../data/atsCatalog';
import type { AtsElementType } from '../types/ats';
import { buildSculptedDeviceGroup } from './atsDevice3DBuilder';

interface AtsPart360ModalProps {
  type: AtsElementType;
  isDarkTheme: boolean;
  onClose: () => void;
  onAddToPanel?: (type: AtsElementType) => void;
}

type AnglePreset = 'iso' | 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

const ANGLE_PRESETS: { id: AnglePreset; labelAr: string; dir: [number, number, number] }[] = [
  { id: 'iso', labelAr: '360°', dir: [0.65, 0.35, 1] },
  { id: 'front', labelAr: 'أمام', dir: [0, 0, 1] },
  { id: 'back', labelAr: 'خلف', dir: [0, 0, -1] },
  { id: 'left', labelAr: 'يسار', dir: [-1, 0, 0] },
  { id: 'right', labelAr: 'يمين', dir: [1, 0, 0] },
  { id: 'top', labelAr: 'أعلى', dir: [0, 1, 0.08] },
  { id: 'bottom', labelAr: 'أسفل', dir: [0, -1, 0.08] },
];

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

export const AtsPart360Modal: React.FC<AtsPart360ModalProps> = ({
  type,
  isDarkTheme,
  onClose,
  onAddToPanel,
}) => {
  const def = ATS_CATALOG[type];
  const mountRef = useRef<HTMLDivElement>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [activeAngle, setActiveAngle] = useState<AnglePreset>('iso');
  const [switchClosed, setSwitchClosed] = useState(true);
  const [hasInteractiveSwitch, setHasInteractiveSwitch] = useState(false);
  const controlsApiRef = useRef<{
    jumpTo: (dir: [number, number, number]) => void;
    setRotate: (v: boolean) => void;
    toggleSwitch: (closed: boolean) => void;
  } | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const isSoftwareGl = detectSoftwareGl();

    const width = Math.max(240, mount.clientWidth || 340);
    const height = Math.max(240, mount.clientHeight || 300);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      mount.innerHTML =
        '<div dir="rtl" style="height:100%;display:flex;align-items:center;justify-content:center;padding:16px;text-align:center;font-size:13px;font-weight:700;color:#cbd5e1;">تعذّر تشغيل العرض ثلاثي الأبعاد على هذا المتصفح — جرّب تفعيل WebGL أو تحديث المتصفح.</div>';
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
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
    scene.background = new THREE.Color(isDarkTheme ? 0x0f172a : 0xf1f5f9);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    const maxDim = Math.max(def.width, def.height, def.depth, 0.45);
    const scaleFactor = 1.15 / maxDim;
    const dist = 2.65;
    camera.position.set(dist * 0.55, dist * 0.3, dist);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.autoRotate = !isSoftwareGl;
    controls.autoRotateSpeed = 2.2;
    controls.minDistance = 1.15;
    controls.maxDistance = 5.5;
    controls.enablePan = false;
    controls.target.set(0, 0, 0);

    // 3-point studio lighting rig
    scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 1.0));
    const key = new THREE.DirectionalLight(0xfff7ed, 1.5);
    key.position.set(3.5, 4.5, 5);
    key.castShadow = !isSoftwareGl;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xbae6fd, 0.75);
    fill.position.set(-4, 2, 2.5);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffffff, 0.65);
    rim.position.set(0, 2.5, -4);
    scene.add(rim);

    // Subtle studio turntable plinth beneath the component
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.05, 0.06, 40),
      new THREE.MeshStandardMaterial({
        color: isDarkTheme ? 0x1e293b : 0xe2e8f0,
        roughness: 0.48,
        metalness: 0.25,
      })
    );
    pedestal.position.y = -0.82;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.012, 8, 48),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.25 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.785;
    scene.add(ring);

    let frameId = 0;
    let disposed = false;
    const renderGoalPos = new THREE.Vector3();
    let hasGoal = false;

    const requestRender = () => {
      if (disposed) return;
      renderer.render(scene, camera);
    };

    const rig = buildSculptedDeviceGroup(
      type,
      {
        w: def.width * scaleFactor,
        h: def.height * scaleFactor,
        d: Math.max(0.18, def.depth) * scaleFactor,
      },
      {
        closed: true,
        ratedAmps: def.defaultAmps,
        powerWatts: def.defaultWatts,
        label: def.nameAr,
      },
      maxAnisotropy
    );
    scene.add(rig.group);
    setHasInteractiveSwitch(Boolean(rig.leverMesh || rig.rotaryKnob));
    setSwitchClosed(true);
    if (rig.leverMesh) rig.leverMesh.rotation.x = -0.45;
    if (rig.rotaryKnob) rig.rotaryKnob.rotation.z = -0.72;

    let autoRotRef = !isSoftwareGl;

    controls.addEventListener('start', () => {
      hasGoal = false;
    });

    controlsApiRef.current = {
      jumpTo: (dir: [number, number, number]) => {
        const v = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize().multiplyScalar(dist);
        renderGoalPos.copy(v);
        hasGoal = true;
        autoRotRef = false;
        controls.autoRotate = false;
        setAutoRotate(false);
        if (isSoftwareGl) {
          camera.position.copy(v);
          controls.update();
          renderer.render(scene, camera);
        }
      },
      setRotate: (v: boolean) => {
        autoRotRef = v && !isSoftwareGl;
        controls.autoRotate = autoRotRef;
        requestRender();
      },
      toggleSwitch: (closed: boolean) => {
        if (rig.leverMesh) {
          rig.leverMesh.rotation.x = closed ? -0.45 : 0.5;
        }
        if (rig.rotaryKnob) {
          rig.rotaryKnob.rotation.z = closed ? -0.72 : 0.72;
        }
        rig.ledMeshes.forEach((led, idx) => {
          const mat = led.material as THREE.MeshStandardMaterial;
          if (!mat?.emissive) return;
          if (def.category === 'ats') {
            mat.emissiveIntensity = (closed ? idx === 0 : idx === 1) ? 1.15 : 0.08;
          } else {
            mat.emissiveIntensity = closed ? 1.0 : 0.1;
          }
        });
        requestRender();
      },
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const animate = () => {
      if (disposed) return;
      if (hasGoal) {
        camera.position.lerp(renderGoalPos, 0.14);
        if (camera.position.distanceTo(renderGoalPos) < 0.03) hasGoal = false;
      }
      controls.update();
      renderer.render(scene, camera);
      if (isSoftwareGl) {
        // Software GL renders on-demand only on user orbit / button click
        return;
      }
      frameId = window.requestAnimationFrame(animate);
    };

    if (isSoftwareGl) {
      controls.addEventListener('change', () => {
        renderer.render(scene, camera);
      });
      afterDraw(() => renderer.render(scene, camera));
    } else {
      animate();
    }

    const onResize = () => {
      if (!mount || disposed) return;
      const w = Math.max(200, mount.clientWidth);
      const h = Math.max(200, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(mount);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      controls.dispose();
      rig.group.traverse((obj) => {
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
      });
      envTex.dispose();
      renderer.dispose();
      controlsApiRef.current = null;
    };
  }, [type, isDarkTheme, def.width, def.height, def.depth, def.defaultAmps, def.defaultWatts, def.nameAr, def.category]);

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${
          isDarkTheme
            ? 'bg-[#131821] border-white/15 text-white'
            : 'bg-white border-slate-300 text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between gap-2 px-3.5 py-2.5 border-b ${
            isDarkTheme ? 'border-white/10' : 'border-slate-200'
          }`}
        >
          <div className="min-w-0">
            <h3 className="text-sm font-black truncate">{def.nameAr}</h3>
            <p className="text-[11px] opacity-70 truncate">{def.enName} — معاينة 360° حقيقية</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {hasInteractiveSwitch && (
              <button
                type="button"
                onClick={() => {
                  const next = !switchClosed;
                  setSwitchClosed(next);
                  controlsApiRef.current?.toggleSwitch(next);
                }}
                aria-label="تجربة تشغيل/إطفاء"
                title="تجربة تشغيل/إطفاء المفتاح"
                className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
                  switchClosed
                    ? 'bg-emerald-600 border-emerald-400 text-white'
                    : 'bg-rose-600 border-rose-400 text-white'
                }`}
              >
                <Power className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const next = !autoRotate;
                setAutoRotate(next);
                controlsApiRef.current?.setRotate(next);
              }}
              aria-label={autoRotate ? 'إيقاف الدوران' : 'دوران تلقائي'}
              title={autoRotate ? 'إيقاف الدوران' : 'دوران تلقائي'}
              className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
                autoRotate
                  ? 'bg-orange-500 border-orange-400 text-white'
                  : isDarkTheme
                  ? 'bg-slate-800 border-white/10 text-slate-200'
                  : 'bg-slate-100 border-slate-300 text-slate-700'
              }`}
            >
              {autoRotate ? <Pause className="w-4 h-4" /> : <RotateCw className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
                isDarkTheme
                  ? 'bg-slate-800 border-white/10 text-slate-200'
                  : 'bg-slate-100 border-slate-300 text-slate-700'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Dedicated 3D WebGL Canvas (zero backdrop-blur over it) */}
        <div ref={mountRef} className="w-full h-72 sm:h-80 relative select-none touch-none" />

        {/* Angle preset buttons (no text overlap over WebGL!) */}
        <div
          className={`flex flex-wrap items-center justify-center gap-1.5 px-3 py-2 border-t ${
            isDarkTheme ? 'border-white/10 bg-[#181f2c]' : 'border-slate-200 bg-slate-50'
          }`}
        >
          {ANGLE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setActiveAngle(p.id);
                controlsApiRef.current?.jumpTo(p.dir);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                activeAngle === p.id
                  ? 'bg-orange-500 border-orange-400 text-white'
                  : isDarkTheme
                  ? 'bg-slate-800 border-white/10 text-slate-200'
                  : 'bg-white border-slate-300 text-slate-700'
              }`}
            >
              {p.labelAr}
            </button>
          ))}
        </div>

        {/* Description & Add action */}
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <p className="opacity-80 leading-snug line-clamp-2 flex-1">{def.descriptionAr}</p>
          {onAddToPanel && (
            <button
              type="button"
              onClick={() => {
                onAddToPanel(type);
                onClose();
              }}
              className="shrink-0 inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold shadow"
            >
              <Plus className="w-4 h-4" />
              إضافة
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
