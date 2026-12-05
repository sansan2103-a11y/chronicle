// w_nh2c.mjs — NH2c Worker v46.68-nh2c fixture (BASE = production v46.66-nh2b) (LOCAL ONLY). The real Worker files in-process (SQLite D1 shim + in-memory KV), fake network only. Synthetic data only.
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


const B = await boot(BASE), C = await boot(CAND), K = await boot(CAND, { CHR_NH2C_OFF: '1' });
const same = (x, y) => x.r.status === y.r.status && ec(x.r) === ec(y.r) && String(x.r.json.why || '') === String(y.r.json.why || '') && x.img.length === y.img.length && x.tr.length === y.tr.length && (!x.img.length || x.img[0].prompt === y.img[0].prompt);
const S = (x) => ({ st: x.r.status, code: ec(x.r), why: x.r.json.why, img: x.img.length, tr: x.tr.length });
/* synthetic (not from any real play): a figure described by what it wears and carries; its name holds a look word (鈴 = an accessory word) */
const BELL_T = [TT('戸口に銀鈴が立った。銀鈴の作業着の裾が揺れた。'), TT('銀鈴の顔のあるはずの場所で、錠前が小さく鳴った。神崎悠真は息を止めた。'), TT('銀鈴は鍵束を鳴らして近づいた。')];
const BELL_A = '【混合（怪異）】姿：色あせた緑の作業着と革の前掛けを着けた小柄な人型の存在で・顔の代わりに赤い布を巻いた錠前が下がり・腰に鍵束を提げている';
const BELL_1 = [TT('戸口に銀鈴が立った。'), TT('銀鈴は動かない。神崎悠真は息を止めた。'), TT('銀鈴は鍵束を鳴らして近づいた。')];
NH2_ANSWER = { appearance_en: 'a small human-shaped being in a faded green work uniform and a leather apron, a padlock wrapped in red cloth hanging where the face should be, a ring of keys at the waist', view: 'upper' };
{ const b = await call(B.W, B.ENV, { method: 'GET', path: '/' }), c = await call(C.W, C.ENV, { method: 'GET', path: '/' }), k = await call(K.W, K.ENV, { method: 'GET', path: '/' });
  rec('C00', 'root: workerBuild v46.68-nh2c・nh2 = nh2・nh2c = 1（env CHR_NH2C_OFF=1 なら nh2c 0・nh2 はそのまま）', c.json.workerBuild === 'v46.68-nh2c' && c.json.nh2 === 'nh2' && c.json.nh2c === 1 && k.json.nh2c === 0 && k.json.nh2 === 'nh2', { c: c.json.workerBuild, n: c.json.nh2c, k: k.json.nh2c });
  const kb = Object.keys(b.json).sort(), kc = Object.keys(c.json).filter(x => x !== 'nh2c').sort();
  rec('C01', 'root: ほかの鍵と値は本番（v46.66-nh2b）と同じ', JSON.stringify(kb) === JSON.stringify(kc) && kb.every(x => x === 'workerBuild' || x === 'requestId' || x === 'time' || x === 'now' || JSON.stringify(b.json[x]) === JSON.stringify(c.json[x])), kb.filter(x => JSON.stringify(b.json[x]) !== JSON.stringify(c.json[x]))); }
