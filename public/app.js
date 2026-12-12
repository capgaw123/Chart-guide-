'use strict';
/* 병동 차팅 도우미 — 사번 로그인, 6시 차팅 빌더, DPAR 빠른 복사, 저장한 차팅 (서버 동기화) */

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const BLANK = /\(\s*\)/g;
const countBlanks = s => (String(s).match(BLANK) || []).length;

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 1600);
}
async function copy(text, label = '복사했습니다') {
  try { await navigator.clipboard.writeText(text); }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  toast(label);
}

/* ================= 로그인 · 저장 ================= */
const AUTH = {
  get store() { return localStorage.getItem('cg:keep') === '1' ? localStorage : sessionStorage; },
  token: '', emp: '', guest: false,
  load() {
    const s = this.store;
    this.token = s.getItem('cg:token') || '';
    this.emp = s.getItem('cg:emp') || '';
    this.guest = s.getItem('cg:guest') === '1';
  },
  set(token, emp, keep, guest = false) {
    localStorage.setItem('cg:keep', keep ? '1' : '0');
    const s = this.store;
    s.setItem('cg:token', token); s.setItem('cg:emp', emp); s.setItem('cg:guest', guest ? '1' : '0');
    this.token = token; this.emp = emp; this.guest = guest;
  },
  clear() {
    for (const s of [localStorage, sessionStorage]) {
      for (const k of ['cg:token', 'cg:emp', 'cg:guest']) s.removeItem(k);
      Object.keys(s).filter(k => k.startsWith('cg:data:') && k !== 'cg:data:guest').forEach(k => s.removeItem(k));
    }
    localStorage.removeItem('cg:keep');
    this.token = ''; this.emp = ''; this.guest = false;
  }
};

