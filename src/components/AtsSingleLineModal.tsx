import React, { useMemo, useRef } from 'react';
import { Download, Share2, X } from 'lucide-react';
import { ATS_CATALOG } from '../data/atsCatalog';
import type { AtsNode, AtsSimResult, AtsWire } from '../types/ats';
import { shareOrDownloadDataUrl } from '../utils/exportHelpers';

interface AtsSingleLineModalProps {
  titleAr: string;
  nodes: AtsNode[];
  wires: AtsWire[];
  simResult: AtsSimResult;
  onClose: () => void;
}

/**
 * Auto-generated Classic Control schematic diagram derived live from the 3D panel graph.
 * Draws horizontal L1/N control bus rails and vertical rungs with standard IEC coils (A1/A2),
 * NO/NC contacts, switches, breakers, changeover blocks, and pilot lamps.
 */
export const AtsSingleLineModal: React.FC<AtsSingleLineModalProps> = ({
  titleAr,
  nodes,
  wires,
  simResult,
  onClose,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);

  const rungs = useMemo(() => {
    const ordered = [...nodes].filter((n) => n.type !== 'din_rail');
    const colW = 108;
    const minW = Math.max(680, ordered.length * colW + 100);
    const hasLive = ordered.some((n) => simResult.nodeStates[n.id]?.energized);

    const items = ordered.map((n, idx) => {
      const x = 78 + idx * colW;
      const st = simResult.nodeStates[n.id];
      const def = ATS_CATALOG[n.type];
      const kind: 'coil' | 'lamp' | 'breaker' | 'selector' | 'ats' | 'meter' | 'source' | 'block' =
        n.type === 'relay' || n.type === 'contactor' || n.type === 'delay_timer'
          ? 'coil'
          : n.type === 'pilot_lamps'
          ? 'lamp'
          : n.type === 'selector_switch'
          ? 'selector'
          : n.type === 'ats_home_elec' || def.category === 'ats'
          ? 'ats'
          : def.category === 'meters'
          ? 'meter'
          : def.category === 'sources'
          ? 'source'
          : def.category === 'protection'
          ? 'breaker'
          : 'block';

      return {
        node: n,
        def,
        x,
        kind,
        energized: Boolean(st?.energized),
        coilOn: Boolean(st?.coilEnergized),
        fault: Boolean(st?.hasFault),
        closed: n.closed !== false && !st?.tripped,
      };
    });

    const wireCount = wires.length;
    return { items, width: minW, hasLive, wireCount };
  }, [nodes, wires, simResult]);

  const exportSvgPng = async (share: boolean) => {
    const svg = svgRef.current;
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    const img = new Image();
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    img.onload = async () => {
      const c = document.createElement('canvas');
      c.width = Math.max(1280, rungs.width * 2);
      c.height = 1040;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      await shareOrDownloadDataUrl(
        c.toDataURL('image/png'),
        `ClassicControl_${Date.now()}.png`,
        `مخطط Classic Control: ${titleAr}`,
        share ? 'share' : 'download'
      );
    };
    img.src = url;
  };

  return (
    <div
      className="fixed inset-0 z-[230] bg-slate-950/75 flex items-center justify-center p-3"
      onClick={onClose}
      dir="rtl"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white dark:bg-[#1e242e] border border-orange-200 dark:border-[#344052] rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
      >
        <div className="p-3 bg-slate-900 text-white flex items-center justify-between gap-2">
          <div className="text-sm font-extrabold truncate">
            مخطط Classic Control — {titleAr}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void exportSvgPng(false)}
              title="حفظ صورة"
              aria-label="حفظ صورة"
              className="w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-500 flex items-center justify-center cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void exportSvgPng(true)}
              title="مشاركة"
              aria-label="مشاركة"
              className="w-9 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="إغلاق"
              aria-label="إغلاق"
              className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 overflow-auto bg-slate-100 dark:bg-[#0f172a]">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${rungs.width} 520`}
            className="w-full h-auto min-w-[600px] rounded-2xl border border-slate-700"
          >
            <rect width={rungs.width} height="520" fill="#0f172a" />
            <text
              x={rungs.width / 2}
              y="32"
              textAnchor="middle"
              fill="#f97316"
              fontSize="16"
              fontWeight="800"
            >
              Classic Control Schematic — {titleAr}
            </text>
            <text
              x={rungs.width / 2}
              y="52"
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="11"
              fontWeight="600"
            >
              ({rungs.items.length} عناصر · {rungs.wireCount} أسلاك موصولة)
            </text>

            {/* Top control phase busbar (L1) */}
            <line
              x1="36"
              y1="88"
              x2={rungs.width - 36}
              y2="88"
              stroke={rungs.hasLive ? '#f59e0b' : '#ef4444'}
              strokeWidth="4"
            />
            <text x="16" y="92" fill="#f59e0b" fontSize="13" fontWeight="900" fontFamily="monospace">
              L
            </text>

            {/* Bottom neutral busbar (N) */}
            <line
              x1="36"
              y1="448"
              x2={rungs.width - 36}
              y2="448"
              stroke="#3b82f6"
              strokeWidth="4"
            />
            <text x="16" y="452" fill="#60a5fa" fontSize="13" fontWeight="900" fontFamily="monospace">
              N
            </text>

            {/* Vertical Classic Control rungs */}
            {rungs.items.map((item) => {
              const stroke = item.fault
                ? '#ef4444'
                : item.energized || item.coilOn
                ? '#22c55e'
                : '#94a3b8';
              const { x, node, def } = item;

              return (
                <g key={node.id}>
                  {/* Top vertical wire from L */}
                  <line x1={x} y1="88" x2={x} y2="178" stroke={stroke} strokeWidth="2.5" />
                  <circle cx={x} cy="88" r="4" fill="#f59e0b" />

                  {/* Bottom vertical wire to N */}
                  <line x1={x} y1="366" x2={x} y2="448" stroke="#60a5fa" strokeWidth="2.5" />
                  <circle cx={x} cy="448" r="4" fill="#3b82f6" />

                  {/* Upper NO/NC or switch contact representation */}
                  <line x1={x} y1="178" x2={x} y2="210" stroke={stroke} strokeWidth="2.5" />
                  {item.kind === 'breaker' || item.kind === 'selector' ? (
                    <>
                      <circle cx={x} cy="210" r="3" fill={stroke} />
                      <line
                        x1={x}
                        y1="210"
                        x2={item.closed ? x : x + 16}
                        y2="246"
                        stroke={stroke}
                        strokeWidth="3"
                      />
                      <circle cx={x} cy="248" r="3" fill={stroke} />
                      <text x={x + 14} y="232" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace">
                        {item.kind === 'selector' ? 'COM/AUTO' : 'MCB'}
                      </text>
                    </>
                  ) : (
                    <>
                      {/* Parallel contact plates */}
                      <line x1={x - 12} y1="224" x2={x + 12} y2="224" stroke={stroke} strokeWidth="2.5" />
                      <line x1={x - 12} y1="234" x2={x + 12} y2="234" stroke={stroke} strokeWidth="2.5" />
                      <line x1={x} y1="210" x2={x} y2="224" stroke={stroke} strokeWidth="2.5" />
                      <line x1={x} y1="234" x2={x} y2="248" stroke={stroke} strokeWidth="2.5" />
                    </>
                  )}
                  <line x1={x} y1="248" x2={x} y2="296" stroke={stroke} strokeWidth="2.5" />

                  {/* Main Classic Control symbol */}
                  {item.kind === 'coil' ? (
                    <g>
                      <rect
                        x={x - 24}
                        y="296"
                        width="48"
                        height="44"
                        rx="4"
                        fill={item.coilOn ? '#14532d' : '#1e293b'}
                        stroke={stroke}
                        strokeWidth="2.8"
                      />
                      <text x={x} y="322" textAnchor="middle" fill="#f8fafc" fontSize="11" fontWeight="900" fontFamily="monospace">
                        {node.type === 'relay' ? 'K' : node.type === 'delay_timer' ? 'T' : 'KM'}
                      </text>
                      <text x={x - 32} y="303" textAnchor="end" fill="#fbbf24" fontSize="9" fontFamily="monospace">
                        A1
                      </text>
                      <text x={x - 32} y="340" textAnchor="end" fill="#60a5fa" fontSize="9" fontFamily="monospace">
                        A2
                      </text>
                    </g>
                  ) : item.kind === 'lamp' ? (
                    <g>
                      <circle
                        cx={x}
                        cy="318"
                        r="21"
                        fill={item.energized ? '#14532d' : '#1e293b'}
                        stroke={stroke}
                        strokeWidth="2.8"
                      />
                      <line x1={x - 14} y1="304" x2={x + 14} y2="332" stroke={stroke} strokeWidth="2.4" />
                      <line x1={x + 14} y1="304" x2={x - 14} y2="332" stroke={stroke} strokeWidth="2.4" />
                    </g>
                  ) : (
                    <g>
                      <rect
                        x={x - 36}
                        y="294"
                        width="72"
                        height="48"
                        rx="8"
                        fill="#1e293b"
                        stroke={stroke}
                        strokeWidth="2.6"
                      />
                      <text x={x} y="314" textAnchor="middle" fill="#f8fafc" fontSize="10" fontWeight="800" fontFamily="monospace">
                        {def.shortCode}
                      </text>
                      <text x={x} y="330" textAnchor="middle" fill="#38bdf8" fontSize="9" fontFamily="monospace">
                        {node.ratedAmps ? `${node.ratedAmps}A` : node.voltage ? `${node.voltage}V` : 'CTRL'}
                      </text>
                    </g>
                  )}

                  <line x1={x} y1="342" x2={x} y2="366" stroke={stroke} strokeWidth="2.5" />

                  {/* Rung footer caption */}
                  <text x={x} y="476" textAnchor="middle" fill="#f8fafc" fontSize="10.5" fontWeight="800">
                    {node.label.slice(0, 14)}
                  </text>
                  <text x={x} y="494" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="monospace">
                    {item.kind === 'coil' ? '13/14 · A1/A2' : item.kind === 'selector' ? 'COM/MAN/AUTO' : def.shortCode}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
};