const bO = await acct(B, FLAGS), cO = await acct(C, FLAGS), kO = await acct(K, FLAGS);
{ const b = await mx(B, bO, BELL_T, '銀鈴', BELL_A), c = await mx(C, cO, BELL_T, '銀鈴', BELL_A), k = await mx(K, kO, BELL_T, '銀鈴', BELL_A);
  rec('C10', '本番: 見た目の語を含む名前（銀鈴）の 姿 の要求は 422 MX_THIN（NH2_OFF）・絵 0・訳 0', b.r.status === 422 && ec(b.r) === 'MX_THIN' && b.r.json.why === 'NH2_OFF' && !b.img.length && !b.tr.length, S(b));
  rec('C11', '候補: 200 CREATED・絵 1 枚・異形用の訳 1 回', c.r.status === 200 && ec(c.r) === 'CREATED' && c.img.length === 1 && c.tr.length === 1 && !c.denied.length, S(c));
  rec('C12', '候補: 訳へ送ったのは 姿 の文だけ（名前なし）・注文文は「its body: 訳」', c.tr[0] && !/銀鈴|神崎/.test(c.tr[0].inp) && /錠前/.test(c.tr[0].inp) && c.img[0] && /its body: a small human-shaped being in a faded green work uniform/.test(String(c.img[0].prompt)), { inp: c.tr[0] && c.tr[0].inp, p: c.img[0] && String(c.img[0].prompt).slice(0, 300) });
  rec('C13', 'kill（CHR_NH2C_OFF=1）: 本番と同じ答え（422 MX_THIN・NH2_OFF・絵 0・訳 0）', same(k, b), [S(k), S(b)]);
  const row = C.ENV.DB.__db.prepare("SELECT COUNT(*) AS n FROM story_shadow WHERE story_id=?").get(c.sid); void row; }
{ const c = await mx(C, cO, BELL_1, '銀鈴', BELL_A);
  rec('C20', '候補: 本文のその人物の文に 姿 の語が 1 つだけ（鍵束）: 422 MX_FEW_FEATURES（NH2_FEW）・絵 0・訳 0', c.r.status === 422 && ec(c.r) === 'MX_FEW_FEATURES' && c.r.json.why === 'NH2_FEW' && !c.img.length && !c.tr.length, S(c)); }
/* a proper name without a look word, the story has the 姿 words but no creature clue word → C1 alone */
{ const T2 = [TT('戸口に鉄守が立った。鉄守の作業着の裾が揺れた。'), TT('鉄守の顔のあるはずの場所で、錠前が小さく鳴った。'), TT('鉄守は鍵束を鳴らして近づいた。')];
  const b = await mx(B, bO, T2, '鉄守', BELL_A), c = await mx(C, cO, T2, '鉄守', BELL_A), k = await mx(K, kO, T2, '鉄守', BELL_A);
  rec('C21', '固有の名前（鉄守）・手がかり語なし・姿 の語が 2 つ以上: 本番 422（NH2_FEW）→ 候補 200・絵 1', b.r.status === 422 && b.r.json.why === 'NH2_FEW' && c.r.status === 200 && c.img.length === 1, [S(b), S(c)]);
  rec('C22', 'kill: 本番と同じ（422 NH2_FEW）', same(k, b), [S(k), S(b)]); }
/* names that stay descriptions */
for (const [id, h, t] of [['C30', '白衣', '全部が見た目の語'], ['C31', '銀鈴の女', '「〜の女」'], ['C32', '白い影', 'かな入り・「影」'], ['C33', '銀鈴の鬼', '「〜の鬼」'], ['C34', '銀鈴堂番人', '5 字'], ['C35', '黒服', '役割の語']]) {
  const T3 = BELL_T.map(x => TT(x.narrative.split('銀鈴').join(h)));
  const b = await mx(B, bO, T3, h, BELL_A), c = await mx(C, cO, T3, h, BELL_A);
  rec(id, '説明の呼び名のまま（' + t + '・' + h + '）: 本番と同じ答え・絵 0', same(b, c) && !c.img.length, [S(b), S(c)]); }
/* the same name without 姿 (a human look): the description path as before */
{ const APP = '緑の作業着、革の前掛け'; const b = await mx(B, bO, BELL_T, '銀鈴', APP, { kind: 'human' }), c = await mx(C, cO, BELL_T, '銀鈴', APP, { kind: 'human' });
  rec('C40', '同じ名前でも 姿 なしの要求（人の外見）: 本番と同じ答え・同じ注文文', same(b, c), [S(b), S(c)]); }
