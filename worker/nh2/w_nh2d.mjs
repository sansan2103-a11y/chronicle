// w_nh2d.mjs — NH2d Worker v46.69-nh2d fixture (BASE = production v46.68-nh2c) (LOCAL ONLY). The real Worker files in-process (SQLite D1 shim + in-memory KV), fake network only. Synthetic data only.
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
    if (/non-human creature in a story/.test(sys)) { NET.push({ k: 'NH2TR', inp, labels: /depicted_age/.test(sys), r3: /write the part as being that thing/.test(sys), syslen: sys.length });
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
async function boot(file, extra = {}) { const W = await loadWorker(file); const ENV = baseEnv(Object.assign({}, ENV0, extra)); return { W, ENV, file }; }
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




const B = await boot(BASE), C = await boot(CAND), K = await boot(CAND, { CHR_NH2D_OFF: '1' });
const S = (x) => ({ st: x.r.status, code: ec(x.r), why: x.r.json.why, img: x.img.length, tr: x.tr.length });
const P = (x) => String((x.img[0] && x.img[0].prompt) || '');
const T3 = (h) => [TT('戸口に' + h + 'が立った。' + h + 'の作業着の裾が揺れた。'), TT(h + 'の顔のあるはずの場所で、錠前が小さく鳴った。神崎悠真は息を止めた。'), TT(h + 'は鍵束を鳴らして近づいた。')];
const BELL_A = '【混合（怪異）】姿：色あせた緑の作業着と革の前掛けを着けた小柄な人型の存在で・顔の代わりに赤い布を巻いた錠前が下がり・腰に鍵束を提げている';
const FR_OLD = 'the head, the torso and the arms inside the frame', FR_NEW = 'the top of the figure, the torso and the arms inside the frame';
{ const b = await call(B.W, B.ENV, { method: 'GET', path: '/' }), c = await call(C.W, C.ENV, { method: 'GET', path: '/' }), k = await call(K.W, K.ENV, { method: 'GET', path: '/' });
  rec('D00', 'root: workerBuild v46.69-nh2d・nh2d = 1（env CHR_NH2D_OFF=1 なら 0）・nh2／nh2c はそのまま', c.json.workerBuild === 'v46.69-nh2d' && c.json.nh2d === 1 && k.json.nh2d === 0 && c.json.nh2 === 'nh2' && c.json.nh2c === 1 && k.json.nh2c === 1, { c: c.json.workerBuild, d: c.json.nh2d, k: k.json.nh2d });
  const kb = Object.keys(b.json).sort(), kc = Object.keys(c.json).filter(x => x !== 'nh2d').sort();
  rec('D01', 'root: ほかの鍵と値は本番（v46.68-nh2c）と同じ', JSON.stringify(kb) === JSON.stringify(kc) && kb.every(x => x === 'workerBuild' || x === 'requestId' || x === 'time' || x === 'now' || JSON.stringify(b.json[x]) === JSON.stringify(c.json[x])), kb.filter(x => JSON.stringify(b.json[x]) !== JSON.stringify(c.json[x]))); }
const bO = await acct(B, FLAGS), cO = await acct(C, FLAGS), kO = await acct(K, FLAGS);
let n = 0; const run3 = async (en, view, A) => { NH2_ANSWER = { appearance_en: en, view }; const h = '鉄守' + '甲乙丙丁戊己庚辛壬癸'[n++ % 10]; const t = T3(h); const b1 = await acct(B, FLAGS), c1 = await acct(C, FLAGS), k1 = await acct(K, FLAGS);   /* a fresh account per case: the daily picture cap of the fixture */
  return [await mx(B, b1, t, h, A || BELL_A), await mx(C, c1, t, h, A || BELL_A), await mx(K, k1, t, h, A || BELL_A)]; };
{ const [b, c, k] = await run3('small humanoid figure, faded green work uniform, leather apron, a padlock wrapped in red cloth in place of a face, a ring of keys at the waist', 'upper');
  rec('D10', '顔の置き換え: 本番・候補・kill とも 200・絵 1・訳 1・訳の指示と入力は同じ', [b, c, k].every(x => x.r.status === 200 && x.img.length === 1 && x.tr.length === 1) && c.tr[0].syslen === b.tr[0].syslen && c.tr[0].inp === b.tr[0].inp, [S(b), S(c), S(k)]);
  rec('D11', '顔の置き換え: 候補は構図の文が「the top of the figure…」＋「a padlock wrapped in red cloth forms its entire face」', P(c).includes(FR_NEW) && !P(c).includes(FR_OLD) && P(c).includes('a ring of keys at the waist. a padlock wrapped in red cloth forms its entire face.'), { c: P(c).slice(0, 520) });
  rec('D12', '顔の置き換え: 候補の注文文は、その 2 か所以外は本番と同じ（光・空気・画風の文は変えていない）', P(c).split(FR_NEW).join(FR_OLD).split('. a padlock wrapped in red cloth forms its entire face').join('') === P(b) && /mood: otherworldly/.test(P(c)), { d: P(c).length - P(b).length });
  rec('D13', 'kill（CHR_NH2D_OFF=1）: 注文文は本番と 1 字も違わない', P(k) === P(b) && P(k).length > 100, { k: P(k).length, b: P(b).length });
  const g = (X, x) => { try { const row = X.ENV.DB.__db.prepare("SELECT a.gen_json AS g FROM portrait_pointer p JOIN asset_v2 a ON a.asset_id=p.asset_id WHERE p.story_id=? AND p.character_id=?").get(x.sid, x.r.json.extra_id); return JSON.parse(row.g); } catch (e) { return { err: String(e) }; } };
  rec('D14', '記録: nh_tone は本番と同じ（normal）＝ D3 は入れていない', g(C, c).nh_tone === 'normal' && g(B, b).nh_tone === 'normal', [g(C, c).nh_tone, g(B, b).nh_tone]); }
{ const [b, c] = await run3('tall human-shaped figure, soot-black coat, a paper lantern with its flame gone in place of a head, a chain hanging from one hand', 'upper');
  rec('D20', '頭の置き換え: 「its head is a paper lantern with its flame gone」（顔の文にはしない）＋構図の文', P(c).includes('. its head is a paper lantern with its flame gone.') && !/forms its entire face/.test(P(c)) && P(c).includes(FR_NEW) && P(c).split(FR_NEW).join(FR_OLD).split('. its head is a paper lantern with its flame gone').join('') === P(b), { c: P(c).slice(0, 520) }); }
{ const [b, c] = await run3('a headless human-shaped body in a grey apron, a ladle hanging at the waist', 'upper');
  rec('D21', '頭そのものが無い（headless）: 構図の文だけ変える・文は足さない', P(c).includes(FR_NEW) && P(c).split(FR_NEW).join(FR_OLD) === P(b), { c: P(c).slice(150, 600), b: P(b).slice(150, 600), s: [S(b), S(c)] }); }
{ const [b, c] = await run3('small humanoid figure, a bell in place of a face, a clock dial in place of a head, a ring of keys at the waist', 'upper');
  rec('D22', '置き換えが 2 つ書かれている: 文は足さない（訳のまま）・構図の文だけ', !/forms its entire face|its head is/.test(P(c)) && P(c).split(FR_NEW).join(FR_OLD) === P(b), { c: P(c).slice(0, 300) }); }
{ const [b, c] = await run3('a small figure wearing a faded nurse uniform with a bell in place of a face', 'upper');
  rec('D23', '区切りの無い訳（ほかの特徴まで取り込む形）: 文は足さない・構図の文だけ', !/forms its entire face|its head is/.test(P(c)) && P(c).split(FR_NEW).join(FR_OLD) === P(b), { c: P(c).slice(0, 300) }); }
{ const [b, c] = await run3('a tall creature with a paper lantern in place of a head, six thin legs', 'whole');
  rec('D24', '全身の構図の置き換え: 構図の文は元のまま・「its head is …」は取り込みの疑い（creature）で足さない', P(c) === P(b), { c: P(c).slice(0, 300) }); }
{ const [b, c] = await run3('thin humanoid figure, navy uniform jacket, four thin arms extending from its back, a faceless head of white ceramic with seams', 'upper');
  rec('D30', '顔のない頭（置き換えではない）: 注文文は本番と 1 字も違わない', b.r.status === 200 && P(c) === P(b) && P(c).includes(FR_OLD), [S(b), S(c)]); }
NH2_ANSWER = null;
{ const bO = await acct(B, FLAGS), cO = await acct(C, FLAGS); const b = await mx(B, bO, COCOON_T, '銅繭', COCOON_A), c = await mx(C, cO, COCOON_T, '銅繭', COCOON_A);
  rec('D31', '全身の構図の怪異（銅繭）: 注文文は本番と 1 字も違わない', c.r.status === 200 && P(c) === P(b) && P(c).length > 100, [S(b), S(c)]);
  const GA = '【人外（幽霊）】種類：幽霊／肌：青白い／髪：長い黒髪'; const GT = [TT('廊下の奥に澪霊が立っていた。澪霊の長い黒髪が揺れた。'), TT('澪霊は青白い手を伸ばした。神崎悠真は息を止めた。'), TT('澪霊がこちらを向いた。長い黒髪の間から目が覗く。')];
  const b2 = await mx(B, bO, GT, '澪霊', GA), c2 = await mx(C, cO, GT, '澪霊', GA);
  rec('D32', '辞書にある人外（幽霊・姿 なし）: 本番と同じ答え・同じ注文文', b2.r.status === c2.r.status && ec(b2.r) === ec(c2.r) && P(b2) === P(c2), [S(b2), S(c2)]);
  const APP = '色褪せたボロ制服、黒髪の長髪、二股の長い舌'; const b3 = await mx(B, bO, GHOST_T, '色褪せたボロ制服の女', APP), c3 = await mx(C, cO, GHOST_T, '色褪せたボロ制服の女', APP);
  rec('D33', '人の外見の人物: 本番と同じ答え・同じ注文文', b3.r.status === c3.r.status && ec(b3.r) === ec(c3.r) && P(b3) === P(c3), [S(b3), S(c3)]); }
const fails = R.filter(x => !x.ok); _log('\n' + (R.length - fails.length) + ' PASS / ' + fails.length + ' FAIL'); if (fails.length) _log('FAILED: ' + fails.map(x => x.id).join(' '));
process.exit(fails.length ? 1 : 0);