async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch('/api/' + path, {
    method,
    headers: { 'content-type': 'application/json', ...(AUTH.token ? { authorization: 'Bearer ' + AUTH.token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  let j = {};
  try { j = await r.json(); } catch (e) { /* 응답 본문 없음 */ }
  return { status: r.status, ok: r.ok, body: j };
}

const newData = () => ({ v: 1, phr: [], saved: [], drugs: [], fav: DPAR_FAV.slice(), del: [], prefs: { split: false }, defaults: null });
function norm(d) {
  const n = newData();
  if (!d || typeof d !== 'object') return n;
  return {
    v: 1,
    phr: Array.isArray(d.phr) ? d.phr : [],
    saved: Array.isArray(d.saved) ? d.saved : [],
    drugs: Array.isArray(d.drugs) ? d.drugs : [],
    fav: Array.isArray(d.fav) ? d.fav : n.fav,
    del: Array.isArray(d.del) ? d.del : [],
    prefs: { ...n.prefs, ...(d.prefs || {}) },
    defaults: d.defaults || null
  };
}
/* 두 컴퓨터에서 동시에 고쳤을 때: 항목은 id로 합치고(나중 것 우선), 지운 것은 지운 채로 */
function merge(server, local) {
  const a = norm(server), b = norm(local);
  const del = [...new Set([...a.del, ...b.del])].slice(-1000);
  const join = (x, y) => {
    const m = new Map();
    x.forEach(i => m.set(i.id, i));
    y.forEach(i => { const o = m.get(i.id); if (!o || (i.at || 0) >= (o.at || 0)) m.set(i.id, i); });
    return [...m.values()].filter(i => !del.includes(i.id));
  };
  return {
    v: 1, phr: join(a.phr, b.phr),
    saved: join(a.saved, b.saved).sort((x, y) => (y.at || 0) - (x.at || 0)),
    drugs: join(a.drugs, b.drugs),
    fav: b.fav, del, prefs: { ...a.prefs, ...b.prefs }, defaults: b.defaults || a.defaults
  };
}

let DATA = newData(), REV = 0, DIRTY = false, SEQ = 0, syncing = false, syncT = null;
const cacheKey = () => 'cg:data:' + (AUTH.guest ? 'guest' : AUTH.emp);
const cacheStore = () => AUTH.guest ? localStorage : AUTH.store;
function saveLocal() { cacheStore().setItem(cacheKey(), JSON.stringify({ data: DATA, rev: REV, dirty: DIRTY })); }
function setSync(msg, cls = '') { const s = $('#sync'); s.textContent = msg; s.className = 'sync ' + cls; }

function touch() { DIRTY = true; SEQ++; saveLocal(); scheduleSync(); }
function scheduleSync(ms = 700) {
  if (AUTH.guest) return;
  clearTimeout(syncT); syncT = setTimeout(syncNow, ms);
}
async function syncNow() {
  if (AUTH.guest || !DIRTY) return;
  if (syncing) return scheduleSync(500);
  syncing = true; setSync('저장 중…');
  const seq = SEQ;
  try {
    let r = await api('data', { method: 'PUT', body: { data: DATA, rev: REV } });
    if (r.status === 409) {
      DATA = merge(r.body.data, DATA); REV = r.body.rev || 0;
      r = await api('data', { method: 'PUT', body: { data: DATA, rev: REV } });
      render();
    }
    if (r.status === 401) return expired();
    if (!r.ok) throw new Error(r.body.error || '저장 실패');
    REV = r.body.rev;
    if (seq === SEQ) DIRTY = false; else scheduleSync(300);
    saveLocal(); setSync('서버에 저장됨');
  } catch (e) {
    setSync('오프라인 · 이 컴퓨터에 임시 저장', 'warn');
    scheduleSync(20000);
  } finally { syncing = false; }
}
async function loadData() {
  let cached = null;
  try { cached = JSON.parse(cacheStore().getItem(cacheKey()) || 'null'); } catch (e) { cached = null; }
  DATA = cached ? norm(cached.data) : newData();
  REV = cached ? cached.rev || 0 : 0;
  DIRTY = cached ? !!cached.dirty : false;
  if (AUTH.guest) { setSync('로그인 안 함 · 이 컴퓨터에만 저장', 'warn'); return; }
  setSync('불러오는 중…');
  try {
    const r = await api('data');
    if (r.status === 401) return expired();
    if (!r.ok) throw new Error();
    if (r.body.data) DATA = DIRTY ? merge(r.body.data, DATA) : norm(r.body.data);
    REV = r.body.rev || 0;
    saveLocal(); setSync('서버와 동기화됨');
    if (DIRTY) scheduleSync(0);
  } catch (e) { setSync('오프라인 · 이 컴퓨터에 임시 저장', 'warn'); }
}
function expired() {
  AUTH.clear(); toast('로그인이 만료되었습니다. 다시 로그인하세요.'); showLogin();
}
window.addEventListener('beforeunload', e => { if (DIRTY && !AUTH.guest && navigator.onLine) { syncNow(); } });

/* ================= 로그인 화면 ================= */
function showLogin(msg = '') {
  $('#tabs').hidden = true; $('#who').hidden = true;
  $('#view').onclick = null;
  $('#view').innerHTML = `
  <form class="login" id="loginForm" autocomplete="on">
    <h2>사번으로 로그인</h2>
    <p class="note">저장한 차팅과 내 멘트가 사번에 저장되어, 다른 컴퓨터에서 로그인해도 그대로 나옵니다.</p>
    <label>사번<input type="text" id="lEmp" inputmode="numeric" autocomplete="username" required></label>
    <label>비밀번호<input type="password" id="lPw" autocomplete="current-password" required minlength="4"></label>
    <label id="lPw2Wrap" hidden>비밀번호 한 번 더<input type="password" id="lPw2" autocomplete="new-password"></label>
    <label class="chk"><input type="checkbox" id="lKeep"> 이 컴퓨터에서 로그인 유지 (개인 PC에서만)</label>
    <div class="err" id="lErr">${esc(msg)}</div>
    <button class="btn pri big" id="lGo">로그인</button>
    <button class="btn ghost" type="button" id="lGuest">로그인 없이 쓰기 (이 컴퓨터에만 저장)</button>
    <p class="note">처음 쓰는 사번이면 비밀번호를 정해서 계정을 만듭니다. 공용 PC에서는 다 쓰고 나서 <b>계정 → 로그아웃</b>을 눌러 주세요.<br>환자 이름·등록번호는 저장하지 마세요.</p>
  </form>`;
  let signup = false;
  $('#lEmp').focus();
  $('#lGuest').onclick = () => { AUTH.set('', 'guest', true, true); start(); };
  $('#loginForm').onsubmit = async e => {
    e.preventDefault();
    const emp = $('#lEmp').value.trim(), pw = $('#lPw').value, keep = $('#lKeep').checked;
    const err = $('#lErr'); err.textContent = '';
    if (signup && pw !== $('#lPw2').value) { err.textContent = '두 비밀번호가 다릅니다.'; return; }
    $('#lGo').disabled = true;
    try {
      const r = await api('login', { method: 'POST', body: { emp, pw, keep, create: signup } });
      if (r.status === 404 && r.body.needSignup) {
        signup = true; $('#lPw2Wrap').hidden = false; $('#lGo').textContent = '이 사번으로 계정 만들기';
        err.textContent = '처음 쓰는 사번입니다. 비밀번호를 한 번 더 입력하면 계정이 만들어집니다.';
        $('#lPw2').focus(); return;
      }
      if (!r.ok) { err.textContent = r.body.error || '로그인에 실패했습니다.'; return; }
      AUTH.set(r.body.token, r.body.emp, keep);
      start();
    } catch (x) {
      err.textContent = '서버에 연결할 수 없습니다. 인터넷 연결을 확인하거나 "로그인 없이 쓰기"를 사용하세요.';
    } finally { const b = $('#lGo'); if (b) b.disabled = false; }
  };
}

async function start() {
  await loadData();
  $('#tabs').hidden = false; $('#who').hidden = false;
  $('#emp').textContent = AUTH.guest ? '게스트' : '사번 ' + AUTH.emp;
  resetSix();
  render();
}

function accountMenu() {
  const g = AUTH.guest;
  dialog(`<h2>${g ? '게스트로 사용 중' : '사번 ' + esc(AUTH.emp)}</h2>
    ${g ? '<p class="muted">로그인하면 저장한 내용이 다른 컴퓨터에서도 나옵니다. 지금 이 컴퓨터에 저장된 내용은 로그인 후에도 이 컴퓨터에 남아 있습니다.</p>' : `
    <details><summary>비밀번호 바꾸기</summary>
      <div class="row" style="margin-top:8px">
        <input type="password" id="pOld" placeholder="현재 비밀번호" autocomplete="current-password">
        <input type="password" id="pNew" placeholder="새 비밀번호 (4자 이상)" autocomplete="new-password">
        <button class="btn" id="pGo">바꾸기</button>
      </div></details>`}
    <div class="row"><span class="spacer"></span>
      <button class="btn" data-close>닫기</button>
      <button class="btn pri" id="logout">${g ? '로그인 화면으로' : '로그아웃'}</button></div>`);
  $('#logout').onclick = async () => {
    if (!g) { await syncNow(); try { await api('logout', { method: 'POST' }); } catch (e) { /* 이미 끊김 */ } }
    AUTH.clear(); closeDialog(); showLogin(g ? '' : '로그아웃했습니다.');
  };
  const pGo = $('#pGo');
  if (pGo) pGo.onclick = async () => {
    const r = await api('password', { method: 'POST', body: { old: $('#pOld').value, pw: $('#pNew').value } });
    toast(r.ok ? '비밀번호를 바꿨습니다' : (r.body.error || '실패했습니다'));
    if (r.ok) closeDialog();
  };
}

/* ================= 공통 UI ================= */
let TAB = localStorage.getItem('cg:tab') || 'six';
function render() {
  $('#view').onclick = null;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === TAB));
  if (TAB === 'six') renderSix();
  else if (TAB === 'dpar') renderDpar();
  else renderSaved();
}
$('#tabs').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  TAB = b.dataset.t; localStorage.setItem('cg:tab', TAB); render(); window.scrollTo(0, 0);
};
$('#menuBtn').onclick = accountMenu;

function dialog(html) { $('#dlg').innerHTML = html; $('#modal').classList.add('show'); const f = $('#dlg input, #dlg textarea'); if (f) f.focus(); }
function closeDialog() { $('#modal').classList.remove('show'); }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeDialog(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDialog(); });

