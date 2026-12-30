export type DesignWireRole = 'phase' | 'neutral' | 'earth' | 'control';

export interface DesignTerminal {
  id: string; // unique within challenge: e.g. "src:L"
  label: string;
  /** Position in 0..100 % of the device card box */
  px: number;
  py: number;
  role: DesignWireRole;
}

export interface DesignDevice {
  id: string;
  nameAr: string;
  imageUrl: string;
  /** Position in 0..100 % of the 800x440 design board */
  xPct: number;
  yPct: number;
  wPx: number;
  hPx: number;
  terminals: DesignTerminal[];
}

export interface RequiredConnection {
  from: string;
  to: string;
  role: DesignWireRole;
  labelAr: string;
}

export interface ForbiddenConnection {
  from: string;
  to: string;
  warningAr: string;
}

export interface HomeCircuitChallengeDef {
  id: string;
  order: number;
  titleAr: string;
  subtitleAr: string;
  difficultyAr: 'متقدم' | 'متقدم جداً' | 'تحدي الأسطى';
  points: number;
  hintAr: string;
  successExplainAr: string;
  devices: DesignDevice[];
  requiredConnections: RequiredConnection[];
  forbiddenConnections?: ForbiddenConnection[];
}

export const HOME_CIRCUIT_CHALLENGES: HomeCircuitChallengeDef[] = [
  {
    id: 'hc_1way',
    order: 1,
    titleAr: 'إنارة بمفتاح مفرد (1-Way)',
    subtitleAr: 'وصّل مصدر 230V مع مفتاح إنارة خط واحد ومصباح LED',
    difficultyAr: 'متقدم',
    points: 450,
    hintAr: 'اقطع السلك الحار (L) بالمفتاح دائماً: من القاطع إلى COM ثم من L1 إلى L بالمصباح، والبارد (N) مباشرة إلى المصباح.',
    successExplainAr: 'أحسنت! توصيل سلك الحار عبر المفتاح يحمي المستخدم عند استبدال المصباح ويمنع الوميض عند الإطفاء.',
    devices: [
      {
        id: 'src',
        nameAr: 'تغذية 230V',
        imageUrl: '/assets/catalog/lp/lp_56.png',
        xPct: 16,
        yPct: 50,
        wPx: 66,
        hPx: 180,
        terminals: [
          { id: 'src:L', label: 'L', px: 50, py: 84, role: 'phase' },
          { id: 'src:N', label: 'N', px: 50, py: 12, role: 'neutral' },
        ],
      },
      {
        id: 'sw1',
        nameAr: 'مفتاح 1-Way (خلف)',
        imageUrl: '/assets/catalog/sw/sw_1g_1w_back.png',
        xPct: 50,
        yPct: 50,
        wPx: 138,
        hPx: 138,
        terminals: [
          { id: 'sw1:COM', label: 'COM', px: 35, py: 29, role: 'phase' },
          { id: 'sw1:L1', label: 'L1', px: 62, py: 29, role: 'control' },
        ],
      },
      {
        id: 'lamp',
        nameAr: 'مصباح LED E27',
        imageUrl: '/assets/catalog/lp/lp_35.png',
        xPct: 84,
        yPct: 50,
        wPx: 76,
        hPx: 188,
        terminals: [
          { id: 'lamp:L', label: 'L', px: 24, py: 78, role: 'control' },
          { id: 'lamp:N', label: 'N', px: 76, py: 78, role: 'neutral' },
        ],
      },
    ],
    requiredConnections: [
      { from: 'src:L', to: 'sw1:COM', role: 'phase', labelAr: 'تغذية الحار إلى COM' },
      { from: 'sw1:L1', to: 'lamp:L', role: 'control', labelAr: 'الحار الراجع إلى المصباح' },
      { from: 'src:N', to: 'lamp:N', role: 'neutral', labelAr: 'البارد مباشرة إلى المصباح' },
    ],
    forbiddenConnections: [
      { from: 'src:L', to: 'src:N', warningAr: 'خطر! قصر كهربائي مباشر بين الحار والبارد.' },
      { from: 'sw1:COM', to: 'src:N', warningAr: 'خطأ: لا توصل البارد بمفتاح الإنارة (قد يسبب قصراً عند الإغلاق).' },
    ],
  },
  {
    id: 'hc_2gang',
    order: 2,
    titleAr: 'إنارة صالة بمفتاح مزدوج (2-Gang)',
    subtitleAr: 'شغّل مصباحين مستقلين من مفتاح خطين بمشترك COM واحد',
    difficultyAr: 'متقدم',
    points: 550,
    hintAr: 'يدخل الحار في COM، ثم يخرج L1 للمصباح الأول وL2 للمصباح الثاني، بينما يشترك المصباحان بخط البارد (N).',
    successExplainAr: 'ممتاز! ربط المصباحين بالتوازي مع خط بارد مشترك يضمن إضاءة كل منهما بكامل الجهد 230V وبشكل مستقل.',
    devices: [
      {
        id: 'src',
        nameAr: 'قاطع إنارة C16',
        imageUrl: '/assets/catalog/lp/lp_56.png',
        xPct: 14,
        yPct: 50,
        wPx: 62,
        hPx: 170,
        terminals: [
          { id: 'src:L', label: 'L', px: 50, py: 84, role: 'phase' },
          { id: 'src:N', label: 'N', px: 50, py: 12, role: 'neutral' },
        ],
      },
      {
        id: 'sw2',
        nameAr: 'مفتاح 2-Gang (خلف)',
        imageUrl: '/assets/catalog/sw/sw_2g_1w_back.png',
        xPct: 48,
        yPct: 50,
        wPx: 138,
        hPx: 138,
        terminals: [
          { id: 'sw2:COM', label: 'COM', px: 50, py: 26, role: 'phase' },
          { id: 'sw2:L1', label: 'L1', px: 34, py: 71, role: 'control' },
          { id: 'sw2:L2', label: 'L2', px: 65, py: 71, role: 'control' },
        ],
      },
      {
        id: 'l1',
        nameAr: 'مصباح الصالة 1',
        imageUrl: '/assets/catalog/lp/lp_35.png',
        xPct: 82,
        yPct: 28,
        wPx: 58,
        hPx: 145,
        terminals: [
          { id: 'l1:L', label: 'L', px: 24, py: 78, role: 'control' },
          { id: 'l1:N', label: 'N', px: 76, py: 78, role: 'neutral' },
        ],
      },
      {
        id: 'l2',
        nameAr: 'مصباح الصالة 2',
        imageUrl: '/assets/catalog/lp/lp_35.png',
        xPct: 82,
        yPct: 74,
        wPx: 58,
        hPx: 145,
        terminals: [
          { id: 'l2:L', label: 'L', px: 24, py: 78, role: 'control' },
          { id: 'l2:N', label: 'N', px: 76, py: 78, role: 'neutral' },
        ],
      },
    ],
    requiredConnections: [
      { from: 'src:L', to: 'sw2:COM', role: 'phase', labelAr: 'الحار إلى COM' },
      { from: 'sw2:L1', to: 'l1:L', role: 'control', labelAr: 'خروج الخط 1 للمصباح الأول' },
      { from: 'sw2:L2', to: 'l2:L', role: 'control', labelAr: 'خروج الخط 2 للمصباح الثاني' },
      { from: 'src:N', to: 'l1:N', role: 'neutral', labelAr: 'البارد إلى المصباح الأول' },
      { from: 'l1:N', to: 'l2:N', role: 'neutral', labelAr: 'توصيل البارد بالتوازي للمصباح الثاني' },
    ],
    forbiddenConnections: [
      { from: 'src:L', to: 'src:N', warningAr: 'خطر! قصر مباشر بين الحار والبارد.' },
    ],
  },
  {
    id: 'hc_socket13a',
    order: 3,
    titleAr: 'مأخذ ثلاثي 13A مع تأريض كامل',
    subtitleAr: 'وصّل مأخذ كهربائي محمي بحار وبارد وسلك تأريض وقائي PE',
    difficultyAr: 'متقدم',
    points: 600,
    hintAr: 'تأكد من ربط كل طرف بمقابله الصحيح على ظهر المأخذ: L مع L، N مع N، والأرضي PE مع E.',
    successExplainAr: 'رائع! ربط سلك التأريض E يحمي مستخدمي الغسالات والثلاجات والأفران من الصعق الكهربائي عند تسرب التيار.',
    devices: [
      {
        id: 'bus',
        nameAr: 'لوحة التغذية L-N-PE',
        imageUrl: '/assets/catalog/lp/lp_01.png',
        xPct: 24,
        yPct: 50,
        wPx: 140,
        hPx: 168,
        terminals: [
          { id: 'bus:L', label: 'L1', px: 24, py: 90, role: 'phase' },
          { id: 'bus:N', label: 'N', px: 63, py: 90, role: 'neutral' },
          { id: 'bus:PE', label: 'PE', px: 76, py: 90, role: 'earth' },
        ],
      },
      {
        id: 'skt',
        nameAr: 'مأخذ 13A (خلف)',
        imageUrl: '/assets/catalog/sw/sw_socket_13a_back.png',
        xPct: 72,
        yPct: 50,
        wPx: 158,
        hPx: 158,
        terminals: [
          { id: 'skt:L', label: 'L', px: 22, py: 37, role: 'phase' },
          { id: 'skt:E', label: 'E', px: 40, py: 37, role: 'earth' },
          { id: 'skt:N', label: 'N', px: 59, py: 37, role: 'neutral' },
        ],
      },
    ],
    requiredConnections: [
      { from: 'bus:L', to: 'skt:L', role: 'phase', labelAr: 'الحار L إلى L' },
      { from: 'bus:N', to: 'skt:N', role: 'neutral', labelAr: 'البارد N إلى N' },
      { from: 'bus:PE', to: 'skt:E', role: 'earth', labelAr: 'التأريض PE إلى E' },
    ],
    forbiddenConnections: [
      { from: 'bus:L', to: 'skt:E', warningAr: 'خطر قاتل! توصيل الحار بالتأريض يُكهرب أجسام الأجهزة.' },
      { from: 'bus:L', to: 'skt:N', warningAr: 'خطر! عكس أو قصر الحار والبارد.' },
    ],
  },
  {
    id: 'hc_fan_reg',
    order: 4,
    titleAr: 'مروحة سقف مع منظم سرعة',
    subtitleAr: 'تحكم بسرعة مروحة السقف عبر ربط منظم السرعة على التوالي بالحار',
    difficultyAr: 'متقدم',
    points: 650,
    hintAr: 'المنظم يوضع على التوالي في السلك الحار فقط: L → L-In ومن L-Out إلى L بالمروحة، وN وPE مباشرة للمروحة.',
    successExplainAr: 'عمل احترافي! ربط المنظم بالتوالي في الحار يمنع قصر الدائرة ويسمح بضبط السرعة من 0 إلى 5 بأمان.',
    devices: [
      {
        id: 'src',
        nameAr: 'التغذية L-N-PE',
        imageUrl: '/assets/catalog/lp/lp_01.png',
        xPct: 16,
        yPct: 50,
        wPx: 118,
        hPx: 142,
        terminals: [
          { id: 'src:L', label: 'L1', px: 24, py: 90, role: 'phase' },
          { id: 'src:N', label: 'N', px: 63, py: 90, role: 'neutral' },
          { id: 'src:PE', label: 'PE', px: 76, py: 90, role: 'earth' },
        ],
      },
      {
        id: 'reg',
        nameAr: 'منظم المروحة (خلف)',
        imageUrl: '/assets/catalog/sw/sw_fan_reg_back.png',
        xPct: 50,
        yPct: 50,
        wPx: 138,
        hPx: 138,
        terminals: [
          { id: 'reg:IN', label: 'L-In', px: 31, py: 33, role: 'phase' },
          { id: 'reg:OUT', label: 'L-Out', px: 56, py: 33, role: 'control' },
        ],
      },
      {
        id: 'fan',
        nameAr: 'مروحة سقف',
        imageUrl: '/assets/catalog/lp/lp_29.png',
        xPct: 83,
        yPct: 50,
        wPx: 144,
        hPx: 132,
        terminals: [
          { id: 'fan:L', label: 'L', px: 42, py: 86, role: 'control' },
          { id: 'fan:N', label: 'N', px: 50, py: 86, role: 'neutral' },
          { id: 'fan:PE', label: 'PE', px: 58, py: 86, role: 'earth' },
        ],
      },
    ],
    requiredConnections: [
      { from: 'src:L', to: 'reg:IN', role: 'phase', labelAr: 'الحار إلى L-In' },
      { from: 'reg:OUT', to: 'fan:L', role: 'control', labelAr: 'خروج L-Out إلى المروحة' },
      { from: 'src:N', to: 'fan:N', role: 'neutral', labelAr: 'البارد مباشرة إلى المروحة' },
      { from: 'src:PE', to: 'fan:PE', role: 'earth', labelAr: 'التأريض إلى المروحة' },
    ],
    forbiddenConnections: [
      { from: 'reg:OUT', to: 'src:N', warningAr: 'خطر! لا تربط المنظم بالبارد مباشرةً.' },
    ],
  },
  {
    id: 'hc_geyser_dp',
    order: 5,
    titleAr: 'سخان ماء بمفتاح ثنائي القطب 32A',
    subtitleAr: 'عزل كامل للحار والبارد مع تأريض لسخان الماء (كيزر)',
    difficultyAr: 'متقدم جداً',
    points: 750,
    hintAr: 'تغذية السخان تدخل L IN وN IN بمفتاح 32A وتخرج من L OUT وN OUT إلى السخان، مع ربط التأريض EARTH E بجسم السخان.',
    successExplainAr: 'ممتاز! مفتاح 32A Double Pole يعزل الحار والبارد معاً في نفس اللحظة لحماية تامة في الحمامات والمطابخ.',
    devices: [
      {
        id: 'src',
        nameAr: 'تغذية 32A',
        imageUrl: '/assets/catalog/lp/lp_01.png',
        xPct: 16,
        yPct: 50,
        wPx: 118,
        hPx: 142,
        terminals: [
          { id: 'src:L', label: 'L1', px: 24, py: 90, role: 'phase' },
          { id: 'src:N', label: 'N', px: 63, py: 90, role: 'neutral' },
          { id: 'src:PE', label: 'PE', px: 76, py: 90, role: 'earth' },
        ],
      },
      {
        id: 'dp',
        nameAr: 'مفتاح 32A DP (خلف)',
        imageUrl: '/assets/catalog/sw/sw_dp_32a_back.png',
        xPct: 50,
        yPct: 50,
        wPx: 146,
        hPx: 146,
        terminals: [
          { id: 'dp:LIN', label: 'L IN', px: 29, py: 32, role: 'phase' },
          { id: 'dp:NIN', label: 'N IN', px: 66, py: 32, role: 'neutral' },
          { id: 'dp:LOUT', label: 'L OUT', px: 29, py: 71, role: 'phase' },
          { id: 'dp:NOUT', label: 'N OUT', px: 66, py: 71, role: 'neutral' },
          { id: 'dp:E', label: 'E', px: 80, py: 34, role: 'earth' },
        ],
      },
      {
        id: 'wh',
        nameAr: 'سخان الماء (كيزر)',
        imageUrl: '/assets/catalog/lp/lp_33.png',
        xPct: 84,
        yPct: 50,
        wPx: 120,
        hPx: 164,
        terminals: [
          { id: 'wh:L', label: 'L', px: 52, py: 72, role: 'phase' },
          { id: 'wh:N', label: 'N', px: 59, py: 72, role: 'neutral' },
          { id: 'wh:PE', label: 'PE', px: 67, py: 72, role: 'earth' },
        ],
      },
    ],
    requiredConnections: [
      { from: 'src:L', to: 'dp:LIN', role: 'phase', labelAr: 'دخول الحار L IN' },
      { from: 'src:N', to: 'dp:NIN', role: 'neutral', labelAr: 'دخول البارد N IN' },
      { from: 'dp:LOUT', to: 'wh:L', role: 'phase', labelAr: 'خروج الحار إلى السخان' },
      { from: 'dp:NOUT', to: 'wh:N', role: 'neutral', labelAr: 'خروج البارد إلى السخان' },
      { from: 'src:PE', to: 'dp:E', role: 'earth', labelAr: 'التأريض إلى EARTH' },
      { from: 'dp:E', to: 'wh:PE', role: 'earth', labelAr: 'التأريض إلى السخان' },
    ],
    forbiddenConnections: [
      { from: 'dp:LIN', to: 'dp:NIN', warningAr: 'خطر! قصر بين دخل الحار والبارد.' },
    ],
  },
  {
    id: 'hc_2way_stair',
    order: 6,
    titleAr: 'إنارة درج من مكانين (2-Way)',
    subtitleAr: 'صمّم دائرة الدرج الكلاسيكية باستخدام مفتاحَي طرف سلم (SPDT)',
    difficultyAr: 'متقدم جداً',
    points: 850,
    hintAr: 'الحار يدخل COM في المفتاح الأول، صل سلكي التبادل L1-L1 وL2-L2 بين المفتاحين، وخذ COM من المفتاح الثاني إلى المصباح.',
    successExplainAr: 'إبداع يا أسطى! الآن يمكنك تشغيل وإطفاء مصباح الدرج من الطابق السفلي أو العلوي بكل سلاسة.',
    devices: [
      {
        id: 'src',
        nameAr: 'التغذية 230V',
        imageUrl: '/assets/catalog/lp/lp_56.png',
        xPct: 11,
        yPct: 50,
        wPx: 54,
        hPx: 148,
        terminals: [
          { id: 'src:L', label: 'L', px: 50, py: 84, role: 'phase' },
          { id: 'src:N', label: 'N', px: 50, py: 12, role: 'neutral' },
        ],
      },
      {
        id: 's1',
        nameAr: 'مفتاح 2-Way (1)',
        imageUrl: '/assets/catalog/sw/sw_1g_2w_back.png',
        xPct: 35,
        yPct: 50,
        wPx: 126,
        hPx: 126,
        terminals: [
          { id: 's1:COM', label: 'COM', px: 50, py: 25, role: 'phase' },
          { id: 's1:L1', label: 'L1', px: 37, py: 67, role: 'control' },
          { id: 's1:L2', label: 'L2', px: 62, py: 67, role: 'control' },
        ],
      },
      {
        id: 's2',
        nameAr: 'مفتاح 2-Way (2)',
        imageUrl: '/assets/catalog/sw/sw_1g_2w_back.png',
        xPct: 63,
        yPct: 50,
        wPx: 126,
        hPx: 126,
        terminals: [
          { id: 's2:COM', label: 'COM', px: 50, py: 25, role: 'control' },
          { id: 's2:L1', label: 'L1', px: 37, py: 67, role: 'control' },
          { id: 's2:L2', label: 'L2', px: 62, py: 67, role: 'control' },
        ],
      },
      {
        id: 'lamp',
        nameAr: 'مصباح الدرج',
        imageUrl: '/assets/catalog/lp/lp_35.png',
        xPct: 87,
        yPct: 50,
        wPx: 66,
        hPx: 162,
        terminals: [
          { id: 'lamp:L', label: 'L', px: 24, py: 78, role: 'control' },
          { id: 'lamp:N', label: 'N', px: 76, py: 78, role: 'neutral' },
        ],
      },
    ],
    requiredConnections: [
      { from: 'src:L', to: 's1:COM', role: 'phase', labelAr: 'الحار إلى COM المفتاح الأول' },
      { from: 's1:L1', to: 's2:L1', role: 'control', labelAr: 'سلك التبادل الأول (L1-L1)' },
      { from: 's1:L2', to: 's2:L2', role: 'control', labelAr: 'سلك التبادل الثاني (L2-L2)' },
      { from: 's2:COM', to: 'lamp:L', role: 'control', labelAr: 'من COM المفتاح الثاني إلى المصباح' },
      { from: 'src:N', to: 'lamp:N', role: 'neutral', labelAr: 'البارد مباشرة إلى المصباح' },
    ],
    forbiddenConnections: [
      { from: 's1:COM', to: 'src:N', warningAr: 'خطر! لا تربط البارد بالطرف المشترك.' },
    ],
  },
  {
    id: 'hc_photocell',
    order: 7,
    titleAr: 'إنارة حديقة أوتوماتيكية بخلية ضوئية',
    subtitleAr: 'شغّل مصباح الحديقة تلقائياً عند حلول الظلام عبر Photocell',
    difficultyAr: 'متقدم جداً',
    points: 800,
    hintAr: 'الخلية تحتاج بارد مشترك (N) وحار دخول (LINE)، ويخرج السلك الأحمر (LOAD) إلى طرف المصباح الحار L.',
    successExplainAr: 'رائع! الخلية الضوئية توفر الطاقة وتعمل أوتوماتيكياً دون تدخل بشري كل مساء وصباح.',
    devices: [
      {
        id: 'src',
        nameAr: 'التغذية 230V',
        imageUrl: '/assets/catalog/lp/lp_56.png',
        xPct: 16,
        yPct: 50,
        wPx: 62,
        hPx: 170,
        terminals: [
          { id: 'src:L', label: 'L', px: 50, py: 84, role: 'phase' },
          { id: 'src:N', label: 'N', px: 50, py: 12, role: 'neutral' },
        ],
      },
      {
        id: 'pc',
        nameAr: 'خلية ضوئية Photocell',
        imageUrl: '/assets/catalog/lp/lp_49.png',
        xPct: 50,
        yPct: 50,
        wPx: 146,
        hPx: 158,
        terminals: [
          { id: 'pc:N', label: 'N', px: 43, py: 58, role: 'neutral' },
          { id: 'pc:L', label: 'LINE', px: 50, py: 58, role: 'phase' },
          { id: 'pc:LOAD', label: 'LOAD', px: 58, py: 58, role: 'control' },
        ],
      },
      {
        id: 'lamp',
        nameAr: 'إنارة الحديقة',
        imageUrl: '/assets/catalog/lp/lp_35.png',
        xPct: 84,
        yPct: 50,
        wPx: 72,
        hPx: 178,
        terminals: [
          { id: 'lamp:L', label: 'L', px: 24, py: 78, role: 'control' },
          { id: 'lamp:N', label: 'N', px: 76, py: 78, role: 'neutral' },
        ],
      },
    ],
    requiredConnections: [
      { from: 'src:L', to: 'pc:L', role: 'phase', labelAr: 'الحار إلى LINE في الخلية' },
      { from: 'src:N', to: 'pc:N', role: 'neutral', labelAr: 'البارد إلى N في الخلية' },
      { from: 'pc:LOAD', to: 'lamp:L', role: 'control', labelAr: 'خرج LOAD إلى المصباح' },
      { from: 'pc:N', to: 'lamp:N', role: 'neutral', labelAr: 'البارد المشترك إلى المصباح' },
    ],
  },
  {
    id: 'hc_panel_rccb',
    order: 8,
    titleAr: 'لوحة حماية منزلية (MCB + RCCB 30mA)',
    subtitleAr: 'التحدي الكبير: غذِّ مأخذ 13A عبر قاطع MCB ثم قاطع تسرب أرضي RCCB',
    difficultyAr: 'تحدي الأسطى',
    points: 1000,
    hintAr: 'يخرج الحار من MCB إلى 1/L في RCCB، ويدخل البارد إلى N في RCCB، ومن أسفل RCCB يخرج الحار والبارد نحو المقبس مع التأريض PE.',
    successExplainAr: 'أنت أسطى حقيقي! هذه اللوحة تجمع الحماية من القصر والحمل الزائد (MCB) وحماية الإنسان من الصعق (RCCB 30mA).',
    devices: [
      {
        id: 'src',
        nameAr: 'المصدر الرئيسي',
        imageUrl: '/assets/catalog/lp/lp_01.png',
        xPct: 12,
        yPct: 50,
        wPx: 104,
        hPx: 124,
        terminals: [
          { id: 'src:L', label: 'L1', px: 24, py: 90, role: 'phase' },
          { id: 'src:N', label: 'N', px: 63, py: 90, role: 'neutral' },
          { id: 'src:PE', label: 'PE', px: 76, py: 90, role: 'earth' },
        ],
      },
      {
        id: 'mcb',
        nameAr: 'MCB 1P C16',
        imageUrl: '/assets/catalog/lp/lp_56.png',
        xPct: 35,
        yPct: 50,
        wPx: 54,
        hPx: 158,
        terminals: [
          { id: 'mcb:IN', label: '1/L', px: 50, py: 12, role: 'phase' },
          { id: 'mcb:OUT', label: '2', px: 50, py: 84, role: 'phase' },
        ],
      },
      {
        id: 'rcd',
        nameAr: 'RCCB 2P 30mA',
        imageUrl: '/assets/catalog/lp/lp_60.png',
        xPct: 59,
        yPct: 50,
        wPx: 102,
        hPx: 162,
        terminals: [
          { id: 'rcd:LIN', label: '1/L', px: 34, py: 12, role: 'phase' },
          { id: 'rcd:NIN', label: 'N', px: 66, py: 12, role: 'neutral' },
          { id: 'rcd:LOUT', label: '2', px: 34, py: 85, role: 'phase' },
          { id: 'rcd:NOUT', label: 'N', px: 66, py: 85, role: 'neutral' },
        ],
      },
      {
        id: 'skt',
        nameAr: 'مأخذ 13A (خلف)',
        imageUrl: '/assets/catalog/sw/sw_socket_13a_back.png',
        xPct: 85,
        yPct: 50,
        wPx: 122,
        hPx: 122,
        terminals: [
          { id: 'skt:L', label: 'L', px: 22, py: 37, role: 'phase' },
          { id: 'skt:E', label: 'E', px: 40, py: 37, role: 'earth' },
          { id: 'skt:N', label: 'N', px: 59, py: 37, role: 'neutral' },
        ],
      },
    ],
    requiredConnections: [
      { from: 'src:L', to: 'mcb:IN', role: 'phase', labelAr: 'المصدر إلى دخل MCB' },
      { from: 'mcb:OUT', to: 'rcd:LIN', role: 'phase', labelAr: 'خرج MCB إلى دخل RCCB' },
      { from: 'src:N', to: 'rcd:NIN', role: 'neutral', labelAr: 'البارد إلى دخل RCCB' },
      { from: 'rcd:LOUT', to: 'skt:L', role: 'phase', labelAr: 'خرج حار RCCB إلى المقبس' },
      { from: 'rcd:NOUT', to: 'skt:N', role: 'neutral', labelAr: 'خرج بارد RCCB إلى المقبس' },
      { from: 'src:PE', to: 'skt:E', role: 'earth', labelAr: 'التأريض PE إلى المقبس' },
    ],
    forbiddenConnections: [
      { from: 'rcd:LOUT', to: 'skt:N', warningAr: 'خطر! عكس الحار والبارد.' },
      { from: 'src:L', to: 'skt:L', warningAr: 'خطأ: تجاوزت قواطع الحماية MCB وRCCB!' },
    ],
  },
];

export const TOTAL_HOME_DESIGN_POINTS = HOME_CIRCUIT_CHALLENGES.reduce((s, c) => s + c.points, 0);