/* creatures with clue words, people: unchanged */
{ NH2_ANSWER = null; const b = await mx(B, bO, COCOON_T, '銅繭', COCOON_A), c = await mx(C, cO, COCOON_T, '銅繭', COCOON_A);
  rec('C50', '手がかり語のある異形（銅繭）: 本番と同じ答え・同じ注文文', same(b, c) && c.r.status === 200 && c.img.length === 1, [S(b), S(c)]);
  const APP = '色褪せたボロ制服、黒髪の長髪、二股の長い舌'; const b2 = await mx(B, bO, GHOST_T, '色褪せたボロ制服の女', APP), c2 = await mx(C, cO, GHOST_T, '色褪せたボロ制服の女', APP);
  rec('C51', '記述名の女（姿 なし）: 本番と同じ答え・同じ注文文', same(b2, c2), [S(b2), S(c2)]);
  const LT = [TT('銅繭は四本の脚で立っている。'), TT('銅繭は殻を鳴らした。'), TT('銅繭が向きを変えた。')]; const b3 = await mx(B, bO, LT, '銅繭', COCOON_A), c3 = await mx(C, cO, LT, '銅繭', COCOON_A);
  rec('C52', '脚の本数が本文と違う: 本番と同じ（422 NH2_CONFLICT_LEGS）', same(b3, c3) && c3.r.json.why === 'NH2_CONFLICT_LEGS', [S(b3), S(c3)]);
  /* r5 does not override a contradicted count: two 姿 words in the text AND a contradicted leg count = refused */
  const LT2 = [TT('銅繭は四本の脚で立っている。楕円の殻に縦の筋がある。'), TT('銅繭は殻を鳴らした。'), TT('銅繭が向きを変えた。楕円の殻が光る。')]; const c4 = await mx(C, cO, LT2, '銅繭', COCOON_A);
  rec('C53', '姿 の語が 2 つ以上あっても、脚の本数が違えば断る', c4.r.status === 422 && c4.r.json.why === 'NH2_CONFLICT_LEGS' && !c4.img.length, S(c4)); }
/* ---- r2 (GPT's conditions) ---- */
function storyN(X, a, turns) { return story(X, a, turns); }
/* one picture per turn is an existing limit: the story grows by one turn (the same figures again) before the next request */
function grow(X, a, sid, turn) { const row = X.ENV.DB.__db.prepare('SELECT blob FROM story_shadow WHERE u=? AND story_id=?').get(a.u, sid); const rec0 = JSON.parse(row.blob); rec0.body.turns.push(turn);
  X.ENV.DB.__db.prepare('UPDATE story_shadow SET blob=?, turn_count=? WHERE u=? AND story_id=?').run(JSON.stringify(rec0), rec0.body.turns.length, a.u, sid); return rec0.body.turns.length; }
async function mxIn(X, a, sid, n, handle, appearance, extra = {}) { const n0 = NET.length;
  const r = await save(X, a, Object.assign({ op: 'portrait.mx_ensure', story_id: sid, handle, expected_turn_count: n, appearance, kind: 'spirit' }, extra));
  const net = NET.slice(n0); return { r, sid, img: net.filter(x => x.k === 'IMG'), tr: net.filter(x => x.k === 'NH2TR'), er: net.filter(x => x.k === 'ER1X'), denied: net.filter(x => x.k === 'DENIED') }; }
