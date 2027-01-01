/**
 * Measured percentage positions [x%, y%] of real brass screws / terminals on each
 * uploaded device image, so wires on the canvas snap accurately onto the photo.
 */
export interface HomeTerminalPoint {
  id: string;
  label: string;
  xPct: number;
  yPct: number;
  role: 'line' | 'neutral' | 'earth' | 'coil' | 'load';
}

export const HOME_DEVICE_TERMINALS: Record<string, HomeTerminalPoint[]> = {
  "mcb-1pn-slim": [
    { id: "L_in", label: "L IN", xPct: 44.98, yPct: 18.21, role: "line" },
    { id: "N_in", label: "N IN", xPct: 55.8, yPct: 18.29, role: "neutral" },
    { id: "L_out", label: "L OUT", xPct: 44.75, yPct: 81.63, role: "line" },
    { id: "N_out", label: "N OUT", xPct: 55.58, yPct: 81.63, role: "neutral" },
  ],
  "mcb-3p": [
    { id: "L1", label: "1/L1", xPct: 33.63, yPct: 15.74, role: "line" },
    { id: "L2", label: "3/L2", xPct: 50.0, yPct: 15.57, role: "line" },
    { id: "L3", label: "5/L3", xPct: 66.38, yPct: 15.63, role: "line" },
    { id: "T1", label: "2/T1", xPct: 33.5, yPct: 84.71, role: "load" },
    { id: "T2", label: "4/T2", xPct: 50.0, yPct: 84.65, role: "load" },
    { id: "T3", label: "6/T3", xPct: 66.54, yPct: 84.65, role: "load" },
  ],
  "rccb-4p-blue": [
    { id: "1", label: "1", xPct: 32.58, yPct: 23.21, role: "line" },
    { id: "3", label: "3", xPct: 44.21, yPct: 23.27, role: "line" },
    { id: "5", label: "5", xPct: 56.13, yPct: 23.21, role: "line" },
    { id: "N_in", label: "N", xPct: 67.8, yPct: 23.21, role: "neutral" },
    { id: "2", label: "2", xPct: 32.67, yPct: 78.79, role: "load" },
    { id: "4", label: "4", xPct: 44.33, yPct: 78.85, role: "load" },
    { id: "6", label: "6", xPct: 55.96, yPct: 78.74, role: "load" },
    { id: "N_out", label: "N", xPct: 67.8, yPct: 78.85, role: "neutral" },
  ],
  "spd-3pn": [
    { id: "L1", label: "L1", xPct: 33.46, yPct: 19.27, role: "line" },
    { id: "L2", label: "L2", xPct: 44.98, yPct: 19.23, role: "line" },
    { id: "L3", label: "L3", xPct: 55.96, yPct: 19.35, role: "line" },
    { id: "N", label: "N", xPct: 67.13, yPct: 19.19, role: "neutral" },
    { id: "PE", label: "PE", xPct: 55.9, yPct: 83.2, role: "earth" },
  ],
  "voltage-protector-3p": [
    { id: "L1_in", label: "L1 IN", xPct: 37.06, yPct: 17.49, role: "line" },
    { id: "L2_in", label: "L2 IN", xPct: 45.84, yPct: 17.48, role: "line" },
    { id: "L3_in", label: "L3 IN", xPct: 54.48, yPct: 17.61, role: "line" },
    { id: "N_in", label: "N IN", xPct: 62.98, yPct: 17.27, role: "neutral" },
    { id: "L1_out", label: "L1 OUT", xPct: 37.13, yPct: 84.07, role: "load" },
    { id: "L2_out", label: "L2 OUT", xPct: 45.8, yPct: 84.75, role: "load" },
    { id: "L3_out", label: "L3 OUT", xPct: 54.22, yPct: 84.61, role: "load" },
    { id: "N_out", label: "N OUT", xPct: 63.1, yPct: 84.44, role: "neutral" },
  ],
  "voltage-monitoring-relay-3p": [
    { id: "L1", label: "L1", xPct: 35.5, yPct: 20.4, role: "line" },
    { id: "L2", label: "L2", xPct: 45.2, yPct: 20.4, role: "line" },
    { id: "L3", label: "L3", xPct: 54.8, yPct: 20.4, role: "line" },
    { id: "N", label: "N", xPct: 64.5, yPct: 20.4, role: "neutral" },
    { id: "11", label: "11(COM)", xPct: 35.4, yPct: 81.8, role: "coil" },
    { id: "12", label: "12(NC)", xPct: 50.0, yPct: 81.8, role: "coil" },
    { id: "14", label: "14(NO)", xPct: 64.5, yPct: 81.8, role: "coil" },
  ],
  "modular-contactor-2p": [
    { id: "A1", label: "A1", xPct: 40.96, yPct: 20.96, role: "coil" },
    { id: "1", label: "1", xPct: 50.28, yPct: 21.33, role: "line" },
    { id: "3", label: "3", xPct: 59.71, yPct: 21.08, role: "line" },
    { id: "A2", label: "A2", xPct: 41.18, yPct: 79.42, role: "coil" },
    { id: "2", label: "2", xPct: 50.33, yPct: 79.33, role: "load" },
    { id: "4", label: "4", xPct: 59.6, yPct: 79.29, role: "load" },
  ],
  "impulse-relay-230v": [
    { id: "1", label: "1", xPct: 42.58, yPct: 14.67, role: "line" },
    { id: "A1", label: "A1", xPct: 57.31, yPct: 14.71, role: "coil" },
    { id: "2", label: "2", xPct: 42.24, yPct: 85.08, role: "load" },
    { id: "A2", label: "A2", xPct: 57.37, yPct: 85.08, role: "coil" },
  ],
  "din-start-stop-button": [
    { id: "13", label: "13 NO", xPct: 42.58, yPct: 16.33, role: "coil" },
    { id: "14", label: "14 NO", xPct: 57.48, yPct: 16.71, role: "coil" },
    { id: "11", label: "11 NC", xPct: 42.69, yPct: 83.58, role: "coil" },
    { id: "12", label: "12 NC", xPct: 57.7, yPct: 83.58, role: "coil" },
  ],
  "pilot-lamp-red-l1": [
    { id: "L1", label: "L1", xPct: 50.56, yPct: 16.08, role: "line" },
    { id: "N", label: "N", xPct: 50.73, yPct: 85.33, role: "neutral" },
  ],
  "iraq-auto-changeover-digital": [
    { id: "L1_in", label: "L1 IN", xPct: 27.17, yPct: 79.78, role: "line" },
    { id: "N1_in", label: "N1 IN", xPct: 36.5, yPct: 79.6, role: "neutral" },
    { id: "L2_in", label: "L2 IN", xPct: 45.73, yPct: 79.69, role: "line" },
    { id: "N2_in", label: "N2 IN", xPct: 54.98, yPct: 79.75, role: "neutral" },
    { id: "L_out", label: "L OUT", xPct: 63.84, yPct: 79.62, role: "load" },
    { id: "N_out", label: "N OUT", xPct: 73.05, yPct: 79.69, role: "neutral" },
  ],
  "hour-meter-din": [
    { id: "L", label: "L", xPct: 29.63, yPct: 17.31, role: "line" },
    { id: "N", label: "N", xPct: 60.05, yPct: 17.63, role: "neutral" },
  ],
  "iraq-energy-meter-3p-wall": [
    { id: "L1", label: "1 L1 2", xPct: 27.61, yPct: 79.09, role: "line" },
    { id: "L2", label: "3 L2 4", xPct: 42.71, yPct: 79.12, role: "line" },
    { id: "L3", label: "5 L3 6", xPct: 57.77, yPct: 79.59, role: "line" },
    { id: "N", label: "7 N 8", xPct: 72.75, yPct: 79.6, role: "neutral" },
  ],
  "intermediate-switch": [
    { id: "L1", label: "L1", xPct: 33.6, yPct: 35.52, role: "line" },
    { id: "L2", label: "L2", xPct: 66.51, yPct: 34.58, role: "line" },
    { id: "L3", label: "L3", xPct: 33.69, yPct: 66.67, role: "load" },
    { id: "L4", label: "L4", xPct: 66.42, yPct: 66.38, role: "load" },
  ],
  "led-bulb-lamp": [
    { id: "L", label: "L", xPct: 43.3, yPct: 20.0, role: "line" },
    { id: "N", label: "N", xPct: 57.14, yPct: 19.88, role: "neutral" },
  ],
  "ceiling-fan-unit": [
    { id: "L", label: "L", xPct: 45.81, yPct: 66.73, role: "line" },
    { id: "N", label: "N", xPct: 49.95, yPct: 66.75, role: "neutral" },
    { id: "PE", label: "PE", xPct: 53.87, yPct: 67.27, role: "earth" },
  ],
  "exhaust-fan-vent": [
    { id: "L", label: "L", xPct: 44.26, yPct: 17.78, role: "line" },
    { id: "N", label: "N", xPct: 50.27, yPct: 17.75, role: "neutral" },
    { id: "PE", label: "PE", xPct: 56.46, yPct: 17.72, role: "earth" },
  ],
  "split-ac-unit": [
    { id: "L", label: "L", xPct: 76.32, yPct: 74.34, role: "line" },
    { id: "N", label: "N", xPct: 80.91, yPct: 74.36, role: "neutral" },
    { id: "PE", label: "PE", xPct: 85.16, yPct: 74.9, role: "earth" },
  ],
  "evaporative-air-cooler": [
    { id: "L", label: "L", xPct: 72.13, yPct: 79.77, role: "line" },
    { id: "N", label: "N", xPct: 75.03, yPct: 79.87, role: "neutral" },
    { id: "PE", label: "PE", xPct: 78.07, yPct: 80.0, role: "earth" },
  ],
  "water-heater-boiler": [
    { id: "L", label: "L", xPct: 65.35, yPct: 72.44, role: "line" },
    { id: "N", label: "N", xPct: 70.7, yPct: 72.49, role: "neutral" },
    { id: "PE", label: "PE", xPct: 75.68, yPct: 72.83, role: "earth" },
  ],
  "quartz-heater-tubes": [
    { id: "L", label: "L", xPct: 44.68, yPct: 80.7, role: "line" },
    { id: "N", label: "N", xPct: 48.59, yPct: 80.65, role: "neutral" },
    { id: "PE", label: "PE", xPct: 52.21, yPct: 81.17, role: "earth" },
  ],
  "electric-cooktop-oven": [
    { id: "L", label: "L", xPct: 46.63, yPct: 16.17, role: "line" },
    { id: "N", label: "N", xPct: 50.04, yPct: 16.19, role: "neutral" },
    { id: "PE", label: "PE", xPct: 53.67, yPct: 16.15, role: "earth" },
  ],
  "refrigerator-fridge": [
    { id: "L", label: "L", xPct: 78.29, yPct: 9.42, role: "line" },
    { id: "N", label: "N", xPct: 84.19, yPct: 9.48, role: "neutral" },
    { id: "PE", label: "PE", xPct: 89.65, yPct: 9.87, role: "earth" },
  ],
  "washing-machine-front": [
    { id: "L", label: "L", xPct: 73.8, yPct: 85.91, role: "line" },
    { id: "N", label: "N", xPct: 77.93, yPct: 85.89, role: "neutral" },
    { id: "PE", label: "PE", xPct: 81.68, yPct: 85.83, role: "earth" },
  ],
  "water-pump-motor": [
    { id: "L", label: "L", xPct: 50.94, yPct: 7.85, role: "line" },
    { id: "N", label: "N", xPct: 55.11, yPct: 7.9, role: "neutral" },
    { id: "PE", label: "PE", xPct: 58.94, yPct: 8.4, role: "earth" },
  ],
  "electric-doorbell": [
    { id: "L", label: "L", xPct: 45.75, yPct: 79.02, role: "line" },
    { id: "N", label: "N", xPct: 54.37, yPct: 79.19, role: "neutral" },
  ],
  "motor-run-capacitor": [
    { id: "T1", label: "T1", xPct: 41.5, yPct: 16.5, role: "line" },
    { id: "T2", label: "T2", xPct: 58.5, yPct: 16.5, role: "line" },
  ],
  "room-thermostat": [
    { id: "N", label: "N", xPct: 43.03, yPct: 31.39, role: "neutral" },
    { id: "L", label: "L", xPct: 42.97, yPct: 38.98, role: "line" },
    { id: "LOAD_N", label: "LOAD N", xPct: 42.98, yPct: 46.29, role: "neutral" },
    { id: "LOAD_L", label: "LOAD L", xPct: 42.99, yPct: 53.53, role: "load" },
    { id: "S1", label: "S1", xPct: 43.28, yPct: 60.98, role: "coil" },
    { id: "S2", label: "S2", xPct: 43.07, yPct: 68.16, role: "coil" },
  ],

  // ── Batch 2 measured brass screw coordinates ──
  "staircase-timer-switch": [
    { id: "L", label: "L", xPct: 43.46, yPct: 19.75, role: "line" },
    { id: "3", label: "3", xPct: 56.65, yPct: 19.98, role: "coil" },
    { id: "N", label: "N", xPct: 43.87, yPct: 80.35, role: "neutral" },
    { id: "4", label: "4", xPct: 56.1, yPct: 80.04, role: "load" },
  ],
  "current-limit-relay": [
    { id: "A1", label: "A1", xPct: 42.37, yPct: 14.76, role: "coil" },
    { id: "A2", label: "A2", xPct: 49.84, yPct: 14.86, role: "coil" },
    { id: "I", label: "I", xPct: 57.71, yPct: 15.1, role: "line" },
    { id: "11", label: "11 COM", xPct: 42.44, yPct: 85.81, role: "coil" },
    { id: "12", label: "12 NC", xPct: 50.1, yPct: 85.6, role: "coil" },
    { id: "14", label: "14 NO", xPct: 57.94, yPct: 85.72, role: "coil" },
  ],
  "voltage-monitoring-relay-1p": [
    { id: "L", label: "L", xPct: 42.12, yPct: 15.68, role: "line" },
    { id: "N", label: "N", xPct: 57.87, yPct: 15.52, role: "neutral" },
    { id: "11", label: "11 COM", xPct: 39.94, yPct: 85.22, role: "coil" },
    { id: "12", label: "12 NC", xPct: 49.75, yPct: 85.57, role: "coil" },
    { id: "14", label: "14 NO", xPct: 60.21, yPct: 85.47, role: "coil" },
  ],
  "multifunction-timer-relay": [
    { id: "A1", label: "A1", xPct: 40.22, yPct: 15.5, role: "coil" },
    { id: "S", label: "S", xPct: 50.12, yPct: 15.41, role: "coil" },
    { id: "A2", label: "A2", xPct: 59.83, yPct: 15.41, role: "coil" },
    { id: "15", label: "15", xPct: 39.99, yPct: 85.53, role: "coil" },
    { id: "16", label: "16", xPct: 50.26, yPct: 85.53, role: "coil" },
    { id: "18", label: "18", xPct: 60.43, yPct: 85.64, role: "coil" },
  ],
  "dc-fuse-holder-2p": [
    { id: "1", label: "+ (1)", xPct: 38.74, yPct: 23.17, role: "line" },
    { id: "3", label: "- (3)", xPct: 61.3, yPct: 23.03, role: "neutral" },
    { id: "2", label: "+ (2)", xPct: 39.09, yPct: 79.74, role: "load" },
    { id: "4", label: "- (4)", xPct: 60.98, yPct: 79.7, role: "neutral" },
  ],
  "auto-0-man-switch": [
    { id: "1", label: "1", xPct: 35.79, yPct: 22.82, role: "line" },
    { id: "3", label: "3", xPct: 50.12, yPct: 22.85, role: "line" },
    { id: "5", label: "5", xPct: 64.29, yPct: 22.66, role: "line" },
    { id: "2", label: "2", xPct: 36.23, yPct: 76.96, role: "load" },
    { id: "4", label: "4", xPct: 50.23, yPct: 76.95, role: "load" },
    { id: "6", label: "6", xPct: 64.24, yPct: 76.83, role: "load" },
  ],
  "freq-volt-meter-hz": [
    { id: "L", label: "L", xPct: 37.88, yPct: 21.03, role: "line" },
    { id: "N", label: "N", xPct: 63.57, yPct: 20.88, role: "neutral" },
  ],
  "power-supply-12v-din": [
    { id: "-V1", label: "-V", xPct: 36.27, yPct: 20.34, role: "neutral" },
    { id: "-V2", label: "-V", xPct: 43.06, yPct: 20.5, role: "neutral" },
    { id: "+V1", label: "+V", xPct: 49.85, yPct: 20.5, role: "line" },
    { id: "+V2", label: "+V", xPct: 56.74, yPct: 20.5, role: "line" },
    { id: "L", label: "L", xPct: 46.56, yPct: 81.41, role: "line" },
    { id: "N", label: "N", xPct: 53.31, yPct: 81.29, role: "neutral" },
  ],
  "din-rail-socket-16a": [
    { id: "L", label: "L", xPct: 31.52, yPct: 19.74, role: "line" },
    { id: "N", label: "N", xPct: 50.43, yPct: 20.07, role: "neutral" },
    { id: "PE", label: "PE", xPct: 68.86, yPct: 20.19, role: "earth" },
  ],
  "dc-isolator-switch-pv": [
    { id: "PV+1", label: "PV+(1)", xPct: 41.0, yPct: 24.5, role: "line" },
    { id: "PV-3", label: "PV-(3)", xPct: 59.0, yPct: 24.5, role: "neutral" },
    { id: "PV+2", label: "PV+(2)", xPct: 41.0, yPct: 73.0, role: "load" },
    { id: "PV-4", label: "PV-(4)", xPct: 59.0, yPct: 73.0, role: "neutral" },
  ],
  "earth-leakage-relay-elr": [
    { id: "A1", label: "A1", xPct: 34.91, yPct: 15.62, role: "coil" },
    { id: "A2", label: "A2", xPct: 45.2, yPct: 15.94, role: "coil" },
    { id: "Z1", label: "Z1", xPct: 54.95, yPct: 15.96, role: "coil" },
    { id: "Z2", label: "Z2", xPct: 64.78, yPct: 15.85, role: "coil" },
    { id: "11", label: "11 COM", xPct: 37.2, yPct: 84.11, role: "coil" },
    { id: "12", label: "12 NC", xPct: 50.17, yPct: 84.14, role: "coil" },
    { id: "14", label: "14 NO", xPct: 63.2, yPct: 84.18, role: "coil" },
  ],
  "bell-transformer-230v": [
    { id: "L", label: "L", xPct: 42.77, yPct: 20.71, role: "line" },
    { id: "N", label: "N", xPct: 57.64, yPct: 20.71, role: "neutral" },
    { id: "0V", label: "0V", xPct: 33.7, yPct: 80.9, role: "neutral" },
    { id: "8V", label: "8V", xPct: 44.56, yPct: 80.81, role: "load" },
    { id: "12V", label: "12V", xPct: 55.77, yPct: 80.9, role: "load" },
    { id: "24V", label: "24V", xPct: 66.74, yPct: 80.61, role: "load" },
  ],
  "water-level-relay-230v": [
    { id: "A1", label: "A1", xPct: 35.69, yPct: 19.03, role: "coil" },
    { id: "A2", label: "A2", xPct: 42.62, yPct: 19.1, role: "coil" },
    { id: "E1", label: "E1", xPct: 50.01, yPct: 19.63, role: "coil" },
    { id: "E2", label: "E2", xPct: 57.01, yPct: 18.92, role: "coil" },
    { id: "E3", label: "E3", xPct: 64.2, yPct: 18.8, role: "coil" },
    { id: "11", label: "11 COM", xPct: 38.28, yPct: 82.03, role: "coil" },
    { id: "12", label: "12 NC", xPct: 50.0, yPct: 81.93, role: "coil" },
    { id: "14", label: "14 NO", xPct: 61.77, yPct: 82.1, role: "coil" },
  ],
  "dc-volt-amp-meter-din": [
    { id: "IN+", label: "IN+", xPct: 41.98, yPct: 19.24, role: "line" },
    { id: "IN-", label: "IN-", xPct: 58.1, yPct: 19.37, role: "neutral" },
    { id: "S1", label: "S1", xPct: 40.34, yPct: 80.35, role: "coil" },
    { id: "S2", label: "S2", xPct: 59.92, yPct: 80.27, role: "coil" },
  ],
  "mcb-breaker-4p": [
    { id: "L1", label: "1/L1", xPct: 31.07, yPct: 20.06, role: "line" },
    { id: "L2", label: "3/L2", xPct: 44.35, yPct: 19.94, role: "line" },
    { id: "L3", label: "5/L3", xPct: 57.1, yPct: 19.93, role: "line" },
    { id: "N", label: "N", xPct: 70.12, yPct: 20.02, role: "neutral" },
    { id: "T1", label: "2/T1", xPct: 30.96, yPct: 81.98, role: "load" },
    { id: "T2", label: "4/T2", xPct: 44.02, yPct: 81.57, role: "load" },
    { id: "T3", label: "6/T3", xPct: 56.7, yPct: 81.58, role: "load" },
    { id: "N_out", label: "N", xPct: 69.89, yPct: 82.41, role: "neutral" },
  ],
  "din-buzzer-230v": [
    { id: "L", label: "L", xPct: 50.18, yPct: 14.33, role: "line" },
    { id: "N", label: "N", xPct: 50.35, yPct: 86.11, role: "neutral" },
  ],
  "relay-socket-8pin": [
    { id: "1", label: "1", xPct: 29.94, yPct: 24.56, role: "coil" },
    { id: "5", label: "5", xPct: 43.57, yPct: 24.42, role: "coil" },
    { id: "4", label: "4", xPct: 57.24, yPct: 24.27, role: "coil" },
    { id: "8", label: "8", xPct: 70.73, yPct: 24.28, role: "coil" },
    { id: "9", label: "9", xPct: 30.02, yPct: 76.65, role: "coil" },
    { id: "12", label: "12", xPct: 43.42, yPct: 77.07, role: "coil" },
    { id: "13", label: "13", xPct: 57.0, yPct: 77.2, role: "coil" },
    { id: "14", label: "14", xPct: 70.68, yPct: 76.69, role: "coil" },
  ],
  "analog-timer-24h": [
    { id: "L", label: "L", xPct: 28.38, yPct: 15.92, role: "line" },
    { id: "N", label: "N", xPct: 42.59, yPct: 15.95, role: "neutral" },
    { id: "COM", label: "1 COM", xPct: 28.36, yPct: 85.15, role: "coil" },
    { id: "NO", label: "2 NO", xPct: 50.34, yPct: 84.41, role: "coil" },
    { id: "NC", label: "3 NC", xPct: 72.53, yPct: 84.93, role: "coil" },
  ],
  "solid-state-relay-ssr": [
    { id: "1", label: "1 LOAD", xPct: 27.18, yPct: 21.77, role: "line" },
    { id: "2", label: "2 LOAD", xPct: 73.78, yPct: 20.63, role: "load" },
    { id: "3", label: "3 +IN", xPct: 27.06, yPct: 80.27, role: "coil" },
    { id: "4", label: "4 -IN", xPct: 74.05, yPct: 80.74, role: "coil" },
  ],
  "mppt-charge-controller": [
    { id: "PV+", label: "PV+", xPct: 31.42, yPct: 77.61, role: "line" },
    { id: "PV-", label: "PV-", xPct: 38.79, yPct: 77.51, role: "neutral" },
    { id: "BAT+", label: "BAT+", xPct: 46.42, yPct: 77.25, role: "line" },
    { id: "BAT-", label: "BAT-", xPct: 53.94, yPct: 77.22, role: "neutral" },
    { id: "LOAD+", label: "LOAD+", xPct: 61.22, yPct: 77.42, role: "load" },
    { id: "LOAD-", label: "LOAD-", xPct: 68.74, yPct: 77.35, role: "neutral" },
  ],
  "current-transformer-ct": [
    { id: "S1", label: "S1", xPct: 37.92, yPct: 26.97, role: "coil" },
    { id: "S2", label: "S2", xPct: 62.6, yPct: 27.01, role: "coil" },
  ],
  "shunt-resistor-100a": [
    { id: "S1", label: "S1", xPct: 30.2, yPct: 50.0, role: "coil" },
    { id: "S2", label: "S2", xPct: 69.8, yPct: 50.0, role: "coil" },
  ],
  "generator-ats-4p": [
    { id: "A-L1", label: "A-L1", xPct: 23.29, yPct: 21.78, role: "line" },
    { id: "A-L2", label: "A-L2", xPct: 31.3, yPct: 22.23, role: "line" },
    { id: "A-L3", label: "A-L3", xPct: 38.62, yPct: 22.16, role: "line" },
    { id: "A-N", label: "A-N", xPct: 46.52, yPct: 21.17, role: "neutral" },
    { id: "B-L1", label: "B-L1", xPct: 54.08, yPct: 21.29, role: "line" },
    { id: "B-L2", label: "B-L2", xPct: 61.57, yPct: 21.65, role: "line" },
    { id: "B-L3", label: "B-L3", xPct: 69.4, yPct: 22.06, role: "line" },
    { id: "B-N", label: "B-N", xPct: 76.96, yPct: 22.06, role: "neutral" },
    { id: "L1", label: "LOAD L1", xPct: 23.11, yPct: 79.44, role: "load" },
    { id: "L2", label: "LOAD L2", xPct: 30.9, yPct: 79.28, role: "load" },
    { id: "L3", label: "LOAD L3", xPct: 38.56, yPct: 78.85, role: "load" },
    { id: "N", label: "LOAD N", xPct: 46.27, yPct: 78.82, role: "neutral" },
  ],
  "wifi-touch-switch-2g": [
    { id: "N", label: "N", xPct: 37.59, yPct: 42.66, role: "neutral" },
    { id: "L", label: "L", xPct: 45.91, yPct: 42.61, role: "line" },
    { id: "L1", label: "L1", xPct: 54.37, yPct: 42.59, role: "load" },
    { id: "L2", label: "L2", xPct: 62.66, yPct: 42.83, role: "load" },
  ],
  "usb-socket-13a": [
    { id: "N", label: "N", xPct: 32.98, yPct: 48.98, role: "neutral" },
    { id: "E", label: "E", xPct: 67.16, yPct: 28.18, role: "earth" },
    { id: "L", label: "L", xPct: 67.11, yPct: 68.67, role: "line" },
  ],
  "lifepo4-battery-48v": [
    { id: "BAT+", label: "BAT+", xPct: 68.8, yPct: 17.5, role: "line" },
    { id: "BAT-", label: "BAT-", xPct: 77.2, yPct: 17.5, role: "neutral" },
  ],
  "solar-inverter-hybrid": [
    { id: "PV+", label: "PV+", xPct: 24.5, yPct: 82.8, role: "line" },
    { id: "PV-", label: "PV-", xPct: 30.8, yPct: 82.8, role: "neutral" },
    { id: "BAT+", label: "BAT+", xPct: 39.2, yPct: 82.8, role: "line" },
    { id: "BAT-", label: "BAT-", xPct: 45.6, yPct: 82.8, role: "neutral" },
    { id: "AC_IN_L", label: "AC IN L", xPct: 54.8, yPct: 82.8, role: "line" },
    { id: "AC_IN_N", label: "AC IN N", xPct: 58.6, yPct: 82.8, role: "neutral" },
    { id: "AC_IN_PE", label: "PE", xPct: 62.4, yPct: 82.8, role: "earth" },
    { id: "AC_OUT_L", label: "OUT L", xPct: 69.2, yPct: 82.8, role: "load" },
    { id: "AC_OUT_N", label: "OUT N", xPct: 73.2, yPct: 82.8, role: "neutral" },
    { id: "AC_OUT_PE", label: "OUT PE", xPct: 77.2, yPct: 82.8, role: "earth" },
  ],
  "dc-battery-mccb-125a": [
    { id: "+_in", label: "+", xPct: 34.0, yPct: 18.0, role: "line" },
    { id: "-_in", label: "-", xPct: 66.0, yPct: 18.0, role: "neutral" },
    { id: "+_out", label: "+", xPct: 34.0, yPct: 82.0, role: "load" },
    { id: "-_out", label: "-", xPct: 66.0, yPct: 82.0, role: "neutral" },
  ],

  // ── Batch 3 measured brass screw / terminal coordinates ──
  "single-switch-1g": [
    { id: "COM", label: "L / COM", xPct: 52.96, yPct: 37.7, role: "line" },
    { id: "L1", label: "L1", xPct: 46.77, yPct: 64.51, role: "load" },
  ],
  "double-switch-2g": [
    { id: "COM1", label: "COM1", xPct: 39.49, yPct: 29.65, role: "line" },
    { id: "COM2", label: "COM2", xPct: 60.14, yPct: 29.91, role: "line" },
    { id: "L1_A", label: "L1 (A)", xPct: 29.0, yPct: 63.52, role: "load" },
    { id: "L2_A", label: "L2 (A)", xPct: 40.01, yPct: 63.75, role: "load" },
    { id: "L1_B", label: "L1 (B)", xPct: 59.92, yPct: 63.45, role: "load" },
    { id: "L2_B", label: "L2 (B)", xPct: 70.62, yPct: 63.19, role: "load" },
  ],
  "tv-sat-socket": [
    { id: "TV", label: "TV", xPct: 37.4, yPct: 54.65, role: "coil" },
    { id: "SAT", label: "SAT", xPct: 62.69, yPct: 53.94, role: "coil" },
  ],
  "two-way-switch": [
    { id: "COM", label: "COM / L", xPct: 49.77, yPct: 33.61, role: "line" },
    { id: "L1", label: "L1", xPct: 32.51, yPct: 53.1, role: "load" },
    { id: "L2", label: "L2", xPct: 67.02, yPct: 53.08, role: "load" },
  ],
  "triple-switch-3g": [
    { id: "COM1", label: "COM1", xPct: 33.1, yPct: 33.33, role: "line" },
    { id: "COM2", label: "COM2", xPct: 50.08, yPct: 33.11, role: "line" },
    { id: "COM3", label: "COM3", xPct: 67.24, yPct: 33.23, role: "line" },
    { id: "1_1", label: "1-1", xPct: 28.61, yPct: 52.37, role: "load" },
    { id: "2_1", label: "2-1", xPct: 45.62, yPct: 52.19, role: "load" },
    { id: "3_1", label: "3-1", xPct: 71.38, yPct: 50.67, role: "load" },
    { id: "1_2", label: "1-2", xPct: 36.93, yPct: 68.2, role: "load" },
    { id: "2_2", label: "2-2", xPct: 54.2, yPct: 68.34, role: "load" },
    { id: "3_2", label: "3-2", xPct: 71.27, yPct: 68.31, role: "load" },
  ],
  "bell-push-switch": [
    { id: "COM", label: "L / COM", xPct: 49.79, yPct: 39.61, role: "line" },
    { id: "L1", label: "L1 (BELL)", xPct: 49.95, yPct: 59.83, role: "load" },
  ],
  "dp-heater-switch-45a": [
    { id: "L_in", label: "L IN", xPct: 36.16, yPct: 30.6, role: "line" },
    { id: "N_in", label: "N IN", xPct: 55.58, yPct: 30.66, role: "neutral" },
    { id: "E", label: "E / PE", xPct: 72.58, yPct: 50.31, role: "earth" },
    { id: "L_out", label: "L OUT", xPct: 36.36, yPct: 68.94, role: "load" },
    { id: "N_out", label: "N OUT", xPct: 55.49, yPct: 69.05, role: "neutral" },
  ],
  "dimmer-switch": [
    { id: "L_in", label: "L IN", xPct: 31.2, yPct: 36.49, role: "line" },
    { id: "LOAD", label: "LOAD", xPct: 40.3, yPct: 28.89, role: "load" },
  ],
  "fan-regulator": [
    { id: "L_in", label: "L IN", xPct: 33.64, yPct: 63.83, role: "line" },
    { id: "FAN_OUT", label: "FAN OUT", xPct: 66.2, yPct: 63.95, role: "load" },
  ],
  "socket-13a": [
    { id: "E", label: "E / PE", xPct: 49.85, yPct: 33.01, role: "earth" },
    { id: "N", label: "N", xPct: 31.11, yPct: 64.42, role: "neutral" },
    { id: "L", label: "L", xPct: 68.56, yPct: 64.39, role: "line" },
  ],
  "double-socket-13a": [
    { id: "E", label: "E / PE", xPct: 49.81, yPct: 29.32, role: "earth" },
    { id: "N1", label: "N1", xPct: 20.09, yPct: 68.15, role: "neutral" },
    { id: "N2", label: "N2", xPct: 33.74, yPct: 68.11, role: "neutral" },
    { id: "L1", label: "L1", xPct: 65.83, yPct: 68.16, role: "line" },
    { id: "L2", label: "L2", xPct: 79.49, yPct: 67.89, role: "line" },
  ],
  "rj45-socket-cat6": [
    { id: "1", label: "1", xPct: 31.2, yPct: 38.2, role: "coil" },
    { id: "2", label: "2", xPct: 36.6, yPct: 38.2, role: "coil" },
    { id: "3", label: "3", xPct: 41.9, yPct: 38.2, role: "coil" },
    { id: "4", label: "4", xPct: 47.3, yPct: 38.2, role: "coil" },
    { id: "5", label: "5", xPct: 52.6, yPct: 38.2, role: "coil" },
    { id: "6", label: "6", xPct: 58.0, yPct: 38.2, role: "coil" },
    { id: "7", label: "7", xPct: 63.3, yPct: 38.2, role: "coil" },
    { id: "8", label: "8", xPct: 68.7, yPct: 38.2, role: "coil" },
  ],
  "mcb-breaker-1p": [
    { id: "L_in", label: "1/L", xPct: 50.02, yPct: 17.78, role: "line" },
    { id: "L_out", label: "2", xPct: 49.44, yPct: 84.41, role: "load" },
  ],
  "dc-mcb-breaker-2p": [
    { id: "1", label: "+ (1)", xPct: 40.88, yPct: 25.66, role: "line" },
    { id: "3", label: "- (3)", xPct: 58.54, yPct: 25.67, role: "neutral" },
    { id: "2", label: "+ (2)", xPct: 41.54, yPct: 72.8, role: "load" },
    { id: "4", label: "- (4)", xPct: 58.4, yPct: 72.8, role: "neutral" },
  ],
  "mccb-breaker-3p-100a": [
    { id: "L1", label: "1/L1", xPct: 29.8, yPct: 19.71, role: "line" },
    { id: "L2", label: "3/L2", xPct: 50.33, yPct: 19.61, role: "line" },
    { id: "L3", label: "5/L3", xPct: 70.54, yPct: 19.73, role: "line" },
    { id: "T1", label: "2/T1", xPct: 29.81, yPct: 80.47, role: "load" },
    { id: "T2", label: "4/T2", xPct: 50.24, yPct: 80.51, role: "load" },
    { id: "T3", label: "6/T3", xPct: 70.42, yPct: 80.6, role: "load" },
  ],
  "rccb-breaker-2p": [
    { id: "L_in", label: "1/L", xPct: 37.98, yPct: 17.66, role: "line" },
    { id: "N_in", label: "N", xPct: 62.12, yPct: 17.78, role: "neutral" },
    { id: "L_out", label: "2/L", xPct: 37.76, yPct: 82.94, role: "load" },
    { id: "N_out", label: "2/N", xPct: 61.96, yPct: 82.92, role: "neutral" },
  ],
  "rcbo-breaker-2p": [
    { id: "L_in", label: "1/L", xPct: 36.52, yPct: 15.02, role: "line" },
    { id: "N_in", label: "N", xPct: 62.93, yPct: 14.97, role: "neutral" },
    { id: "L_out", label: "2/L", xPct: 36.5, yPct: 84.49, role: "load" },
    { id: "N_out", label: "2/N", xPct: 63.06, yPct: 84.69, role: "neutral" },
  ],
  "isolator-switch-2p": [
    { id: "L_in", label: "L IN", xPct: 37.4, yPct: 16.12, role: "line" },
    { id: "N_in", label: "N IN", xPct: 64.34, yPct: 16.76, role: "neutral" },
    { id: "T1", label: "2/T1", xPct: 37.87, yPct: 84.73, role: "load" },
    { id: "T2", label: "4/T2", xPct: 64.42, yPct: 84.99, role: "neutral" },
  ],
  "fuse-holder-1p": [
    { id: "L_in", label: "1/L", xPct: 49.83, yPct: 17.61, role: "line" },
    { id: "L_out", label: "2", xPct: 40.68, yPct: 81.39, role: "load" },
  ],
  "din-terminal-blocks": [
    { id: "L1_in", label: "L1 IN", xPct: 19.35, yPct: 27.64, role: "line" },
    { id: "L2_in", label: "L2 IN", xPct: 31.71, yPct: 27.58, role: "line" },
    { id: "N1_in", label: "N1 IN", xPct: 44.03, yPct: 27.32, role: "neutral" },
    { id: "N2_in", label: "N2 IN", xPct: 56.31, yPct: 27.25, role: "neutral" },
    { id: "PE1_in", label: "PE1 IN", xPct: 68.98, yPct: 26.2, role: "earth" },
    { id: "PE2_in", label: "PE2 IN", xPct: 81.67, yPct: 26.2, role: "earth" },
    { id: "L1_out", label: "L1 OUT", xPct: 19.28, yPct: 70.01, role: "line" },
    { id: "L2_out", label: "L2 OUT", xPct: 31.43, yPct: 70.18, role: "line" },
    { id: "N1_out", label: "N1 OUT", xPct: 44.2, yPct: 70.14, role: "neutral" },
    { id: "N2_out", label: "N2 OUT", xPct: 56.27, yPct: 70.11, role: "neutral" },
    { id: "PE1_out", label: "PE1 OUT", xPct: 70.25, yPct: 69.5, role: "earth" },
    { id: "PE2_out", label: "PE2 OUT", xPct: 82.87, yPct: 69.5, role: "earth" },
  ],
  "spd-surge-protector-2p": [
    { id: "L", label: "L", xPct: 37.4, yPct: 14.69, role: "line" },
    { id: "N", label: "N", xPct: 62.02, yPct: 14.72, role: "neutral" },
    { id: "PE", label: "PE", xPct: 62.28, yPct: 85.71, role: "earth" },
  ],
  "dc-spd-protector-2p": [
    { id: "+", label: "+", xPct: 39.47, yPct: 20.4, role: "line" },
    { id: "-", label: "-", xPct: 60.07, yPct: 20.33, role: "neutral" },
    { id: "PE", label: "PE", xPct: 60.02, yPct: 78.68, role: "earth" },
  ],
  "voltage-protector-2p": [
    { id: "L_in", label: "IN L", xPct: 37.45, yPct: 18.87, role: "line" },
    { id: "N_in", label: "IN N", xPct: 62.1, yPct: 18.97, role: "neutral" },
    { id: "L_out", label: "OUT L", xPct: 37.59, yPct: 80.96, role: "load" },
    { id: "N_out", label: "OUT N", xPct: 61.86, yPct: 80.88, role: "neutral" },
  ],
  "delay-timer-guard": [
    { id: "L_in", label: "IN L", xPct: 37.11, yPct: 16.88, role: "line" },
    { id: "N_in", label: "IN N", xPct: 62.66, yPct: 16.78, role: "neutral" },
    { id: "L_out", label: "OUT L", xPct: 37.41, yPct: 83.24, role: "load" },
    { id: "N_out", label: "OUT N", xPct: 62.79, yPct: 83.06, role: "neutral" },
  ],
  "phase-sequence-relay": [
    { id: "L1", label: "L1", xPct: 30.54, yPct: 16.55, role: "line" },
    { id: "L2", label: "L2", xPct: 49.76, yPct: 16.52, role: "line" },
    { id: "L3", label: "L3", xPct: 68.95, yPct: 16.53, role: "line" },
    { id: "11", label: "11 COM", xPct: 30.59, yPct: 83.15, role: "coil" },
    { id: "12", label: "12 NC", xPct: 49.7, yPct: 83.06, role: "coil" },
    { id: "14", label: "14 NO", xPct: 68.83, yPct: 83.12, role: "coil" },
  ],
  "thermal-overload-relay": [
    { id: "L1", label: "1/L1", xPct: 28.46, yPct: 16.82, role: "line" },
    { id: "L2", label: "3/L2", xPct: 48.94, yPct: 16.63, role: "line" },
    { id: "L3", label: "5/L3", xPct: 69.38, yPct: 16.64, role: "line" },
    { id: "T1", label: "2/T1", xPct: 28.34, yPct: 76.86, role: "load" },
    { id: "T2", label: "4/T2", xPct: 49.51, yPct: 76.76, role: "load" },
    { id: "T3", label: "6/T3", xPct: 70.55, yPct: 76.84, role: "load" },
    { id: "95", label: "95 NC", xPct: 55.62, yPct: 65.39, role: "coil" },
    { id: "96", label: "96 NC", xPct: 65.9, yPct: 65.35, role: "coil" },
    { id: "98", label: "98 NO", xPct: 77.07, yPct: 65.32, role: "coil" },
  ],
  "ac-contactor-3p": [
    { id: "L1", label: "1/L1", xPct: 19.52, yPct: 20.33, role: "line" },
    { id: "L2", label: "3/L2", xPct: 34.92, yPct: 20.32, role: "line" },
    { id: "L3", label: "5/L3", xPct: 50.3, yPct: 20.29, role: "line" },
    { id: "13", label: "13 NO", xPct: 65.77, yPct: 20.37, role: "coil" },
    { id: "A1", label: "A1", xPct: 81.08, yPct: 20.26, role: "coil" },
    { id: "T1", label: "2/T1", xPct: 19.49, yPct: 80.86, role: "load" },
    { id: "T2", label: "4/T2", xPct: 34.82, yPct: 80.81, role: "load" },
    { id: "T3", label: "6/T3", xPct: 50.21, yPct: 80.91, role: "load" },
    { id: "14", label: "14 NO", xPct: 65.58, yPct: 80.98, role: "coil" },
    { id: "A2", label: "A2", xPct: 80.98, yPct: 80.72, role: "coil" },
  ],
  "digital-timer-switch": [
    { id: "L", label: "L", xPct: 38.41, yPct: 15.84, role: "line" },
    { id: "N", label: "N", xPct: 61.13, yPct: 15.82, role: "neutral" },
    { id: "COM", label: "1 COM", xPct: 35.13, yPct: 84.6, role: "coil" },
    { id: "NO", label: "2 NO", xPct: 49.92, yPct: 84.49, role: "coil" },
    { id: "NC", label: "3 NC", xPct: 64.84, yPct: 84.59, role: "coil" },
  ],
  "pir-motion-sensor-230v": [
    { id: "N", label: "N", xPct: 41.4, yPct: 71.82, role: "neutral" },
    { id: "L", label: "L", xPct: 50.0, yPct: 71.82, role: "line" },
    { id: "LOAD", label: "LOAD", xPct: 58.6, yPct: 71.82, role: "load" },
  ],
  "photocell-sensor-230v": [
    { id: "N", label: "N", xPct: 37.78, yPct: 77.34, role: "neutral" },
    { id: "L_in", label: "L IN", xPct: 49.85, yPct: 77.36, role: "line" },
    { id: "LOAD", label: "LOAD", xPct: 61.91, yPct: 77.35, role: "load" },
  ],
  "pilot-lamp-yellow-l2": [
    { id: "L2", label: "L2", xPct: 49.79, yPct: 16.51, role: "line" },
    { id: "N", label: "N", xPct: 49.71, yPct: 84.54, role: "neutral" },
  ],
  "pilot-lamp-green-l3": [
    { id: "L3", label: "L3", xPct: 50.18, yPct: 16.14, role: "line" },
    { id: "N", label: "N", xPct: 50.51, yPct: 85.15, role: "neutral" },
  ],
  "manual-changeover-switch": [
    { id: "L1", label: "1 L1", xPct: 32.16, yPct: 16.81, role: "line" },
    { id: "N1", label: "3 N1", xPct: 43.92, yPct: 16.79, role: "neutral" },
    { id: "L2", label: "5 L2", xPct: 55.68, yPct: 16.77, role: "line" },
    { id: "N2", label: "7 N2", xPct: 67.42, yPct: 16.81, role: "neutral" },
    { id: "LOAD_L", label: "2 LOAD L", xPct: 37.74, yPct: 84.38, role: "load" },
    { id: "LOAD_N", label: "4 LOAD N", xPct: 61.64, yPct: 84.51, role: "neutral" },
  ],
  "ats-changeover-2p": [
    { id: "A_L", label: "A-L", xPct: 26.35, yPct: 17.5, role: "line" },
    { id: "A_N", label: "A-N", xPct: 41.51, yPct: 17.39, role: "neutral" },
    { id: "B_L", label: "B-L", xPct: 58.18, yPct: 17.35, role: "line" },
    { id: "B_N", label: "B-N", xPct: 73.33, yPct: 17.46, role: "neutral" },
    { id: "LOAD_L", label: "LOAD L", xPct: 25.0, yPct: 81.77, role: "load" },
    { id: "LOAD_N", label: "LOAD N", xPct: 74.69, yPct: 81.57, role: "neutral" },
  ],
  "panel-volt-amp-meter": [
    { id: "L", label: "L", xPct: 38.27, yPct: 17.41, role: "line" },
    { id: "N", label: "N", xPct: 61.23, yPct: 17.42, role: "neutral" },
    { id: "CT1", label: "CT1", xPct: 38.43, yPct: 82.19, role: "coil" },
    { id: "CT2", label: "CT2", xPct: 61.08, yPct: 82.2, role: "coil" },
  ],
  "energy-meter-1p": [
    { id: "L_in", label: "1 L-IN", xPct: 28.3, yPct: 85.08, role: "line" },
    { id: "L_out", label: "2 L-OUT", xPct: 42.73, yPct: 85.05, role: "load" },
    { id: "N_in", label: "3 N-IN", xPct: 57.59, yPct: 85.16, role: "neutral" },
    { id: "N_out", label: "4 N-OUT", xPct: 71.99, yPct: 85.27, role: "neutral" },
  ],
  "energy-meter-3p-din": [
    { id: "1", label: "1 L1", xPct: 26.36, yPct: 86.4, role: "line" },
    { id: "2", label: "2", xPct: 34.18, yPct: 86.39, role: "load" },
    { id: "3", label: "3 L2", xPct: 41.99, yPct: 86.39, role: "line" },
    { id: "4", label: "4", xPct: 49.8, yPct: 86.39, role: "load" },
    { id: "5", label: "5 L3", xPct: 57.6, yPct: 86.35, role: "line" },
    { id: "6", label: "6", xPct: 65.43, yPct: 86.39, role: "load" },
    { id: "N", label: "N", xPct: 73.24, yPct: 86.39, role: "neutral" },
  ],
};

/**
 * Given a container size (boxW x boxH) and an image natural aspectRatio, returns the
 * exact fitted content box { left, top, width, height } matching `object-contain`.
 */
export function getFittedImageBox(
  boxW: number,
  boxH: number,
  aspectRatio: number
): { left: number; top: number; width: number; height: number } {
  if (boxW <= 0 || boxH <= 0 || aspectRatio <= 0) {
    return { left: 0, top: 0, width: boxW, height: boxH };
  }
  const boxRatio = boxW / boxH;
  if (boxRatio > aspectRatio) {
    const width = boxH * aspectRatio;
    return { left: (boxW - width) / 2, top: 0, width, height: boxH };
  }
  const height = boxW / aspectRatio;
  return { left: 0, top: (boxH - height) / 2, width: boxW, height };
}
