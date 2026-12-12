/* 나이트 6시 차팅 문구 · 기구별 문장 · ADR 문장 · DPAR 약물 문구
   문구를 고치려면 이 파일의 따옴표 안 문장만 바꾸면 됩니다.  (  ) 는 빈칸입니다. */

window.SIX = {
  sleep: {
    title: '① 수면', single: true,
    items: [
      '수면상태 양호함.',
      '수면상태 보통임.',
      '수면상태 불량함.',
      '밤사이 깊은 수면 취함.',
      '간헐적으로 깨나 대체로 수면 취함.',
      '수면 취하지 못하고 뒤척이는 모습 관찰되어 수면 격려함.',
      '스마트폰 하는 모습 보여 수면 격려함.',
      '통증 호소로 수면 취하지 못하여 처방된 진통제 투여 후 수면 취함.',
      '수면 취하지 못하여 처방된 수면제 PO 투여 후 수면 취함.',
      '빈뇨로 자주 깨어 수면상태 불량함.'
    ]
  },
  plan: {
    title: '② 금일 예정',
    items: [
      '금일 특이 예정 사항 없음.',
      '금일 수술 예정으로 자정부터 NPO 유지 중임.',
      '금일 수술 예정으로 수술 전 처치 시행 예정임.',
      '금일 퇴원 예정임.',
      '금일 회진 후 퇴원 여부 결정 예정임.',
      '금일 CT 검사 예정임.',
      '금일 조영제 검사 예정으로 NPO 유지 중임.',
      '금일 MRI 검사 예정임.',
      '금일 시술 예정으로 NPO 유지 중임.',
      '금일 (  ) 검사 예정임.',
      '금일 foley catheter 제거 예정임.',
      '금일 배액관 제거 여부 확인 예정임.',
      '금일 POD #(  )일임.',
      '금일 아침 채혈 시행함.',
      '금일 전동 예정임.'
    ]
  },
  close: {
    title: '④ 안내 · 마무리',
    items: [
      '도움 필요 시 호출벨 눌러 알리도록 설명함.',
      '불편감 및 도움 필요 시 호출벨 눌러 간호사 호출하도록 재교육함.',
      '호출벨 손 닿는 곳에 위치함 확인함.',
      '침상난간 올려져 있음 확인함.',
      '낙상 주의하도록 설명함.',
      '침상에서 내려올 때 천천히 일어나도록 설명함.',
      '라인 꺾이거나 당겨지지 않도록 주의하도록 설명함.',
      '통증 호소 없이 안정 중임.',
      '특이 호소 없이 안정 중임.',
      'V/S stable함.',
      '보호자 상주 중임.'
    ]
  }
};

