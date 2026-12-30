import React, { useState } from 'react';

interface AtsDeviceArtworkProps {
  kind: string;
  photoUrl?: string;
  className?: string;
}

/**
 * Local high-resolution component photographs extracted directly from the user's
 * two attached electrical panel catalogs (100% offline, zero external URLs).
 */
export const ARTWORK_PHOTO_MAP: Record<string, string> = {
  // ATS / Changeover
  ats_2p_cb: '/assets/panel-parts-360/ats_100a/front.png',
  ats_3p_cb: '/assets/panel-parts-360/ats_100a/front.png',
  ats_4p_cb: '/assets/panel-parts-360/ats_100a/front.png',
  ats_3p_contactor: '/assets/panel-parts-360/contactor/front.png',
  ats_4p_contactor: '/assets/panel-parts-360/contactor/front.png',
  ats_home_iq: '/assets/panel-parts-360/ats_100a/front.png',
  ats_home_elec: '/assets/panel-parts-360/voltage_protector/front.png',
  changeover_manual: '/assets/panel-parts-360/changeover_manual/front.png',
  // Breakers & Protection
  mcb_1p: '/assets/panel-parts-360/mcb_1p/front.png',
  mcb_2p: '/assets/panel-parts-360/mcb_2p/front.png',
  mcb_3p: '/assets/panel-parts-360/mcb_2p/front.png',
  mccb_3p: '/assets/panel-parts-360/mccb_3p/front.png',
  rccb_2p: '/assets/panel-parts-360/rccb_2p/front.png',
  rccb_4p: '/assets/panel-parts-360/rccb_2p/front.png',
  rcbo_1p: '/assets/panel-parts-360/rccb_2p/front.png',
  rccb: '/assets/panel-parts-360/rccb_2p/front.png',
  voltage_protector: '/assets/panel-parts-360/voltage_protector/front.png',
  spd_2p: '/assets/panel-parts-360/spd_2p/front.png',
  fuse_holder: '/assets/panel-parts-360/fuse_holder/front.png',
  fuse: '/assets/panel-parts-360/fuse_holder/front.png',
  // Control & Automation
  contactor: '/assets/panel-parts-360/contactor/front.png',
  relay: '/assets/panel-parts/relay_aux.png',
  overload_relay: '/assets/panel-parts/overload_relay.png',
  overload: '/assets/panel-parts/overload_relay.png',
  delay_timer: '/assets/panel-parts-360/delay_timer/front.png',
  control_transformer: '/assets/panel-parts/control_transformer.png',
  selector_switch: '/assets/panel-parts-360/changeover_manual/front.png',
  pilot_lamps: '/assets/panel-parts-360/pilot_lamp/front.png',
  // Meters
  meter_volt: '/assets/panel-parts-360/voltage_protector/front.png',
  meter_amp: '/assets/panel-parts-360/energy_meter/front.png',
  energy_meter: '/assets/panel-parts-360/energy_meter/front.png',
  energy_meter_3ph: '/assets/panel-parts-360/energy_meter/front.png',
  phase_monitor: '/assets/panel-parts/phase_monitor.png',
  phase_relay: '/assets/panel-parts/phase_monitor.png',
  // Busbars
  busbar_l1: '/assets/panel-parts-360/busbar_comb/front.png',
  busbar_l2: '/assets/panel-parts-360/busbar_comb/front.png',
  busbar_l3: '/assets/panel-parts-360/busbar_comb/front.png',
  busbar_n: '/assets/panel-parts-360/busbar_brass/front.png',
  busbar_pe: '/assets/panel-parts-360/busbar_brass/front.png',
  busbar_copper: '/assets/panel-parts-360/busbar_comb/front.png',
  busbar_brass: '/assets/panel-parts-360/busbar_brass/front.png',
  // Accessories & Panel Hardware
  din_rail: '/assets/panel-parts-360/din_rail/iso.png',
  wiring_duct: '/assets/panel-parts-360/wiring_duct/left.png',
  cable_tray: '/assets/panel-parts/cable_tray.png',
  term_single: '/assets/panel-parts/term_single.png',
  term_multi: '/assets/panel-parts/term_multi.png',
  term_neutral: '/assets/panel-parts/term_neutral.png',
  term_earth: '/assets/panel-parts/term_earth.png',
  cable_gland: '/assets/panel-parts/cable_gland.png',
  // Feeders & Sub-panel reference
  grid_source: '/src/assets/images/grid_source_feeder_1798131238021.jpg',
  gen_source: '/src/assets/images/grid_source_feeder_1798131238021.jpg',
  solar_inverter: '/src/assets/images/solar_inverter_source_1798131237372.jpg',
  load_sub_panel: '/assets/panel-parts-360/enclosure/front.png',
};

