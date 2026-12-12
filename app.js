{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const LS = {
  get(k, d) { try { const v = localStorage.getItem('nc:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('nc:' + k, JSON.stringify(v)); } catch (e) {} }
};
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const toMin = t => { const [h, m] = String(t).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const DUTYNAME = { D: 'Day', E: 'Evening', N: 'Night' };
const KIND = { round: '라운딩', six: '6시 차팅', dpar: 'DPAR' };

/* ---------- 데이터 ---------- */
const COLS = ['patients', 'charts', 'memos', 'routines', 'phones', 'settings'];
const D = {}; COLS.forEach(c => D[c] = {});
let db = null, readOnly = false;

function fail(e) {
  const code = e && e.code;
  if (code === 'invalid_argument') { readOnly = true; toast('저장 권한이 없습니다 (공유 권한: Contributor 이상 필요)'); }
  else if (code === 'quota_exceeded') toast('저장 공간이 가득 찼습니다 — 기록 보기에서 오래된 기록을 정리하세요');
  else toast('저장 실패 — 잠시 후 다시 시도하세요');
}
async function put(col, id, data) {
  D[col] = { ...D[col], [id]: data };
  render();
  if (db) { try { await db.collection(col).doc(id).set(data); } catch (e) { fail(e); } }
  else LS.set('db:' + col, D[col]);
}
async function del(col, id) {
  const n = { ...D[col] }; delete n[id]; D[col] = n;
  render();
  if (db) { try { await db.collection(col).doc(id).delete(); } catch (e) { fail(e); } }
  else LS.set('db:' + col, D[col]);
}

/* ---------- 상태 ---------- */
const S = {
  tab: LS.get('tab', 'round'), pid: null, dutyOv: null, tpl: 0, tq: '',
  dsel: {}, drafts: {}, six: {}, logPid: '', logKind: '', logDate: '', showHidden: false, pq2: ''
};

const hours = () => (D.settings.main && D.settings.main.hours) || [7, 15, 23];
function autoDuty(now) {
  const [d, e, n] = hours(); const h = now.getHours() + now.getMinutes() / 60;
  return (h >= n || h < d) ? 'N' : h >= e ? 'E' : 'D';
}
const duty = () => S.dutyOv || autoDuty(new Date());
function dutyKey() {
  const now = new Date(); const dd = new Date(now);
  if (duty() === 'N' && now.getHours() < hours()[0]) dd.setDate(dd.getDate() - 1);
  return ymd(dd) + '-' + duty();
}
const bedIdx = id => { const i = BEDS.indexOf(id); return i < 0 ? 999 : i; };
const patients = () => Object.entries(D.patients)
  .filter(([id]) => BEDS.includes(id))
  .sort((a, b) => bedIdx(a[0]) - bedIdx(b[0]));
const pname = p => p ? `${p.room || ''} ${p.label || ''}`.trim() : '';

/* ---------- 문장 생성 ---------- */
const devText = d => { const def = DEV[d.t]; return def ? def.text(d) : ''; };
const devAdr = d => { const def = DEV[d.t]; return def ? def.adr(d) : ''; };
function draft(pid) {
  const k = pid + '|' + dutyKey();
  return S.drafts[k] || (S.drafts[k] = { status: 0, closing: [0], extra: '', excl: [], text: null });
}
function genRound(p, dr) {
  const st = ROUND.status[duty()];
  const out = (p.devices || []).filter((d, i) => !dr.excl.includes(i)).map(devText).filter(Boolean);
  if (dr.status >= 0 && st[dr.status]) out.push(st[dr.status]);
  if (dr.extra.trim()) out.push(dr.extra.trim());
  dr.closing.forEach(i => ROUND.closing[i] && out.push(ROUND.closing[i]));
  return out.join(' ');
}
function draft6(pid) {
  const k = pid + '|' + dutyKey();
  return S.six[k] || (S.six[k] = { sleep: 0, excl: [], adrOff: [], extra: '', text: null });
}
function adrList(p) {
  const s = [];
  (p.devices || []).forEach(d => { const a = devAdr(d); if (a && !s.includes(a)) s.push(a); });
  (p.adl || []).forEach(a => { if (!s.includes(a)) s.push(a); });
  return s;
}
function genSix(p, dr) {
  const out = [`수면상태 ${ROUND.sleep[dr.sleep]}함.`];
  (p.devices || []).forEach((d, i) => { if (!dr.excl.includes(i)) { const t = devText(d); if (t) out.push(t); } });
  if (dr.extra.trim()) out.push(dr.extra.trim());
  adrList(p).forEach(a => { if (!dr.adrOff.includes(a)) out.push(a); });
  return out.join(' ');
}

/* ---------- DPAR 파싱 ---------- */
const TPL = [];
(() => {
  let cat = '', cur = null;
  DPAR_SRC.split('\n').forEach(raw => {
    const l = raw.trim(); if (!l) return;
    if (l.startsWith('## ')) { cat = l.slice(3); return; }
    if (l.startsWith('# ')) { cur = { cat, name: l.slice(2), D: [], P: [], A: [], R: [] }; TPL.push(cur); return; }
    const m = l.match(/^(~?)([DPAR]):\s*(.*)$/);
    if (m && cur) cur[m[2]].push({ t: m[3], off: !!m[1] });
  });
})();
function dsel(i) {
  if (S.dsel[i]) return S.dsel[i];
  const t = TPL[i];
  const s = { D: [0], P: [0], A: t.A.map((a, j) => a.off ? -1 : j).filter(j => j >= 0), R: [0], txt: {} };
  return (S.dsel[i] = s);
}
/* 출력은 D / P / R 세 칸. P 칸 = "P: 목표" + 다음 줄부터 중재(A) */
function dparOut(i) {
  const t = TPL[i], s = dsel(i), o = {};
  const pick = k => s[k].slice().sort((a, b) => a - b).map(j => t[k][j] && t[k][j].t).filter(Boolean);
  const gen = {
    D: 'D: ' + pick('D').join(' '),
    P: ['P: ' + pick('P').join(' '), ...pick('A')].join('\n'),
    R: 'R: ' + pick('R').join(' ')
  };
  for (const k of ['D', 'P', 'R']) o[k] = s.txt[k] != null ? s.txt[k] : gen[k];
  return o;
}
const dparFull = o => [o.D, o.P, o.R].join('\n');
const blanks = s => (String(s).match(/\(\s*\)/g) || []).length;

/* ---------- 공통 UI ---------- */
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800); }
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('복사됨 — EMR에 붙여넣기 하세요'); }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (er) {}
    ta.remove(); toast(ok ? '복사됨' : '복사 실패 — 글을 직접 선택해 복사하세요');
  }
}
function saveChart(p, pid, kind, text) {
  if (!text.trim()) { toast('내용이 비어 있습니다'); return; }
  put('charts', uid(), { pid: pid || '', room: p ? p.room : '', label: p ? p.label : '', kind, duty: duty(), dkey: dutyKey(), text, at: Date.now() });
  toast('복사 + 기록 저장됨');
}
const savedIn = (pid, kind) => Object.values(D.charts).filter(c => c.pid === pid && c.kind === kind && c.dkey === dutyKey()).sort((a, b) => b.at - a.at);