const myPhr = g => DATA.phr.filter(p => p.g === g);
function addPhrase(g, t) {
  t = t.trim(); if (!t) return;
  DATA.phr.push({ id: uid(), g, t, at: Date.now() }); touch();
}
function removeById(list, id) {
  const i = DATA[list].findIndex(x => x.id === id);
  if (i >= 0) { DATA[list].splice(i, 1); DATA.del.push(id); touch(); }
}

function saveDialog(text, title, kind, id) {
  dialog(`<h2>${id ? '저장한 차팅 고치기' : '저장한 차팅에 넣기'}</h2>
    <label>제목<input type="text" id="sTitle" value="${esc(title)}" maxlength="60"></label>
    <label>내용<textarea id="sText" rows="10">${esc(text)}</textarea></label>
    <p class="muted">로그인한 사번에 저장되어 다른 컴퓨터에서도 꺼내 쓸 수 있습니다. 환자 이름·등록번호는 넣지 마세요.</p>
    <div class="row"><span class="spacer"></span><button class="btn" data-close>취소</button><button class="btn pri" id="sGo">저장</button></div>`);
  $('#sGo').onclick = () => {
    const t = $('#sText').value.trim(); if (!t) return;
    const ttl = $('#sTitle').value.trim() || t.slice(0, 20);
    const old = id && DATA.saved.find(x => x.id === id);
    if (old) Object.assign(old, { title: ttl, text: t, at: Date.now() });
    else DATA.saved.unshift({ id: uid(), title: ttl, text: t, kind, at: Date.now() });
    touch(); closeDialog(); toast('저장했습니다'); render();
  };
}

