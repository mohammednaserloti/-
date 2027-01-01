import { ExerciseDefinition } from '../types/circuit';

export const EXERCISES: ExerciseDefinition[] = [
  {
    id: 'ex_motor_3ph',
    category: 'industrial',
    batch: 'A',
    titleAr: 'تشغيل محرك 3 فاز بكونتاكتور وأوفرلود',
    subtitleAr: 'قاطع MCCB + كونتاكتور 4P + أوفرلود + محرك Star-Delta',
    difficultyAr: 'متوسط',
    goalAr: 'التعرف على مسار القوى الثلاثي وتوصيل الحماية الحرارية وملف الكونتاكتور.',
    stepsAr: [
      'اضغط زر «شغّل» لبدء المحاكاة.',
      'اضغط على ضاغط START الأخضر لتشغيل المحرك أو STOP الأحمر لإيقافه.',
    ],
    components: [
      { id: 'e4_src', type: 'lp_01', label: 'LP-01', x: 30, y: 20, rotation: 0, state: { closed: true }, settings: { gridVoltage: 230 } },
      { id: 'e4_q', type: 'lp_58', label: 'MCB-3P', x: 240, y: 20, rotation: 0, state: { closed: true, tripped: false }, settings: { ratedAmps: 40 } },
      { id: 'e4_km', type: 'lp_19', label: 'KM1', x: 430, y: 20, rotation: 0, state: { energized: true }, settings: { ratedAmps: 40 } },
      { id: 'e4_ol', type: 'lp_22', label: 'FR1', x: 444, y: 240, rotation: 0, state: { tripped: false }, settings: { ratedAmps: 14 } },
      { id: 'e4_m', type: 'lp_37', label: 'M1', x: 650, y: 240, rotation: 0, state: {}, settings: { powerKw: 4, cosPhi: 0.85 } },
    ],
    wires: [
      { id: 'w4_1', fromComponentId: 'e4_src', fromTerminalId: 'L1', toComponentId: 'e4_q', toTerminalId: '1', color: '#92400e' },
      { id: 'w4_2', fromComponentId: 'e4_src', fromTerminalId: 'L2', toComponentId: 'e4_q', toTerminalId: '3', color: '#1e293b' },
      { id: 'w4_3', fromComponentId: 'e4_src', fromTerminalId: 'L3', toComponentId: 'e4_q', toTerminalId: '5', color: '#64748b' },
      { id: 'w4_4', fromComponentId: 'e4_q', fromTerminalId: '2', toComponentId: 'e4_km', toTerminalId: '1', color: '#92400e' },
      { id: 'w4_5', fromComponentId: 'e4_q', fromTerminalId: '4', toComponentId: 'e4_km', toTerminalId: '3', color: '#1e293b' },
      { id: 'w4_6', fromComponentId: 'e4_q', fromTerminalId: '6', toComponentId: 'e4_km', toTerminalId: '5', color: '#64748b' },
      { id: 'w4_7', fromComponentId: 'e4_km', fromTerminalId: '2', toComponentId: 'e4_ol', toTerminalId: 'L1', color: '#92400e' },
      { id: 'w4_8', fromComponentId: 'e4_km', fromTerminalId: '4', toComponentId: 'e4_ol', toTerminalId: 'L2', color: '#1e293b' },
      { id: 'w4_9', fromComponentId: 'e4_km', fromTerminalId: '6', toComponentId: 'e4_ol', toTerminalId: 'L3', color: '#64748b' },
      { id: 'w4_10', fromComponentId: 'e4_ol', fromTerminalId: 'T1', toComponentId: 'e4_m', toTerminalId: 'U1', color: '#92400e' },
      { id: 'w4_11', fromComponentId: 'e4_ol', fromTerminalId: 'T2', toComponentId: 'e4_m', toTerminalId: 'V1', color: '#1e293b' },
      { id: 'w4_12', fromComponentId: 'e4_ol', fromTerminalId: 'T3', toComponentId: 'e4_m', toTerminalId: 'W1', color: '#64748b' },
      { id: 'w4_13', fromComponentId: 'e4_q', fromTerminalId: '2', toComponentId: 'e4_km', toTerminalId: 'A1', color: '#dc2626' },
      { id: 'w4_14', fromComponentId: 'e4_src', fromTerminalId: 'N', toComponentId: 'e4_km', toTerminalId: 'A2', color: '#0284c7' },
    ],
  },
];