/* ---------- 렌더 ---------- */
function render() {
  const a = document.activeElement, id = a && a.id; let s0, s1;
  try { s0 = a.selectionStart; s1 = a.selectionEnd; } catch (e) {}
  renderTop(); renderSide(); renderView(); if (typeof tick === 'function') tick();
  if (id) { const n = document.getElementById(id); if (n && n !== a) { n.focus(); try { n.setSelectionRange(s0, s1); } catch (e) {} } }
}
function renderTop() {
  document.querySelectorAll('#duty button').forEach(b => b.classList.toggle('on', b.dataset.d === duty()));
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === S.tab));
}
function renderSide() {
  $('#pcount').textContent = `${patients().length} / ${BEDS.length}`;
  $('#plist').innerHTML = ROOMS.map(r => `<div class="room"><span class="rn">${r.room}</span>${r.beds.map((b, i) => {
    const p = D.patients[b];
    return `<button class="bed${p ? ' occ' : ''}${S.pid === b ? ' on' : ''}" data-act="${p ? 'pick' : 'newAt'}" data-id="${b}" title="${p ? esc(pname(p) + ' ' + (p.dx || '')) : b + ' 빈 침상 — 눌러서 환자 등록'}">${r.beds.length === 1 ? '1인' : i + 1}${p && p.label ? `<small>${esc(p.label)}</small>` : ''}</button>`;
  }).join('')}</div>`).join('');
}
function renderView() {
  const v = $('#view');
  const f = { round: vRound, six: vSix, dpar: vDpar, log: vLog, memo: vMemo, phone: vPhone }[S.tab] || vRound;
  v.innerHTML = f();
}

function chipRow(items, onIdx, act, pid, multi) {
  return `<div class="chips">${items.map((t, i) => `<button class="chip${(multi ? onIdx.includes(i) : onIdx === i) ? ' on' : ''}" data-act="${act}" data-id="${esc(pid)}" data-i="${i}">${esc(t)}</button>`).join('')}</div>`;
}
function devChips(p, excl, act, pid) {
  const ds = p.devices || [];
  if (!ds.length) return `<div class="lead" style="margin:0;font-size:13px">유지 중인 라인·기구가 없습니다. <button class="btn sm" data-act="edit" data-id="${esc(pid)}">환자 설정</button>에서 등록하면 문장이 자동 완성됩니다.</div>`;
  return `<div class="chips">${ds.map((d, i) => `<button class="chip${excl.includes(i) ? '' : ' on'}" data-act="${act}" data-id="${esc(pid)}" data-i="${i}" title="${esc(devText(d))}">${esc((DEV[d.t] || {}).label || d.t)}</button>`).join('')}</div>`;
}
function savedTag(pid, kind) {
  const s = savedIn(pid, kind);
  return s.length ? `<span class="st">✓ ${hm(new Date(s[0].at))} 저장${s.length > 1 ? ` (${s.length})` : ''}</span>` : '';
}

function vRound() {
  const ps = patients().filter(([, p]) => p.active !== false);
  const st = ROUND.status[duty()];
  return `<section class="sec"><h1>${DUTYNAME[duty()]} 라운딩 차팅</h1>
  <p class="lead">환자별 유지 중 항목과 상태 문구를 눌러 고르면 문장이 완성됩니다. 문장은 직접 고쳐도 되고, <b>복사 + 저장</b>을 누르면 클립보드 복사와 기록 저장이 한 번에 됩니다.</p>
  ${ps.length ? `<div class="cards">${ps.map(([id, p]) => {
    const dr = draft(id); const text = dr.text != null ? dr.text : genRound(p, dr); const done = savedIn(id, 'round').length;
    return `<article class="card${done ? ' done' : ''}" id="card-${esc(id)}">
      <div class="ch"><b>${esc(p.room)}</b><span>${esc(p.label)}</span><span class="dx">${esc(p.dx)}</span>${savedTag(id, 'round')}</div>
      ${p.note ? `<div class="warn">⚑ ${esc(p.note)}</div>` : ''}
      ${devChips(p, dr.excl, 'rDev', id)}
      ${chipRow(st, dr.status, 'rSt', id, false)}
      ${chipRow(ROUND.closing, dr.closing, 'rCl', id, true)}
      <input type="text" id="rx-${esc(id)}" data-in="rEx" data-id="${esc(id)}" value="${esc(dr.extra)}" placeholder="추가 문장 (예: NRS 3점 통증 호소함.)">
      <textarea id="rt-${esc(id)}" data-in="rTx" data-id="${esc(id)}" rows="4">${esc(text)}</textarea>
      <div class="row"><button class="btn pri" data-act="rSave" data-id="${esc(id)}">복사 + 저장</button><button class="btn" data-act="rCopy" data-id="${esc(id)}">복사만</button>${dr.text != null ? `<button class="btn ghost" data-act="rReset" data-id="${esc(id)}">자동 문장으로 되돌리기</button>` : ''}<button class="btn ghost" data-act="edit" data-id="${esc(id)}" style="margin-left:auto">환자 설정</button></div>
    </article>`;
  }).join('')}</div>` : '<div class="empty">왼쪽 <b>+ 환자 추가</b>로 담당 환자를 등록하세요. 한 번 등록하면 다른 컴퓨터에서도 그대로 보입니다.</div>'}</section>`;
}

