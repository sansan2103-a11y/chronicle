// w_mxredo.mjs — MXREDO1 Worker v46.70-mxredo1 fixture (LOCAL ONLY; BASE = production v46.68-nh2c) (LOCAL ONLY). The real Worker files in-process (SQLite D1 shim + in-memory KV), fake network only. Synthetic data only.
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
const NET = []; let NH2_ANSWER = null; let IMG_FAIL = false, IMG_DELAY = 0;
const MAP = [['紺色の制服', 'navy uniform'], ['長い黒髪', 'long black hair'], ['眼鏡', 'glasses'], ['黒髪の長髪', 'long black hair'], ['色褪せたボロ制服', 'faded tattered school uniform'], ['二股の長い舌', 'long forked tongue']];
globalThis.fetch = async function (input, init) {
  const u = new URL(input instanceof Request ? input.url : String(input)); const body = init && typeof init.body === 'string' ? init.body : '';
  if (u.hostname === 'api.together.xyz' && /images\/generations/.test(u.pathname)) { let j = {}; try { j = JSON.parse(body); } catch (e) {} NET.push({ k: 'IMG', model: j.model, prompt: j.prompt, seed: j.seed });
    if (IMG_DELAY) await new Promise(r => setTimeout(r, IMG_DELAY));
    if (IMG_FAIL) return new Response(JSON.stringify({ error: { message: 'qa failure' } }), { status: 500, headers: { 'Content-Type': 'application/json' } });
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



const B = await boot(BASE), C = await boot(CAND), K = await boot(CAND, { CHR_MXREDO_OFF: '1' });
const S = (x) => ({ st: x.r.status, code: ec(x.r), why: x.r.json && x.r.json.why, cap: x.r.json && x.r.json.cap, img: x.img.length, tr: x.tr.length });
const P = (x) => String((x.img[0] && x.img[0].prompt) || '');
async function op(X, a, body, headers) { const n0 = NET.length; const r = headers ? await call(X.W, X.ENV, { path: '/save', body, headers }) : await save(X, a, body); const net = NET.slice(n0);
  return { r, img: net.filter(x => x.k === 'IMG'), tr: net.filter(x => x.k === 'NH2TR'), er: net.filter(x => x.k === 'ER1X') }; }
const ptr = (X, sid, cid) => X.ENV.DB.__db.prepare('SELECT asset_id, rev FROM portrait_pointer WHERE story_id=? AND character_id=?').get(sid, cid);
const gen = (X, aid) => { try { return JSON.parse(X.ENV.DB.__db.prepare('SELECT gen_json AS g FROM asset_v2 WHERE asset_id=?').get(aid).g); } catch (e) { return null; } };
const opOf = (X, aid) => { const r = X.ENV.DB.__db.prepare('SELECT created_by_op AS o, state AS s FROM asset_v2 WHERE asset_id=?').get(aid); return r ? r.o + ':' + r.s : null; };
const SECRET = ENV0.VAULT2_SESSION_SECRET; const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const v2tok = (acctHex, sid, lv = 1, expMs = Date.now() + 600000) => { const sb = crypto.createHash('sha256').update('v2sb|' + sid).digest('hex').slice(0, 32);
  const p = b64u(Buffer.from(JSON.stringify({ v: 'v2s1', a: acctHex, lv, sb, exp: expMs }))); return p + '.' + b64u(crypto.createHmac('sha256', SECRET).update('v2s1\0' + p).digest()); };
const vaultHide = async (X, a, sid) => { await call(X.W, X.ENV, { method: 'GET', path: '/', cookie: a.sid }); const d = X.ENV.DB.__db;
  d.exec("CREATE TABLE IF NOT EXISTS vault2_account (account_id TEXT PRIMARY KEY, kdf TEXT NOT NULL, salt TEXT NOT NULL, verifier TEXT NOT NULL, params TEXT NOT NULL, lock_version INTEGER NOT NULL DEFAULT 1, enabled INTEGER NOT NULL DEFAULT 1, fail_count INTEGER NOT NULL DEFAULT 0, fail_window_at INTEGER, lock_until INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)");
  d.exec("CREATE TABLE IF NOT EXISTS vault2_story (account_id TEXT NOT NULL, story_id TEXT NOT NULL, hidden_at INTEGER NOT NULL, PRIMARY KEY (account_id, story_id))");
  d.prepare("INSERT OR IGNORE INTO vault2_account (account_id, kdf, salt, verifier, params, lock_version, enabled, created_at, updated_at) VALUES (?, 'qa', 'qa', 'qa', '{}', 1, 1, 1, 1)").run(a.accountId);
  d.prepare("INSERT OR IGNORE INTO vault2_story (account_id, story_id, hidden_at) VALUES (?, ?, 1)").run(a.accountId, sid); };
const ck = (a, tok) => ({ Cookie: '__Host-chr_sess=' + a.sid + (tok ? '; __Host-chr_v2u=' + tok : '') });

{ const c = await call(C.W, C.ENV, { method: 'GET', path: '/' }), k = await call(K.W, K.ENV, { method: 'GET', path: '/' }), b = await call(B.W, B.ENV, { method: 'GET', path: '/' });
  rec('R00', 'root: workerBuild v46.70-mxredo1・mxredo = 1（env CHR_MXREDO_OFF=1 なら 0）・ほかの鍵と値は本番（v46.68-nh2c）と同じ', c.json.workerBuild === 'v46.70-mxredo1' && c.json.mxredo === 1 && k.json.mxredo === 0 &&
    Object.keys(b.json).every(x => x === 'workerBuild' || x === 'requestId' || x === 'time' || x === 'now' || JSON.stringify(b.json[x]) === JSON.stringify(c.json[x])) && Object.keys(c.json).filter(x => !(x in b.json)).join() === 'mxredo', { c: c.json.workerBuild, m: c.json.mxredo }); }
const cO = await acct(C, FLAGS);
/* a creature drawn from 姿 (NH2) */
NH2_ANSWER = null;
const first = await mx(C, cO, COCOON_T, '銅繭', COCOON_A); const sid = first.sid, xid = first.r.json.extra_id; const p0 = ptr(C, sid, xid);
rec('R01', '準備: 異形（銅繭）の最初の絵が自動で付く（200 CREATED）', first.r.status === 200 && ec(first.r) === 'CREATED' && !!xid && p0 && p0.rev === 1, S(first));
const r1 = await op(C, cO, { op: 'portrait.mx_redo', story_id: sid, extra_id: xid });
{ const p1 = ptr(C, sid, xid), cand = r1.r.json.candidate, g1 = gen(C, cand), g0 = gen(C, p0.asset_id);
  rec('R10', '作り直し: 200 CANDIDATE_CREATED・絵 1 枚・訳はキャッシュ（新しい訳 0）・今の絵はそのまま（採用しない）', r1.r.status === 200 && r1.r.json.status === 'CANDIDATE_CREATED' && r1.img.length === 1 && r1.tr.length === 0 && !!cand && cand !== p0.asset_id && p1.asset_id === p0.asset_id && p1.rev === 1, { s: S(r1), p1 });
  rec('R11', '作り直しの注文文は最初の絵と同じ（姿 の描き方のまま・端末からは id だけ）', P(r1) === P(first) && /its body: /.test(P(r1)), { a: P(r1).length, b: P(first).length });
  rec('R12', '新しい絵の記録: 同じ名前・区分・外見（mx）＋ nh2・作成 op は mx_redo・状態 READY', g1 && g1.mx && g1.mx.key === g0.mx.key && g1.mx.cls === g0.mx.cls && g1.mx.appearance === g0.mx.appearance && g1.mx.kind === g0.mx.kind && g1.nh2 === 'nh2' && g1.mx.redo === 1 && opOf(C, cand) === 'mx_redo:READY', { mx: g1 && g1.mx, o: opOf(C, cand) });
  const l1 = await op(C, cO, { op: 'portrait.mx_list', story_id: sid }); const ex1 = (l1.r.json.extras || []);
  rec('R13', '一覧（mx_list）: 人物は 1 体のまま・絵は元の絵', ex1.length === 1 && JSON.stringify(ex1[0]).includes(p0.asset_id) && !JSON.stringify(ex1[0]).includes(cand), ex1);
  const a1 = await op(C, cO, { op: 'portrait.mx_redo', story_id: sid, extra_id: xid, adopt: cand, expected_rev: 1 }); const p2 = ptr(C, sid, xid);
  rec('R20', '採用: 200・絵が新しい絵に替わる（rev 2）・絵の生成 0', a1.r.status === 200 && p2.asset_id === cand && p2.rev === 2 && a1.img.length === 0, { s: S(a1), p2 });
  const l2 = await op(C, cO, { op: 'portrait.mx_list', story_id: sid }); const ex2 = (l2.r.json.extras || []);
  rec('R21', '採用の後も一覧に同じ人物（同じ id・同じ名前）が 1 体・絵は新しい絵・元の絵のデータは残っている', ex2.length === 1 && JSON.stringify(ex2[0]).includes(cand) && JSON.stringify(ex2[0]).includes(xid) && opOf(C, p0.asset_id) === 'mx_ensure:READY', ex2);
  const a2 = await op(C, cO, { op: 'portrait.mx_redo', story_id: sid, extra_id: xid, adopt: p0.asset_id, expected_rev: 2 }); const p3 = ptr(C, sid, xid);
  rec('R22', '元に戻す: 元の絵を採用し直せる（rev 3）', a2.r.status === 200 && p3.asset_id === p0.asset_id && p3.rev === 3, { s: S(a2), p3 });
  const a3 = await op(C, cO, { op: 'portrait.mx_redo', story_id: sid, extra_id: xid, adopt: cand, expected_rev: 1 });
  rec('R23', '古い rev での採用は 409（POINTER_CONFLICT）・絵は変わらない', a3.r.status === 409 && ptr(C, sid, xid).asset_id === p0.asset_id, S(a3));
  /* the same extra can be redone 3 times a day */
  const r2 = await op(C, cO, { op: 'portrait.mx_redo', story_id: sid, extra_id: xid }), r3 = await op(C, cO, { op: 'portrait.mx_redo', story_id: sid, extra_id: xid }), r4 = await op(C, cO, { op: 'portrait.mx_redo', story_id: sid, extra_id: xid });
  rec('R30', '上限: 同じ人物は 1 日 3 枚まで。4 枚目は 429 MX_CAP（redoPerExtraDay）・絵 0・訳 0', r2.r.status === 200 && r3.r.status === 200 && r4.r.status === 429 && ec(r4.r) === 'MX_CAP' && r4.r.json.cap === 'redoPerExtraDay' && r4.img.length === 0, [S(r2), S(r3), S(r4)]);
  rec('R31', '作り直しは自動の絵の数え方に入らない（物語の人物数は 1 のまま・自動の絵の上限は減らない）', ptr(C, sid, xid).asset_id === p0.asset_id && C.ENV.DB.__db.prepare("SELECT COUNT(*) AS n FROM portrait_pointer WHERE story_id=?").get(sid).n === 1, {});
  /* r2: the cap stops NEW pictures only — choosing an existing candidate and going back still work */
  const a4 = await op(C, cO, { op: 'portrait.mx_redo', story_id: sid, extra_id: xid, adopt: r2.r.json.candidate, expected_rev: 3 }), a5 = await op(C, cO, { op: 'portrait.mx_redo', story_id: sid, extra_id: xid, adopt: p0.asset_id, expected_rev: 4 });
  rec('R32', '上限に達した後も、作ってある候補の採用（rev 4）と元の絵へ戻す（rev 5）はできる・絵の生成 0', a4.r.status === 200 && a5.r.status === 200 && ptr(C, sid, xid).rev === 5 && ptr(C, sid, xid).asset_id === p0.asset_id && !a4.img.length && !a5.img.length, [S(a4), S(a5)]);
  /* r2: a different seed every time; the first picture's record is untouched */
  const sd = [gen(C, p0.asset_id).seed, gen(C, cand).seed, gen(C, r2.r.json.candidate).seed, gen(C, r3.r.json.candidate).seed];
  rec('R33', '乱数（seed）は作り直すたびに違う・注文文は同じ・最初の絵の記録は変わらない', new Set(sd).size === 4 && sd.every(x => typeof x === 'number' && x > 0) && P(r2) === P(first) && P(r3) === P(first) && JSON.stringify(gen(C, p0.asset_id)) === JSON.stringify(g0), sd);
  const pk = await op(C, cO, { op: 'portrait.mx_redo', story_id: sid, extra_id: xid, peek: true });
  rec('R34', '残り回数の問い合わせ（peek）: 絵 0・数えない・この人物の残り 0／アカウントの残り 7', pk.r.status === 200 && pk.r.json.status === 'PEEK' && pk.r.json.left && pk.r.json.left.extra === 0 && pk.r.json.left.acct === 7 && !pk.img.length, pk.r.json); }
/* a second figure of another story: its pictures cannot be adopted for this one */
{ const o2 = await mx(C, cO, COCOON_T, '銅繭', COCOON_A); const bad = await op(C, cO, { op: 'portrait.mx_redo', story_id: sid, extra_id: xid, adopt: ptr(C, o2.sid, o2.r.json.extra_id).asset_id, expected_rev: 5 });
  rec('R40', '別の物語・別の人物の絵は採用できない（404）', bad.r.status === 404 && ptr(C, sid, xid).rev === 5, S(bad));
  const nf1 = await op(C, cO, { op: 'portrait.mx_redo', story_id: sid, extra_id: 'ch_mxAAAAAAAAAAAAAAAAAAAAAAAA' }), nf2 = await op(C, cO, { op: 'portrait.mx_redo', story_id: sid, extra_id: 'ch_notanextra' });
  rec('R41', '絵の無い人物・登録キャラの id: 404・絵 0', nf1.r.status === 404 && nf2.r.status === 404 && !nf1.img.length && !nf2.img.length, [S(nf1), S(nf2)]); }
/* a person (no 姿): the human path, the same order as the first picture */
{ const APP = '眼鏡、白髪'; const f = await mx(C, cO, [TT('受付に神田が立っていた。神田は眼鏡を押し上げた。'), TT('神田の白髪が揺れた。神崎悠真は息を止めた。', '<say who="神田">「どうぞ」</say>'), TT('神田は眼鏡の奥で目を細めた。', '<say who="神田">「こちらへ」</say>')], '神田', APP, { kind: 'human', gender: '男性' });
  const r = f.r.status === 200 ? await op(C, cO, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: f.r.json.extra_id }) : null;
  rec('R50', '人の外見の人物（姿 なし）: 作り直しは最初の絵と同じ注文文・候補 1 枚', f.r.status === 200 && r && r.r.status === 200 && r.img.length === 1 && P(r) === P(f) && gen(C, r.r.json.candidate).mx.key === gen(C, ptr(C, f.sid, f.r.json.extra_id).asset_id).mx.key, [S(f), r && S(r)]); }
/* kill / not the Owner / production */
{ const kO = await acct(K, FLAGS); const f = await mx(K, kO, COCOON_T, '銅繭', COCOON_A); const r = await op(K, kO, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: f.r.json.extra_id });
  rec('R60', 'kill（CHR_MXREDO_OFF=1）: 501 MX_REDO_OFF・絵 0・訳 0', f.r.status === 200 && r.r.status === 501 && ec(r.r) === 'MX_REDO_OFF' && !r.img.length && !r.tr.length, S(r));
  const bO = await acct(B, FLAGS); const fb = await mx(B, bO, COCOON_T, '銅繭', COCOON_A); const rb = await op(B, bO, { op: 'portrait.mx_redo', story_id: fb.sid, extra_id: fb.r.json.extra_id });
  rec('R61', '本番（v46.68）: この op は無い（200 にならない）・絵 0', rb.r.status >= 400 && !rb.img.length, S(rb));
  const qa = (X, a) => { X.ENV.DB.__db.exec('CREATE TABLE IF NOT EXISTS account_role (account_id TEXT PRIMARY KEY, role TEXT NOT NULL, test_account INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)'); X.ENV.DB.__db.prepare('INSERT OR REPLACE INTO account_role (account_id, role, test_account, updated_at) VALUES (?,?,?,?)').run(a.accountId, 'internal_qa', 1, Date.now()); };
  const HT = [TT('受付に神田が立っていた。神田は眼鏡を押し上げた。'), TT('神田の白髪が揺れた。神崎悠真は息を止めた。', '<say who="神田">「どうぞ」</say>'), TT('神田は眼鏡の奥で目を細めた。', '<say who="神田">「こちらへ」</say>')];
  const XA = await boot(CAND, { CHR_NH2_ALL: '1' }); const cb = await acct(XA, FLAGS, 'beta'); qa(XA, cb); const fn = await mx(XA, cb, HT, '神田', '眼鏡、白髪', { kind: 'human', gender: '男性' });
  const rn = fn.r.status === 200 ? await op(XA, cb, { op: 'portrait.mx_redo', story_id: fn.sid, extra_id: fn.r.json.extra_id }) : null, rp = fn.r.status === 200 ? await op(XA, cb, { op: 'portrait.mx_redo', story_id: fn.sid, extra_id: fn.r.json.extra_id, peek: true }) : null;
  rec('R62', 'Owner 以外（自動の絵は作れるアカウント・CHR_NH2_ALL=1 でも）: 作り直しも問い合わせも 501 MX_REDO_OFF・絵 0', fn.r.status === 200 && rn && rn.r.status === 501 && rp.r.status === 501 && !rn.img.length, [S(fn), rn && S(rn), rp && S(rp)]); }