const A2 = '【混合（怪異）】姿：煤けた黒い外套と鉄の仮面を着けた背の高い人型の存在で・首の代わりに太い鎖が垂れ・片手に角灯を提げている';
const A3 = '【混合（怪異）】姿：濡れた白い割烹着と木の桶を抱えた猫背の人型の存在で・頭の代わりに柄杓が立ち・足元に水溜まりを引いている';
NH2_ANSWER = { appearance_en: 'a small human-shaped being in a faded green work uniform and a leather apron, a padlock wrapped in red cloth hanging where the face should be, a ring of keys at the waist', view: 'upper' };
{ /* C2: the name stays a description name — three turns, cls desc, the description cap */
  const two = await mx(C, cO, BELL_T.slice(1), '銀鈴', BELL_A);
  rec('C70', '見た目の語を含む名前は説明の呼び名のまま: 2 ターンだけでは 422 MX_NO_EVIDENCE（3 ターン要る）・絵 0・訳 0', two.r.status === 422 && ec(two.r) === 'MX_NO_EVIDENCE' && !two.img.length && !two.tr.length, S(two));
  const X2 = await boot(CAND), a2 = await acct(X2, FLAGS);
  const T3 = [TT('戸口に銀鈴が立った。銀鈴の作業着の裾が揺れた。廊下に黒鈴がいた。黒鈴の外套が床を擦った。奥に金鈴が座っていた。金鈴の割烹着から水が落ちた。'),
    TT('銀鈴の顔のあるはずの場所で錠前が鳴った。黒鈴の仮面は動かない。黒鈴の鎖が揺れた。金鈴は桶を抱え直した。'),
    TT('銀鈴は鍵束を鳴らして近づいた。黒鈴は角灯を掲げた。金鈴の柄杓が傾いた。')];
  const sid = storyN(X2, a2, T3);
  const r1 = await mxIn(X2, a2, sid, 3, '銀鈴', BELL_A); const n4 = grow(X2, a2, sid, TT('銀鈴は鍵束を鳴らした。黒鈴は角灯を掲げた。黒鈴の鎖が鳴る。金鈴の柄杓が傾いた。')); const r2 = await mxIn(X2, a2, sid, n4, '黒鈴', A2);
  const n5 = grow(X2, a2, sid, TT('銀鈴は動かない。黒鈴の外套が揺れた。金鈴は桶を抱え直した。金鈴の柄杓が鳴った。')); const r3 = await mxIn(X2, a2, sid, n5, '金鈴', A3);
  const g1 = (() => { try { const row = X2.ENV.DB.__db.prepare("SELECT a.gen_json AS g FROM portrait_pointer p JOIN asset_v2 a ON a.asset_id=p.asset_id WHERE p.story_id=? AND p.character_id=?").get(sid, r1.r.json.extra_id); return JSON.parse(row.g).mx; } catch (e) { return { err: String(e) }; } })();
  rec('C71', '1 体目（銀鈴）: 200・記録の区分は desc（説明の呼び名として数える）', r1.r.status === 200 && r1.img.length === 1 && g1 && g1.cls === 'desc', { s: S(r1), cls: g1 && g1.cls, err: g1 && g1.err });
  rec('C72', '2 体目（黒鈴・別の姿）: 200', r2.r.status === 200 && r2.img.length === 1, S(r2));
  rec('C73', '3 体目（金鈴・別の姿）: 説明の呼び名の上限（物語ごと 2）で 429 MX_CAP storyDesc・絵 0・訳 0', r3.r.status === 429 && ec(r3.r) === 'MX_CAP' && r3.r.json.cap === 'storyDesc' && !r3.img.length && !r3.tr.length, { s: S(r3), cap: r3.r.json.cap }); }
{ /* C3: the same creature under another name → no second picture */
  const X2 = await boot(CAND), a2 = await acct(X2, FLAGS);
  const T4 = [TT('戸口に銀鈴が立った。銀鈴の作業着の裾が揺れた。廊下の奥に銅繭が現れた。銅色の殻に縦の筋が走っている。'), TT('銀鈴の顔のあるはずの場所で錠前が鳴った。銅繭は黒い六本の脚で床を掻いた。錠守と呼ばれるそれは作業着の袖を上げた。錠守の錠前が鳴る。'),
    TT('銀鈴は鍵束を鳴らして近づいた。錠守は鍵束を鳴らした。錠守の前掛けが揺れた。銅繭がこちらへ向きを変えた。')];
  const sid = storyN(X2, a2, T4);
  const r1 = await mxIn(X2, a2, sid, 3, '銀鈴', BELL_A);
  const m4 = grow(X2, a2, sid, TT('銀鈴は動かない。錠守は鍵束を鳴らした。錠守の作業着が揺れた。銅繭の殻が鳴った。銅繭は黒い六本の脚で進む。'));
  const r2 = await mxIn(X2, a2, sid, m4, '錠守', '【混合（怪異）】姿：色あせた緑の作業着と革の前掛けの小柄な人型の存在で・顔の代わりに錠前が下がり・腰に鍵束がある');
  NH2_ANSWER = null; const r3 = await mxIn(X2, a2, sid, m4, '銅繭', COCOON_A);
  rec('C80', '同じ姿の異形が別の名前（錠守）で来た: 409 MX_IDENTITY_UNRESOLVED（EXTRA_SHAPE_MATCH・先の絵の id 付き）・絵 0・訳 0', r1.r.status === 200 && r2.r.status === 409 && ec(r2.r) === 'MX_IDENTITY_UNRESOLVED' && r2.r.json.why === 'EXTRA_SHAPE_MATCH' && r2.r.json.extra_id === r1.r.json.extra_id && !r2.img.length && !r2.tr.length, [S(r1), S(r2)]);
  rec('C81', '同じ物語の別の姿の異形（銅繭）は止めない: 200・絵 1', r3.r.status === 200 && r3.img.length === 1, S(r3));
  const XK = await boot(CAND, { CHR_NH2C_OFF: '1' }), ak = await acct(XK, FLAGS), XB = await boot(BASE), ab = await acct(XB, FLAGS);
  const TK = [TT('廊下の奥に銅繭が現れた。銅色の殻に縦の筋が走っている。殻守もいた。殻守の殻に縦の筋がある。'), TT('銅繭は黒い六本の脚で床を掻いた。殻守は黒い六本の脚で立つ。'), TT('銅繭がこちらへ向きを変えた。殻守の殻が鳴った。')];
  const run = async (X, a) => { const sid2 = storyN(X, a, TK); const x1 = await mxIn(X, a, sid2, 3, '銅繭', COCOON_A); const q4 = grow(X, a, sid2, TT('銅繭の殻が鳴った。銅繭は黒い六本の脚で進む。殻守の殻に縦の筋がある。殻守は黒い六本の脚で立つ。')); const x2 = await mxIn(X, a, sid2, q4, '殻守', COCOON_A); return [x1, x2]; };
  const kb = await run(XB, ab), kk = await run(XK, ak), kc = await run(X2, a2);
  rec('C82', 'kill: 同じ姿の 2 体目は本番と同じ答え（C3 は働かない）／候補では 409', same(kk[1], kb[1]) && kc[1].r.status === 409 && kc[1].r.json.why === 'EXTRA_SHAPE_MATCH', [S(kb[1]), S(kk[1]), S(kc[1])]); }
{ /* C1: the words are someone else's clothes and things */
  NH2_ANSWER = { appearance_en: 'a small human-shaped being in a faded green work uniform', view: 'upper' };
  const TO = [TT('戸口に銀鈴が立った。神崎悠真の作業着の裾が揺れた。'), TT('銀鈴の前で、神崎悠真は鍵束を握りしめた。'), TT('銀鈴は動かない。神崎悠真の錠前が鳴った。')];
  const c = await mx(C, cO, TO, '銀鈴', BELL_A);
  rec('C90', '姿 の語が別の人物（登録キャラ）の服・持ち物として書かれているだけ: 422 MX_FEW_FEATURES（NH2_FEW）・絵 0・訳 0', c.r.status === 422 && ec(c.r) === 'MX_FEW_FEATURES' && c.r.json.why === 'NH2_FEW' && !c.img.length && !c.tr.length, S(c));
  const TD = [TT('戸口に銀鈴が立った。銀鈴の作業着が揺れた。'), TT('銀鈴の作業着は色あせている。'), TT('銀鈴は作業着の袖を上げた。')];
  const d = await mx(C, cO, TD, '銀鈴', '【混合（怪異）】姿：色あせた緑の作業着の小柄な人型の存在で・作業の前掛けを着け・顔の代わりに錠前が下がる');
  rec('C91', '同じ語（作業着）が何度出ても 1 語・「作業」は「作業着」の中の字なので別の語に数えない: 422 NH2_FEW', d.r.status === 422 && d.r.json.why === 'NH2_FEW' && !d.img.length, S(d)); }
