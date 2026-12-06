// CAP2 / NSQ1 / LE3b (2026-12-06). Synthetic text only. Optional (needs Playwright).
//  CAP2: the caption under a dialogue card drops the speaker's name only where the sentence survives it.
//  NSQ1: a quote that is not speech (「X」という言葉 …) never becomes a card — the add side uses the same check as the remove side (before: shown every other repair).
//  LE3b: on a phone, closing ☰ also hides the contents of 調整.
import { createRequire } from 'module'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import fs from 'fs';
let chromium; try { ({ chromium } = createRequire(process.env.PW_ROOT || import.meta.url)('playwright')); } catch (e) { console.log('SKIP: playwright is not installed'); process.exit(3); }
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src66 = fs.readFileSync(path.join(root, 'v292Dfix66-renderhook-repair.js'), 'utf8'), srcLE3 = fs.readFileSync(path.join(root, 'v292DfixLE3-iphone-nav.js'), 'utf8');
const b = await chromium.launch(); let fail = 0, n = 0;
const A = (c, m, d) => { n++; if (!c) { fail++; console.log('FAIL ' + m + (d !== undefined ? ' | ' + JSON.stringify(d).slice(0, 600) : '')); } };
const NARR = ['桟橋の板が鳴った。', '「この船で合ってる？」', '背の高い男、森 灯里の声だった。帽子のつばを指で押さえている。', '「合ってるよ」',
  '岸 一葉 は舫い綱に手をかけていた。「幽霊船」という言葉をさっきから何度も口に出している。', '「霧の晩だけ港に入るって話だろ」', 'そう言って岸 一葉は肩をすくめた。',
  '「引き返そう」', '森 灯里の声が震えた。', '「あと一艘だけ」', '岸 一葉。その背中は動かない。'].join('\n\n');
const SAYS = [['森 灯里', 'この船で合ってる？'], ['岸 一葉', '合ってるよ'], ['岸 一葉', '霧の晩だけ港に入るって話だろ'], ['森 灯里', '引き返そう'], ['岸 一葉', 'あと一艘だけ'], ['???', '幽霊船']];
async function cards(keys, calls, fx) { fx = fx || {};
  const p = await b.newPage();
  await p.route('http://c2.test/**', r => r.fulfill({ contentType: 'text/html', body: '<meta charset="utf-8"><div id="dialogue-stream"></div>' }));
  await p.goto('http://c2.test/');
  await p.evaluate(([keys, NARR, SAYS, META]) => { for (const k of keys) localStorage.setItem(k, '1');
    window.S = { cast: { hero: { name: '東 澄' }, npcs: [{ name: '森 灯里' }, { name: '岸 一葉' }] }, turns: [Object.assign({ inputType: 'STORY', playerText: '', narrative: NARR, _convSays: SAYS.map(x => ({ who: x[0], say: x[1] })) }, META ? { _convSayMeta: META } : {})] }; }, [keys, fx.narr || NARR, fx.says || SAYS, fx.meta || null]);
  await p.addScriptTag({ content: src66 });
  const r = await p.evaluate((calls) => { const ns = window.__v292Dfix66; for (let i = 0; i < calls; i++) ns.repair();
    return [...document.querySelectorAll('#dialogue-stream .v292-dlg-card')].map(c => [(c.querySelector('.dlg-name') || {}).textContent, c.querySelector('.dlg-text').textContent, ((c.querySelector('.dlg-beat') || {}).textContent || '')]); }, calls);
  await p.close(); return r;
}
const cap = (r, t) => (r.find(x => x[1] === t) || [])[2];
for (const calls of [1, 2, 3]) { const r = await cards([], calls);
  A(cap(r, 'この船で合ってる？') === '背の高い男、森 灯里の声だった。', 'CAP2 (' + calls + '): a name in the middle of the sentence stays, with its own space', r);
  A(cap(r, '合ってるよ') === '舫い綱に手をかけていた。', 'CAP2 (' + calls + '): 「名前␣は」 at the head is dropped whole (no caption starting with は)', r);
  A(cap(r, '霧の晩だけ港に入るって話だろ') === 'そう言って岸 一葉は肩をすくめた。', 'CAP2 (' + calls + '): a name in the middle of the sentence stays even as the subject (r2: when in doubt, keep it)', r);
  A(cap(r, '引き返そう') === '声が震えた。', 'CAP2 (' + calls + '): 「名前の」 at the head is dropped as before', r);
  A(!r.some(x => x[1] === '幽霊船') && r.length === 5, 'NSQ1 (' + calls + '): the quoted term is never a card, however many repairs', r);
  A(!r.some(x => /^[はがもをにへとの]/.test(x[2])), 'CAP2 (' + calls + '): no caption starts with a particle', r); }
{ const r = await cards(['v292DfixCAP2Off'], 2);
  A(cap(r, 'この船で合ってる？') === '背の高い男、声だった。' && cap(r, '合ってるよ') === 'は舫い綱に手をかけていた。', 'CAP2 kill: the captions as before', r); }
{ const r1 = await cards(['v292DfixNSQ1Off'], 1), r2 = await cards(['v292DfixNSQ1Off'], 2);
  A(r1.some(x => x[1] === '幽霊船') && !r2.some(x => x[1] === '幽霊船'), 'NSQ1 kill: as before (the card is there on the 1st repair and gone on the 2nd)', [r1.length, r2.length]); }