/* ================= 6시 차팅 ================= */
let S6;
function resetSix() {
  const d = DATA.defaults || {};
  S6 = {
    sleep: d.sleep !== undefined ? d.sleep : SIX.sleep.items[0],
    plan: new Set(d.plan || []),
    close: new Set(d.close || [SIX.close.items[0], SIX.close.items[3]]),
    dev: {},              // id → 옵션
    devx: new Set(),      // 내가 추가한 기구·삽관 문장 중 고른 것 (ADR 없음)
    adr: {},              // 그룹 → 고른 문장 번호들(Set)
    adrMine: new Set(),   // 내가 추가한 ADR 중 켠 것
    edited: null,
    editMode: false
  };
}
function sixDevices() { return DEVICES.filter(d => S6.dev[d.id]); }
function adrGroups() {
  const devs = sixDevices();
  const groups = [];
  for (const d of devs) if (d.group && !groups.includes(d.group)) groups.push(d.group);
  return groups;   // 기구가 없으면 ADR 없음
}
function adrText(g, i) {
  const t = ADR[g][i];
  if (g !== 'drain') return t;
  const names = sixDevices().filter(d => d.group === 'drain').map(d => {
    const o = S6.dev[d.id];
    return d.id === 'pcn' && o.side !== 'Both' ? `${o.side} PCN` : d.id === 'pcn' ? 'Both PCN' : d.name;
  });
  return t.replace('{name}', names.join(', '));
}
function adrSel(g) {
  if (!S6.adr[g]) S6.adr[g] = new Set([0]);
  return S6.adr[g];
}
function sixLines() {
  const L = [];
  const first = [S6.sleep, ...ordered('plan')].filter(Boolean);
  if (first.length) L.push(first);
  const dv = [...sixDevices().map(d => d.text(S6.dev[d.id])), ...ordered('devx')];
  if (dv.length) L.push(dv);
  const cl = ordered('close');
  if (cl.length) L.push(cl);
  const ad = [];
  for (const g of adrGroups()) [...adrSel(g)].sort().forEach(i => ad.push(adrText(g, i)));
  myPhr('adr').forEach(p => { if (S6.adrMine.has(p.id)) ad.push(p.t); });
  if (ad.length) L.push(ad);
  return L;
}
/* 고른 순서가 아니라 목록 순서대로(기본 문구 → 내 문구) */
function ordered(g) {
  const all = [...(SIX[g] ? SIX[g].items : []), ...myPhr(g).map(p => p.t)];
  return all.filter(t => S6[g].has(t));
}
function sixText() {
  const L = sixLines();
  return DATA.prefs.split ? L.flat().join('\n') : L.map(l => l.join(' ')).join('\n');
}