function vSix() {
  const ps = patients().filter(([, p]) => p.active !== false);
  return `<section class="sec"><h1>6시 차팅 (Night)</h1>
  <p class="lead">수면상태 → 정규 차팅(유지 중 항목) → ADR 문장 순서로 만들어집니다. ADR 문장은 환자 설정의 라인·기구와 ADL 선택에서 자동으로 채워지며, 칩을 눌러 뺄 수 있습니다.</p>
  ${ps.length ? `<div class="cards">${ps.map(([id, p]) => {
    const dr = draft6(id); const text = dr.text != null ? dr.text : genSix(p, dr); const al = adrList(p);
    return `<article class="card${savedIn(id, 'six').length ? ' done' : ''}">
      <div class="ch"><b>${esc(p.room)}</b><span>${esc(p.label)}</span><span class="dx">${esc(p.dx)}</span>${savedTag(id, 'six')}</div>
      <div class="row" style="font-size:13px;color:var(--mute)">수면상태 ${chipRow(ROUND.sleep, dr.sleep, 'sSl', id, false)}</div>
      ${devChips(p, dr.excl, 'sDev', id)}
      ${al.length ? `<div class="chips">${al.map((a, i) => `<button class="chip${dr.adrOff.includes(a) ? '' : ' on'}" data-act="sAdr" data-id="${esc(id)}" data-i="${i}" title="${esc(a)}">ADR · ${esc(a.length > 26 ? a.slice(0, 26) + '…' : a)}</button>`).join('')}</div>` : '<div class="warn">ADR 문장이 없습니다 — 환자 설정에서 ADL 문장을 고르세요.</div>'}
      <input type="text" id="sx-${esc(id)}" data-in="sEx" data-id="${esc(id)}" value="${esc(dr.extra)}" placeholder="추가 문장">
      <textarea id="st-${esc(id)}" data-in="sTx" data-id="${esc(id)}" rows="5">${esc(text)}</textarea>
      <div class="row"><button class="btn pri" data-act="sSave" data-id="${esc(id)}">복사 + 저장</button><button class="btn" data-act="sCopy" data-id="${esc(id)}">복사만</button>${dr.text != null ? `<button class="btn ghost" data-act="sReset" data-id="${esc(id)}">자동 문장으로 되돌리기</button>` : ''}<button class="btn ghost" data-act="edit" data-id="${esc(id)}" style="margin-left:auto">환자 설정</button></div>
    </article>`;
  }).join('')}</div>` : '<div class="empty">등록된 환자가 없습니다.</div>'}</section>`;
}

function vDpar() {
  const q = S.tq.trim().toLowerCase();
  let lastCat = '', list = '';
  TPL.forEach((t, i) => {
    if (q && !(t.name + ' ' + t.cat).toLowerCase().includes(q)) return;
    if (t.cat !== lastCat) { list += `<h3>${esc(t.cat)}</h3>`; lastCat = t.cat; }
    list += `<button class="${S.tpl === i ? 'on' : ''}" data-act="tpl" data-i="${i}">${esc(t.name)}</button>`;
  });
  const t = TPL[S.tpl], s = dsel(S.tpl), o = dparOut(S.tpl);
  const p = D.patients[S.pid];
  const NAMES = { D: 'D · 상황', P: 'P · 목표', A: 'P 아래 이어지는 중재 내용', R: 'R · 반응' };
  const blk = k => t[k].length ? `<div class="blk"><h3><span class="tag">${k === 'A' ? 'P' : k}</span>${NAMES[k]}</h3>${t[k].map((x, j) => `<label class="opt"><input type="checkbox" data-act="dOpt" data-k="${k}" data-i="${j}"${s[k].includes(j) ? ' checked' : ''}><span>${esc(x.t)}</span></label>`).join('')}</div>` : '';
  const outBox = k => `<div><div class="row" style="justify-content:space-between"><b>${k}</b><span>${blanks(o[k]) ? `<span class="warn">빈칸 ( ) ${blanks(o[k])}곳</span> ` : ''}<button class="btn sm" data-act="dCopy" data-k="${k}">${k} 복사</button></span></div><textarea id="do-${k}" data-in="dTx" data-k="${k}" rows="${k === 'P' ? 7 : 2}">${esc(o[k])}</textarea></div>`;
  return `<section class="sec"><h1>DPAR 차팅</h1>
  <p class="lead">입원·퇴원·전입, 수술 전후, 검사, 증상별 병동 표준 문구입니다. 필요한 줄만 체크하고, 아래 결과에서 <b>( )</b> 빈칸을 채운 뒤 복사하세요.</p>
  <div class="dpar"><div><input type="search" id="tq" data-in="tq" value="${esc(S.tq)}" placeholder="템플릿 검색 (예: 퇴원, TURP, 통증)" style="width:100%;margin-bottom:8px"><div class="tlist">${list || '<p style="padding:12px">검색 결과 없음</p>'}</div></div>
  <div><div class="row" style="margin-bottom:10px"><h2 style="margin:0;font-size:19px">${esc(t.name)}</h2><span style="color:var(--mute);font-size:13px">${esc(t.cat)}</span>
    <span style="margin-left:auto;font-size:14px">대상: <b>${p ? esc(pname(p)) : '환자 미지정'}</b> <span style="color:var(--mute);font-size:12px">(왼쪽 목록에서 선택)</span></span></div>
    ${blk('D')}${blk('P')}${blk('A')}${blk('R')}
    <div class="blk out"><h3>결과 — 바로 고쳐 써도 됩니다</h3>${outBox('D')}${outBox('P')}${outBox('R')}
    <div class="row"><button class="btn pri" data-act="dSave">전체 복사 + 저장</button><button class="btn" data-act="dAll">전체 복사</button><button class="btn ghost" data-act="dReset">선택 초기화</button></div></div>
  </div></div></section>`;
}

