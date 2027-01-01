import { ComponentType } from '../types/circuit';
import { CATALOG_ITEMS, CATALOG_ITEMS_BY_ID, type CatalogItem } from './catalogManifest';

export interface CatalogImageMeta {
  url: string;
  width: number;
  height: number;
  aspectRatio: number;
}

const mk = (fileName: string, width: number, height: number): CatalogImageMeta => ({
  url: `/assets/aistudio/${fileName}`,
  width,
  height,
  aspectRatio: width / height,
});

export const CATALOG_IMAGES: Record<string, CatalogImageMeta> = {
  // Batch 1 (31 unique items after removing duplicate rccb-4p-dark)
  "voltage_monitoring_relay_3p.png": mk("voltage_monitoring_relay_3p.png", 1024, 1024),
  "ceiling_fan_unit_d3c78ce8.png": mk("ceiling_fan_unit_d3c78ce8.png", 1200, 896),
  "din_start_stop_button_6e1247eb.png": mk("din_start_stop_button_6e1247eb.png", 896, 1200),
  "double_switch_2g_front_5b0a896e.png": mk("double_switch_2g_front_5b0a896e.png", 1024, 1024),
  "electric_cooktop_oven_8da2f1f5.png": mk("electric_cooktop_oven_8da2f1f5.png", 1200, 896),
  "electric_doorbell_e5799ea2.png": mk("electric_doorbell_e5799ea2.png", 1200, 896),
  "evaporative_air_cooler_4df068ab.png": mk("evaporative_air_cooler_4df068ab.png", 896, 1200),
  "exhaust_fan_vent_a8f394ae.png": mk("exhaust_fan_vent_a8f394ae.png", 1024, 1024),
  "hour_meter_din_e8b034a6.png": mk("hour_meter_din_e8b034a6.png", 896, 1200),
  "impulse_relay_230v_7607b5e1.png": mk("impulse_relay_230v_7607b5e1.png", 896, 1200),
  "intermediate_switch_rear_3b37155b.png": mk("intermediate_switch_rear_3b37155b.png", 1024, 1024),
  "iraq_auto_changeover_digital_e63f2874.png": mk("iraq_auto_changeover_digital_e63f2874.png", 1200, 896),
  "iraq_energy_meter_3p_wall_d5a8769b.png": mk("iraq_energy_meter_3p_wall_d5a8769b.png", 896, 1200),
  "led_bulb_lamp_abd91ca7.png": mk("led_bulb_lamp_abd91ca7.png", 896, 1200),
  "mcb_breaker_1pn_slim_98ca5fce.png": mk("mcb_breaker_1pn_slim_98ca5fce.png", 896, 1200),
  "mcb_breaker_3p_12ccc183.png": mk("mcb_breaker_3p_12ccc183.png", 1200, 896),
  "modular_contactor_2p_c4b052bd.png": mk("modular_contactor_2p_c4b052bd.png", 896, 1200),
  "motor_run_capacitor_220e49d5.png": mk("motor_run_capacitor_220e49d5.png", 896, 1200),
  "pilot_lamp_red_l1_62f8afa7.png": mk("pilot_lamp_red_l1_62f8afa7.png", 896, 1200),
  "quartz_heater_tubes_2f18d08b.png": mk("quartz_heater_tubes_2f18d08b.png", 1200, 896),
  "rccb_breaker_4p_ad61ec34.png": mk("rccb_breaker_4p_ad61ec34.png", 1200, 896),
  "refrigerator_fridge_e4a9370f.png": mk("refrigerator_fridge_e4a9370f.png", 896, 1200),
  "room_thermostat_front_4006051b.png": mk("room_thermostat_front_4006051b.png", 1024, 1024),
  "room_thermostat_rear_fef34f52.png": mk("room_thermostat_rear_fef34f52.png", 1024, 1024),
  "single_switch_1g_front_1a94f2dd.png": mk("single_switch_1g_front_1a94f2dd.png", 1024, 1024),
  "spd_surge_protector_3pn_1a8e3519.png": mk("spd_surge_protector_3pn_1a8e3519.png", 1200, 896),
  "split_ac_unit_01fa4563.png": mk("split_ac_unit_01fa4563.png", 1200, 896),
  "tv_sat_socket_front_70c2f872.png": mk("tv_sat_socket_front_70c2f872.png", 1024, 1024),
  "voltage_protector_3p_866aabd6.png": mk("voltage_protector_3p_866aabd6.png", 1200, 896),
  "washing_machine_front_5935dc64.png": mk("washing_machine_front_5935dc64.png", 896, 1200),
  "water_heater_boiler_95ec1aa7.png": mk("water_heater_boiler_95ec1aa7.png", 896, 1200),
  "water_pump_motor_e4cdc07a.png": mk("water_pump_motor_e4cdc07a.png", 1200, 896),

  // Batch 2 (36 new PNGs = 34 unique items, including 2 paired front/rear items)
  "analog_timer_24h_b7a83146.png": mk("analog_timer_24h_b7a83146.png", 896, 1200),
  "auto_0_man_switch_din_c87803a7.png": mk("auto_0_man_switch_din_c87803a7.png", 896, 1200),
  "bell_transformer_230v_3ba9c06f.png": mk("bell_transformer_230v_3ba9c06f.png", 896, 1200),
  "comb_busbar_1p_b9463865.png": mk("comb_busbar_1p_b9463865.png", 1200, 896),
  "comb_busbar_3p_4eb9f360.png": mk("comb_busbar_3p_4eb9f360.png", 1200, 896),
  "current_limit_relay_14275ea2.png": mk("current_limit_relay_14275ea2.png", 896, 1200),
  "current_transformer_ct_e9eac00e.png": mk("current_transformer_ct_e9eac00e.png", 1024, 1024),
  "dc_battery_mccb_125a_eb37fd0d.png": mk("dc_battery_mccb_125a_eb37fd0d.png", 896, 1200),
  "dc_fuse_holder_2p_fdb4e6e7.png": mk("dc_fuse_holder_2p_fdb4e6e7.png", 896, 1200),
  "dc_isolator_switch_pv_e58cc5c7.png": mk("dc_isolator_switch_pv_e58cc5c7.png", 1024, 1024),
  "dc_volt_amp_meter_din_144424e4.png": mk("dc_volt_amp_meter_din_144424e4.png", 896, 1200),
  "din_buzzer_230v_91691198.png": mk("din_buzzer_230v_91691198.png", 896, 1200),
  "din_rail_socket_16a_030f60cb.png": mk("din_rail_socket_16a_030f60cb.png", 896, 1200),
  "earth_leakage_relay_elr_775e6763.png": mk("earth_leakage_relay_elr_775e6763.png", 896, 1200),
  "emergency_stop_button_3dc6aa64.png": mk("emergency_stop_button_3dc6aa64.png", 1024, 1024),
  "freq_volt_meter_hz_63f40fe8.png": mk("freq_volt_meter_hz_63f40fe8.png", 896, 1200),
  "generator_ats_4p_049d8877.png": mk("generator_ats_4p_049d8877.png", 1200, 896),
  "lifepo4_battery_48v_f7473996.png": mk("lifepo4_battery_48v_f7473996.png", 896, 1200),
  "mc4_solar_connectors_109257bf.png": mk("mc4_solar_connectors_109257bf.png", 1200, 896),
  "mcb_breaker_4p_a8143bf6.png": mk("mcb_breaker_4p_a8143bf6.png", 1200, 896),
  "mppt_charge_controller_521e5d61.png": mk("mppt_charge_controller_521e5d61.png", 896, 1200),
  "multifunction_timer_relay_02d198eb.png": mk("multifunction_timer_relay_02d198eb.png", 896, 1200),
  "neutral_earth_busbar_c40bc9f1.png": mk("neutral_earth_busbar_c40bc9f1.png", 1200, 896),
  "power_supply_12v_din_b59d1bee.png": mk("power_supply_12v_din_b59d1bee.png", 896, 1200),
  "relay_socket_8pin_fac41ff2.png": mk("relay_socket_8pin_fac41ff2.png", 896, 1200),
  "shunt_resistor_100a_e5611ace.png": mk("shunt_resistor_100a_e5611ace.png", 1200, 896),
  "solar_inverter_hybrid_6f69f281.png": mk("solar_inverter_hybrid_6f69f281.png", 896, 1200),
  "solar_panel_mono_550w_84e0dd5c.png": mk("solar_panel_mono_550w_84e0dd5c.png", 896, 1200),
  "solid_state_relay_ssr_f1bb3d29.png": mk("solid_state_relay_ssr_f1bb3d29.png", 896, 1200),
  "staircase_timer_switch_0b3ee65b.png": mk("staircase_timer_switch_0b3ee65b.png", 896, 1200),
  "usb_socket_13a_front_f54f611a.png": mk("usb_socket_13a_front_f54f611a.png", 1024, 1024),
  "usb_socket_13a_rear_77de0ff0.png": mk("usb_socket_13a_rear_77de0ff0.png", 1024, 1024),
  "voltage_monitoring_relay_1p_85a7acd0.png": mk("voltage_monitoring_relay_1p_85a7acd0.png", 896, 1200),
  "water_level_relay_230v_441e2558.png": mk("water_level_relay_230v_441e2558.png", 896, 1200),
  "wifi_touch_switch_2g_front_47da8565.png": mk("wifi_touch_switch_2g_front_47da8565.png", 1024, 1024),
  "wifi_touch_switch_2g_rear_638330a1.png": mk("wifi_touch_switch_2g_rear_638330a1.png", 1024, 1024),

  // Batch 3 (Final batch: 48 PNGs — 5 counterparts + 9 paired items + 25 standalone)
  "single_switch_1g_rear_dc85ac45.png": mk("single_switch_1g_rear_dc85ac45.png", 1024, 1024),
  "double_switch_2g_rear_a1fc7b21.png": mk("double_switch_2g_rear_a1fc7b21.png", 1024, 1024),
  "intermediate_switch_front_a1c119c5.png": mk("intermediate_switch_front_a1c119c5.png", 1024, 1024),
  "tv_sat_socket_rear_5d72d3d5.png": mk("tv_sat_socket_rear_5d72d3d5.png", 1024, 1024),
  "two_way_switch_front_cfe07106.png": mk("two_way_switch_front_cfe07106.png", 1024, 1024),
  "two_way_switch_rear_0839aa61.png": mk("two_way_switch_rear_0839aa61.png", 1024, 1024),
  "triple_switch_3g_front_a87ed46f.png": mk("triple_switch_3g_front_a87ed46f.png", 1024, 1024),
  "triple_switch_3g_rear_7de7eb22.png": mk("triple_switch_3g_rear_7de7eb22.png", 1024, 1024),
  "bell_push_switch_front_105145f6.png": mk("bell_push_switch_front_105145f6.png", 1024, 1024),
  "bell_push_switch_rear_c8f1ef00.png": mk("bell_push_switch_rear_c8f1ef00.png", 1024, 1024),
  "dp_heater_switch_45a_front_93940ac3.png": mk("dp_heater_switch_45a_front_93940ac3.png", 1024, 1024),
  "dp_heater_switch_45a_rear_11eb3b78.png": mk("dp_heater_switch_45a_rear_11eb3b78.png", 1024, 1024),
  "dimmer_switch_front_7fdabb1b.png": mk("dimmer_switch_front_7fdabb1b.png", 1024, 1024),
  "dimmer_switch_rear_b57c2d9c.png": mk("dimmer_switch_rear_b57c2d9c.png", 1024, 1024),
  "fan_regulator_front_613d91f4.png": mk("fan_regulator_front_613d91f4.png", 1024, 1024),
  "fan_regulator_rear_5eb3f745.png": mk("fan_regulator_rear_5eb3f745.png", 1024, 1024),
  "socket_13a_front_6136c8b1.png": mk("socket_13a_front_6136c8b1.png", 1024, 1024),
  "socket_13a_rear_d9c8daa4.png": mk("socket_13a_rear_d9c8daa4.png", 1024, 1024),
  "double_socket_13a_front_15d6d646.png": mk("double_socket_13a_front_15d6d646.png", 1200, 896),
  "double_socket_13a_rear_3870c182.png": mk("double_socket_13a_rear_3870c182.png", 1200, 896),
  "rj45_socket_cat6_front_a48278a7.png": mk("rj45_socket_cat6_front_a48278a7.png", 1024, 1024),
  "rj45_socket_cat6_rear_6ccb44ea.png": mk("rj45_socket_cat6_rear_6ccb44ea.png", 1024, 1024),
  "mcb_breaker_1p_8495f789.png": mk("mcb_breaker_1p_8495f789.png", 896, 1200),
  "dc_mcb_breaker_2p_3de4e3d1.png": mk("dc_mcb_breaker_2p_3de4e3d1.png", 896, 1200),
  "mccb_breaker_3p_100a_a7b606b1.png": mk("mccb_breaker_3p_100a_a7b606b1.png", 896, 1200),
  "rccb_breaker_2p_ab86daf7.png": mk("rccb_breaker_2p_ab86daf7.png", 896, 1200),
  "rcbo_breaker_2p_d755297c.png": mk("rcbo_breaker_2p_d755297c.png", 896, 1200),
  "isolator_switch_2p_107a4be0.png": mk("isolator_switch_2p_107a4be0.png", 896, 1200),
  "fuse_holder_1p_6bb90fc1.png": mk("fuse_holder_1p_6bb90fc1.png", 896, 1200),
  "din_terminal_blocks_a65a895b.png": mk("din_terminal_blocks_a65a895b.png", 1200, 896),
  "spd_surge_protector_2p_8623de81.png": mk("spd_surge_protector_2p_8623de81.png", 896, 1200),
  "dc_spd_protector_2p_e1ad6bc2.png": mk("dc_spd_protector_2p_e1ad6bc2.png", 896, 1200),
  "voltage_protector_2p_a724cc50.png": mk("voltage_protector_2p_a724cc50.png", 896, 1200),
  "delay_timer_guard_bdceb401.png": mk("delay_timer_guard_bdceb401.png", 896, 1200),
  "phase_sequence_relay_526b6995.png": mk("phase_sequence_relay_526b6995.png", 896, 1200),
  "thermal_overload_relay_5f1eeb7a.png": mk("thermal_overload_relay_5f1eeb7a.png", 896, 1200),
  "ac_contactor_3p_7e374363.png": mk("ac_contactor_3p_7e374363.png", 896, 1200),
  "digital_timer_switch_9fbaaee9.png": mk("digital_timer_switch_9fbaaee9.png", 896, 1200),
  "pir_motion_sensor_230v_c7bdec8c.png": mk("pir_motion_sensor_230v_c7bdec8c.png", 896, 1200),
  "photocell_sensor_230v_4995f896.png": mk("photocell_sensor_230v_4995f896.png", 896, 1200),
  "pilot_lamp_yellow_l2_8ef44794.png": mk("pilot_lamp_yellow_l2_8ef44794.png", 896, 1200),
  "pilot_lamp_green_l3_7b4adb61.png": mk("pilot_lamp_green_l3_7b4adb61.png", 896, 1200),
  "manual_changeover_switch_2851ffaf.png": mk("manual_changeover_switch_2851ffaf.png", 1200, 896),
  "ats_changeover_2p_37918181.png": mk("ats_changeover_2p_37918181.png", 1200, 896),
  "panel_volt_amp_meter_f90d0958.png": mk("panel_volt_amp_meter_f90d0958.png", 896, 1200),
  "energy_meter_1p_4c0f828b.png": mk("energy_meter_1p_4c0f828b.png", 896, 1200),
  "energy_meter_3p_9f790dd8.png": mk("energy_meter_3p_9f790dd8.png", 1200, 896),
};