function chip(label, on, attrs, cls = '') {
  return `<button class="chip ${cls}${on ? ' on' : ''}" ${attrs}>${esc(label)}</button>`;
}
function groupHtml(g) {
  const G = SIX[g], sel = g === 'sleep' ? t => S6.sleep === t : t => S6[g].has(t);
  const mine = myPhr(g);
  return `<section class="grp">
    <div class="gh"><h2>${G.title}${G.single ? ' <span class="muted">(하나)</span>' : ''}</h2>
      <button class="btn sm ghost" data-act="edit">${S6.editMode ? '편집 끝' : '+ 내 멘트'}</button></div>
    <div class="chips">
      ${G.items.map(t => chip(t, sel(t), `data-act="pick" data-g="${g}" data-t="${esc(t)}"`)).join('')}
      ${mine.map(p => S6.editMode
        ? `<button class="chip mine" data-act="delphr" data-id="${esc(p.id)}">${esc(p.t)}<span class="x">✕</span></button>`
        : chip(p.t, sel(p.t), `data-act="pick" data-g="${g}" data-t="${esc(p.t)}"`, 'mine')).join('')}
    </div>
    ${S6.editMode ? `<div class="add"><input type="text" placeholder="${G.title.slice(2)}에 넣을 내 멘트 (예: 금일 (  ) 예정임.)" data-addfor="${g}"><button class="btn sm" data-act="addphr" data-g="${g}">추가</button></div>` : ''}
  </section>`;
}
function devHtml() {
  const on = sixDevices();
  return `<section class="grp">
    <div class="gh"><h2>③ 기구 · 삽관</h2><span class="muted">고르면 문장과 ADR이 자동으로 들어갑니다</span>
      <button class="btn sm ghost" data-act="edit">${S6.editMode ? '편집 끝' : '+ 내 멘트'}</button></div>
    <div class="chips">${DEVICES.map(d => chip(d.label, !!S6.dev[d.id], `data-act="dev" data-id="${d.id}"`, 'dev')).join('')}</div>
    ${myPhr('devx').length ? `<div class="chips" style="margin-top:8px">${myPhr('devx').map(p => S6.editMode
      ? `<button class="chip mine" data-act="delphr" data-id="${esc(p.id)}">${esc(p.t)}<span class="x">✕</span></button>`
      : chip(p.t, S6.devx.has(p.t), `data-act="pick" data-g="devx" data-t="${esc(p.t)}"`, 'mine')).join('')}</div>` : ''}
    ${S6.editMode ? `<div class="add"><input type="text" placeholder="기구·삽관에 넣을 내 멘트 (예: Rt. D-J stent 유지 중임.) — ADR은 자동으로 붙지 않습니다" data-addfor="devx"><button class="btn sm" data-act="addphr" data-g="devx">추가</button></div>` : ''}
    ${on.length ? `<div class="devopts">${on.filter(d => d.opts.length).map(d => `<div class="devopt"><b>${esc(d.label)}</b>
      ${d.opts.map(([k, vals]) => vals.map(v => chip(v === '' ? (k === 'cbi' ? 'CBI 없음' : '양상 생략') : v, S6.dev[d.id][k] === v,
        `data-act="devopt" data-id="${d.id}" data-k="${k}" data-v="${esc(v)}"`, 'mini')).join('')).join('<span class="sep"></span>')}
    </div>`).join('')}</div>` : ''}
  </section>`;
}
function adrHtml() {
  const mine = myPhr('adr');
  return `<section class="grp">
    <div class="gh"><h2>⑤ ADR (마지막 줄 · 자동)</h2><button class="btn sm ghost" data-act="edit">${S6.editMode ? '편집 끝' : '+ 내 ADR'}</button></div>
    <div class="adrrow">
      ${adrGroups().length ? '' : '<span class="muted">기구를 고르면 ADR 문장이 자동으로 들어갑니다. 기구가 없으면 ADR은 적지 않습니다.</span>'}
      ${adrGroups().map(g => `<div class="lab">${esc(ADR_LABEL[g])}</div><div class="chips">${ADR[g].map((t, i) =>
        chip(adrText(g, i), adrSel(g).has(i), `data-act="adr" data-g="${g}" data-i="${i}"`)).join('')}</div>`).join('')}
      ${mine.length ? `<div class="lab">내 ADR</div><div class="chips">${mine.map(p => S6.editMode
        ? `<button class="chip mine" data-act="delphr" data-id="${esc(p.id)}">${esc(p.t)}<span class="x">✕</span></button>`
        : chip(p.t, S6.adrMine.has(p.id), `data-act="adrmine" data-id="${esc(p.id)}"`, 'mine')).join('')}</div>` : ''}
    </div>
    ${S6.editMode ? `<div class="add"><input type="text" placeholder="ADR에 넣을 내 문장" data-addfor="adr"><button class="btn sm" data-act="addphr" data-g="adr">추가</button></div>` : ''}
  </section>`;
}
function renderSix() {
  const text = S6.edited != null ? S6.edited : sixText();
  const nb = countBlanks(text);
  $('#view').innerHTML = `<div class="six">
    <div id="pick">${groupHtml('sleep')}${groupHtml('plan')}${devHtml()}${groupHtml('close')}${adrHtml()}</div>
    <aside class="out">
      <div class="row"><h2 style="margin:0">완성된 6시 차팅</h2><span class="spacer"></span>
        <label class="muted"><input type="checkbox" id="split" ${DATA.prefs.split ? 'checked' : ''}> 문장마다 줄바꿈</label></div>
      <textarea id="sixOut" spellcheck="false">${esc(text)}</textarea>
      ${nb ? `<div class="warn">빈칸 (  ) ${nb}개 남음 — 복사 전에 채우세요</div>` : ''}
      ${S6.edited != null ? '<div class="muted">직접 고친 내용입니다. 칩을 누르면 다시 만들어집니다.</div>' : ''}
      <button class="btn pri big" id="copySix">복사</button>
      <div class="row">
        <button class="btn" id="nextPt">다음 환자 (초기화)</button>
        <button class="btn" id="saveSix">저장한 차팅에 넣기</button>
        <span class="spacer"></span>
        <button class="btn sm ghost" id="setDef" title="수면·예정·안내 선택을 처음 기본값으로">지금 선택을 기본값으로</button>
      </div>
    </aside></div>`;

  $('#pick').onclick = sixClick;
  $('#pick').onkeydown = e => {
    if (e.key === 'Enter' && e.target.dataset.addfor) { e.preventDefault(); addPhrase(e.target.dataset.addfor, e.target.value); renderSix(); }
  };
  $('#sixOut').oninput = e => { S6.edited = e.target.value; };
  $('#split').onchange = e => { DATA.prefs.split = e.target.checked; S6.edited = null; touch(); renderSix(); };
  $('#copySix').onclick = () => copy($('#sixOut').value);
  $('#nextPt').onclick = () => { resetSix(); renderSix(); window.scrollTo(0, 0); };
  $('#saveSix').onclick = () => {
    const devs = sixDevices().map(d => d.label).join('+');
    saveDialog($('#sixOut').value, '6시 · ' + (devs || '기구 없음'), 'six');
  };
  $('#setDef').onclick = () => {
    DATA.defaults = { sleep: S6.sleep, plan: [...S6.plan], close: [...S6.close] };
    touch(); toast('기본값으로 정했습니다');
  };
}
function sixClick(e) {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'pick') {
    const g = b.dataset.g, t = b.dataset.t;
    if (g === 'sleep') S6.sleep = S6.sleep === t ? null : t;
    else S6[g].has(t) ? S6[g].delete(t) : S6[g].add(t);
  } else if (a === 'dev') {
    const d = DEVICES.find(x => x.id === b.dataset.id);
    if (S6.dev[d.id]) delete S6.dev[d.id]; else S6.dev[d.id] = { ...d.def };
  } else if (a === 'devopt') {
    S6.dev[b.dataset.id][b.dataset.k] = b.dataset.v;
  } else if (a === 'adr') {
    const s = adrSel(b.dataset.g), i = +b.dataset.i;
    s.has(i) ? s.delete(i) : s.add(i);
  } else if (a === 'adrmine') {
    const id = b.dataset.id; S6.adrMine.has(id) ? S6.adrMine.delete(id) : S6.adrMine.add(id);
  } else if (a === 'edit') {
    S6.editMode = !S6.editMode; renderSix(); return;
  } else if (a === 'addphr') {
    const inp = b.parentElement.querySelector('input'); addPhrase(b.dataset.g, inp.value); renderSix();
    const again = $(`[data-addfor="${b.dataset.g}"]`); if (again) again.focus();
    return;
  } else if (a === 'delphr') {
    removeById('phr', b.dataset.id); renderSix(); return;
  } else return;
  S6.edited = null;
  const y = window.scrollY; renderSix(); window.scrollTo(0, y);
}