function vLog() {
  let cs = Object.entries(D.charts).sort((a, b) => b[1].at - a[1].at);
  if (S.logPid) cs = cs.filter(([, c]) => c.pid === S.logPid);
  if (S.logKind) cs = cs.filter(([, c]) => c.kind === S.logKind);
  if (S.logDate) cs = cs.filter(([, c]) => ymd(new Date(c.at)) === S.logDate);
  const opts = Object.entries(D.patients).sort((a, b) => String(a[1].room).localeCompare(String(b[1].room), 'ko', { numeric: true }));
  return `<section class="sec"><h1>저장된 기록</h1>
  <p class="lead">어느 컴퓨터에서 저장했든 여기에 모입니다. 최근 500건까지 표시됩니다.</p>
  <div class="row" style="margin-bottom:12px">
    <select data-in="logPid" id="lp"><option value="">전체 환자</option>${opts.map(([id, p]) => `<option value="${esc(id)}"${S.logPid === id ? ' selected' : ''}>${esc(pname(p))}</option>`).join('')}</select>
    <select data-in="logKind" id="lk"><option value="">전체 종류</option>${Object.entries(KIND).map(([k, n]) => `<option value="${k}"${S.logKind === k ? ' selected' : ''}>${n}</option>`).join('')}</select>
    <input type="date" data-in="logDate" id="ld" value="${esc(S.logDate)}" style="min-height:40px;border:1px solid var(--line);border-radius:8px;padding:6px 8px;background:var(--bg)">
    <button class="btn ghost" data-act="prune" style="margin-left:auto">30일 지난 기록 정리</button>
  </div>
  ${cs.length ? `<div class="list">${cs.map(([id, c]) => { const d = new Date(c.at); return `<div class="li"><div class="when">${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${hm(d)}<br><span class="meta">${esc(c.duty)} · ${esc(KIND[c.kind] || c.kind)}</span></div><div class="body"><div class="meta">${esc((c.room || '') + ' ' + (c.label || ''))}</div>${esc(c.text)}</div><div class="row" style="flex-direction:column"><button class="btn sm" data-act="lCopy" data-id="${esc(id)}">복사</button><button class="btn sm ghost" data-act="lDel" data-id="${esc(id)}">삭제</button></div></div>`; }).join('')}</div>` : '<div class="empty">조건에 맞는 기록이 없습니다.</div>'}</section>`;
}

function vMemo() {
  const ms = Object.entries(D.memos).sort((a, b) => (a[1].done - b[1].done) || (b[1].at - a[1].at));
  const rs = Object.entries(D.routines).sort((a, b) => toMin(a[1].time) - toMin(b[1].time));
  const ps = patients();
  const [h1, h2, h3] = hours();
  return `<section class="sec"><div class="two"><div>
    <h1>빠른 메모</h1><p class="lead">인계·할 일·확인 사항. 모든 컴퓨터에서 공유됩니다.</p>
    <form class="row" data-form="memo" style="margin-bottom:12px"><input type="text" id="mt" placeholder="메모 입력 후 Enter" style="flex:1 1 220px" required>
      <select id="mp"><option value="">환자 없음</option>${ps.map(([id, p]) => `<option value="${esc(id)}">${esc(pname(p))}</option>`).join('')}</select>
      <input type="time" id="mtm" title="알림 시각(선택)"><button class="btn pri">추가</button></form>
    ${ms.length ? `<div class="list">${ms.map(([id, m]) => { const p = D.patients[m.pid]; return `<div class="li${m.done ? ' donem' : ''}"><input type="checkbox" data-act="mDone" data-id="${esc(id)}"${m.done ? ' checked' : ''} style="width:20px;height:20px;margin-top:3px;accent-color:var(--teal)"><div class="body">${m.time ? `<b class="num">${esc(m.time)}</b> ` : ''}${esc(m.text)}<div class="meta">${p ? esc(pname(p)) + ' · ' : ''}${hm(new Date(m.at))} 작성</div></div><button class="btn sm ghost" data-act="mDel" data-id="${esc(id)}">삭제</button></div>`; }).join('')}</div>` : '<div class="empty">메모가 없습니다.</div>'}
  </div><div>
    <h1>시간별 루틴</h1><p class="lead">시각이 되면 화면 위에 알림이 뜨고(30분간), 확인을 누르면 사라집니다.</p>
    <form class="row" data-form="routine" style="margin-bottom:12px"><input type="time" id="rtm" required><select id="rdu"><option>N</option><option>D</option><option>E</option></select><input type="text" id="rlb" placeholder="할 일 (예: 6시 차팅)" style="flex:1 1 160px" required><button class="btn pri">추가</button></form>
    ${rs.length ? `<div class="list">${rs.map(([id, r]) => `<div class="li"><div class="when"><b class="num" style="font-size:16px">${esc(r.time)}</b> <span class="meta">${esc(r.duty)}</span></div><div class="body">${esc(r.label)}</div><button class="btn sm ghost" data-act="rtDel" data-id="${esc(id)}">삭제</button></div>`).join('')}</div>`
      : `<div class="empty">루틴이 없습니다.<br><button class="btn pri" data-act="rtSeed" style="margin-top:10px">예시 루틴 불러오기</button><div class="meta" style="margin-top:6px">병동 실정에 맞게 고쳐 쓰세요.</div></div>`}
    <div class="blk" style="margin-top:16px"><h3>근무 시작 시각 · 알림</h3>
      <form class="row" data-form="hours">D <input type="number" id="h1" min="0" max="23" value="${h1}" style="width:70px" class="btn">시 E <input type="number" id="h2" min="0" max="23" value="${h2}" style="width:70px" class="btn">시 N <input type="number" id="h3" min="0" max="23" value="${h3}" style="width:70px" class="btn">시 <button class="btn">저장</button></form>
      <label class="opt" style="margin-top:8px"><input type="checkbox" data-act="snd"${LS.get('sound', true) ? ' checked' : ''}><span>알림음 켜기 (이 컴퓨터)</span></label>
    </div>
  </div></div></section>`;
}

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const chosung = s => [...String(s)].map(c => { const k = c.charCodeAt(0) - 0xAC00; return k >= 0 && k < 11172 ? CHO[Math.floor(k / 588)] : c; }).join('');
function phoneMatch(q) {
  q = q.trim().toLowerCase(); if (!q) return [];
  const jamo = /^[ㄱ-ㅎ]+$/.test(q);
  return Object.entries(D.phones).filter(([, p]) => {
    const hay = `${p.name} ${p.cat} ${p.note} ${p.num}`.toLowerCase();
    return hay.includes(q) || (jamo && chosung(`${p.name} ${p.cat} ${p.note}`).includes(q));
  }).sort(phSort);
}
/* 정렬: ★우리과 먼저 → 분류 순서(o) → 분류명 → 입력 순서 */
function phSort(a, b) {
  const x = a[1], y = b[1];
  return (!!y.star - !!x.star) || ((x.o ?? 999) - (y.o ?? 999)) || String(x.cat).localeCompare(String(y.cat), 'ko') || ((x.n ?? 0) - (y.n ?? 0)) || String(x.name).localeCompare(String(y.name), 'ko');
}
function vPhone() {
  const q = S.pq2.trim();
  const all = q ? phoneMatch(q) : Object.entries(D.phones).sort(phSort);
  const cats = [...new Set(Object.values(D.phones).map(p => p.cat).filter(Boolean))];
  const row = ([id, p]) => `<div class="li"><div class="body">${p.star && q ? '★ ' : ''}<b>${esc(p.name)}</b> <span class="meta">${q ? esc(p.cat) + ' · ' : ''}${esc(p.note)}</span></div><button class="btn num" data-act="phCopy" data-id="${esc(id)}" title="복사">${esc(p.num)}</button><button class="btn sm ghost" data-act="phEdit" data-id="${esc(id)}">수정</button><button class="btn sm ghost" data-act="phDel" data-id="${esc(id)}">삭제</button></div>`;
  let rows = '';
  if (q) rows = all.map(row).join('');
  else {
    const group = list => { let last = null, h = ''; list.forEach(e => { if (e[1].cat !== last) { h += `<h2 style="margin:16px 0 4px">${esc(e[1].cat || '기타')}</h2>`; last = e[1].cat; } h += row(e); }); return h; };
    const st = all.filter(e => e[1].star), rest = all.filter(e => !e[1].star);
    if (st.length) rows += `<div class="phstar"><h2 style="margin:12px 0 0;font-size:17px">★ 우리과 · 131병동 (UR · ENT · EY · DM)</h2>${group(st)}</div>`;
    rows += group(rest);
  }
  return `<section class="sec"><h1>원내 전화번호</h1><p class="lead">초성 검색 가능(예: ㅂㄴ → 비뇨, ㄱㅎㄴ → 김하늬). 번호를 누르면 복사됩니다. 상단 검색창(단축키 <b>/</b>)으로 어느 탭에서든 찾을 수 있고, ★우리과 번호가 먼저 나옵니다.</p>
  <form class="row" data-form="phone" style="margin-bottom:12px"><input type="text" id="pn" placeholder="부서·이름" required style="flex:1 1 160px"><input type="tel" id="pnum" placeholder="번호" required style="width:130px">
    <input type="text" id="pc" list="pcats" placeholder="분류 (예: 검사실)" style="width:150px"><datalist id="pcats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    <input type="text" id="pnote" placeholder="메모 (선택)" style="flex:1 1 140px"><label class="opt"><input type="checkbox" id="pstar"><span>★ 우리과</span></label><button class="btn pri">추가</button></form>
  <input type="search" id="pq2" data-in="pq2" value="${esc(S.pq2)}" placeholder="목록 검색" style="width:100%;margin-bottom:4px">
  ${all.length ? `<div class="list">${rows}</div>` : `<div class="empty">${S.pq2 ? '검색 결과 없음' : '등록된 번호가 없습니다. 위에서 추가하세요.'}</div>`}</section>`;
}