/* ---- r2 (GPT #MXREDO1) ---- */
{ const X = await boot(CAND), a = await acct(X, FLAGS); const f = await mx(X, a, COCOON_T, '銅繭', COCOON_A); const xid2 = f.r.json.extra_id, q0 = ptr(X, f.sid, xid2);
  /* two presses at once: one picture */
  const n0 = NET.length; const [x1, x2] = await Promise.all([save(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid2 }), save(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid2 })]);
  const imgs = NET.slice(n0).filter(x => x.k === 'IMG').length, sts = [x1.json && x1.json.status, x2.json && x2.json.status].sort().join();
  rec('R80', '同時に 2 回押した: 絵は 1 枚だけ（もう片方は IN_FLIGHT か、順に 2 枚目として数えられる）・ポインタは不変', imgs >= 1 && imgs <= 2 && (sts === 'CANDIDATE_CREATED,IN_FLIGHT' ? imgs === 1 : sts === 'CANDIDATE_CREATED,CANDIDATE_CREATED') && ptr(X, f.sid, xid2).asset_id === q0.asset_id, { imgs, sts });
  /* the provider fails: nothing changes; the try stays counted (the cost is unknown) */
  const pk0 = (await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid2, peek: true })).r.json.left;
  const nA = X.ENV.DB.__db.prepare("SELECT COUNT(*) AS n FROM asset_v2 WHERE story_id=? AND character_id=? AND state='READY'").get(f.sid, xid2).n;
  IMG_FAIL = true; const fl = await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid2 }); IMG_FAIL = false;
  const pk1 = (await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid2, peek: true })).r.json.left;
  rec('R81', '生成の失敗: 5xx・元の絵とポインタは不変・READY の絵は増えない・回数は戻さない（費用が出たか分からないため）', fl.r.status >= 500 && ptr(X, f.sid, xid2).asset_id === q0.asset_id && ptr(X, f.sid, xid2).rev === q0.rev && X.ENV.DB.__db.prepare("SELECT COUNT(*) AS n FROM asset_v2 WHERE story_id=? AND character_id=? AND state='READY'").get(f.sid, xid2).n === nA && pk1.extra === pk0.extra - 1, { st: fl.r.status, pk0, pk1 });
  const again = await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid2 });
  rec('R82', '失敗の後、次の作り直しは普通に動く（札が残らない）', again.r.status === 200 ? again.r.json.status === 'CANDIDATE_CREATED' : again.r.status === 429, S(again));
  /* another account cannot fetch the candidate; the owner can (reload = the pointer and the pictures are on the server) */
  const cand2 = x1.json && x1.json.candidate || x2.json && x2.json.candidate; const other = await acct(X, FLAGS);
  const gOwn = await save(X, a, { op: 'asset.get', asset_id: cand2 }), gOth = await save(X, other, { op: 'asset.get', asset_id: cand2 });
  rec('R83', '候補の絵: 本人は取得できる（200）・別のアカウントは 404', gOwn.status === 200 && gOth.status === 404, [gOwn.status, gOth.status]);
  /* the month's budget is used up: no new picture (402), but choosing and asking are not blocked */
  { const k = 'acct:' + a.accountId; const j = JSON.parse(await X.ENV.LEDGER.get(k)); j.limitUsd = 0.01; j.usedUsd = 9; j.month = j.month || new Date().toISOString().slice(0, 7); await X.ENV.LEDGER.put(k, JSON.stringify(j)); }
  const b1 = await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid2 }), b2 = await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid2, adopt: cand2, expected_rev: q0.rev }), b3 = await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid2, peek: true });
  rec('R84', '今月の上限に達している: 新しい絵は 402・絵 0。作ってある候補の採用と残り回数の問い合わせは 200', b1.r.status === 402 && !b1.img.length && b2.r.status === 200 && ptr(X, f.sid, xid2).asset_id === cand2 && b3.r.status === 200, [S(b1), S(b2), S(b3)]); }
{ /* a registered character inherits the picture (mx_claim): the unregistered side stops */
  const X = await boot(CAND), a = await acct(X, FLAGS); const f = await mx(X, a, COCOON_T, '銅繭', COCOON_A); const xid3 = f.r.json.extra_id;
  const pre = await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid3 }); const candPre = pre.r.json.candidate;
  const NPC = cidOf(); { const row = X.ENV.DB.__db.prepare('SELECT blob FROM story_shadow WHERE u=? AND story_id=?').get(a.u, f.sid); const r0 = JSON.parse(row.blob);
    r0.body.cast.npcs.push({ character_id: NPC, name: '銅繭', status: 'ACTIVE', profile: { v: 1, appearance: '銅色の殻' } }); r0.body.bindings['銅繭'] = NPC;
    X.ENV.DB.__db.prepare('UPDATE story_shadow SET blob=? WHERE u=? AND story_id=?').run(JSON.stringify(r0), a.u, f.sid); }
  const cl = await op(X, a, { op: 'portrait.mx_claim', story_id: f.sid, extra_id: xid3, character_id: NPC }); const np = ptr(X, f.sid, NPC), xp0 = ptr(X, f.sid, xid3);
  const g1 = await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid3 }), g2 = await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid3, adopt: candPre, expected_rev: xp0.rev });
  const np2 = ptr(X, f.sid, NPC), xp1 = ptr(X, f.sid, xid3);
  rec('R85', '登録キャラへ引き継いだ後（候補として渡した段階を含む）: 作り直しも（古い画面からの）採用も 409 MX_REDO_CLAIMED・絵 0・登録キャラの絵と未登録側のポインタは不変', cl.r.status === 200 && /CLAIMED|CANDIDATE_PLACED/.test(String(cl.r.json.status)) && g1.r.status === 409 && ec(g1.r) === 'MX_REDO_CLAIMED' && g2.r.status === 409 && ec(g2.r) === 'MX_REDO_CLAIMED' && !g1.img.length && JSON.stringify(np2 || null) === JSON.stringify(np || null) && xp1.asset_id === xp0.asset_id && xp1.rev === xp0.rev, [S(cl), S(g1), S(g2)]); }