/* ================= DPAR ================= */
const TPL = [];
(DPAR_SRC + '\n' + DPAR_EXTRA).split('\n').forEach((() => {
  let cat = '', cur = null;
  return raw => {
    const l = raw.trim(); if (!l) return;
    if (l.startsWith('## ')) { cat = l.slice(3); return; }
    if (l.startsWith('# ')) { cur = { cat, name: l.slice(2), D: [], P: [], A: [], R: [] }; TPL.push(cur); return; }
    const m = l.match(/^(~?)([DPAR]):\s*(.*)$/);
    if (m && cur) cur[m[2]].push({ t: m[3], off: !!m[1] });
  };
})());
const isDrugTpl = t => t.name.includes('약물');
let DP = { i: Math.max(0, TPL.findIndex(t => t.name === DPAR_FAV[0])), q: '', sel: {} };
function dsel(i) {
  if (!DP.sel[i]) {
    const t = TPL[i];
    DP.sel[i] = { D: new Set([0]), P: new Set([0]), A: new Set(t.A.map((a, j) => a.off ? -1 : j).filter(j => j >= 0)), R: new Set([0]), fill: [], codes: [] };
  }
  return DP.sel[i];
}
function dparOut(i) {
  const t = TPL[i], s = dsel(i);
  const pick = k => [...s[k]].sort((a, b) => a - b).map(j => t[k][j] && t[k][j].t).filter(Boolean);
  let o = { D: 'D: ' + pick('D').join(' '), P: ['P: ' + pick('P').join(' '), ...pick('A')].join('\n'), R: 'R: ' + pick('R').join(' ') };
  // 약물 코드: "(  ) 약물" 빈칸에 코드만 들어감 (상품명은 넣지 않음)
  if (s.codes.length) for (const k in o) o[k] = o[k].replace(/\(\s*\)\s*약물/g, s.codes.join(', ') + ' 약물');
  // 빈칸 채우기: D → P → R 순서로 (  ) 를 차례대로 바꿈
  let n = 0;
  for (const k of ['D', 'P', 'R']) o[k] = o[k].replace(BLANK, m => { const v = (s.fill[n++] || '').trim(); return v || m; });
  return o;
}
function dparBlankCount(i) {
  const s = dsel(i), keep = s.fill; s.fill = [];
  const o = dparOut(i); s.fill = keep;
  return countBlanks(o.D + o.P + o.R);
}
function renderDpar() {
  const t = TPL[DP.i], s = dsel(DP.i), q = DP.q.trim().toLowerCase();
  const fav = DATA.fav.map(n => TPL.findIndex(x => x.name === n)).filter(i => i >= 0);
  let list = '', last = '';
  TPL.forEach((x, i) => {
    if (q && !(x.name + ' ' + x.cat).toLowerCase().includes(q)) return;
    if (x.cat !== last) { list += `<h3>${esc(x.cat)}</h3>`; last = x.cat; }
    list += `<button data-i="${i}" class="${i === DP.i ? 'on' : ''}">${DATA.fav.includes(x.name) ? '★ ' : ''}${esc(x.name)}</button>`;
  });
  const o = dparOut(DP.i), nb = dparBlankCount(DP.i), left = countBlanks(o.D + o.P + o.R);
  const blk = (k, label) => `<div class="blk"><h3><span class="tag">${k}</span>${label}</h3>
    ${t[k].map((x, j) => `<label class="opt"><input type="checkbox" data-k="${k}" data-j="${j}" ${s[k].has(j) ? 'checked' : ''}><span>${esc(x.t)}</span></label>`).join('')}
</div>`;
  $('#view').innerHTML = `
  <div class="favs"><h2>자주 쓰는 DPAR — 눌러서 바로 열기 (★로 추가·빼기)</h2>
    <div class="chips">${fav.map(i => chip(TPL[i].name, i === DP.i, `data-fav="${i}"`)).join('') || '<span class="muted">아직 없음</span>'}</div></div>
  <div class="dpar">
    <nav class="tlist"><input type="search" id="dq" placeholder="검색 (예: 낙상, PCN)" value="${esc(DP.q)}"><div id="tl">${list || '<p class="muted" style="padding:0 12px">없음</p>'}</div></nav>
    <div id="dsel">
      <div class="title"><h1>${esc(t.name)}</h1><button class="star${DATA.fav.includes(t.name) ? ' on' : ''}" id="star" title="자주 쓰는 DPAR">★</button><span class="muted">${esc(t.cat)}</span></div>
      ${isDrugTpl(t) ? drugHtml(s) : ''}
      ${blk('D', '자료')}${blk('P', '목표')}${blk('A', '중재 — P 칸에 함께 들어감')}${blk('R', '결과')}
    </div>
    <aside class="dout">
      ${nb ? `<div class="box"><b>빈칸 채우기</b><div class="blanks">${Array.from({ length: nb }, (_, n) =>
        `<label>${n + 1}<input type="text" data-fill="${n}" value="${esc(s.fill[n] || '')}" placeholder="(  )"></label>`).join('')}</div></div>` : ''}
      ${['D', 'P', 'R'].map(k => `<div class="box"><div class="row"><b>${k} 칸</b><span class="spacer"></span><button class="btn sm" data-copy="${k}">복사</button></div><pre>${esc(o[k])}</pre></div>`).join('')}
      ${left ? `<div class="warn" style="color:var(--alert);font-weight:600;font-size:13px">빈칸 ${left}개 남음</div>` : ''}
      <button class="btn pri big" id="copyAll">D·P·R 전체 복사</button>
      <button class="btn" id="saveD">저장한 차팅에 넣기</button>
    </aside>
  </div>`;

  const go = i => { DP.i = i; const y = window.scrollY; renderDpar(); window.scrollTo(0, Math.min(y, 0)); };
  $('.favs').onclick = e => { const b = e.target.closest('[data-fav]'); if (b) go(+b.dataset.fav); };
  $('#tl').onclick = e => { const b = e.target.closest('[data-i]'); if (b) go(+b.dataset.i); };
  $('#dq').oninput = e => {
    DP.q = e.target.value;
    renderDpar(); const f = $('#dq'); f.focus(); f.setSelectionRange(f.value.length, f.value.length);
  };
  $('#star').onclick = () => {
    const n = t.name, i = DATA.fav.indexOf(n);
    i >= 0 ? DATA.fav.splice(i, 1) : DATA.fav.push(n); touch(); renderDpar();
  };
  $('#dsel').onchange = e => {
    const c = e.target; if (!c.dataset.k) return;
    const set = s[c.dataset.k], j = +c.dataset.j;
    c.checked ? set.add(j) : set.delete(j);
    s.fill = []; keepScroll(renderDpar);
  };
  $('#dsel').onclick = e => {
    const b = e.target.closest('[data-drug],[data-dact]'); if (!b) return;
    if (b.dataset.drug != null) {
      const c = b.dataset.drug;
      if (DP.drugEdit) { const x = DATA.drugs.find(d => d.code === c); if (x) removeById('drugs', x.id); s.codes = s.codes.filter(v => v !== c); }
      else s.codes = s.codes.includes(c) ? s.codes.filter(v => v !== c) : [...s.codes, c];
    } else if (b.dataset.dact === 'add') return addDrug(s);
    else if (b.dataset.dact === 'edit') DP.drugEdit = !DP.drugEdit;
    else if (b.dataset.dact === 'clear') s.codes = [];
    s.fill = []; keepScroll(renderDpar);
  };
  $('#dsel').onkeydown = e => { if (e.key === 'Enter' && (e.target.id === 'dCode' || e.target.id === 'dName')) { e.preventDefault(); addDrug(s); } };
  const dc = $('#dCode');
  if (dc) dc.oninput = () => {
    const q = dc.value.trim().toLowerCase();
    document.querySelectorAll('[data-drug]').forEach(b => { b.hidden = q && !b.textContent.toLowerCase().includes(q); });
  };
  $('.dout').oninput = e => {
    const f = e.target.dataset.fill; if (f == null) return;
    s.fill[+f] = e.target.value;
    const out = dparOut(DP.i);
    document.querySelectorAll('.dout .box pre').forEach((p, k) => { p.textContent = out[['D', 'P', 'R'][k]]; });
  };
  $('.dout').onclick = e => {
    const b = e.target.closest('[data-copy]'); if (!b) return;
    copy(dparOut(DP.i)[b.dataset.copy], b.dataset.copy + ' 칸을 복사했습니다');
  };
  $('#copyAll').onclick = () => { const x = dparOut(DP.i); copy([x.D, x.P, x.R].join('\n')); };
  $('#saveD').onclick = () => { const x = dparOut(DP.i); saveDialog([x.D, x.P, x.R].join('\n'), 'DPAR · ' + t.name + (s.codes.length ? ' · ' + s.codes.join(', ') : ''), 'dpar'); };
}
/* 약물 코드: 직접 입력 → 차팅에는 코드만, 코드+상품명은 사번에 기억 */
function drugHtml(s) {
  const list = DATA.drugs.slice().sort((a, b) => (b.used || b.at || 0) - (a.used || a.at || 0));
  return `<div class="blk"><h3>약물 코드 <span class="muted" style="font-weight:400">차팅에는 코드만 들어가고, 코드+상품명은 내 계정에 기억됩니다</span></h3>
    <div class="row">
      <input type="text" id="dCode" placeholder="약물 코드" style="width:150px" autocomplete="off">
      <input type="text" id="dName" placeholder="상품명 (기억용, 선택)" style="flex:1" autocomplete="off">
      <button class="btn pri sm" data-dact="add">넣기</button>
    </div>
    ${s.codes.length ? `<div class="row" style="margin-top:8px"><span class="muted">이번 차팅:</span> <b>${esc(s.codes.join(', '))}</b><button class="btn sm ghost" data-dact="clear">비우기</button></div>` : ''}
    ${list.length ? `<div class="row" style="margin-top:8px"><span class="muted">기억한 약물 — 눌러서 넣기</span><span class="spacer"></span>
        <button class="btn sm ghost" data-dact="edit">${DP.drugEdit ? '편집 끝' : '편집'}</button></div>
      <div class="chips" style="margin-top:4px">${list.map(d => DP.drugEdit
        ? `<button class="chip mini mine" data-drug="${esc(d.code)}">${esc(d.code)}${d.name ? ' · ' + esc(d.name) : ''}<span class="x">✕</span></button>`
        : chip(d.code + (d.name ? ' · ' + d.name : ''), s.codes.includes(d.code), `data-drug="${esc(d.code)}"`, 'mini')).join('')}</div>`
      : '<p class="muted" style="margin:6px 0 0">처음 넣은 약물 코드부터 여기에 쌓입니다.</p>'}
  </div>`;
}
function addDrug(s) {
  const code = $('#dCode').value.trim(), name = $('#dName').value.trim();
  if (!code) { $('#dCode').focus(); return; }
  const old = DATA.drugs.find(d => d.code.toLowerCase() === code.toLowerCase());
  if (old) { old.used = Date.now(); old.at = Date.now(); if (name) old.name = name; }
  else DATA.drugs.push({ id: uid(), code, name, at: Date.now(), used: Date.now() });
  touch();
  const c = old ? old.code : code;
  if (!s.codes.includes(c)) s.codes.push(c);
  s.fill = []; DP.drugEdit = false; keepScroll(renderDpar);
  $('#dCode').focus();
}
function keepScroll(fn) { const y = window.scrollY; fn(); window.scrollTo(0, y); }