/* ---------- 환자 설정 모달 ---------- */
let ED = null;
function openEdit(id, bed) {
  const p = id ? D.patients[id] : null;
  const free = BEDS.find(b => !D.patients[b]);
  if (!id && !bed && !free) { toast('빈 침상이 없습니다'); return; }
  ED = { id: id || null, bed: id || bed || free, label: p ? p.label : '', dx: p ? p.dx : '', note: p ? p.note : '', active: p ? p.active !== false : true,
    devices: p ? JSON.parse(JSON.stringify(p.devices || [])) : [], adl: p ? (p.adl || []).slice() : [] };
  renderEdit(); $('#modal').classList.add('show'); setTimeout(() => { const r = $('#e-room'); r && r.focus(); }, 30);
}
function renderEdit() {
  const e = ED;
  const devRows = e.devices.map((d, i) => {
    const def = DEV[d.t]; if (!def) return '';
    return `<div class="dev"><b>${esc(def.label)}</b>${def.fields.map(([k, lab, opts]) => `<label>${esc(lab)}<input class="${d.t === 'free' ? 'wide' : ''}" type="text" list="dl-${d.t}-${k}" data-ed="dev" data-i="${i}" data-k="${k}" value="${esc(d[k])}"></label>${opts.length ? `<datalist id="dl-${d.t}-${k}">${opts.map(o => `<option value="${esc(o)}">`).join('')}</datalist>` : ''}`).join('')}
      <button class="btn sm ghost" type="button" data-ed="devDel" data-i="${i}">빼기</button><div style="flex-basis:100%;font-size:13px" id="dp-${i}">${esc(devText(d))}</div></div>`;
  }).join('');
  $('#dlg').innerHTML = `<h2>${e.id ? '환자 설정' : '환자 추가'}</h2>
    <div class="fg"><label>침상 ${e.id ? '(바꾸면 전실 처리)' : ''}<select id="e-room" data-ed="f" data-k="bed">${BEDS.filter(b => b === e.bed || b === e.id || !D.patients[b]).map(b => `<option value="${b}"${b === e.bed ? ' selected' : ''}>${b}</option>`).join('')}</select></label>
    <label>이니셜 (실명 X)<input type="text" data-ed="f" data-k="label" value="${esc(e.label)}" placeholder="예: 김OO / KJS"></label>
    <label>진단·수술명<input type="text" data-ed="f" data-k="dx" value="${esc(e.dx)}" placeholder="예: POD#1 TURP"></label></div>
    <label style="display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--mute)">주의사항 (카드 위에 표시)<input type="text" data-ed="f" data-k="note" value="${esc(e.note)}" placeholder="예: 낙상 고위험, NPO"></label>
    <div><h3 style="margin:6px 0">유지 중인 라인 · 기구</h3><p class="lead" style="margin:0 0 8px;font-size:13px">값은 목록에서 고르거나 직접 입력하세요. 라운딩·6시 차팅 문장이 여기서 만들어집니다.</p>
      <div class="devs">${devRows || '<div class="empty" style="padding:10px">없음</div>'}</div>
      <div class="chips" style="margin-top:8px">${Object.entries(DEV).map(([k, d]) => `<button type="button" class="chip" data-ed="devAdd" data-k="${k}">+ ${esc(d.label)}</button>`).join('')}</div></div>
    <div><h3 style="margin:6px 0">ADL · ADR 문장 (6시 차팅 끝에 붙음) — ${e.adl.length}개 선택</h3>
      ${ADL.map(([cat, list]) => `<details class="adl"${list.some(x => e.adl.includes(x)) ? ' open' : ''}><summary>${esc(cat)} (${list.filter(x => e.adl.includes(x)).length})</summary>${list.map((x, j) => `<label class="opt"><input type="checkbox" data-ed="adl" data-c="${esc(cat)}" data-j="${j}"${e.adl.includes(x) ? ' checked' : ''}><span>${esc(x)}</span></label>`).join('')}</details>`).join('')}</div>
    <div class="row"><button class="btn pri" type="button" data-ed="save">저장</button><button class="btn" type="button" data-ed="close">취소</button>
      ${e.id ? `<button class="btn ghost" type="button" data-ed="del" style="margin-left:auto">퇴원 · 침상 비우기</button>` : ''}</div>
    ${e.id ? '<p class="note" style="margin:0">퇴원 처리해도 저장된 차팅 기록은 기록 보기에 남습니다.</p>' : ''}`;
}
$('#dlg').addEventListener('input', ev => {
  const t = ev.target, k = t.dataset.ed; if (!ED) return;
  if (k === 'f') ED[t.dataset.k] = t.value;
  if (k === 'dev') { const d = ED.devices[+t.dataset.i]; d[t.dataset.k] = t.value; const pv = document.getElementById('dp-' + t.dataset.i); if (pv) pv.textContent = devText(d); }
});
$('#dlg').addEventListener('change', ev => {
  const t = ev.target; if (t.dataset.ed !== 'adl') return;
  const cat = ADL.find(c => c[0] === t.dataset.c); const s = cat[1][+t.dataset.j];
  ED.adl = t.checked ? [...ED.adl, s] : ED.adl.filter(x => x !== s);
});
$('#dlg').addEventListener('click', async ev => {
  const b = ev.target.closest('[data-ed]'); if (!b || !ED) return; const k = b.dataset.ed;
  if (k === 'devAdd') { ED.devices.push({ t: b.dataset.k, ...DEV[b.dataset.k].def }); renderEdit(); }
  if (k === 'devDel') { ED.devices.splice(+b.dataset.i, 1); renderEdit(); }
  if (k === 'close') closeEdit();
  if (k === 'save') {
    const id = ED.bed; if (!id) return;
    if (D.patients[id] && id !== ED.id) { toast(id + ' 침상에 이미 환자가 있습니다'); return; }
    const old = (ED.id && D.patients[ED.id]) || {};
    const moved = ED.id && ED.id !== id ? ED.id : null;
    const data = { ...old, room: id, label: ED.label.trim(), dx: ED.dx.trim(), note: ED.note.trim(), devices: ED.devices, adl: ED.adl, updatedAt: Date.now() };
    S.pid = id; closeEdit();
    await put('patients', id, data);
    if (moved) { await del('patients', moved); toast(`${moved} → ${id} 전실 처리됨`); } else toast('저장됨');
  }
  if (k === 'del') {
    if (b.dataset.sure) { del('patients', ED.id); if (S.pid === ED.id) S.pid = null; closeEdit(); }
    else { b.dataset.sure = '1'; b.textContent = '한 번 더 누르면 삭제'; b.style.color = 'var(--alert)'; }
  }
});
function closeEdit() { ED = null; $('#modal').classList.remove('show'); }
$('#modal').addEventListener('click', ev => { if (ev.target.id === 'modal') closeEdit(); });