/**
 * Displays the real extracted photograph for panel components with an automatic
 * fallback to clean procedural SVG artwork if no photo exists or fails to load.
 */
export const AtsDeviceArtwork: React.FC<AtsDeviceArtworkProps> = ({
  kind,
  photoUrl,
  className = 'w-full h-full',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedPhoto = !imgFailed ? photoUrl ?? ARTWORK_PHOTO_MAP[kind] : undefined;

  if (resolvedPhoto) {
    return (
      <div className={`${className} rounded-lg bg-white flex items-center justify-center overflow-hidden p-0.5`}>
        <img
          src={resolvedPhoto}
          alt={kind}
          loading="lazy"
          draggable={false}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  switch (kind) {
    case 'grid_source':
      return (
        <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
          <rect x="10" y="12" width="100" height="66" rx="10" fill="#1e293b" stroke="#f59e0b" strokeWidth="2.5" />
          {[28, 44, 60, 76, 92].map((x, idx) => (
            <g key={x}>
              <rect x={x - 5} y="24" width="10" height="42" rx="2" fill={idx === 0 ? '#dc2626' : idx === 1 ? '#eab308' : idx === 2 ? '#475569' : idx === 3 ? '#0284c7' : '#16a34a'} />
              <circle cx={x} cy="34" r="3" fill="#e2e8f0" />
              <circle cx={x} cy="56" r="3" fill="#e2e8f0" />
            </g>
          ))}
        </svg>
      );
    case 'solar_inverter':
      return (
        <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
          <rect x="22" y="12" width="76" height="66" rx="8" fill="#e2e8f0" stroke="#0284c7" strokeWidth="2.5" />
          <rect x="34" y="24" width="52" height="24" rx="4" fill="#0f172a" />
          <circle cx="48" cy="58" r="4" fill="#22c55e" />
          <circle cx="72" cy="58" r="4" fill="#0ea5e9" />
        </svg>
      );
    case 'load_ac':
      return (
        <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
          <rect x="10" y="20" width="100" height="44" rx="10" fill="#f1f5f9" stroke="#38bdf8" strokeWidth="2.5" />
          <rect x="18" y="48" width="84" height="10" rx="3" fill="#0f172a" />
          <path d="M24 68c2 5 6 8 6 12M48 68c2 5 6 8 6 12M72 68c2 5 6 8 6 12M92 68c2 5 6 8 6 12" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" fill="none" />
          <rect x="78" y="28" width="22" height="10" rx="2" fill="#0f172a" />
          <text x="89" y="36" textAnchor="middle" fill="#38bdf8" fontSize="8" fontWeight="800">22°C</text>
        </svg>
      );
    case 'load_fridge':
      return (
        <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
          <rect x="34" y="8" width="52" height="74" rx="7" fill="#e2e8f0" stroke="#64748b" strokeWidth="2" />
          <line x1="34" y1="34" x2="86" y2="34" stroke="#64748b" strokeWidth="2.5" />
          <rect x="40" y="16" width="4" height="12" rx="2" fill="#334155" />
          <rect x="40" y="42" width="4" height="20" rx="2" fill="#334155" />
        </svg>
      );
    case 'load_pump':
      return (
        <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
          <rect x="20" y="34" width="52" height="34" rx="8" fill="#0284c7" stroke="#bae6fd" strokeWidth="2" />
          <circle cx="80" cy="51" r="18" fill="#0369a1" stroke="#38bdf8" strokeWidth="2.5" />
          <rect x="74" y="16" width="12" height="18" rx="2" fill="#64748b" />
          <rect x="96" y="44" width="16" height="14" rx="2" fill="#64748b" />
          <rect x="22" y="68" width="66" height="8" rx="3" fill="#1e293b" />
        </svg>
      );
    case 'load_lighting':
      return (
        <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
          <circle cx="60" cy="36" r="22" fill="#fef08a" stroke="#f59e0b" strokeWidth="2.5" />
          <rect x="48" y="56" width="24" height="16" rx="4" fill="#64748b" />
          <path d="M52 62h16M52 67h16" stroke="#cbd5e1" strokeWidth="2" />
          <path d="M60 4v6M26 36h6M88 36h6M36 14l4 4M84 14l-4 4" stroke="#facc15" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'load_motor_3ph':
      return (
        <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
          <rect x="20" y="24" width="68" height="44" rx="12" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="2" />
          <path d="M28 32h52M28 40h52M28 48h52M28 56h52" stroke="#1e3a8a" strokeWidth="3" />
          <rect x="88" y="40" width="22" height="12" rx="3" fill="#94a3b8" />
          <rect x="42" y="12" width="22" height="12" rx="2" fill="#1e293b" />
          <rect x="26" y="68" width="54" height="8" rx="2" fill="#1e293b" />
        </svg>
      );
    case 'door_filter':
      return (
        <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
          <rect x="22" y="10" width="76" height="70" rx="8" fill="#cbd5e1" stroke="#475569" strokeWidth="3" />
          {[22, 32, 42, 52, 62, 70].map((y) => (
            <line key={y} x1="30" y1={y} x2="90" y2={y} stroke="#334155" strokeWidth="4" strokeLinecap="round" />
          ))}
        </svg>
      );
    case 'door_fan':
      return (
        <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
          <rect x="22" y="8" width="76" height="74" rx="10" fill="#1e293b" stroke="#38bdf8" strokeWidth="2.5" />
          <circle cx="60" cy="45" r="26" fill="#0f172a" stroke="#64748b" strokeWidth="2.5" />
          <path d="M60 45 L60 22 A14 14 0 0 1 74 34 Z" fill="#38bdf8" />
          <path d="M60 45 L82 54 A14 14 0 0 1 65 65 Z" fill="#38bdf8" />
          <path d="M60 45 L38 56 A14 14 0 0 1 44 35 Z" fill="#38bdf8" />
          <circle cx="60" cy="45" r="6" fill="#cbd5e1" />
        </svg>
      );
    case 'door_lamp':
      return (
        <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
          <circle cx="60" cy="45" r="28" fill="#1e293b" stroke="#94a3b8" strokeWidth="4" />
          <circle cx="60" cy="45" r="19" fill="#22c55e" />
          <circle cx="53" cy="37" r="6" fill="#bbf7d0" opacity="0.7" />
        </svg>
      );
    case 'door_estop':
      return (
        <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
          <rect x="24" y="10" width="72" height="70" rx="8" fill="#facc15" stroke="#854d0e" strokeWidth="2.5" />
          <circle cx="60" cy="45" r="22" fill="#dc2626" stroke="#7f1d1d" strokeWidth="3" />
          <circle cx="54" cy="38" r="5" fill="#fca5a5" opacity="0.6" />
        </svg>
      );
    case 'door_selector':
      return (
        <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
          <circle cx="60" cy="45" r="28" fill="#1e293b" stroke="#cbd5e1" strokeWidth="3" />
          <rect x="54" y="20" width="12" height="50" rx="4" fill="#f8fafc" transform="rotate(-35 60 45)" />
        </svg>
      );
    case 'door_meter':
      return (
        <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
          <rect x="18" y="14" width="84" height="62" rx="8" fill="#0f172a" stroke="#06b6d4" strokeWidth="3" />
          <rect x="28" y="24" width="64" height="24" rx="4" fill="#020617" />
          <text x="60" y="42" textAnchor="middle" fill="#22d3ee" fontSize="15" fontWeight="800" fontFamily="monospace">230V</text>
          <text x="60" y="64" textAnchor="middle" fill="#34d399" fontSize="11" fontWeight="700" fontFamily="monospace">18.4A</text>
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
          <rect x="20" y="14" width="80" height="62" rx="10" fill="#1e293b" stroke="#f97316" strokeWidth="2.5" />
          <text x="60" y="50" textAnchor="middle" fill="#fb923c" fontSize="14" fontWeight="800">ATS</text>
        </svg>
      );
  }
};
