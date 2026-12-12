/* 차팅 도우미 API — 사번 로그인 + 사용자별 데이터 저장 (Netlify Functions + Netlify Blobs)
   POST /api/login     { emp, pw, create?, keep? } → { token, emp, exp } | 404 { needSignup }
   POST /api/logout    (Bearer)
   POST /api/password  (Bearer) { old, pw }
   GET  /api/data      (Bearer) → { data, rev }
   PUT  /api/data      (Bearer) { data, rev } → { rev } | 409 { data, rev }   */
import { getStore } from "@netlify/blobs";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const EMP_RE = /^[0-9A-Za-z]{3,20}$/;
const SHORT_MS = 12 * 3600e3;        // 로그인 유지 안 함: 12시간
const LONG_MS = 30 * 24 * 3600e3;    // 로그인 유지: 30일
const MAX_FAIL = 10, LOCK_MS = 15 * 60e3;
const MAX_BODY = 512 * 1024;

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
const hashPw = (pw, salt) => scryptSync(pw, salt, 32).toString("hex");
const samePw = (pw, u) => timingSafeEqual(Buffer.from(hashPw(pw, u.salt), "hex"), Buffer.from(u.hash, "hex"));
const okPw = pw => typeof pw === "string" && pw.length >= 4 && pw.length <= 64;

async function readBody(req) {
  const t = await req.text();
  if (t.length > MAX_BODY) throw Object.assign(new Error("too big"), { status: 413 });
  try { return t ? JSON.parse(t) : {}; } catch { return {}; }
}

async function session(req, s) {
  const h = req.headers.get("authorization") || "";
  const tok = h.startsWith("Bearer ") ? h.slice(7) : "";
  if (!/^[a-f0-9]{64}$/.test(tok)) return null;
  const ss = await s.get("sess/" + tok, { type: "json" });
  if (!ss) return null;
  if (ss.exp < Date.now()) { await s.delete("sess/" + tok); return null; }
  return { ...ss, tok };
}

async function newSession(s, emp, keep) {
  const tok = randomBytes(32).toString("hex");
  const exp = Date.now() + (keep ? LONG_MS : SHORT_MS);
  await s.setJSON("sess/" + tok, { emp, exp });
  return { token: tok, emp, exp };
}

export default async (req) => {
  const route = new URL(req.url).pathname.replace(/^\/api\/?/, "").replace(/\/$/, "");
  const s = getStore({ name: "chart-guide", consistency: "strong" });
  try {
    if (route === "login" && req.method === "POST") {
      const b = await readBody(req);
      const emp = String(b.emp || "").trim();
      const pw = b.pw;
      if (!EMP_RE.test(emp)) return json({ error: "사번은 영문·숫자 3~20자로 입력하세요." }, 400);
      if (!okPw(pw)) return json({ error: "비밀번호는 4자 이상이어야 합니다." }, 400);
      const key = "user/" + emp;
      let u = await s.get(key, { type: "json" });
      if (!u) {
        if (!b.create) return json({ needSignup: true }, 404);
        const salt = randomBytes(16).toString("hex");
        u = { emp, salt, hash: hashPw(pw, salt), created: Date.now(), fails: 0, lockUntil: 0 };
        await s.setJSON(key, u);
        return json(await newSession(s, emp, !!b.keep));
      }
      if ((u.lockUntil || 0) > Date.now()) {
        const min = Math.ceil((u.lockUntil - Date.now()) / 60e3);
        return json({ error: `비밀번호를 여러 번 틀려 잠겼습니다. ${min}분 후 다시 시도하세요.` }, 429);
      }
      if (!samePw(pw, u)) {
        u.fails = (u.fails || 0) + 1;
        if (u.fails >= MAX_FAIL) { u.lockUntil = Date.now() + LOCK_MS; u.fails = 0; }
        await s.setJSON(key, u);
        return json({ error: "사번 또는 비밀번호가 맞지 않습니다." }, 401);
      }
      if (u.fails) { u.fails = 0; await s.setJSON(key, u); }
      return json(await newSession(s, emp, !!b.keep));
    }

    const ss = await session(req, s);
    if (!ss) return json({ error: "로그인이 필요합니다." }, 401);

    if (route === "logout" && req.method === "POST") {
      await s.delete("sess/" + ss.tok);
      return json({ ok: true });
    }

    if (route === "password" && req.method === "POST") {
      const b = await readBody(req);
      const u = await s.get("user/" + ss.emp, { type: "json" });
      if (!u || !okPw(b.old) || !samePw(b.old, u)) return json({ error: "현재 비밀번호가 맞지 않습니다." }, 401);
      if (!okPw(b.pw)) return json({ error: "새 비밀번호는 4자 이상이어야 합니다." }, 400);
      u.salt = randomBytes(16).toString("hex");
      u.hash = hashPw(b.pw, u.salt);
      await s.setJSON("user/" + ss.emp, u);
      return json({ ok: true });
    }

    if (route === "data") {
      const key = "data/" + ss.emp;
      if (req.method === "GET") {
        const d = await s.get(key, { type: "json" });
        return json(d || { data: null, rev: 0 });
      }
      if (req.method === "PUT") {
        const b = await readBody(req);
        if (!b.data || typeof b.data !== "object") return json({ error: "data 없음" }, 400);
        const cur = (await s.get(key, { type: "json" })) || { data: null, rev: 0 };
        if ((b.rev || 0) !== cur.rev) return json(cur, 409);
        const next = { data: b.data, rev: cur.rev + 1, at: Date.now() };
        await s.setJSON(key, next);
        return json({ rev: next.rev });
      }
    }
    return json({ error: "없는 요청입니다." }, 404);
  } catch (e) {
    if (e.status === 413) return json({ error: "저장할 내용이 너무 큽니다." }, 413);
    console.error(e);
    return json({ error: "서버 오류가 났습니다." }, 500);
  }
};

export const config = { path: "/api/*" };