/* ---------- 이벤트 ---------- */
$('#duty').addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return;
  S.dutyOv = b.dataset.d === autoDuty(new Date()) ? null : b.dataset.d; render(); tick();
});
$('#tabs').addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return; S.tab = b.dataset.t; LS.set('tab', S.tab); render(); window.scrollTo(0, 0);
});
$('#addPt').addEventListener('click', () => openEdit(null));

document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, id = b.dataset.id, i = +b.dataset.i, p = D.patients[id];
  ensureAudio();
  switch (a) {
    case 'pick': S.pid = id; render(); { const c = document.getElementById('card-' + id); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'center' }); } break;
    case 'togHidden': S.showHidden = !S.showHidden; render(); break;
    case 'edit': openEdit(id); break;
    case 'newAt': openEdit(null, id); break;
    case 'rDev': { const dr = draft(id); dr.excl = dr.excl.includes(i) ? dr.excl.filter(x => x !== i) : [...dr.excl, i]; dr.text = null; render(); break; }
    case 'rSt': { const dr = draft(id); dr.status = dr.status === i ? -1 : i; dr.text = null; render(); break; }
    case 'rCl': { const dr = draft(id); dr.closing = dr.closing.includes(i) ? dr.closing.filter(x => x !== i) : [...dr.closing, i].sort(); dr.text = null; render(); break; }
    case 'rReset': draft(id).text = null; render(); break;
    case 'rCopy': case 'rSave': { const dr = draft(id); const t = dr.text != null ? dr.text : genRound(p, dr); await copy(t); if (a === 'rSave') saveChart(p, id, 'round', t); break; }
    case 'sSl': { const dr = draft6(id); dr.sleep = i; dr.text = null; render(); break; }
    case 'sDev': { const dr = draft6(id); dr.excl = dr.excl.includes(i) ? dr.excl.filter(x => x !== i) : [...dr.excl, i]; dr.text = null; render(); break; }
    case 'sAdr': { const dr = draft6(id); const s = adrList(p)[i]; dr.adrOff = dr.adrOff.includes(s) ? dr.adrOff.filter(x => x !== s) : [...dr.adrOff, s]; dr.text = null; render(); break; }
    case 'sReset': draft6(id).text = null; render(); break;
    case 'sCopy': case 'sSave': { const dr = draft6(id); const t = dr.text != null ? dr.text : genSix(p, dr); await copy(t); if (a === 'sSave') saveChart(p, id, 'six', t); break; }
    case 'tpl': S.tpl = i; render(); break;
    case 'dOpt': { const s = dsel(S.tpl), k = b.dataset.k; s[k] = b.checked ? [...s[k], i] : s[k].filter(x => x !== i); s.txt[k === 'A' ? 'P' : k] = null; render(); break; }
    case 'dCopy': await copy(dparOut(S.tpl)[b.dataset.k]); break;
    case 'dAll': await copy(dparFull(dparOut(S.tpl))); break;
    case 'dSave': { const t = dparFull(dparOut(S.tpl)); await copy(t); const pp = D.patients[S.pid]; saveChart(pp, S.pid, 'dpar', `[${TPL[S.tpl].name}]\n` + t); break; }
    case 'dReset': delete S.dsel[S.tpl]; render(); break;
    case 'lCopy': await copy(D.charts[id].text); break;
    case 'lDel': del('charts', id); break;
    case 'prune': {
      const cut = Date.now() - 30 * 864e5; const old = Object.entries(D.charts).filter(([, c]) => c.at < cut);
      if (!old.length) { toast('30일 지난 기록이 없습니다'); break; }
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = `${old.length}건 삭제 — 한 번 더 누르세요`; b.style.color = 'var(--alert)'; break; }
      for (const [cid] of old) await del('charts', cid);
      toast(`${old.length}건 정리됨`); break;
    }
    case 'mDone': { const m = D.memos[id]; put('memos', id, { ...m, done: b.checked }); break; }
    case 'mDel': del('memos', id); break;
    case 'rtDel': del('routines', id); break;
    case 'rtSeed': for (const [time, du, label] of DEFAULT_ROUTINES) await put('routines', uid(), { time, duty: du, label }); break;
    case 'snd': LS.set('sound', b.checked); break;
    case 'phCopy': await copy(D.phones[id].num); break;
    case 'phDel': if (b.dataset.sure) del('phones', id); else { b.dataset.sure = '1'; b.textContent = '확인'; b.style.color = 'var(--alert)'; } break;
    case 'phEdit': editPhone(id); break;
    case 'ack': LS.set('ack:' + b.dataset.k, 1); tick(); break;
    case 'pdPick': await copy(D.phones[id].num); $('#pdrop').classList.remove('show'); break;
  }
});
document.addEventListener('input', ev => {
  const t = ev.target, k = t.dataset.in; if (!k) return; const id = t.dataset.id;
  if (k === 'rEx') { const dr = draft(id); dr.extra = t.value; dr.text = null; const ta = document.getElementById('rt-' + id); if (ta) ta.value = genRound(D.patients[id], dr); }
  if (k === 'rTx') draft(id).text = t.value;
  if (k === 'sEx') { const dr = draft6(id); dr.extra = t.value; dr.text = null; const ta = document.getElementById('st-' + id); if (ta) ta.value = genSix(D.patients[id], dr); }
  if (k === 'sTx') draft6(id).text = t.value;
  if (k === 'dTx') dsel(S.tpl).txt[t.dataset.k] = t.value;
  if (k === 'tq') { S.tq = t.value; render(); }
  if (k === 'pq2') { S.pq2 = t.value; render(); }
  if (k === 'logPid') { S.logPid = t.value; render(); }
  if (k === 'logKind') { S.logKind = t.value; render(); }
  if (k === 'logDate') { S.logDate = t.value; render(); }
});
document.addEventListener('submit', async ev => {
  const f = ev.target.dataset.form; if (!f) return; ev.preventDefault();
  if (f === 'memo') { const t = $('#mt').value.trim(); if (!t) return; await put('memos', uid(), { text: t, pid: $('#mp').value, time: $('#mtm').value, done: false, at: Date.now() }); }
  if (f === 'routine') { const t = $('#rtm').value, l = $('#rlb').value.trim(); if (!t || !l) return; await put('routines', uid(), { time: t, duty: $('#rdu').value, label: l }); }
  if (f === 'phone') { const n = $('#pn').value.trim(), num = $('#pnum').value.trim(); if (!n || !num) return; await put('phones', uid(), { name: n, num, cat: $('#pc').value.trim(), note: $('#pnote').value.trim(), star: $('#pstar').checked, n: Date.now() }); }
  if (f === 'hours') { const h = ['#h1', '#h2', '#h3'].map(s => Math.max(0, Math.min(23, parseInt($(s).value, 10) || 0))); await put('settings', 'main', { ...(D.settings.main || {}), hours: h }); toast('근무 시각 저장됨'); }
  if (f === 'phEdit') {
    const id = ev.target.dataset.id;
    await put('phones', id, { ...D.phones[id], name: $('#en').value.trim(), num: $('#enum').value.trim(), cat: $('#ec').value.trim(), note: $('#enote').value.trim(), star: $('#estar').checked }); closeEdit();
  }
});
function editPhone(id) {
  const p = D.phones[id]; ED = { phone: id };
  $('#dlg').innerHTML = `<h2>번호 수정</h2><form data-form="phEdit" data-id="${esc(id)}" class="fg" style="grid-template-columns:1fr 1fr">
    <label>부서·이름<input type="text" id="en" value="${esc(p.name)}" required></label><label>번호<input type="tel" id="enum" value="${esc(p.num)}" required></label>
    <label>분류<input type="text" id="ec" value="${esc(p.cat)}"></label><label>메모<input type="text" id="enote" value="${esc(p.note)}"></label><label class="opt"><input type="checkbox" id="estar"${p.star ? ' checked' : ''}><span>★ 우리과로 표시</span></label>
    <div class="row"><button class="btn pri">저장</button><button class="btn" type="button" data-ed="close">취소</button></div></form>`;
  $('#modal').classList.add('show');
}

