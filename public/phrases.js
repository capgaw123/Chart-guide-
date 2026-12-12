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
  ekg: ['EKG monitoring 중으로 간호인력이 리듬 양상 관찰함.']
};
window.ADR_LABEL = { foley: 'Foley', drain: '배액관', iv: 'IV', o2: 'O2', ltube: 'L-tube', trach: '기관절개관', restr: '신체보호대', ekg: 'EKG' };

/* DPAR — 처음 로그인했을 때의 즐겨찾기 */
window.DPAR_FAV = [
  '약물 부작용 (지식부족)', '낙상 1 (일반 신환)', '낙상 2 (고위험)', '낙상 (나이트 · side rail)',
  '신환 감염위험성', '감염 위험성 (수술·상처)', '정맥염 위험성 (일반 IV)', 'F-cath 관리 (지식부족)'
];

/* 새로 만든 DPAR — dpar.js 와 같은 형식 (## 분류, # 이름, D:/P:/A:/R:, ~A 는 처음에 꺼진 줄) */
window.DPAR_EXTRA = String.raw`
## 새로 추가 (나이트·병동)
# 수면장애 (야간 빈뇨)
D: 밤사이 소변 보러 (  )회 깨어 수면 취하지 못했다고 함.
D: “밤에 소변 때문에 자꾸 깨요.”
P: 야간 빈뇨로 인한 수면 방해가 줄어든다.
A: 취침 2~3시간 전부터 수분 섭취 줄이도록 설명함.
A: 취침 전 배뇨하도록 하며 카페인 음료 피하도록 설명함.
A: 야간 화장실 이용 시 침상 등 켜고 천천히 일어나도록 하며 필요시 호출벨 누르도록 설명함.
~A: 소변기 침상 옆에 비치함.
R: 야간 배뇨 횟수 (  )회로 감소하였으며 수면 취함.
R: 설명 내용에 대해 알겠다고 말함.
# 수술 전 금식 (지식부족)
D: 금일 (  ) 수술 예정으로 자정부터 NPO 필요함.
D: “물도 마시면 안 되나요?”
P: 수술 전 금식의 필요성을 이해하고 금식을 유지한다.
A: 마취 중 구토 및 흡인 예방을 위해 금식이 필요함을 설명함.
A: 물, 껌, 사탕도 섭취하지 않도록 설명함.
A: 입마름 시 입안 헹구기만 하도록 설명함.
~A: 금식 표지판 침상에 부착함.
R: 자정부터 금식 유지 중임.
# 변비 (수술 후·진통제)
D: 수술 후 (  )일째 배변 없음.
D: 마약성 진통제 투여 중으로 배변 없음.
D: “배가 더부룩하고 변이 안 나와요.”
P: 배변 양상이 회복된다.
A: 복부 팽만, 장음 사정함.
A: 금기 없을 시 수분 섭취와 섬유질 식이 격려함.
A: 가능한 범위에서 조기 보행 격려함.
~A: 담당의에게 보고 후 처방된 변비약 투여함.
R: 배변 (  )회 있었다고 말함.
R: 복부 불편감 호소 없음.
# 배액관 관리 (지식부족)
D: (  ) 유지 중임.
D: “이 관은 언제 빼나요?”
D: 배액관 당겨진 채로 움직이는 모습 관찰됨.
P: 배액관 관리 방법을 이해하고 이행한다.
A: 배액관이 꺾이거나 당겨지지 않도록 환의에 고정하도록 설명함.
A: 배액백은 삽입 부위보다 아래에 위치하도록 설명함.
A: 배액 양상 변화, 삽입 부위 통증·출혈·새는 느낌 있을 시 알리도록 설명함.
~A: 배액관 제거 시기는 배액량 확인 후 담당의가 결정함을 설명함.
R: 배액관 관리 방법에 대해 이해했다고 말함.
# CBI 유지 중 방광경련
D: CBI 유지 중 하복부 쥐어짜는 통증 호소함.
D: foley catheter 주위로 소변 새는 모습 관찰됨.
P: 방광경련으로 인한 통증이 감소한다.
A: 카테터 꺾임, 혈괴로 인한 막힘 여부 확인함.
A: CBI 주입 속도와 배액 양상 관찰함.
A: 배뇨하려고 힘주지 않도록 설명함.
~A: 담당의에게 보고 후 처방된 진경제 투여함.
R: 하복부 통증 감소했다고 말함.
R: 배액 양상 (  )함.
# 출혈 위험성 (항응고제)
D: (  ) 복용 중으로 출혈 위험성 있음.
D: 수술 전 항응고제 중단 중임.
P: 출혈 증상 없이 치료를 유지한다.
A: 잇몸 출혈, 멍, 혈뇨, 흑변 등 출혈 증상 관찰하며 발생 시 알리도록 설명함.
A: 부드러운 칫솔 사용, 코 세게 풀지 않도록 설명함.
A: 주사 부위 지혈을 충분히 시행함.
R: 출혈 증상 관찰되지 않음.
# 수술 전 불안
D: “수술이 무서워요, 잘 될까요?”
D: 수술 전날 밤 잠을 이루지 못하고 걱정하는 모습 보임.
P: 수술에 대한 불안감이 감소한다.
A: 불안 정도를 사정하며 걱정되는 부분을 표현하도록 격려함.
A: 수술 당일 진행 과정(이송, 마취, 회복실)에 대해 설명함.
~A: 담당의 설명이 더 필요할 경우 연결해 드림.
R: 설명 듣고 안심된다고 말함.
R: 수면 취함.
# 무기폐 예방 (수술 후 심호흡)
D: 전신마취 하 수술 후 POD (  )일임.
D: 통증으로 기침, 심호흡 하지 않으려 함.
P: 수술 후 호흡기 합병증이 발생하지 않는다.
A: 2시간마다 심호흡과 기침 하도록 격려함.
A: 기침 시 베개로 수술 부위 지지하도록 설명함.
~A: incentive spirometer 사용법 교육함.
A: 가능한 범위에서 조기 보행 격려함.
R: 심호흡 및 기침 잘 이행함.
R: SpO2 (  )% 유지됨.
# 자가배뇨 확인 (foley 제거 후)
D: 금일 (  )시 foley catheter 제거함.
D: foley 제거 후 (  )시간 동안 자가배뇨 없음.
P: foley catheter 제거 후 자가배뇨 한다.
A: 제거 후 6~8시간 내 자가배뇨 여부 확인하도록 설명함.
A: 배뇨 시 통증, 혈뇨, 잔뇨감 있을 시 알리도록 설명함.
~A: 담당의 처방에 따라 잔뇨량(PVR) 측정함.
R: 자가배뇨 (  )cc 확인함.
R: 배뇨 불편감 호소 없음.
`;