// CAP2 r2 (GPT #CAP2-1): keep the name wherever dropping it could change or break the sentence
{ const narr = ['「寒くない？」', 'その拍子に森 灯里が小さく咳をした。', '「平気」', '岸 一葉が答えた。襟を立てる。', '「本当に？」', '東 澄は森 灯里が震えていることに気づいた。', '「うん」', '岸 一葉さんは笑った。'].join('\n\n');
  const r = await cards([], 2, { narr, says: [['森 灯里', '寒くない？'], ['岸 一葉', '平気'], ['森 灯里', '本当に？'], ['岸 一葉', 'うん']] });
  A(cap(r, '寒くない？') === 'その拍子に森 灯里が小さく咳をした。', 'CAP2 r2: 「…に名前が…」 in the middle stays whole', r);
  A(String(cap(r, '平気')).indexOf('答えた。') === 0, 'CAP2 r2: 「名前が」 at the head of a plain sentence is dropped as before', r);
  A(cap(r, '本当に？') === '' || cap(r, '本当に？').indexOf('森 灯里が震えている') >= 0, 'CAP2 r2: 「彼は名前が震えていることに気づいた」 never loses the name (no caption, or the whole sentence)', r);
  A(cap(r, 'うん') === '岸 一葉さんは笑った。', 'CAP2 r2: 「名前さんは」 is not cut into 「さんは…」', r); }
{ const r = await cards([], 2, { narr: '「まだ寒い」\n\n森 灯里が震えていることに東 澄は気づいた。', says: [['森 灯里', 'まだ寒い']] });
  A(cap(r, 'まだ寒い') === '' || cap(r, 'まだ寒い').indexOf('森 灯里が震えている') === 0, 'CAP2 r2: 「名前が…ことに彼は…」 at the head keeps the name (the name is inside a clause)', r); }