/* 상단 번호 검색 */
const pq = $('#pq'), pdrop = $('#pdrop');
pq.addEventListener('input', () => {
  const r = phoneMatch(pq.value).slice(0, 12);
  pdrop.innerHTML = pq.value.trim() ? (r.length ? r.map(([id, p]) => `<button class="prow" data-act="pdPick" data-id="${esc(id)}"><span>${p.star ? '<b style="color:var(--teal)">★</b> ' : ''}<b>${esc(p.name)}</b> <small style="color:var(--mute)">${esc(p.cat)} ${esc(p.note)}</small></span><span class="num">${esc(p.num)}</span></button>`).join('') : '<div style="padding:12px;color:var(--mute)">검색 결과 없음 — 전화번호 탭에서 추가하세요</div>') : '';
  pdrop.classList.toggle('show', !!pq.value.trim());
});
pq.addEventListener('keydown', ev => { if (ev.key === 'Escape') { pq.value = ''; pdrop.classList.remove('show'); pq.blur(); } if (ev.key === 'Enter') { const f = pdrop.querySelector('.prow'); if (f) f.click(); } });
document.addEventListener('click', ev => { if (!ev.target.closest('.psearch')) pdrop.classList.remove('show'); });
document.addEventListener('keydown', ev => {
  if (ev.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { ev.preventDefault(); pq.focus(); }
  if (ev.key === 'Escape' && ED) closeEdit();
});

/* ---------- 시계 · 루틴 알림 ---------- */
let actx = null; const beeped = new Set();
function ensureAudio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } else if (actx.state === 'suspended') actx.resume().catch(() => {}); }
function beep() {
  if (!actx || !LS.get('sound', true)) return;
  try { [0, 0.35].forEach(dt => { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.0001, actx.currentTime + dt); g.gain.exponentialRampToValueAtTime(0.25, actx.currentTime + dt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dt + 0.3); o.connect(g).connect(actx.destination); o.start(actx.currentTime + dt); o.stop(actx.currentTime + dt + 0.32); }); } catch (e) {}
}
function tick() {
  const now = new Date(), nm = now.getHours() * 60 + now.getMinutes();
  $('#clock').textContent = hm(now);
  const items = [];
  Object.entries(D.routines).forEach(([id, r]) => items.push({ key: id, time: r.time, label: `${r.label}`, tag: r.duty }));
  Object.entries(D.memos).forEach(([id, m]) => { if (m.time && !m.done) { const p = D.patients[m.pid]; items.push({ key: 'm' + id, time: m.time, label: (p ? pname(p) + ' · ' : '') + m.text, tag: '메모' }); } });
  const due = []; let next = null;
  items.forEach(it => {
    const rm = toMin(it.time), diff = (nm - rm + 1440) % 1440;
    if (diff < 30) {
      const occ = new Date(now); if (rm > nm) occ.setDate(occ.getDate() - 1);
      const k = ymd(occ) + ':' + it.key;
      if (!LS.get('ack:' + k, 0)) due.push({ ...it, k });
    }
    const ahead = (rm - nm + 1440) % 1440;
    if (ahead > 0 && (!next || ahead < next.ahead)) next = { ...it, ahead };
  });
  $('#next').textContent = next ? `다음 ${next.time} ${next.label} · ${next.ahead >= 60 ? Math.floor(next.ahead / 60) + '시간 ' : ''}${next.ahead % 60}분 후` : '';
  $('#alerts').innerHTML = due.map(d => `<div class="alert" role="alert"><span class="t">${esc(d.time)}</span><span>${esc(d.label)} <small style="opacity:.7">${esc(d.tag)}</small></span><button class="btn sm" data-act="ack" data-k="${esc(d.k)}">확인</button></div>`).join('');
  due.forEach(d => { if (!beeped.has(d.k)) { beeped.add(d.k); beep(); } });
  document.title = due.length ? `⏰ ${due[0].time} ${due[0].label}` : '병동 차팅 도우미';
  const ad = autoDuty(now); if (S.lastAuto && S.lastAuto !== ad) { S.dutyOv = null; render(); } S.lastAuto = ad;
}