/* 기구·삽관: text(옵션) = 6시 차팅 문장, adr = ADR 문장 후보(첫 번째가 기본), group = 같은 ADR로 묶을 이름 */
window.DEVICES = [
  { id: 'foley', label: 'Foley',
    opts: [['size', ['14', '16', '18', '20', '22']], ['way', ['2way', '3way']], ['cbi', ['', 'CBI']], ['color', ['yellowish', 'clear', 'pinkish', 'reddish', 'bloody', 'cloudy']]],
    def: { size: '16', way: '2way', cbi: '', color: 'yellowish' },
    text: o => `${o.size}Fr ${o.way} foley catheter c urine bag${o.cbi ? ' c CBI' : ''} 유지 중으로 ${o.color}한 양상임.`,
    group: 'foley' },
  { id: 'iv', label: 'IV',
    opts: [['kind', ['IV', 'PICC', 'C-line', 'Port']], ['what', ['fluid', '항생제', 'TPN', '항암제']]],
    def: { kind: 'IV', what: 'fluid' },
    text: o => `${o.kind} 통해 ${o.what} 유지 중으로 부종, 발적 없이 site clear함.`,
    group: 'iv' },
  { id: 'jp', label: 'JP',
    opts: [['site', ['Abdomen', 'Rt. neck', 'Lt. neck', 'neck', 'Rt. flank', 'Lt. flank', 'scrotal', 'breast']], ['n', ['1', '2']], ['color', ['bloody', 'serosanguinous', 'serous', '']]],
    def: { site: 'Abdomen', n: '1', color: 'bloody' },
    text: o => `${o.site} JP ${o.n}ea 유지 중${o.color ? `으로 ${o.color}한 배액 양상 관찰됨.` : '임.'}`,
    group: 'drain', name: 'JP' },
  { id: 'hemo', label: 'Hemovac',
    opts: [['site', ['Abdomen', 'neck', 'Rt. flank', 'Lt. flank', 'thigh']], ['color', ['bloody', 'serosanguinous', 'serous', '']]],
    def: { site: 'Abdomen', color: 'bloody' },
    text: o => `${o.site} Hemovac 유지 중${o.color ? `으로 ${o.color}한 배액 양상 관찰됨.` : '임.'}`,
    group: 'drain', name: 'Hemovac' },
  { id: 'pcn', label: 'PCN',
    opts: [['side', ['Rt.', 'Lt.', 'Both']], ['color', ['yellowish', 'clear', 'pinkish', 'reddish', 'bloody']]],
    def: { side: 'Rt.', color: 'yellowish' },
    text: o => `${o.side} PCN 유지 중으로 ${o.color}한 양상의 소변 배액됨.`,
    group: 'drain', name: 'PCN' },
  { id: 'pcd', label: 'PCD',
    opts: [['site', ['Abdomen', 'Rt. flank', 'Lt. flank', 'chest', 'pelvic']], ['color', ['serous', 'serosanguinous', 'bloody', 'purulent', '']]],
    def: { site: 'Abdomen', color: 'serous' },
    text: o => `${o.site} PCD 유지 중${o.color ? `으로 ${o.color}한 배액 양상 관찰됨.` : '임.'}`,
    group: 'drain', name: 'PCD' },
  { id: 'o2', label: 'O2',
    opts: [['dev', ['nasal prong', 'facial mask', 'venturi mask', 'high flow']], ['flow', ['1', '2', '3', '4', '5', '6']]],
    def: { dev: 'nasal prong', flow: '2' },
    text: o => `${o.dev} O2 ${o.flow}L/min 적용 중임.`,
    group: 'o2' },
  { id: 'pca', label: 'IV PCA', opts: [], def: {},
    text: () => 'IV PCA 유지 중으로 사용방법 재교육함.', group: 'iv' },
  { id: 'ltube', label: 'L-tube',
    opts: [['size', ['12', '14', '16', '18']], ['use', ['feeding', 'natural drainage']]],
    def: { size: '16', use: 'feeding' },
    text: o => `L-tube ${o.size}Fr 유지 중으로 ${o.use} 시행 중임.`,
    group: 'ltube' },
  { id: 'trach', label: '기관절개관',
    opts: [['brand', ['tracoe', 'shiley', 'portex']], ['size', ['6', '6.5', '7', '7.5', '8']]],
    def: { brand: 'tracoe', size: '7' },
    text: o => `${o.brand} ${o.size}번 유지 중임.`,
    group: 'trach' },
  { id: 'restr', label: '신체보호대',
    opts: [['site', ['양쪽 손목', '양쪽 손목·발목', '상체']]],
    def: { site: '양쪽 손목' },
    text: o => `${o.site} 신체보호대 적용 중으로 피부상태 및 혈액순환 이상 없음.`,
    group: 'restr' },
  { id: 'ekg', label: 'EKG', opts: [], def: {},
    text: () => 'EKG monitoring 중임.', group: 'ekg' },
  { id: 'stock', label: '탄력스타킹', opts: [], def: {},
    text: () => '탄력스타킹 유지 중임.', group: null }
];

