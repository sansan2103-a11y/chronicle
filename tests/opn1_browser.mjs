// OPN1 (2026-12-06, GPT #OPEN1-2 B'): in the opening turn only, an untagged line that fell to the hero's card although the hero has not been
// named anywhere before it becomes '???'. Synthetic text. Optional (needs Playwright). Loads SPKCHK1 + SPKQ1 only and calls the pure analyze().
import { createRequire } from 'module'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import fs from 'fs';
let chromium; try { ({ chromium } = createRequire(process.env.PW_ROOT || import.meta.url)('playwright')); } catch (e) { console.log('SKIP: playwright is not installed'); process.exit(3); }
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const chk = fs.readdirSync(root).find(f => /^v292DfixSPKCHK1.*\.js$/.test(f));
const b = await chromium.launch(); let fail = 0, n = 0;
const A = (c, m, d) => { n++; if (!c) { fail++; console.log('FAIL ' + m + (d !== undefined ? ' | ' + JSON.stringify(d).slice(0, 400) : '')); } };
async function run(keys) {
  const p = await b.newPage(); await p.route('http://o1.test/**', r => r.fulfill({ contentType: 'text/html', body: '<meta charset="utf-8">' })); await p.goto('http://o1.test/');
  await p.evaluate((keys) => { for (const k of keys) localStorage.setItem(k, '1'); }, keys);
  await p.addScriptTag({ content: fs.readFileSync(path.join(root, chk), 'utf8') }); await p.addScriptTag({ content: fs.readFileSync(path.join(root, 'v292DfixSPKQ1-speaker-unknown.js'), 'utf8') });
  const r = await p.evaluate(() => { const Q = window.__v292DfixSPKQ1, cast = ['東 澄', '森 灯里', '岸 一葉'], hero = '東 澄';
    const OP = '物語の幕開け。港の倉庫街の景色と空気を遠景から描き、ゆっくり東 澄のいる場面へズームインする（冒頭から東 澄を出さなくてよい）';
    const one = (narr, say, kind, inp, who) => { const r = Q.analyze(narr, [{ who: who || hero, say }], [{ sourceKind: kind, tagMappingConfidence: kind === 'say-tag' ? 'exact' : 'none', speakerRevision: 0 }], cast, hero, inp); return r[0].act + ':' + r[0].why; };
    const open = { text: OP + '\n台詞は最初の一言から必ず <say who="名前">…</say> で書く。', type: 'STORY', first: true }, N = '倉庫街は静かだった。\n\n「……え、ここ入るの？」\n\n';
    return { ver: Q.ver,
      cleftAfter: one(N + 'と声を上げたのは森 灯里だった。', '……え、ここ入るの？', 'bare-inferred', open),
      nameAfter: one(N + '小柄な女が言った。森灯里だ。', '……え、ここ入るの？', 'bare-inferred', open),
      cleftBefore: one('錆びた扉に手をかけているのは岸一葉だった。全身で押している。\n\n「うそ……開かない」\n\n息を吐いて手を離すと、扉は少しだけ戻った。', 'うそ……開かない', 'harvest', open),
      oldText: one(N + '誰も答えない。', '……え、ここ入るの？', 'bare-inferred', { text: OP, type: 'STORY', first: true }),
      namedBefore: one('東 澄は足を止めた。\n\n「静かだね」\n\n風が吹いた。', '静かだね', 'bare-inferred', open),
      givenNameBefore: one('澄は足を止めた。\n\n「静かだね」\n\n風が吹いた。', '静かだね', 'bare-inferred', open),
      calledBefore: one('倉庫街は静かだった。\n\n「澄、どう思う？」\n\n岸 一葉が振り返る。\n\n「静かだね」\n\n風が吹いた。', '静かだね', 'bare-inferred', open),
      saysAfter: one('倉庫街は静かだった。\n\n「静かだね」\n\nと東 澄は言った。', '静かだね', 'bare-inferred', open),
      sayTag: one(N + '誰も答えない。', '……え、ここ入るの？', 'say-tag', open),
      npcCard: one(N + '誰も答えない。', '……え、ここ入るの？', 'bare-inferred', open, '森 灯里'),
      notFirst: one(N + 'と声を上げたのは森 灯里だった。', '……え、ここ入るの？', 'bare-inferred', { text: open.text, type: 'STORY', first: false }),
      noFirstFlag: one(N + 'と声を上げたのは森 灯里だった。', '……え、ここ入るの？', 'bare-inferred', { text: open.text, type: 'STORY' }),
      handStory: one(N + 'と声を上げたのは森 灯里だった。', '……え、ここ入るの？', 'bare-inferred', { text: '倉庫の奥を描写する', type: 'STORY', first: true }),
      doTurn: one('扉は重かった。片手で押す。\n\n「開いた」\n\n埃が舞う。', '開いた', 'bare-inferred', { text: '扉を開ける', type: 'DO', first: true }) }; });
  await p.close(); return r;
}
const on = await run([]), off = await run(['v292DfixOPN1Off']), U = 'unknown:OPN1-opening-hero-unnamed';
A(on.cleftAfter === U && on.nameAfter === U && on.cleftBefore === U && on.oldText === U, 'opening, untagged, the hero not named before the line → ??? (4 shapes; also the opening text without the added line)', on);
A(/^keep:/.test(on.namedBefore) && /^keep:/.test(on.givenNameBefore) && /^keep:/.test(on.calledBefore), 'the hero named (full name / given name / called by someone) before the line → the hero\'s card stays', on);
A(/^keep:/.test(on.saysAfter), 'the hero named in the sentence right after the line (「…」と〈主人公〉は言った) → the hero\'s card stays', on.saysAfter);
A(on.sayTag === 'keep:not-bare' && /^keep:/.test(on.npcCard), 'a tagged card and another person\'s card are not touched', [on.sayTag, on.npcCard]);
A(/^keep:/.test(on.notFirst) && /^keep:/.test(on.noFirstFlag) && /^keep:/.test(on.handStory) && /^keep:/.test(on.doTurn), 'not the first turn / a STORY the player typed / a DO turn → not touched', on);
A(['cleftAfter', 'nameAfter', 'cleftBefore', 'oldText'].every(k => /^keep:/.test(off[k])), 'kill v292DfixOPN1Off: as before', off);
await b.close(); console.log(fail ? 'FAIL opn1_browser ' + fail + '/' + n : 'OK opn1_browser ' + n + ' checks'); process.exit(fail ? 1 : 0);