/* ---- r3 (GPT #MXREDO1-2) ---- */
{ const X = await boot(CAND), a = await acct(X, FLAGS); const f = await mx(X, a, COCOON_T, '銅繭', COCOON_A); const xid = f.r.json.extra_id, q0 = ptr(X, f.sid, xid);
  const m1 = await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid }), m2 = await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid }); const c1 = m1.r.json.candidate, c2 = m2.r.json.candidate;
  await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid, adopt: c1, expected_rev: 1 });
  /* "closed the panel / reloaded": everything comes back from the server */
  const pk = (await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid, peek: true })).r.json; const ot = pk.others || [];
  rec('R90', '画面を閉じた／読み込み直した後の問い合わせ: 使用中＝採用した絵・ほかの絵＝前に使っていた絵（USED）と未採用の候補（CANDIDATE）・使用中の絵は含まない', pk.current.asset_id === c1 && ot.length === 2 && ot.some(x => x.asset_id === q0.asset_id && x.was === 'USED') && ot.some(x => x.asset_id === c2 && x.was === 'CANDIDATE') && !ot.some(x => x.asset_id === c1), pk);
  const back = await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid, adopt: q0.asset_id, expected_rev: pk.current.rev });
  const pk2 = (await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid, peek: true })).r.json;
  rec('R91', '問い合わせで得た id だけで元の絵に戻せる・戻した後は前の絵（c1）が USED として残る', back.r.status === 200 && pk2.current.asset_id === q0.asset_id && (pk2.others || []).some(x => x.asset_id === c1 && x.was === 'USED'), pk2); }
{ /* a new picture is being made while a registered character tries to inherit: the inheriting waits (IN_FLIGHT), nothing of the registered side changes */
  const X = await boot(CAND), a = await acct(X, FLAGS); const f = await mx(X, a, COCOON_T, '銅繭', COCOON_A); const xid = f.r.json.extra_id;
  const NPC = cidOf(); { const row = X.ENV.DB.__db.prepare('SELECT blob FROM story_shadow WHERE u=? AND story_id=?').get(a.u, f.sid); const r0 = JSON.parse(row.blob);
    r0.body.cast.npcs.push({ character_id: NPC, name: '銅繭', status: 'ACTIVE', profile: { v: 1, appearance: '銅色の殻' } }); r0.body.bindings['銅繭'] = NPC;
    X.ENV.DB.__db.prepare('UPDATE story_shadow SET blob=? WHERE u=? AND story_id=?').run(JSON.stringify(r0), a.u, f.sid); }
  IMG_DELAY = 250; const pRedo = op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid }); await new Promise(r => setTimeout(r, 120));
  const clMid = await op(X, a, { op: 'portrait.mx_claim', story_id: f.sid, extra_id: xid, character_id: NPC }); const redo = await pRedo; IMG_DELAY = 0;
  const npMid = ptr(X, f.sid, NPC);
  rec('R92', '作り直しの最中の引き継ぎ（mx_claim）は IN_FLIGHT で待たされる・登録キャラの絵は付かない・作り直しは候補 1 枚で終わる', clMid.r.status === 200 && clMid.r.json.status === 'IN_FLIGHT' && !npMid && redo.r.status === 200 && redo.r.json.status === 'CANDIDATE_CREATED' && redo.img.length === 1, [S(clMid), clMid.r.json.status, S(redo)]);
  const clAfter = await op(X, a, { op: 'portrait.mx_claim', story_id: f.sid, extra_id: xid, character_id: NPC }); const ad = await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: xid, adopt: redo.r.json.candidate, expected_rev: 1 });
  const gN = (() => { const r = X.ENV.DB.__db.prepare("SELECT gen_json AS g FROM asset_v2 WHERE story_id=? AND character_id=? AND state='READY'").get(f.sid, NPC); try { return JSON.parse(r.g); } catch (e) { return null; } })();
  rec('R93', 'その後の引き継ぎは成功（元の絵の写し）・引き継ぎ後の候補の採用は 409 MX_REDO_CLAIMED・未登録側のポインタは不変', clAfter.r.status === 200 && /CLAIMED|CANDIDATE_PLACED/.test(String(clAfter.r.json.status)) && gN && gN.mx_claim_from === xid && gN.copied_from === ptr(X, f.sid, xid).asset_id && ad.r.status === 409 && ec(ad.r) === 'MX_REDO_CLAIMED' && ptr(X, f.sid, xid).rev === 1, [clAfter.r.json.status, S(ad)]);
  const XK = await boot(CAND, { CHR_MXREDO_OFF: '1' }), XB = await boot(BASE); const run = async (Y) => { const b = await acct(Y, FLAGS); const g = await mx(Y, b, COCOON_T, '銅繭', COCOON_A); const N2 = cidOf();
    const row = Y.ENV.DB.__db.prepare('SELECT blob FROM story_shadow WHERE u=? AND story_id=?').get(b.u, g.sid); const r0 = JSON.parse(row.blob); r0.body.cast.npcs.push({ character_id: N2, name: '銅繭', status: 'ACTIVE', profile: { v: 1, appearance: '銅色の殻' } }); r0.body.bindings['銅繭'] = N2;
    Y.ENV.DB.__db.prepare('UPDATE story_shadow SET blob=? WHERE u=? AND story_id=?').run(JSON.stringify(r0), b.u, g.sid); const c = await op(Y, b, { op: 'portrait.mx_claim', story_id: g.sid, extra_id: g.r.json.extra_id, character_id: N2 }); return [c.r.status, c.r.json.status, c.img.length].join(); };
  const vK = await run(XK), vB = await run(XB), vC = await run(X);
  rec('R94', '引き継ぎ（mx_claim）そのものの答えは本番と同じ（kill 時・通常時とも）', vK === vB && vC === vB, [vB, vK, vC]); }
{ /* refused BEFORE the provider: the try is given back (the translation / classification that already ran stays billed by the ledger as before) */
  const X = await boot(CAND), a = await acct(X, FLAGS); const HT = [TT('受付に神田が立っていた。神田は眼鏡を押し上げた。'), TT('神田の白髪が揺れた。神崎悠真は息を止めた。', '<say who="神田">「どうぞ」</say>'), TT('神田は眼鏡の奥で目を細めた。', '<say who="神田">「こちらへ」</say>')];
  const f = await mx(X, a, HT, '神田', '眼鏡、白髪', { kind: 'human', gender: '男性' }); const pkA = (await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: f.r.json.extra_id, peek: true })).r.json.left;
  X.ENV.CHR_ER1X_OFF = '1'; const rj = await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: f.r.json.extra_id }); delete X.ENV.CHR_ER1X_OFF;
  const pkB = (await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: f.r.json.extra_id, peek: true })).r.json.left;
  rec('R95', '絵を作る前に断られた（外見を英語にできない＝P8E）: 4xx・絵 0・回数は減らない', f.r.status === 200 && rj.r.status >= 400 && rj.r.status < 500 && !rj.img.length && pkB.extra === pkA.extra && pkB.acct === pkA.acct, [S(rj), pkA, pkB]);
  const XN = await boot(CAND), an = await acct(XN, FLAGS); const fc = await mx(XN, an, COCOON_T, '銅繭', COCOON_A); const pk0 = (await op(XN, an, { op: 'portrait.mx_redo', story_id: fc.sid, extra_id: fc.r.json.extra_id, peek: true })).r.json.left;
  XN.ENV.CHR_NH2_OFF = '1'; const rn2 = await op(XN, an, { op: 'portrait.mx_redo', story_id: fc.sid, extra_id: fc.r.json.extra_id }); delete XN.ENV.CHR_NH2_OFF;
  const pk1 = (await op(XN, an, { op: 'portrait.mx_redo', story_id: fc.sid, extra_id: fc.r.json.extra_id, peek: true })).r.json.left;
  rec('R96', '姿 の描き方が止められているとき（CHR_NH2_OFF）: 異形は別の描き方では描かない（422 MX_THIN）・絵 0・回数は減らない', rn2.r.status === 422 && ec(rn2.r) === 'MX_THIN' && !rn2.img.length && pk1.extra === pk0.extra && pk1.acct === pk0.acct, [S(rn2), pk0, pk1]); }