/* not the Owner / nh1 OFF */
{ NH2_ANSWER = { appearance_en: 'a small human-shaped being in a faded green work uniform', view: 'upper' };
  const qa = (X, a) => { X.ENV.DB.__db.exec('CREATE TABLE IF NOT EXISTS account_role (account_id TEXT PRIMARY KEY, role TEXT NOT NULL, test_account INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)'); X.ENV.DB.__db.prepare('INSERT OR REPLACE INTO account_role (account_id, role, test_account, updated_at) VALUES (?,?,?,?)').run(a.accountId, 'internal_qa', 1, Date.now()); };
  const cb = await acct(C, FLAGS, 'beta'); qa(C, cb); const cn = await acct(C, { midicon1: 1, mxgen1: 1 }); const x = await mx(C, cb, BELL_T, '銀鈴', BELL_A), y = await mx(C, cn, BELL_T, '銀鈴', BELL_A);
  rec('C60', 'Owner 以外・鍵 nh1 OFF: 422 MX_THIN（NH2_OFF）・絵 0・訳 0', [x, y].every(z => z.r.status === 422 && ec(z.r) === 'MX_THIN' && z.r.json.why === 'NH2_OFF' && !z.img.length && !z.tr.length), [S(x), S(y)]); }
const fails = R.filter(x => !x.ok); _log('\n' + (R.length - fails.length) + ' PASS / ' + fails.length + ' FAIL'); if (fails.length) _log('FAILED: ' + fails.map(x => x.id).join(' '));
process.exit(fails.length ? 1 : 0);