// NSQ1 r2 (GPT #CAP2-1): a real spoken line is never dropped
const STRONG = (who) => ({ sourceKind: 'say-tag', tagMappingConfidence: 'exact', speakerRevision: 0, sourceWhoRaw: who });
const texts = (r) => r.map(x => x[0] + '|' + x[1]).join(' / ');
for (const calls of [1, 2, 3]) {
  let r = await cards([], calls, { narr: '森 灯里は鉛筆を取った。「希望」という言葉を紙に書いた。\n\n「読める？」\n\n岸 一葉は首を傾けた。', says: [['???', '希望'], ['森 灯里', '読める？']] });
  A(texts(r) === '森 灯里|読める？', 'NSQ1 r2 (' + calls + '): a word that is only written about (「希望」という言葉を紙に書いた) is not a card', texts(r));
  r = await cards([], calls, { narr: '岸 一葉は包みを受け取った。「ありがとう」という言葉が口をついて出た。', says: [['???', 'ありがとう']] });
  A(texts(r) === '???|ありがとう', 'NSQ1 r2 (' + calls + '): 「ありがとう」という言葉が口をついて出た = spoken, the card stays', texts(r));
  r = await cards([], calls, { narr: '森 灯里は「海」という言葉を知らなかった。\n\n「海」\n\n岸 一葉が指をさした。', says: [['岸 一葉', '海']] });
  A(texts(r) === '岸 一葉|海', 'NSQ1 r2 (' + calls + '): the same word as a spoken line and as a quoted term — the spoken line stays', texts(r));
  r = await cards([], calls, { narr: '「約束」という言葉を、岸 一葉は静かに口にした。', says: [['岸 一葉', '約束']], meta: [STRONG('岸 一葉')] });
  A(texts(r) === '岸 一葉|約束', 'NSQ1 r2 (' + calls + '): a card with a strong speaker tag (the model\'s say tag as is) stays on both sides', texts(r));
  r = await cards([], calls, { narr: '「約束」という言葉を、岸 一葉は静かに口にした。', says: [['???', '約束']] });
  A(texts(r) === '', 'NSQ1 r2 (' + calls + '): the same sentence without any speaker evidence is not a card', texts(r)); }
// LE3b: phone width — ☰ closed hides the contents of 調整 even while 調整 is open; ☰ open shows them; PC width is not touched; kill = before
async function le3(width, keys) {
  const p = await b.newPage({ viewport: { width, height: 780 } });
  await p.route('http://l3.test/**', r => r.fulfill({ contentType: 'text/html', body: '<meta charset="utf-8"><div id="topbar"><h1>◈ CHRONICLE</h1><button id="v527-home">🏠 ホーム</button><button id="v243-toggle">🎛 調整</button><button class="v292Dfix145-charlist-btn">👥 キャラ</button><button>⚙ 設定</button><span class="v243-foldable" id="fold1">画風</span><span class="v243-foldable" id="fold2">文体：良好</span></div>' }));
  await p.goto('http://l3.test/'); await p.evaluate((keys) => { for (const k of keys) localStorage.setItem(k, '1'); }, keys);
  await p.addScriptTag({ content: srcLE3 }); await p.waitForTimeout(80);
  const vis = () => p.evaluate(() => ['fold1', 'fold2', 'v243-toggle'].map(i => getComputedStyle(document.getElementById(i)).display !== 'none'));
  const closed = await vis(); await p.evaluate(() => window.__v292DfixLE3api.open()); const open = await vis(); await p.evaluate(() => window.__v292DfixLE3api.close()); const again = await vis();
  await p.close(); return { closed, open, again };
}
{ const r = await le3(390, []); A(r.closed.join() === 'false,false,false' && r.open.join() === 'true,true,true' && r.again.join() === 'false,false,false', 'LE3b phone: ☰ closed → the contents of 調整 are hidden too; ☰ open → shown; closed again → hidden', r); }
{ const r = await le3(390, ['v292DfixLE3bOff']); A(r.closed.join() === 'true,true,false' && r.again.join() === 'true,true,false', 'LE3b kill: as before (the contents stay in the bar)', r); }
{ const r = await le3(1100, []); A(r.closed.join() === 'true,true,true' && r.again.join() === 'true,true,true', 'LE3b PC width: nothing changes', r); }
await b.close();
console.log(fail ? 'FAIL cap2_browser ' + fail + '/' + n : 'OK cap2_browser ' + n + ' checks'); process.exit(fail ? 1 : 0);
