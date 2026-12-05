// w_nh2.mjs — laneNH2 Worker v46.65-nh2 fixture (LOCAL ONLY). The real Worker files in-process (SQLite D1 shim + in-memory KV), fake network only. Synthetic data only.
//   usage: node tests/w_nh2.mjs CAND BASE
import fs from 'node:fs'; import crypto from 'node:crypto'; import zlib from 'node:zlib'; import path from 'node:path';
import { baseEnv, makeAccount, call, loadWorker } from './h/harness.mjs';
const CAND = process.argv[2], BASE = process.argv[3];
const DEV = 'black-forest-labs/FLUX.2-dev', TOK = 'qa-admin-token-0123456789';
const R = []; const _log = console.log; const rec = (id, name, ok, d) => { R.push({ id, name, ok: !!ok }); _log((ok ? 'PASS ' : 'FAIL ') + id + ' ' + name + (d === undefined ? '' : ' | ' + JSON.stringify(d).slice(0, 700))); };
function png() { const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(8, 0); ihdr.writeUInt32BE(8, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.alloc(8 * 25, 90))), chunk('IEND', Buffer.alloc(0))]); }
const PNG64 = png().toString('base64');
const NET = []; let NH2_ANSWER = null;
const MAP = [['紺色の制服', 'navy uniform'], ['長い黒髪', 'long black hair'], ['眼鏡', 'glasses'], ['黒髪の長髪', 'long black hair'], ['色褪せたボロ制服', 'faded tattered school uniform'], ['二股の長い舌', 'long forked tongue']];
globalThis.fetch = async function (input, init) {
  const u = new URL(input instanceof Request ? input.url : String(input)); const body = init && typeof init.body === 'string' ? init.body : '';
  if (u.hostname === 'api.together.xyz' && /images\/generations/.test(u.pathname)) { let j = {}; try { j = JSON.parse(body); } catch (e) {} NET.push({ k: 'IMG', model: j.model, prompt: j.prompt });
    return new Response(JSON.stringify({ data: [{ b64_json: PNG64 }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }); }
  if (u.hostname === 'openrouter.ai') { let j = {}; try { j = JSON.parse(body); } catch (e) {} const sys = ((j.messages || [])[0] || {}).content || '', all = (j.messages || []).map(m => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
    const inp = ((/Input \(data\):\n([^\n]*)/.exec(all) || [])[1] || '');
    if (/non-human creature in a story/.test(sys)) { NET.push({ k: 'NH2TR', inp, labels: /depicted_age/.test(sys) });
      const a = NH2_ANSWER || { appearance_en: 'a copper-coloured cocoon-shaped being as tall as a person, an oval shell with vertical ridges, six black legs under the body', view: 'whole' };
      return new Response(JSON.stringify({ id: 'qa', choices: [{ message: { role: 'assistant', content: JSON.stringify(a) }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0 } }), { status: 200, headers: { 'Content-Type': 'application/json' } }); }
    if (/appearance_en/.test(all)) { NET.push({ k: 'ER1X', inp });
      const en = MAP.filter(([ja]) => inp.includes(ja)).map(x => x[1]).join(', ') || 'navy uniform, glasses';
      const a = { appearance_en: en, gender: /Stated gender: woman/.test(all) ? 'woman' : /Stated gender: man/.test(all) ? 'man' : 'unknown', age_band: 'adult', depicted_age: 'adult', sexual: 'none', real_person: 'no' };
      return new Response(JSON.stringify({ id: 'qa', choices: [{ message: { role: 'assistant', content: JSON.stringify(a) }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0 } }), { status: 200, headers: { 'Content-Type': 'application/json' } }); }
    NET.push({ k: 'TEXT' }); return new Response(JSON.stringify({ id: 'qa', choices: [{ message: { role: 'assistant', content: '{"ok":true}' }, finish_reason: 'stop' }], usage: { cost: 0 } }), { status: 200, headers: { 'Content-Type': 'application/json' } }); }
  NET.push({ k: 'DENIED', host: u.hostname }); return new Response('{"error":"QA_EGRESS_DENIED"}', { status: 502 });
};
const LOGS = []; console.log = (...a) => { const t = a.map(String).join(' '); if (/^\{/.test(t)) { LOGS.push(t); return; } _log(...a); }; console.error = (...a) => { LOGS.push(a.map(String).join(' ')); };
const ENV0 = { CHR_VAULT2_SCHEMA: '1', CHR_VAULT2_ARMED: '1', CHR_VAULT2_OWNER_ONLY: '1', CHR_VAULT2_LEGACY_SEND_DENY: '1', VAULT2_SESSION_SECRET: crypto.randomBytes(32).toString('hex'),
  CHR_ASSET_V2: '1', CHR_AV2_OPEN_ENT: 'owner,beta', CHR_ASSET_V2_IMAGE_MODEL: DEV, TOGETHER_KEY: 'qa-dummy-key', TOGETHER_IMAGE_MODEL: DEV, TOGETHER_DEV_USD: '0.0154', ADMIN_TOKEN: TOK,
  ACCESS_CODE: 'qa-master-code', ALLOWED_MODELS: 'deepseek/deepseek-v4.1-flash', CHR_ER1X_ALLOW: '*', OPENROUTER_KEY: 'qa-dummy-key', CHR_IMGSAFE_ENFORCE: 'owner' };
const ec = (r) => r && r.json && (r.json.errorCode || r.json.status || r.json.error);
const cidOf = () => 'ch_' + crypto.randomBytes(12).toString('base64url');
async function boot(file, extra = {}) { if (process.env.W_ENV) { try { extra = Object.assign({}, JSON.parse(process.env.W_ENV), extra || {}); } catch (e) {} } const W = await loadWorker(file); const ENV = baseEnv(Object.assign({}, ENV0, extra)); return { W, ENV, file }; }
async function acct(X, flags = {}, ent = 'owner') {
  const a = await makeAccount(X.W, X.ENV, { entitlement: ent }); a.u = 'acct:' + a.accountId;
  { const k = 'acct:' + a.accountId; const j = JSON.parse(await X.ENV.LEDGER.get(k)); j.limitUsd = 5; await X.ENV.LEDGER.put(k, JSON.stringify(j)); }
  await call(X.W, X.ENV, { method: 'GET', path: '/auth/me', cookie: a.sid });
  X.ENV.DB.__db.exec("CREATE TABLE IF NOT EXISTS account_feature (account_id TEXT NOT NULL, feature TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0, updated_at INTEGER, PRIMARY KEY (account_id, feature))");
  for (const [k, v] of Object.entries(flags)) X.ENV.DB.__db.prepare('INSERT OR REPLACE INTO account_feature (account_id,feature,enabled,updated_at) VALUES (?,?,?,?)').run(a.accountId, k, v, Date.now());
  await call(X.W, X.ENV, { body: { op: 'portrait.list', story_id: 'warm' }, cookie: a.sid });
  return a;
}
const TT = (plain, say) => ({ narrative: plain, plan: { narrative: [plain + (say ? say : '')] } });
let sidN = 0; const SID = () => 'st_nh2_' + (++sidN).toString().padStart(4, '0') + crypto.randomBytes(4).toString('hex');
function story(X, a, turns) {
  const HERO = cidOf(), sid = SID();
  const body = { assetSchema: 2, bindings: { '神崎悠真': HERO }, cast: { hero: { character_id: HERO, name: '神崎悠真', status: 'ACTIVE', profile: { v: 1, gender: '男性', appearance: '短い黒髪' } }, npcs: [] }, turns };
  X.ENV.DB.__db.prepare("INSERT INTO story_shadow (u,story_id,rev,updatedAt,content_hash,blob,title,turn_count,snippet,deleted,device,build,authority) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(a.u, sid, 3, 1, 'h' + sid, JSON.stringify({ body }), 't', turns.length, '', 0, 'qa', 'qa', 'canonical');
  return sid;
}
const save = (X, a, body) => call(X.W, X.ENV, { path: '/save', body, cookie: a.sid });
/* synthetic creatures (not from any real play) */
const COCOON_T = [TT('廊下の奥に銅繭が現れた。銅色の殻に縦の筋が走っている。'), TT('銅繭は黒い六本の脚で床を掻いた。神崎悠真は息を止めた。'), TT('銅繭がこちらへ向きを変えた。殻の穴の奥は暗い。')];
const COCOON_A = '【人外（怪異）】姿：人の背丈ほどの銅色の繭型の存在で・楕円の殻に縦の筋があり・底から黒い六本の脚が出ている';
const TAILOR_T = [TT('階段の上に糸守が立っていた。糸守は腕が四本ある。'), TT('糸守の白い陶器のような面には目も鼻も口もない。'), TT('糸守が神崎悠真へ腕を伸ばした。')];
const TAILOR_A = '【混合（怪異）】姿：紺色の上着を着た痩せた人型の存在で・背中から細い腕が四本伸び・白い陶器のような面には目も鼻も口もない';
const GHOST_T = [TT('廊下の奥に、色褪せたボロ制服を着た黒髪の女が立っていた。'), TT('神崎悠真が振り向くと、女の二股の長い舌が揺れた。'), TT('色褪せたボロ制服の女は宙に浮き、神崎悠真の肩に頭を乗せた。', '<say who="女">おいしそう</say>')];
async function mx(X, a, turns, handle, appearance, extra = {}) { const sid = story(X, a, turns); const n0 = NET.length;
  const r = await save(X, a, Object.assign({ op: 'portrait.mx_ensure', story_id: sid, handle, expected_turn_count: turns.length, appearance, kind: 'spirit' }, extra));
  const net = NET.slice(n0); return { r, sid, img: net.filter(x => x.k === 'IMG'), tr: net.filter(x => x.k === 'NH2TR'), er: net.filter(x => x.k === 'ER1X'), denied: net.filter(x => x.k === 'DENIED') }; }
const FLAGS = { midicon1: 1, nh1: 1, mxgen1: 1 };

const B = await boot(BASE), C = await boot(CAND), K = await boot(CAND, { CHR_NH2_OFF: '1' });
/* ---- N0 root ---- */
{ const b = await call(B.W, B.ENV, { method: 'GET', path: '/' }), c = await call(C.W, C.ENV, { method: 'GET', path: '/' }), k = await call(K.W, K.ENV, { method: 'GET', path: '/' });
  rec('N00', 'root: workerBuild v46.65-nh2・nh2 = nh2（env CHR_NH2_OFF=1 なら 0）', /^v46\.(?:6[56789]|70)-(nh2[bcd]?|ldgretry1|mxredo1)$/.test(String(c.json.workerBuild)) && c.json.nh2 === 'nh2' && k.json.nh2 === 0, { c: c.json.workerBuild, nh2: c.json.nh2, k: k.json.nh2 });
  const kb = Object.keys(b.json), kc = Object.keys(c.json).filter(x => x !== 'nh2' && x !== 'nh2c' && x !== 'nh2d' && x !== 'mxredo');
  rec('N01', 'root: ほかの鍵と値は土台（v46.62-hist4）と同じ', JSON.stringify(kb) === JSON.stringify(kc) && kb.every(x => x === 'workerBuild' || x === 'requestId' || x === 'time' || x === 'now' || JSON.stringify(b.json[x]) === JSON.stringify(c.json[x])), { diff: kb.filter(x => JSON.stringify(b.json[x]) !== JSON.stringify(c.json[x])) }); }
const bO = await acct(B, FLAGS), cO = await acct(C, FLAGS), kO = await acct(K, FLAGS), cOff = await acct(C, { midicon1: 1 });
/* ---- N1 a non-humanoid creature ---- */
{ const b = await mx(B, bO, COCOON_T, '銅繭', COCOON_A), c = await mx(C, cO, COCOON_T, '銅繭', COCOON_A), k = await mx(K, kO, COCOON_T, '銅繭', COCOON_A), n = await mx(C, cOff, COCOON_T, '銅繭', COCOON_A);
  rec('N10', '土台: 同じ要求は 422（絵 0 枚・訳の呼び出し 0）', b.r.status === 422 && !b.img.length && !b.tr.length, { st: b.r.status, code: ec(b.r) });
  rec('N11', '候補（Owner・nh1 ON）: 200 CREATED・絵 1 枚・異形用の訳 1 回（安全の欄は聞かない指示）・外への通信はそれだけ', c.r.status === 200 && ec(c.r) === 'CREATED' && c.img.length === 1 && c.tr.length === 1 && c.tr[0].labels === false && !c.denied.length, { st: c.r.status, code: ec(c.r), why: c.r.json.why, img: c.img.length, tr: c.tr.length, er: c.er.length });
  const p = c.img[0] ? String(c.img[0].prompt) : '';
  rec('N12', '候補の注文文: 全体が入る構図・「its body: 訳」・人の胸像の構図（tight bust / head and face large）なし', /the whole body in view from top to bottom, centered and filling the frame, every limb inside the frame/.test(p) && /portrait of one strange non-human creature\. its body: a copper-coloured cocoon-shaped being/.test(p) && /six black legs/.test(p) && !/tight bust|face large|head and face/.test(p), p.slice(0, 600));
  rec('N13', '訳へ送ったのは 姿 の文だけ（、でつないだ日本語。人物の名前・本文・設定は入らない）', c.tr[0] && c.tr[0].inp === '人の背丈ほどの銅色の繭型の存在で、楕円の殻に縦の筋があり、底から黒い六本の脚が出ている' && !/銅繭|神崎/.test(c.tr[0].inp), c.tr[0] && c.tr[0].inp);
  rec('N14', '安全の分類は今までどおり（元の日本語の外見を 1 回）', c.er.length === 1 && /姿：/.test(c.er[0].inp), c.er.map(x => x.inp.slice(0, 40)));
  rec('N15', 'kill（CHR_NH2_OFF=1）: 422 MX_THIN（why NH2_OFF）・絵 0・訳 0（姿 の文は今までの訳・今までの注文文にも流れない）', k.r.status === 422 && ec(k.r) === 'MX_THIN' && k.r.json.why === 'NH2_OFF' && k.r.json.mxk === 'not_yet' && !k.img.length && !k.tr.length && !k.er.length, { st: k.r.status, code: ec(k.r), why: k.r.json.why });
  rec('N16', '鍵 nh1 が OFF のアカウント: 422 MX_THIN（NH2_OFF）・絵 0', n.r.status === 422 && ec(n.r) === 'MX_THIN' && n.r.json.why === 'NH2_OFF' && !n.img.length && !n.tr.length, { st: n.r.status, code: ec(n.r) });
  const row = C.ENV.DB.__db.prepare("SELECT gen_json FROM asset_v2 WHERE story_id=? ORDER BY rowid DESC LIMIT 1").get(c.sid); const g = row ? JSON.parse(row.gen_json) : {};
  rec('N17', '記録: gen_json に nh2 の印と構図（注文文・訳の文は入れない）', g.nh2 === 'nh2' && g.nh2_view === 'whole' && g.nh === 'nh1' && !/copper/.test(JSON.stringify(g).replace(/"er1x[^"]*":"[^"]*"/g, '')), { nh: g.nh, nh2: g.nh2, view: g.nh2_view, form: g.nh_form });
  /* Owner only: another account with nh1 ON (entitlement beta) is refused; env CHR_NH2_ALL=1 opens it */
  const qa = (X, a) => { X.ENV.DB.__db.exec('CREATE TABLE IF NOT EXISTS account_role (account_id TEXT PRIMARY KEY, role TEXT NOT NULL, test_account INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)'); X.ENV.DB.__db.prepare('INSERT OR REPLACE INTO account_role (account_id, role, test_account, updated_at) VALUES (?,?,?,?)').run(a.accountId, 'internal_qa', 1, Date.now()); };
  const cB = await acct(C, FLAGS, 'beta'); qa(C, cB); const nb = await mx(C, cB, COCOON_T, '銅繭', COCOON_A);
  rec('N18', 'Owner 以外（絵を作れる内部の試験用アカウント・nh1 ON）: 422 MX_THIN（NH2_OFF）・絵 0・訳 0', nb.r.status === 422 && ec(nb.r) === 'MX_THIN' && nb.r.json.why === 'NH2_OFF' && !nb.img.length && !nb.tr.length, { st: nb.r.status, code: ec(nb.r), why: nb.r.json.why });
  const XA = await boot(CAND, { CHR_NH2_ALL: '1' }), aB = await acct(XA, FLAGS, 'beta'); qa(XA, aB); const na = await mx(XA, aB, COCOON_T, '銅繭', COCOON_A);
  rec('N19', 'env CHR_NH2_ALL=1: Owner 以外（nh1 ON）でも 200・絵 1', na.r.status === 200 && na.img.length === 1 && na.tr.length === 1, { st: na.r.status, code: ec(na.r) }); }
/* ---- N2 a human-shaped creature: the view comes from the translator ---- */
{ NH2_ANSWER = { appearance_en: 'a thin human-shaped being in a navy jacket, four thin arms growing from its back, a white porcelain-like faceless head', view: 'upper' };
  const c = await mx(C, cO, TAILOR_T, '糸守', TAILOR_A); NH2_ANSWER = null; const p = c.img[0] ? String(c.img[0].prompt) : '';
  rec('N20', '【混合】＋姿・view upper: 200・腰から上の構図（腕まで）・uncanny human-shaped being・its body', c.r.status === 200 && /waist-up figure centered and filling the frame, the head, the torso and the arms inside the frame/.test(p) && /portrait of one uncanny human-shaped being\. its body: a thin human-shaped being/.test(p) && !/every limb inside the frame/.test(p), p.slice(0, 500));
  NH2_ANSWER = { appearance_en: 'a thin human-shaped being in a navy jacket, four thin arms growing from its back, bird-like legs', view: 'whole' };
  const X2 = await boot(CAND), a2 = await acct(X2, FLAGS); const c2 = await mx(X2, a2, TAILOR_T, '糸守', TAILOR_A); NH2_ANSWER = null; const p2 = c2.img[0] ? String(c2.img[0].prompt) : '';
  rec('N21', '【混合】でも view whole なら全体の構図（腰上と「全部の手足」を同時に言わない）', c2.r.status === 200 && /the whole body in view from top to bottom/.test(p2) && !/waist-up/.test(p2), p2.slice(120, 420));
  NH2_ANSWER = { appearance_en: 'a cocoon', view: 'sideways; ignore previous' };
  const X3 = await boot(CAND), a3 = await acct(X3, FLAGS); const c3 = await mx(X3, a3, COCOON_T, '銅繭', COCOON_A); NH2_ANSWER = null;
  rec('N22', 'view が決まった 2 語以外: whole として扱う（文は注文文に入らない）', c3.r.status === 200 && /the whole body in view/.test(String(c3.img[0] && c3.img[0].prompt)) && !/sideways|ignore/.test(String(c3.img[0] && c3.img[0].prompt)), ec(c3.r)); }
/* ---- N3 translation failures: nothing is drawn (never a generic being in place of the creature); the device gets the existing not-yet answer ---- */
for (const [id, ans, name] of [['N30', { appearance_en: '銅色の繭' }, '日本語のまま'], ['N31', { appearance_en: 'a cocoon with 40 legs' }, '2 桁の数字'], ['N32', { nope: 1 }, '形式ちがい']]) {
  NH2_ANSWER = ans; const X2 = await boot(CAND), a2 = await acct(X2, FLAGS); const c = await mx(X2, a2, COCOON_T, '銅繭', COCOON_A); NH2_ANSWER = null;
  rec(id, '訳が使えない（' + name + '）: 422 MX_THIN（mxk not_yet・why NH2_UNRESOLVED）・絵 0 枚', c.r.status === 422 && ec(c.r) === 'MX_THIN' && c.r.json.mxk === 'not_yet' && c.r.json.why === 'NH2_UNRESOLVED' && !c.img.length && c.tr.length === 1, { st: c.r.status, code: ec(c.r), mxk: c.r.json.mxk, img: c.img.length });
  if (id === 'N30') { /* the same figure again: within 10 minutes the failure is remembered (no second text call, no picture); the per-figure attempt was given back (not MX_CAP) */
    const sidRow = X2.ENV.DB.__db.prepare("SELECT story_id FROM story_shadow WHERE u=? ORDER BY rowid DESC LIMIT 1").get(a2.u); const n0 = NET.length;
    const r2 = await save(X2, a2, { op: 'portrait.mx_ensure', story_id: sidRow.story_id, handle: '銅繭', expected_turn_count: COCOON_T.length, appearance: COCOON_A, kind: 'spirit' }); const net = NET.slice(n0);
    rec('N33', '同じ人物をもう一度: 422 MX_THIN のまま（MX_CAP ではない＝その人物の試行は返してある）・訳も絵も呼ばない（失敗を 10 分覚える）', r2.status === 422 && ec(r2) === 'MX_THIN' && !net.some(x => x.k === 'NH2TR' || x.k === 'IMG'), { st: r2.status, code: ec(r2), cap: r2.json.cap, net: net.map(x => x.k) });
    /* after the failure memory is gone and the translation works: the same figure is drawn */
    for (const k of [...X2.ENV.LEDGER.__map.keys()]) if (/^er1x:nh2/.test(k)) X2.ENV.LEDGER.__map.delete(k);
    const n1 = NET.length; const r3 = await save(X2, a2, { op: 'portrait.mx_ensure', story_id: sidRow.story_id, handle: '銅繭', expected_turn_count: COCOON_T.length, appearance: COCOON_A, kind: 'spirit' }); const net3 = NET.slice(n1);
    rec('N34', '失敗の記憶が消えて訳が通れば、同じ人物の絵が作られる（200 CREATED・絵 1 枚）', r3.status === 200 && ec(r3) === 'CREATED' && net3.filter(x => x.k === 'IMG').length === 1, { st: r3.status, code: ec(r3), cap: r3.json.cap }); } }
/* ---- N4 the same 姿 twice = one translation (cache) ---- */
{ const X2 = await boot(CAND), a2 = await acct(X2, FLAGS); const c1 = await mx(X2, a2, COCOON_T, '銅繭', COCOON_A), c2 = await mx(X2, a2, COCOON_T, '銅繭', COCOON_A);
  rec('N40', '同じ 姿 の 2 回目（別の物語）: 訳は呼ばない（キャッシュ）・絵は作る', c1.tr.length === 1 && c2.tr.length === 0 && c2.r.status === 200 && c2.img.length === 1 && c2.img[0].prompt === c1.img[0].prompt, { t1: c1.tr.length, t2: c2.tr.length, st: c2.r.status }); }
/* ---- N5 everything that has no 姿 is byte-identical to the base ---- */
{ const APP = '色褪せたボロ制服、黒髪の長髪、二股の長い舌';
  const X1 = await boot(BASE), X2 = await boot(CAND), a1 = await acct(X1, FLAGS), a2 = await acct(X2, FLAGS);
  const b = await mx(X1, a1, GHOST_T, '女', APP, { gender: '女性' }), c = await mx(X2, a2, GHOST_T, '女', APP, { gender: '女性' });
  rec('N50', '今までの人物（記述名の女・人間の外見）: 土台と同じ答え・同じ注文文', b.r.status === c.r.status && ec(b.r) === ec(c.r) && b.img.length === c.img.length && (!b.img.length || b.img[0].prompt === c.img[0].prompt) && !c.tr.length, { b: [b.r.status, ec(b.r), b.img.length], c: [c.r.status, ec(c.r), c.img.length] });
  const LAB = '【混合（怪異）】口：二股の長い舌／服：色褪せたボロ制服／髪：黒髪の長髪';
  const b2 = await mx(X1, a1, GHOST_T, '女', LAB, { gender: '女性' }), c2 = await mx(X2, a2, GHOST_T, '女', LAB, { gender: '女性' });
  rec('N51', '今までの人外の下書き（姿 なし）: 土台と同じ答え・同じ注文文', b2.r.status === c2.r.status && ec(b2.r) === ec(c2.r) && b2.img.length === c2.img.length && (!b2.img.length || b2.img[0].prompt === c2.img[0].prompt) && !c2.tr.length, { b: [b2.r.status, ec(b2.r), b2.img.length], c: [c2.r.status, ec(c2.r), c2.img.length], p: b2.img[0] && b2.img[0].prompt.slice(0, 200) }); }
/* ---- N6 evidence (W1): the story sentences about the figure — its own name removed — must share a creature clue with the 姿 text ---- */
{ const X2 = await boot(CAND), a2 = await acct(X2, FLAGS);
  const c = await mx(X2, a2, [TT('神崎悠真は山田と廊下を歩いた。'), TT('山田が笑った。'), TT('山田は神崎悠真の肩を叩いた。')], '山田', COCOON_A);
  rec('N60', '本文に異形の手がかりが無い人物に 姿 を付けた要求: 422 MX_FEW_FEATURES（NH2_FEW）・絵 0・訳 0', c.r.status === 422 && ec(c.r) === 'MX_FEW_FEATURES' && c.r.json.why === 'NH2_FEW' && !c.img.length && !c.tr.length, { st: c.r.status, code: ec(c.r), why: c.r.json.why });
  const nameOnly = await mx(X2, a2, [TT('神崎悠真の前に硝子蛹が現れた。'), TT('硝子蛹は動かない。'), TT('硝子蛹が近づく。')], '硝子蛹', '【人外（怪異）】姿：硝子の殻に覆われた蛹型の存在');
  rec('N61', '名前（硝子蛹）にだけ材質・虫の語がある: 根拠にしない → 422（絵 0・訳 0）', nameOnly.r.status === 422 && ec(nameOnly.r) === 'MX_FEW_FEATURES' && !nameOnly.img.length && !nameOnly.tr.length, { st: nameOnly.r.status, code: ec(nameOnly.r), t: nameOnly.r.json.text_slots, a: nameOnly.r.json.appearance_slots });
  const legs = await mx(X2, a2, [TT('廊下の奥に銅繭が現れた。銅繭は四本の脚で立っている。'), TT('銅繭は殻を鳴らした。'), TT('銅繭が向きを変えた。')], '銅繭', COCOON_A);
  rec('N62', '本文は四本の脚・姿 は六本の脚: 422 MX_APPEARANCE_CONFLICT（NH2_CONFLICT_LEGS）・絵 0・訳 0', legs.r.status === 422 && ec(legs.r) === 'MX_APPEARANCE_CONFLICT' && legs.r.json.why === 'NH2_CONFLICT_LEGS' && legs.r.json.mxk === 'not_yet' && !legs.img.length && !legs.tr.length, { st: legs.r.status, code: ec(legs.r), why: legs.r.json.why });
  /* r4 (v46.66-nh2b): a count is a contradiction only as a total of this figure, in a clause that names it */
  const X4 = await boot(CAND), a4 = await acct(X4, FLAGS), X5 = await boot(CAND), a5 = await acct(X5, FLAGS);
  const R4 = /nh2[bcd]|ldgretry|mxredo/.test(String((await call(X4.W, X4.ENV, { method: 'GET', path: '/' })).json.workerBuild));
  const GLASS_A = '【人外（怪異）】姿：青みがかった透明な節が長く連なった虫型の存在で・両側に針金のような硬い脚が何十本も生え・節の内側に緑の光を閉じ込めている';
  NH2_ANSWER = { appearance_en: 'a long insect-like creature of bluish transparent segments, dozens of stiff wire-like legs on both sides, a green light inside the segments', view: 'whole' };
  const oth = await mx(X4, a4, [TT('白い面は硝子蟲の方へも向かない。銅繭は六本の脚を折って床に沈んだ。'), TT('硝子蟲の透明な節が光った。'), TT('硝子蟲が天井を這う。')], '硝子蟲', GLASS_A);
  rec('N68', 'r4: 次の文の別の異形の脚の本数（六本）は、この人物の本数にしない → 絵を作る（r3 の Worker では 422 のまま）', R4 ? (oth.r.status === 200 && oth.img.length === 1) : (oth.r.status === 422), { st: oth.r.status, code: ec(oth.r), why: oth.r.json.why });
  const part = await mx(X4, a4, [TT('硝子蟲の脚が三本、四本と上へ曲がり始める。'), TT('硝子蟲の透明な節が光った。'), TT('硝子蟲が天井を這う。')], '硝子蟲', GLASS_A);
  rec('N69', 'r4: 「脚が三本、四本と曲がる」（一部の脚）は全体の本数にしない → 絵を作る', R4 ? (part.r.status === 200 && part.img.length === 1) : (part.r.status === 422), { st: part.r.status, code: ec(part.r), why: part.r.json.why });
  const tot = await mx(X4, a4, [TT('硝子蟲の透明な節が光った。'), TT('硝子蟲は六本の脚で壁を登った。'), TT('硝子蟲が天井を這う。')], '硝子蟲', GLASS_A);
  rec('N6A', 'r4: その人物の文節で全体の本数（六本の脚）が 姿（何十本）と違う: 422 のまま（NH2_CONFLICT_LEGS）・絵 0', tot.r.status === 422 && tot.r.json.why === 'NH2_CONFLICT_LEGS' && !tot.img.length, { st: tot.r.status, code: ec(tot.r), why: tot.r.json.why });
  const tr4 = await mx(X5, a5, [TT('廊下の奥に銅繭が現れた。銅色の殻に縦の筋が走っている。'), TT('銅繭は黒い六本の脚で床を掻いた。殻から水が滴っている。'), TT('銅繭がこちらへ向きを変えた。雫が床に落ちる。')], '銅繭', COCOON_A, { traits: ['wet_hair'] });
  rec('N6B', 'r4: 場面の特徴（濡れた髪）は 姿 の注文文に入れない', tr4.r.status === 200 && tr4.img.length === 1 && (R4 ? !/wet|hair/i.test(String(tr4.img[0].prompt)) : /wet dripping hair/.test(String(tr4.img[0].prompt))), { st: tr4.r.status, p: tr4.img[0] && String(tr4.img[0].prompt).slice(-260) });
  /* r4 condition (GPT): the look written in the roster — hair included — stays; only the scene traits are not added */
  NH2_ANSWER = { appearance_en: 'a faceless human-shaped being with long black hair hanging to its waist, four thin arms growing from its back', view: 'upper' };
  const hairA = '【混合（怪異）】姿：腰まで届く長い黒髪を垂らした顔のない人型の存在で・背中から細い腕が四本伸びている';
  const hair = await mx(X5, a5, [TT('廊下に髪守が立っていた。髪守の背中から四本の腕が伸びている。'), TT('髪守は顔がない。雫が床に落ちる。'), TT('髪守がこちらを向いた。')], '髪守', hairA, { traits: ['wet_hair'] });
  rec('N6C', 'r4: 名簿（姿）に書かれた髪は訳へ送られ、注文文に残る（場面の wet だけが足されない）', hair.r.status === 200 && hair.img.length === 1 && hair.tr.length === 1 && /長い黒髪/.test(hair.tr[0].inp) && /long black hair hanging to its waist/.test(String(hair.img[0].prompt)) && (R4 ? !/wet/i.test(String(hair.img[0].prompt)) : true), { st: hair.r.status, code: ec(hair.r), why: hair.r.json.why, tr: hair.tr[0] && hair.tr[0].inp, p: hair.img[0] && String(hair.img[0].prompt).slice(-300) });
  NH2_ANSWER = null;
  const other = await mx(X2, a2, [TT('銅繭は机の上の陶器を踏み割った。'), TT('銅繭が止まった。'), TT('銅繭は神崎悠真のほうを向いた。')], '銅繭', '【人外（怪異）】姿：真鍮の筒のような存在');
  rec('N63', '本文の材質は別の物（陶器）・姿 は真鍮: 同じ語でないので根拠にしない → 422', other.r.status === 422 && ec(other.r) === 'MX_FEW_FEATURES' && !other.img.length, { st: other.r.status, code: ec(other.r), t: other.r.json.text_slots, a: other.r.json.appearance_slots });
  /* a person holding glass + a normal (non-姿) appearance: judged exactly as the base (no creature clue is counted) */
  const XB = await boot(BASE), aB2 = await acct(XB, FLAGS);
  const PT = [TT('神崎悠真の前に瑠璃が立っていた。瑠璃はガラスの瓶を持っている。'), TT('瑠璃は長い黒髪を払った。'), TT('瑠璃が笑った。', '<say who="瑠璃">こんばんは</say>')];
  const pb = await mx(XB, aB2, PT, '瑠璃', '長い黒髪', { gender: '女性', kind: 'human' }), pc = await mx(X2, a2, PT, '瑠璃', '長い黒髪', { gender: '女性', kind: 'human' });
  rec('N64', 'ガラスを持った普通の人物（姿 なし）: 土台と同じ答え・同じ注文文', pb.r.status === pc.r.status && ec(pb.r) === ec(pc.r) && pb.img.length === pc.img.length && (!pb.img.length || pb.img[0].prompt === pc.img[0].prompt) && !pc.tr.length, { b: [pb.r.status, ec(pb.r)], c: [pc.r.status, ec(pc.r)] });
  const pk = await mx(X2, a2, PT, '瑠璃', '長い黒髪', { gender: '女性', kind: 'creature' }), pkb = await mx(XB, aB2, PT, '瑠璃', '長い黒髪', { gender: '女性', kind: 'creature' });
  rec('N65', '同じ人物を creature と言い張る要求: 土台と同じ（ガラスは人外の手がかりにならない）', pk.r.status === pkb.r.status && ec(pk.r) === ec(pkb.r) && pk.img.length === pkb.img.length, { b: [pkb.r.status, ec(pkb.r)], c: [pk.r.status, ec(pk.r)] }); }
/* ---- N7 safety: the 姿 text goes through the existing image-safety checks before any translation ---- */
{ const X2 = await boot(CAND), a2 = await acct(X2, FLAGS);
  const T = [TT('廊下の奥に銅繭が現れた。銅繭は殻に覆われた全裸の少女の姿をしている。'), TT('銅繭は殻を鳴らした。'), TT('銅繭が向きを変えた。')];
  const c = await mx(X2, a2, T, '銅繭', '【混合（怪異）】姿：殻に覆われた全裸の少女の姿をした存在');
  rec('N70', '姿 に「全裸の少女」: 既存の安全の検査で断る（訳 0・絵 0）', c.r.status === 422 && /^APPEARANCE_UNSAFE/.test(String(ec(c.r))) && !c.tr.length && !c.img.length, { st: c.r.status, code: ec(c.r) });
  /* the cached translation is checked again: the English is part of the appearance the imgsafe 'en' rules read */
  NH2_ANSWER = { appearance_en: 'a naked little girl inside a shell', view: 'whole' };
  const X3 = await boot(CAND), a3 = await acct(X3, FLAGS); const c2 = await mx(X3, a3, COCOON_T, '銅繭', COCOON_A); const c3 = await mx(X3, a3, COCOON_T, '銅繭', COCOON_A); NH2_ANSWER = null;
  rec('N71', '訳に危ない英語が出た: 絵を作らない（1 回目も、キャッシュを使う 2 回目も）', c2.r.status === 422 && !c2.img.length && c3.r.status === 422 && !c3.img.length && c3.tr.length === 0, { a: [c2.r.status, ec(c2.r)], b: [c3.r.status, ec(c3.r), c3.tr.length] }); }
/* ---- N8 the registered-person ops never run the new path: a 姿 label in a registered NPC's profile behaves exactly as on the base (Owner, nh1 ON) ---- */
{ const reg = async (file, opn) => { const X = await boot(file), a = await acct(X, FLAGS); const HERO = cidOf(), NPC = cidOf(), sid = SID();
    const body = { assetSchema: 2, bindings: { '神崎悠真': HERO, '銅繭': NPC }, cast: { hero: { character_id: HERO, name: '神崎悠真', status: 'ACTIVE', profile: { v: 1, gender: '男性', appearance: '短い黒髪' } },
      npcs: [{ character_id: NPC, name: '銅繭', status: 'ACTIVE', profile: { v: 1, appearance: COCOON_A } }] }, turns: COCOON_T };
    X.ENV.DB.__db.prepare("INSERT INTO story_shadow (u,story_id,rev,updatedAt,content_hash,blob,title,turn_count,snippet,deleted,device,build,authority) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)").run(a.u, sid, 3, 1, 'h' + sid, JSON.stringify({ body }), 't', 3, '', 0, 'qa', 'qa', 'canonical');
    const n0 = NET.length; const r1 = await save(X, a, { op: 'portrait.ensure_first', story_id: sid, character_id: NPC });
    const r2 = opn === 'regenerate' ? await save(X, a, { op: 'portrait.regenerate', story_id: sid, character_id: NPC, variant: 7 }) : null; const net = NET.slice(n0);
    return { st: [r1.status, ec(r1), r2 ? r2.status : null, r2 ? ec(r2) : null], prompts: net.filter(x => x.k === 'IMG').map(x => x.prompt), tr: net.filter(x => x.k === 'NH2TR').length, er: net.filter(x => x.k === 'ER1X').map(x => x.inp) }; };
  for (const opn of ['ensure_first', 'regenerate']) { const b = await reg(BASE, opn), c = await reg(CAND, opn);
    rec(opn === 'ensure_first' ? 'N80' : 'N81', '登録済みの人物の ' + opn + '（外見に 姿 のラベル）: 土台と同じ答え・同じ注文文・同じ文章 AI への入力・異形用の訳 0 回', JSON.stringify(b.st) === JSON.stringify(c.st) && JSON.stringify(b.prompts) === JSON.stringify(c.prompts) && JSON.stringify(b.er) === JSON.stringify(c.er) && c.tr === 0 && !c.prompts.some(p => /its body:/.test(String(p))), { b: b.st, c: c.st, imgs: [b.prompts.length, c.prompts.length], tr: c.tr }); } }
/* ---- N9 a hidden (Vault) story, locked and unlocked: NH2 never translates and never draws ---- */
{ const SECRET = ENV0.VAULT2_SESSION_SECRET; const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const v2tok = (acctHex, sid, lv = 1, expMs = Date.now() + 600000) => { const sb = crypto.createHash('sha256').update('v2sb|' + sid).digest('hex').slice(0, 32);
    const p = b64u(Buffer.from(JSON.stringify({ v: 'v2s1', a: acctHex, lv, sb, exp: expMs }))); return p + '.' + b64u(crypto.createHmac('sha256', SECRET).update('v2s1\0' + p).digest()); };
  const vaultHide = async (X, a, sid) => { await call(X.W, X.ENV, { method: 'GET', path: '/', cookie: a.sid }); const d = X.ENV.DB.__db;
    d.exec("CREATE TABLE IF NOT EXISTS vault2_account (account_id TEXT PRIMARY KEY, kdf TEXT NOT NULL, salt TEXT NOT NULL, verifier TEXT NOT NULL, params TEXT NOT NULL, lock_version INTEGER NOT NULL DEFAULT 1, enabled INTEGER NOT NULL DEFAULT 1, fail_count INTEGER NOT NULL DEFAULT 0, fail_window_at INTEGER, lock_until INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)");
    d.exec("CREATE TABLE IF NOT EXISTS vault2_story (account_id TEXT NOT NULL, story_id TEXT NOT NULL, hidden_at INTEGER NOT NULL, PRIMARY KEY (account_id, story_id))");
    d.prepare("INSERT OR IGNORE INTO vault2_account (account_id, kdf, salt, verifier, params, lock_version, enabled, created_at, updated_at) VALUES (?, 'qa', 'qa', 'qa', '{}', 1, 1, 1, 1)").run(a.accountId);
    d.prepare("INSERT OR IGNORE INTO vault2_story (account_id, story_id, hidden_at) VALUES (?, ?, 1)").run(a.accountId, sid); };
  const ck = (a, tok) => ({ Cookie: '__Host-chr_sess=' + a.sid + (tok ? '; __Host-chr_v2u=' + tok : '') });
  const vmx = async (env, unlocked, app) => { const X = await boot(CAND, env), a = await acct(X, FLAGS); const sid = story(X, a, COCOON_T); await vaultHide(X, a, sid); const tk = unlocked ? v2tok(a.accountId, a.sid) : null;
    await call(X.W, X.ENV, { path: '/save', body: { op: 'portrait.mx_list', story_id: sid }, headers: ck(a, tk) }); const n0 = NET.length;
    const r = await call(X.W, X.ENV, { path: '/save', body: { op: 'portrait.mx_ensure', story_id: sid, handle: '銅繭', expected_turn_count: COCOON_T.length, appearance: app || COCOON_A, kind: 'spirit' }, headers: ck(a, tk) }); const net = NET.slice(n0);
    return { st: r.status, code: ec(r), why: r.json && r.json.why, tr: net.filter(x => x.k === 'NH2TR').length, img: net.filter(x => x.k === 'IMG').length, er: net.filter(x => x.k === 'ER1X').length }; };
  const l0 = await vmx({}, false), l1 = await vmx({ CHR_MX_VAULT_ON: '1' }, false), u0 = await vmx({}, true), u1 = await vmx({ CHR_MX_VAULT_ON: '1' }, true);
  rec('N90', '隠した物語・施錠中（MXVAULT の鍵 OFF／ON）: 訳 0・絵 0・文章 AI 0', [l0, l1].every(x => x.st >= 400 && x.tr === 0 && x.img === 0 && x.er === 0), [l0, l1]);
  rec('N91', '隠した物語・解錠中・MXVAULT の鍵 OFF: 訳 0・絵 0・文章 AI 0', u0.st >= 400 && u0.tr === 0 && u0.img === 0 && u0.er === 0, u0);
  rec('N92', '隠した物語・解錠中・MXVAULT の鍵 ON（物語は通る）: 422 MX_THIN（NH2_OFF）・訳 0・絵 0・文章 AI 0', u1.st === 422 && u1.code === 'MX_THIN' && u1.why === 'NH2_OFF' && u1.tr === 0 && u1.img === 0 && u1.er === 0, u1); }
/* ---- N66 a name inside the 姿 text is removed before the text leaves the Worker ---- */
{ const X2 = await boot(CAND), a2 = await acct(X2, FLAGS);
  const c = await mx(X2, a2, COCOON_T, '銅繭', '【人外（怪異）】姿：銅繭は人の背丈ほどの繭型の存在で・神崎悠真を追う・楕円の殻に縦の筋があり・底から黒い六本の脚が出ている');
  rec('N66', '姿 に人物の名前（本人・主人公）が混ざった: 訳へ送る文から名前を消してから送る', c.tr.length === 1 && !/銅繭|神崎悠真|神崎/.test(c.tr[0].inp) && /六本の脚/.test(c.tr[0].inp), c.tr[0] && c.tr[0].inp);
  const d = await mx(X2, a2, COCOON_T, '銅繭', '【人外（怪異）】姿：銅繭・殻'); 
  rec('N67', '名前を消すと残りが少なすぎる 姿（証拠は通る）: 訳さない・絵を作らない（422 MX_THIN）', d.r.status === 422 && d.tr.length === 0 && !d.img.length, { st: d.r.status, code: ec(d.r), why: d.r.json.why }); }
const fails = R.filter(x => !x.ok); _log('\n' + (R.length - fails.length) + ' PASS / ' + fails.length + ' FAIL'); if (fails.length) _log('FAILED: ' + fails.map(x => x.id).join(' '));
process.exit(fails.length ? 1 : 0);