/* a hidden story */
{ const X = await boot(CAND, { CHR_MX_VAULT_ON: '1' }), a = await acct(X, FLAGS); const f = await mx(X, a, COCOON_T, '銅繭', COCOON_A); await vaultHide(X, a, f.sid);
  const ck = (tok) => ({ Cookie: '__Host-chr_sess=' + a.sid + (tok ? '; __Host-chr_v2u=' + tok : '') });
  const lk = await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: f.r.json.extra_id }, ck(null)), ul = await op(X, a, { op: 'portrait.mx_redo', story_id: f.sid, extra_id: f.r.json.extra_id }, ck(v2tok(a.accountId, a.sid)));
  rec('R70', '隠した物語（施錠中／解錠中）: どちらも絵 0・訳 0・文章 AI 0（解錠中は 422 MX_REDO_VAULT）', f.r.status === 200 && lk.r.status >= 400 && ul.r.status >= 400 && [lk, ul].every(x => !x.img.length && !x.tr.length && !x.er.length), [S(lk), S(ul)]); }
const fails = R.filter(x => !x.ok); _log('\n' + (R.length - fails.length) + ' PASS / ' + fails.length + ' FAIL'); if (fails.length) _log('FAILED: ' + fails.map(x => x.id).join(' '));
process.exit(fails.length ? 1 : 0);