export function getCatalogImageMeta(fileName: string | undefined): CatalogImageMeta | undefined {
  if (!fileName) return undefined;
  return CATALOG_IMAGES[fileName];
}

export function getCatalogImageUrl(fileName: string | undefined): string | undefined {
  return getCatalogImageMeta(fileName)?.url;
}

export function getCatalogItemImageUrl(item: CatalogItem, view: 'front' | 'rear' = 'front'): string | undefined {
  const file = view === 'rear' && item.images.length > 1 ? item.images[1] : item.images[0];
  return getCatalogImageUrl(file);
}

export function getCatalogItemImageFile(item: CatalogItem, view: 'front' | 'rear' = 'front'): string {
  return view === 'rear' && item.images.length > 1 ? item.images[1] : item.images[0];
}

export function hasUploadedImage(item: CatalogItem, view: 'front' | 'rear' = 'front'): boolean {
  return Boolean(getCatalogItemImageUrl(item, view));
}

export function getCatalogLibraryStats() {
  const totalItems = CATALOG_ITEMS.length;
  const totalDeclaredImages = CATALOG_ITEMS.reduce((sum, item) => sum + item.images.length, 0);
  const uploadedImages = Object.keys(CATALOG_IMAGES).length;
  const itemsWithFrontImage = CATALOG_ITEMS.filter((item) => hasUploadedImage(item, 'front')).length;
  return { totalItems, totalDeclaredImages, uploadedImages, itemsWithFrontImage };
}

