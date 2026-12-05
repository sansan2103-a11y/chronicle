// w_ldgretry.mjs — LDGRETRY1 (Worker v46.67) fixture. LOCAL ONLY: the real Worker in-process, SQLite D1 shim, in-memory KV with the KV rule
// "a second put of the same key within the window is refused with 429", fake network. Synthetic data only.
//   usage: node w_ldgretry.mjs CAND BASE
import crypto from 'node:crypto'; import zlib from 'node:zlib';
import { baseEnv, makeAccount, call, loadWorker } from './h/harness.mjs';
const CAND = process.argv[2], BASE = process.argv[3]; const TOK = 'qa-admin-token-0123456789';
const R = []; const _log = console.log; const rec = (id, name, ok, d) => { R.push({ id, name, ok: !!ok }); _log((ok ? 'PASS ' : 'FAIL ') + id + ' ' + name + (d === undefined ? '' : ' | ' + JSON.stringify(d).slice(0, 500))); };
let UP = 0, UP_DELAY = 0, COST = 0.001;
function png() { const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(8, 0); ihdr.writeUInt32BE(8, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.alloc(8 * 25, 90))), chunk('IEND', Buffer.alloc(0))]); }
const PNG64 = png().toString('base64'); let IMG = 0;
globalThis.fetch = async function (input, init) {
  const u = new URL(input instanceof Request ? input.url : String(input)); const body = init && typeof init.body === 'string' ? init.body : '';
  if (u.hostname === 'api.together.xyz' && /images\/generations/.test(u.pathname)) { IMG++; return new Response(JSON.stringify({ data: [{ b64_json: PNG64 }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }); }
  if (u.hostname === 'openrouter.ai' && /non-human creature in a story/.test(body)) { UP++; return new Response(JSON.stringify({ id: 'qa', choices: [{ message: { role: 'assistant', content: JSON.stringify({ appearance_en: 'a copper-coloured cocoon-shaped being as tall as a person, an oval shell with vertical ridges, six black legs under the body', view: 'whole' }) }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 5, cost: COST } }), { status: 200, headers: { 'Content-Type': 'application/json' } }); }
  if (u.hostname === 'openrouter.ai' && /appearance_en/.test(body)) { UP++; return new Response(JSON.stringify({ id: 'qa', choices: [{ message: { role: 'assistant', content: JSON.stringify({ appearance_en: 'short black hair', gender: 'unknown', age_band: 'adult', depicted_age: 'adult', sexual: 'none', real_person: 'no' }) }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 5, cost: COST } }), { status: 200, headers: { 'Content-Type': 'application/json' } }); }
  if (u.hostname === 'openrouter.ai') { UP++; if (UP_DELAY) await new Promise(r => setTimeout(r, UP_DELAY));
    return new Response(JSON.stringify({ id: 'qa', choices: [{ message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 5, cost: COST } }), { status: 200, headers: { 'Content-Type': 'application/json' } }); }
  return new Response('{"error":"QA_EGRESS_DENIED"}', { status: 502 });
};
console.log = (...a) => { const t = a.map(String).join(' '); if (/^\{/.test(t)) return; _log(...a); }; console.error = () => {};
const DEV = 'black-forest-labs/FLUX.2-dev';
const ENV0 = { CHR_LEDGER_D1_MODE: 'shadow', ADMIN_TOKEN: TOK, ACCESS_CODE: 'qa-master-code', ALLOWED_MODELS: 'deepseek/deepseek-v4.1-flash', OPENROUTER_KEY: 'qa-dummy-key', CHR_VAULT2_SCHEMA: '1', CHR_VAULT2_ARMED: '1', CHR_VAULT2_OWNER_ONLY: '1', CHR_VAULT2_LEGACY_SEND_DENY: '1', VAULT2_SESSION_SECRET: crypto.randomBytes(32).toString('hex'), CHR_ASSET_V2: '1', CHR_AV2_OPEN_ENT: 'owner,beta', CHR_ASSET_V2_IMAGE_MODEL: DEV, TOGETHER_KEY: 'qa-dummy-key', TOGETHER_IMAGE_MODEL: DEV, TOGETHER_DEV_USD: '0.0154', CHR_ER1X_ALLOW: '*', CHR_IMGSAFE_ENFORCE: 'owner' };
/* the KV rule: per key, a put within WIN ms of the previous accepted put is refused (nothing written). mode: '429' | 'unknown' (an error that is not a 429) | 'always429' */
function limitKV(env, WIN, st) {
  const kv = env.LEDGER, put0 = kv.put.bind(kv), get0 = kv.get.bind(kv), last = new Map(), before = new Map(), staleNext = new Map();
  kv.get = async function (k, t) { if (st.stale && staleNext.has(k) && Date.now() < staleNext.get(k)) { st.staleReads++; const v = before.has(k) ? before.get(k) : null; return v == null ? null : (t === 'json' ? JSON.parse(v) : v); } return get0(k, t); };
  kv.put = async function (k, v) {
    if (/^acct:/.test(String(k)) && st.on) {
      const now = Date.now(), prev = last.get(k) || 0;
      if (st.mode === 'always429') { st.refused++; throw new Error('KV PUT failed: 429 Too Many Requests'); }
      if (now - prev < WIN) { st.refused++; if (st.mode === 'unknown') throw new Error('Network connection lost.'); if (st.mode === 'other429') throw new Error('upstream proxy answered 429 while writing'); if (st.stale) staleNext.set(k, Date.now() + (st.staleMs || 160)); throw new Error('KV PUT failed: 429 Too Many Requests'); }
      last.set(k, now); before.set(k, await get0(k));
    }
    st.puts++; return put0(k, v);
  };
}
async function boot(file, extra = {}, WIN = 80) { const W = await loadWorker(file); const ENV = baseEnv(Object.assign({}, ENV0, extra)); const st = { on: false, mode: '429', refused: 0, puts: 0, stale: false, staleReads: 0 }; limitKV(ENV, WIN, st); return { W, ENV, st }; }
async function acct(X) { const a = await makeAccount(X.W, X.ENV, { entitlement: 'owner' }); a.k = 'acct:' + a.accountId; const j = JSON.parse(await X.ENV.LEDGER.get(a.k)); j.limitUsd = 5; await X.ENV.LEDGER.put(a.k, JSON.stringify(j)); const me = await call(X.W, X.ENV, { method: 'GET', path: '/auth/me', cookie: a.sid }); a.me = me.json; return a; }
const text = (X, a) => call(X.W, X.ENV, { path: '/openrouter.ai', cookie: a.sid, body: { model: 'deepseek/deepseek-v4.1-flash', messages: [{ role: 'user', content: 'x' }], max_tokens: 50, chrStoryId: '__none__', chrExpectAcct: a.accountId } });
const led = async (X, a) => JSON.parse(await X.ENV.LEDGER.get(a.k));
const pend = (X) => { try { return X.ENV.DB.__db.prepare('SELECT COUNT(*) AS n FROM cg1_ledger_pending').get().n; } catch (e) { return 0; } };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const admin = (X, action, extra = {}) => call(X.W, X.ENV, { path: '/admin', headers: { 'x-admin-token': TOK }, body: Object.assign({ action, masked: true }, extra) });
const RET = { CHR_LEDGER_RETRY_WAIT_MS: '110,220', CHR_LEDGER_RETRY_SEEN_MS: '88' };   /* the test KV window is 80 ms: waits and the 'seen' window are scaled the same way (1.1 x the window) */
const near = (x, y) => Math.abs(x - y) < 1e-9;
async function burst(X, a, n) { X.st.on = true; const rs = await Promise.all(Array.from({ length: n }, () => text(X, a))); return rs.map(r => r.status); }
(async () => {
  /* L01 root */
  { const C = await boot(CAND, RET), B = await boot(BASE); const c = await call(C.W, C.ENV, { method: 'GET', path: '/' }), b = await call(B.W, B.ENV, { method: 'GET', path: '/' });
    rec('L01', 'root: 候補は workerBuild v46.67-ldgretry1・ledgerRetry=r4・ledgerMode／ledgerSerial は今までどおり、今の本番には ledgerRetry が無い', c.json.workerBuild === 'v46.67-ldgretry1' && c.json.ledgerRetry === 'r4' && c.json.ledgerMode === b.json.ledgerMode && c.json.ledgerSerial === b.json.ledgerSerial && b.json.ledgerRetry === undefined, { c: [c.json.workerBuild, c.json.ledgerRetry, c.json.ledgerMode], b: [b.json.workerBuild, b.json.ledgerRetry] }); }
  /* L02 the incident, on the production Worker: two paid calls end within the window */
  { const B = await boot(BASE); const a = await acct(B); UP = 0; const st = await burst(B, a, 2); await sleep(150); const nx = await text(B, a); const l = await led(B, a);
    rec('L02', '今の本番で再現: 同時 2 本 → 控え 1 行・次の生成は 503 LEDGER_UNHEALTHY・台帳は 1 本ぶんだけ', pend(B) === 1 && nx.status === 503 && nx.json.errorCode === 'LEDGER_UNHEALTHY' && near(l.usedUsd, 0.001) && l.reqs === 1, { st, pend: pend(B), nx: nx.status, used: l.usedUsd, reqs: l.reqs }); }
  /* L03 the candidate: the same two calls */
  { const C = await boot(CAND, RET); const a = await acct(C); UP = 0; const st = await burst(C, a, 2); await sleep(150); const nx = await text(C, a); const l = await led(C, a);
    rec('L03', '候補: 同時 2 本 → 2 本とも 200・控え 0・次の生成も 200・台帳の合計が 3 本ぶんに一致（0.003・reqs 3・tokens 45）・AI への送信は 3 回だけ（送り直しなし）', st.join() === '200,200' && pend(C) === 0 && nx.status === 200 && near(l.usedUsd, 0.003) && l.reqs === 3 && l.tokens === 45 && UP === 3 && C.st.refused >= 1, { st, pend: pend(C), nx: nx.status, used: l.usedUsd, reqs: l.reqs, tokens: l.tokens, UP, refused: C.st.refused }); }
  /* L04 three at once */
  { const C = await boot(CAND, RET); const a = await acct(C); UP = 0; const st = await burst(C, a, 3); const l = await led(C, a);
    rec('L04', '候補: 同時 3 本 → 3 本とも 200・控え 0・合計一致（0.003・reqs 3）', st.join() === '200,200,200' && pend(C) === 0 && near(l.usedUsd, 0.003) && l.reqs === 3 && UP === 3, { st, pend: pend(C), used: l.usedUsd, reqs: l.reqs, refused: C.st.refused }); }
  /* L05 four at once = beyond two retries: one write still fails -> pending -> stop, and the recovery adds it exactly once */
  { const C = await boot(CAND, RET); const a = await acct(C); UP = 0; const st = await burst(C, a, 4); const l1 = await led(C, a); const p1 = pend(C); await sleep(150); const nx = await text(C, a);
    C.st.on = false; const rv = await admin(C, 'cg1-recover'); const l2 = await led(C, a); const p2 = pend(C); const rv2 = await admin(C, 'cg1-recover'); const l3 = await led(C, a); const ok2 = await text(C, a); const l4 = await led(C, a);
    rec('L05', '候補の限界: 同時 4 本は 1 本ぶんの記帳が残る（控え 1 行・503 で停止＝今までどおり）→ 復旧で 1 回だけ足されて合計一致（0.004）・2 回目の復旧では増えない・その後の生成は 200', st.every(x => x === 200) && p1 === 1 && near(l1.usedUsd, 0.003) && nx.status === 503 && p2 === 0 && near(l2.usedUsd, 0.004) && near(l3.usedUsd, 0.004) && ok2.status === 200 && near(l4.usedUsd, 0.005) && UP === 5, { st, p1, used1: l1.usedUsd, nx: nx.status, rv: rv.status, p2, used2: l2.usedUsd, used3: l3.usedUsd, ok2: ok2.status, used4: l4.usedUsd, UP }); }
  /* L06 an error that is not a 429 (outcome unknown): never retried, never re-added */
  { const C = await boot(CAND, RET), B = await boot(BASE); const o = {};
    for (const [nm, X] of [['c', C], ['b', B]]) { const a = await acct(X); X.st.mode = 'unknown'; UP = 0; const st = await burst(X, a, 2); const l = await led(X, a); o[nm] = { st: st.join(), pend: pend(X), used: l.usedUsd, reqs: l.reqs, refused: X.st.refused, puts: X.st.puts }; }
    rec('L06', '成否不明の失敗（429 でない）はやり直さない・足し直さない: 候補と今の本番で同じ（控え 1 行・台帳 1 本ぶん・put の試行回数も同じ）', JSON.stringify(o.c) === JSON.stringify(o.b) && o.c.pend === 1 && o.c.refused === 1, o); }
  /* L07 429 every time: two retries, then the failure as before */
  { const C = await boot(CAND, RET); const a = await acct(C); C.st.on = true; C.st.mode = 'always429'; UP = 0; const t0 = Date.now(); const r = await text(C, a); const ms = Date.now() - t0; const l = await led(C, a); const nx = await text(C, a);
    rec('L07', '429 なのに、ほかの書き手の書き込みが見えないまま（put はいつも拒否）: 2 回待って（110+220ms）あきらめる → 控え 1 行・台帳は増えない・次は 503・AI への送信は 1 回だけ', r.status === 200 && C.st.refused === 1 && ms >= 320 && pend(C) === 1 && near(l.usedUsd, 0) && nx.status === 503 && UP === 1, { st: r.status, refused: C.st.refused, ms, pend: pend(C), used: l.usedUsd, nx: nx.status, UP }); }
  /* L08 kill */
  { const K = await boot(CAND, Object.assign({ CHR_LEDGER_RETRY_OFF: '1' }, RET)); const a = await acct(K); const st = await burst(K, a, 2); const l = await led(K, a); const c = await call(K.W, K.ENV, { method: 'GET', path: '/' });
    rec('L08', 'kill（CHR_LEDGER_RETRY_OFF=1）: 今の本番と同じ（控え 1 行・台帳 1 本ぶん・put の拒否 1 回）・root の ledgerRetry=0', pend(K) === 1 && near(l.usedUsd, 0.001) && K.st.refused === 1 && c.json.ledgerRetry === 0, { st, pend: pend(K), used: l.usedUsd, refused: K.st.refused, root: c.json.ledgerRetry }); }
  /* L09 spaced calls: nothing changes */
  { const C = await boot(CAND, RET), B = await boot(BASE); const o = {};
    for (const [nm, X] of [['c', C], ['b', B]]) { const a = await acct(X); X.st.on = true; for (let i = 0; i < 4; i++) { await text(X, a); await sleep(100); } const l = await led(X, a); delete l.lastUsed; o[nm] = { l, pend: pend(X), refused: X.st.refused, puts: X.st.puts }; }
    rec('L09', '間隔のある 4 本: やり直しは起きない・台帳の中身と put の回数が今の本番と同じ', JSON.stringify(o.c) === JSON.stringify(o.b) && o.c.refused === 0 && near(o.c.l.usedUsd, 0.004) && o.c.l.reqs === 4, o); }
  /* L10 default waits */
  { const src = (await import('node:fs')).readFileSync(CAND, 'utf8'); rec('L10', '既定の待ち時間は 1.2 秒・2.4 秒（やり直しは最大 2 回）', /return \[1200, 2400\];/.test(src) && /\.slice\(0, 2\)/.test(src)); }
  /* L11 the image path (recordImgUser): the creature auto icon = a paid translation (text record) and, right after, the image record of the same account */
  { const TT = (plain) => ({ narrative: plain, plan: { narrative: [plain] } }); const o = {};
    for (const [nm, file] of [['c', CAND], ['b', BASE]]) { const X = await boot(file, RET); const a = await acct(X); a.u = 'acct:' + a.accountId;
      X.ENV.DB.__db.exec("CREATE TABLE IF NOT EXISTS account_feature (account_id TEXT NOT NULL, feature TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0, updated_at INTEGER, PRIMARY KEY (account_id, feature))");
      for (const k of ['midicon1', 'nh1', 'mxgen1']) X.ENV.DB.__db.prepare('INSERT OR REPLACE INTO account_feature (account_id,feature,enabled,updated_at) VALUES (?,?,?,?)').run(a.accountId, k, 1, Date.now());
      await call(X.W, X.ENV, { path: '/save', body: { op: 'portrait.list', story_id: 'warm' }, cookie: a.sid });
      const HERO = 'ch_' + crypto.randomBytes(12).toString('base64url'), sid = 'st_ldg_' + crypto.randomBytes(4).toString('hex');
      const turns = [TT('廊下の奥に銅繭が現れた。銅色の殻に縦の筋が走っている。'), TT('銅繭は黒い六本の脚で床を掻いた。神崎悠真は息を止めた。'), TT('銅繭がこちらへ向きを変えた。殻の穴の奥は暗い。')];
      const body = { assetSchema: 2, bindings: { '神崎悠真': HERO }, cast: { hero: { character_id: HERO, name: '神崎悠真', status: 'ACTIVE', profile: { v: 1, gender: '男性', appearance: '短い黒髪' } }, npcs: [] }, turns };
      X.ENV.DB.__db.prepare("INSERT INTO story_shadow (u,story_id,rev,updatedAt,content_hash,blob,title,turn_count,snippet,deleted,device,build,authority) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)").run(a.u, sid, 3, 1, 'h' + sid, JSON.stringify({ body }), 't', turns.length, '', 0, 'qa', 'qa', 'canonical');
      const l0 = await led(X, a); X.st.on = true; X.st.refused = 0; IMG = 0; UP = 0;
      const r = await call(X.W, X.ENV, { path: '/save', cookie: a.sid, body: { op: 'portrait.mx_ensure', story_id: sid, handle: '銅繭', expected_turn_count: 3, kind: 'spirit', appearance: '【人外（怪異）】姿：人の背丈ほどの銅色の繭型の存在で・楕円の殻に縦の筋があり・底から黒い六本の脚が出ている' } });
      await sleep(400); const l1 = await led(X, a); o[nm] = { st: r.status, IMG, UP, refused: X.st.refused, pend: pend(X), add: +(l1.usedUsd - l0.usedUsd).toFixed(6) }; }
    rec('L11', '画像の記帳の経路（異形の自動アイコン＝英訳の記帳の直後に画像の記帳）: 記帳が重なる場合、候補は控え 0・合計が 英訳＋画像 に一致／今の本番は控えが残る（重ならない場合は両方とも控え 0・同じ合計）', o.c.st === 200 && o.c.IMG === 1 && o.c.pend === 0 && (o.b.refused === 0 ? (o.b.pend === 0 && o.c.add === o.b.add) : (o.b.pend >= 1 && o.c.add > o.b.add)), o); }
  /* D1 shadow ledger (as production: CHR_LEDGER_D1_MODE=shadow): what it holds for one account */
  const d1 = (X) => { try { const b = X.ENV.DB.__db.prepare('SELECT COALESCE(SUM(settled_nano),0) AS s FROM ledger_balance').get(); const e = X.ENV.DB.__db.prepare('SELECT COUNT(*) AS n FROM ledger_event').get(); return { nano: Number(b.s), events: Number(e.n) }; } catch (e) { return { err: String(e.message).slice(0, 80) }; } };
  /* L12 a message that merely contains 429 is not the KV refusal: never retried */
  { const C = await boot(CAND, RET), B = await boot(BASE); const o = {};
    for (const [nm, X] of [['c', C], ['b', B]]) { const a = await acct(X); X.st.mode = 'other429'; const st = await burst(X, a, 2); const l = await led(X, a); o[nm] = { st: st.join(), pend: pend(X), used: l.usedUsd, refused: X.st.refused, puts: X.st.puts }; }
    rec('L12', '文のどこかに 429 があるだけの例外（KV の put の拒否ではない）はやり直さない: 候補と今の本番で同じ（控え 1 行・put の試行回数も同じ）', JSON.stringify(o.c) === JSON.stringify(o.b) && o.c.pend === 1 && o.c.refused === 1, o); }
  /* L13 KV read delay: the reads after the 429 return the value from before the other writer's put for a while (GPT's case) */
  { const C = await boot(CAND, RET), B = await boot(BASE); const o = {};
    for (const [nm, X] of [['c', C], ['b', B]]) { const a = await acct(X); X.st.stale = true; UP = 0; const st = await burst(X, a, 2); X.st.stale = false; const l = await led(X, a); o[nm] = { st: st.join(), pend: pend(X), kvUsd: l.usedUsd, kvReqs: l.reqs, staleReads: X.st.staleReads, d1: d1(X), UP }; }
    rec('L13', 'KV の読み取りが遅れた場合（GPT の指摘）: 候補は 1 回目のやり直しで古い値を読んだと分かる（ほかの書き手の書き込みが見えない）→ 足さずに待つ → 2 回目で見えてから足す。2 本とも 200・控え 0・KV の合計が 2 本ぶんに一致（0.002・reqs 2）・D1 の影の台帳も 2 件。今の本番は控え 1 行', o.c.st === '200,200' && o.c.pend === 0 && near(o.c.kvUsd, 0.002) && o.c.kvReqs === 2 && o.c.staleReads >= 1 && o.c.d1.nano === 2000000 && o.c.d1.events === 2 && o.b.pend === 1, o); }
  /* L15 the delay never ends: no blind addition — the failure is kept as before and the recovery adds it once */
  { const C = await boot(CAND, RET); const a = await acct(C); C.st.stale = true; C.st.staleMs = 5000; UP = 0; const st = await burst(C, a, 2); const p1 = pend(C); C.st.stale = false; C.st.on = false; const l1 = await led(C, a); const nx = await text(C, a); const rv = await admin(C, 'cg1-recover'); const l2 = await led(C, a);
    rec('L15', '読み取りの遅れが続く場合: 見えないまま足すことはしない → 2 回待ってあきらめ、控え 1 行・503（今までどおり検出）→ 復旧で 1 回だけ足されて合計一致（0.002）', st.join() === '200,200' && p1 === 1 && near(l1.usedUsd, 0.001) && nx.status === 503 && rv.status === 200 && pend(C) === 0 && near(l2.usedUsd, 0.002) && UP === 2, { st, p1, used1: l1.usedUsd, nx: nx.status, rv: rv.status, p2: pend(C), used2: l2.usedUsd, UP }); }
  /* L14 the retry repeats only the KV write: the D1 shadow rows and the failure counter are not duplicated */
  { const C = await boot(CAND, RET); const a = await acct(C); UP = 0; await burst(C, a, 3); const l = await led(C, a); const d = d1(C); let failN = null; try { const r = C.ENV.DB.__db.prepare('SELECT fail_n FROM cg1_ledger_state ORDER BY month DESC LIMIT 1').get(); failN = r ? r.fail_n : 0; } catch (e) { failN = 0; }
    rec('L14', 'やり直しで繰り返すのは KV の書き込みだけ: 同時 3 本（やり直し 3 回）で D1 の影の台帳は 3 件・3,000,000 nano（重複なし）・失敗の回数 0・AI への送信 3 回・KV の合計 0.003', d.events === 3 && d.nano === 3000000 && failN === 0 && UP === 3 && near(l.usedUsd, 0.003) && C.st.refused === 3, { d, failN, UP, used: l.usedUsd, refused: C.st.refused }); }
  /* L16 GPT's counterexample: an older accepted write (1.3 windows ago), then the other writer's put (just now), our put refused, and the re-read is late (returns the 1.3-windows-old record) */
  { const o = {};
    for (const [nm, seen] of [['wide', '300'], ['r4', '220']]) { const X = await boot(CAND, { CHR_LEDGER_RETRY_WAIT_MS: '300,600', CHR_LEDGER_RETRY_SEEN_MS: seen }, 200); const a = await acct(X); X.st.on = true; UP = 0;
      await text(X, a); await sleep(260); X.st.stale = true; X.st.staleMs = 450; const st = (await Promise.all([text(X, a), text(X, a)])).map(r => r.status); X.st.stale = false; const l = await led(X, a); o[nm] = { st: st.join(), pend: pend(X), kvUsd: l.usedUsd, kvReqs: l.reqs, d1: d1(X).nano, UP }; }
    rec('L16', 'GPT の反例（1.3 秒前の記録を遅れて読む）: 「見えた」とみなす幅が広い（1.5 秒相当）と、古い記録に足してしまい KV が 1 本ぶん少ない（0.002）。r4（1.1 秒相当）は古い記録を使わず、次の読み直しで別の書き込みが見えてから足す → 3 本ぶんに一致（0.003・回数 3）・控え 0・D1 の影も 3 件ぶん', o.wide.pend === 0 && near(o.wide.kvUsd, 0.002) && o.r4.st === '200,200' && o.r4.pend === 0 && near(o.r4.kvUsd, 0.003) && o.r4.kvReqs === 3 && o.r4.d1 === 3000000 && o.r4.UP === 3, o); }
  const pass = R.filter(r => r.ok).length; _log(pass + ' PASS / ' + (R.length - pass) + ' FAIL'); process.exit(pass === R.length ? 0 : 1);
})();