/* ---------- 시작 ---------- */
render(); tick(); setInterval(tick, 15000);
(async () => {
  let cdb = null;
  try { cdb = window.claude && window.claude.use ? await window.claude.use('db') : null; } catch (e) { cdb = null; }
  if (!cdb) {
    COLS.forEach(c => D[c] = LS.get('db:' + c, {}));
    $('#sync').textContent = '⚠ 이 브라우저에만 저장';
    $('#sync').title = '공유 저장소에 연결되지 않았습니다. claude.ai에 로그인한 상태로 열어야 다른 컴퓨터와 공유됩니다.';
    render(); tick(); return;
  }
  db = cdb;
  $('#sync').textContent = '공유 저장소 연결 중…';
  const timer = setTimeout(() => { $('#sync').textContent = '⚠ 연결 지연 — 최신이 아닐 수 있음'; }, 10000);
  const got = new Set();
  COLS.forEach(c => {
    let q = db.collection(c); if (c === 'charts') q = q.orderBy('at', 'desc').limit(500);
    q.onSnapshot(snap => {
      const o = {}; snap.docs.forEach(d => { o[d.id] = d.data(); }); D[c] = o;
      if (!snap.metadata.fromCache) got.add(c);
      if (got.size === COLS.length) { clearTimeout(timer); $('#sync').textContent = '● 공유 저장 중'; }
      render(); tick();
    }, err => { clearTimeout(timer); $('#sync').textContent = '⚠ 공유 저장소 오류'; });
  });
  try {
    const user = await window.claude.use('user');
    if (user && user.can) { const w = await user.can('data.write'); if (w === false) { readOnly = true; $('#sync').textContent = '● 읽기 전용 (편집 권한 없음)'; } }
  } catch (e) {}
})();
}