export function mapLegacyCanvasTypeToCatalogId(_type: ComponentType): string {
  return '';
}

const CATALOG_TO_CANVAS_TYPE: Record<string, ComponentType> = {
  // Batch 1
  "mcb-1pn-slim": "lp_25",
  "mcb-3p": "lp_28",
  "rccb-4p-blue": "lp_32",
  "spd-3pn": "lp_29",
  "voltage-protector-3p": "lp_29",
  "voltage-monitoring-relay-3p": "lp_29",
  "modular-contactor-2p": "lp_40",
  "impulse-relay-230v": "lp_40",
  "din-start-stop-button": "lp_45",
  "pilot-lamp-red-l1": "lp_56",
  "room-thermostat": "lp_22",
  "iraq-auto-changeover-digital": "lp_34",
  "hour-meter-din": "lp_34",
  "iraq-energy-meter-3p-wall": "lp_34",
  "single-switch-1g": "lp_01",
  "double-switch-2g": "lp_02",
  "intermediate-switch": "lp_05",
  "tv-sat-socket": "lp_14",
  "led-bulb-lamp": "lp_56",
  "ceiling-fan-unit": "lp_36",
  "exhaust-fan-vent": "lp_36",
  "split-ac-unit": "lp_36",
  "evaporative-air-cooler": "lp_36",
  "water-heater-boiler": "lp_56",
  "quartz-heater-tubes": "lp_56",
  "electric-cooktop-oven": "lp_56",
  "refrigerator-fridge": "lp_36",
  "washing-machine-front": "lp_36",
  "water-pump-motor": "lp_36",
  "electric-doorbell": "lp_56",
  "motor-run-capacitor": "lp_36",

  // Batch 2
  "mcb-breaker-4p": "lp_28",
  "dc-battery-mccb-125a": "lp_28",
  "dc-fuse-holder-2p": "lp_25",
  "current-limit-relay": "lp_29",
  "voltage-monitoring-relay-1p": "lp_29",
  "earth-leakage-relay-elr": "lp_32",
  "staircase-timer-switch": "lp_40",
  "multifunction-timer-relay": "lp_40",
  "analog-timer-24h": "lp_40",
  "water-level-relay-230v": "lp_40",
  "relay-socket-8pin": "lp_40",
  "solid-state-relay-ssr": "lp_40",
  "auto-0-man-switch": "lp_01",
  "emergency-stop-button": "lp_45",
  "din-buzzer-230v": "lp_56",
  "bell-transformer-230v": "lp_34",
  "power-supply-12v-din": "lp_34",
  "generator-ats-4p": "lp_34",
  "freq-volt-meter-hz": "lp_34",
  "dc-volt-amp-meter-din": "lp_34",
  "current-transformer-ct": "lp_34",
  "shunt-resistor-100a": "lp_34",
  "comb-busbar-1p": "lp_25",
  "comb-busbar-3p": "lp_28",
  "neutral-earth-busbar": "lp_25",
  "din-rail-socket-16a": "lp_14",
  "wifi-touch-switch-2g": "lp_02",
  "usb-socket-13a": "lp_14",
  "solar-panel-mono-550w": "lp_34",
  "solar-inverter-hybrid": "lp_34",
  "mppt-charge-controller": "lp_34",
  "lifepo4-battery-48v": "lp_34",
  "dc-isolator-switch-pv": "lp_28",
  "mc4-solar-connectors": "lp_14",

  // Batch 3
  "mcb-breaker-1p": "lp_25",
  "dc-mcb-breaker-2p": "lp_25",
  "mccb-breaker-3p-100a": "lp_28",
  "rccb-breaker-2p": "lp_32",
  "rcbo-breaker-2p": "lp_32",
  "isolator-switch-2p": "lp_25",
  "fuse-holder-1p": "lp_25",
  "din-terminal-blocks": "lp_25",
  "spd-surge-protector-2p": "lp_29",
  "dc-spd-protector-2p": "lp_29",
  "voltage-protector-2p": "lp_29",
  "delay-timer-guard": "lp_29",
  "phase-sequence-relay": "lp_29",
  "thermal-overload-relay": "lp_29",
  "ac-contactor-3p": "lp_40",
  "digital-timer-switch": "lp_40",
  "pir-motion-sensor-230v": "lp_22",
  "photocell-sensor-230v": "lp_22",
  "pilot-lamp-yellow-l2": "lp_56",
  "pilot-lamp-green-l3": "lp_56",
  "manual-changeover-switch": "lp_34",
  "ats-changeover-2p": "lp_34",
  "panel-volt-amp-meter": "lp_34",
  "energy-meter-1p": "lp_34",
  "energy-meter-3p-din": "lp_34",
  "two-way-switch": "lp_01",
  "triple-switch-3g": "lp_02",
  "bell-push-switch": "lp_45",
  "dp-heater-switch-45a": "lp_01",
  "dimmer-switch": "lp_01",
  "fan-regulator": "lp_01",
  "socket-13a": "lp_14",
  "double-socket-13a": "lp_14",
  "rj45-socket-cat6": "lp_14",
};

export function mapCatalogIdToCanvasType(catalogId: string): ComponentType {
  return CATALOG_TO_CANVAS_TYPE[catalogId] ?? 'lp_56';
}

export { CATALOG_ITEMS, CATALOG_ITEMS_BY_ID };