/* ================= 저장한 차팅 ================= */
let SQ = '';
const KIND = { six: '6시', dpar: 'DPAR', free: '메모' };
function renderSaved() {
  const q = SQ.trim().toLowerCase();
  const items = DATA.saved.filter(x => !q || (x.title + ' ' + x.text).toLowerCase().includes(q));
  $('#view').innerHTML = `<div class="saved">
    <div class="row" style="margin-bottom:14px">
      <input type="search" id="sq" placeholder="저장한 차팅 검색" value="${esc(SQ)}" style="flex:1">
      <button class="btn pri" id="newS">+ 새로 쓰기</button>
    </div>
    <p class="muted">${AUTH.guest ? '로그인하지 않아 이 컴퓨터에만 저장됩니다.' : `사번 ${esc(AUTH.emp)}에 저장되어 어느 컴퓨터에서 로그인해도 나옵니다.`} 눌러서 바로 복사하세요.</p>
    ${items.length ? items.map(x => `<div class="item">
      <div class="body"><div class="t">${esc(x.title)}<span class="k">${KIND[x.kind] || '메모'}</span></div><pre>${esc(x.text)}</pre></div>
      <div class="acts"><button class="btn pri" data-c="${esc(x.id)}">복사</button><button class="btn sm" data-e="${esc(x.id)}">고치기</button><button class="btn sm ghost danger" data-d="${esc(x.id)}">삭제</button></div>
    </div>`).join('') : `<div class="empty">${q ? '검색 결과가 없습니다.' : '아직 저장한 차팅이 없습니다.<br>6시 차팅이나 DPAR 화면에서 "저장한 차팅에 넣기"를 누르거나, 위 "+ 새로 쓰기"로 직접 넣으세요.'}</div>`}
  </div>`;
  $('#sq').oninput = e => { SQ = e.target.value; renderSaved(); const f = $('#sq'); f.focus(); f.setSelectionRange(f.value.length, f.value.length); };
  $('#newS').onclick = () => saveDialog('', '', 'free');
  $('#view').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const find = id => DATA.saved.find(x => x.id === id);
    if (b.dataset.c) copy(find(b.dataset.c).text);
    else if (b.dataset.e) { const x = find(b.dataset.e); saveDialog(x.text, x.title, x.kind, x.id); }
    else if (b.dataset.d) {
      const x = find(b.dataset.d);
      if (confirm(`"${x.title}"을(를) 삭제할까요?`)) { removeById('saved', x.id); renderSaved(); toast('삭제했습니다'); }
    }
  };
}

/* ================= 시작 ================= */
AUTH.load();
if (AUTH.guest || AUTH.token) start(); else showLogin();