/* ADR 문장 — {name} 은 선택한 배액관 이름(JP, PCN …)으로 바뀝니다 */
window.ADR = {
  foley: [
    'foley catheter 유지 중으로 간호인력이 소변백 비워줌.',
    'foley catheter 유지 중으로 간호인력이 소변백 비우며 소변 양상 관찰함.',
    'foley catheter 유지 중으로 소변백이 바닥에 닿지 않도록 간호인력이 위치 조정하며 소변백 비워줌.'
  ],
  drain: [
    '{name} 유지 중으로 간호인력이 배액백 비우며 배액량 및 양상 관찰함.',
    '{name} 유지 중으로 환의 교환 및 이동 시 배액관 당겨지지 않도록 간호인력이 도움을 줌.',
    '{name} 유지 중으로 배액관 유지방법 교육하며 불편감 있을 시 호출벨 눌러 간호사 호출하도록 교육함.'
  ],
  iv: [
    '정맥 내 수액요법 유지 중으로 환의 교환 시 간호인력이 도움을 줌.',
    '정맥 내 수액요법 유지 중으로 환의 교환 및 이동 시 라인 당겨지지 않도록 간호인력이 도움을 줌.',
    '정맥 내 수액요법 유지 중으로 화장실 이동 시 폴대 이동을 간호인력이 도와줌.'
  ],
  o2: [
    '산소 적용 중인 분으로 침상 밖 이동 시 휠체어에 산소탱크 연결하여 이동하는 등 간호인력의 도움 필요로 함.',
    '산소 적용 중으로 혼자 이동하기 어려워 간호인력 도움 받아 휠체어로 이동함.'
  ],
  ltube: [
    'L-tube를 keep한 상태로 간호인력이 feeding 시행함.',
    'L-tube feeding 시행함. 식사 동안 옆에서 흡인양상 관찰함.'
  ],
  trach: ['기관절개관 유지 중으로 간호인력이 수시로 객담 흡인 시행함.'],
  restr: ['신체보호대 적용 중으로 간호인력이 2시간마다 풀어주며 피부상태, 혈액순환 관찰함.'],
  ekg: ['EKG monitoring 중으로 간호인력이 리듬 양상 관찰함.'],
  none: [
    '침상 밖 이동, 체위변경, 식사섭취, 배뇨 및 배변, 개인위생, 옷입기를 의존없이 시행할 수 있으며 정서적 불안이나 이상증상 없이 안정되어 보이고 지시이행 원활함.',
    '환자 스스로 침상 내 체위변경 가능하며 스스로 식사, 침상 밖 이동 가능하나 낙상 위험성 있어 필요시 간호인력 도움 제공함.',
    '침상에서는 스스로 체위변경 가능하나 침상 밖으로 나오는 데는 어려움이 있어 몸의 일부를 지지하며 도움을 줌.',
    '전신 허약감 있어 이동 시 낙상 위험성 높음. 침대에서 내려올 때 간호인력의 팔에 지지해 안전하게 이동함.'
  ]
};
window.ADR_LABEL = { foley: 'Foley', drain: '배액관', iv: 'IV', o2: 'O2', ltube: 'L-tube', trach: '기관절개관', restr: '신체보호대', ekg: 'EKG', none: '기구 없음' };

/* DPAR — 처음 로그인했을 때의 즐겨찾기 */
window.DPAR_FAV = [
  '약물 부작용 (지식부족)', '낙상 1 (일반 신환)', '낙상 2 (고위험)', '낙상 (나이트 · side rail)',
  '신환 감염위험성', '감염 위험성 (수술·상처)', '정맥염 위험성 (일반 IV)', 'F-cath 관리 (지식부족)'
];

/* 약물 지식부족 DPAR: 약물을 고르면 D의 "(  ) 약물"에 이름이 들어가고 A에 주의사항 한 줄이 붙습니다 */
window.DRUGS = [
  ['항생제', '투여 중 발진, 가려움, 호흡곤란 등 과민반응 발생 시 즉시 알리도록 설명함.'],
  ['마약성 진통제', '어지러움, 오심, 졸림이 있을 수 있어 침상 밖 이동 시 낙상 주의하도록 설명함.'],
  ['해열진통제(NSAIDs)', '속쓰림 등 위장장애 발생 시 알리도록 설명함.'],
  ['항응고제', '잇몸 출혈, 혈뇨, 멍 등 출혈 증상 발생 시 알리도록 설명함.'],
  ['항혈소판제', '출혈 경향이 있을 수 있어 멍, 혈변, 혈뇨 등 발생 시 알리도록 설명함.'],
  ['이뇨제', '소변량이 늘어 화장실 이용이 잦을 수 있어 낙상 주의하도록 설명함.'],
  ['수면제', '복용 후 어지러움 있을 수 있어 침상 밖 이동 시 호출벨 눌러 도움 받도록 설명함.'],
  ['인슐린', '식은땀, 어지러움, 떨림 등 저혈당 증상 발생 시 알리도록 설명함.'],
  ['경구 혈당강하제', '식사를 거르지 않도록 하며 저혈당 증상 발생 시 알리도록 설명함.'],
  ['혈압약', '기립성 저혈압 예방 위해 천천히 일어나도록 설명함.'],
  ['전립선 비대증 약(α-blocker)', '어지러움 있을 수 있어 앉았다 일어날 때 천천히 움직이도록 설명함.'],
  ['방광 진경제', '입마름, 변비 발생할 수 있음을 설명함.'],
  ['변비약', '복통, 설사 발생 시 알리도록 설명함.'],
  ['철분제', '변 색이 검게 변할 수 있음을 설명함.'],
  ['스테로이드', '혈당 상승, 속쓰림 등이 있을 수 있어 임의로 중단하지 않도록 설명함.'],
  ['항히스타민제', '졸림 있을 수 있어 낙상 주의하도록 설명함.'],
  ['위장약', '처방된 시간에 맞추어 복용하도록 설명함.'],
  ['항암제', '오심, 구토, 설사 증세가 나타날 수 있음을 설명함.']
];
