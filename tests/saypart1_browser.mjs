// SAYPART1: on a SAY turn the full input is the hero's first card; hero cards that are only a part of that same line are not shown again. Display only. Optional (needs Playwright).
import { createRequire } from 'module'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
let chromium; try { ({ chromium } = createRequire(process.env.PW_ROOT || import.meta.url)('playwright')); } catch (e) { console.log('SKIP: playwright is not installed'); process.exit(3); }
import fs from 'fs';
const src = fs.readFileSync(path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'v292Dfix66-renderhook-repair.js'), 'utf8');
const b = await chromium.launch();
async function run(off) {
  const p = await b.newPage();
  await p.route('http://sp1.test/**', r => r.fulfill({ contentType: 'text/html', body: '<meta charset="utf-8"><div id="dialogue-stream"></div>' }));
  await p.goto('http://sp1.test/');
  await p.evaluate(([off]) => { if (off) localStorage.setItem('v292DfixSAYPART1Off', '1'); else localStorage.removeItem('v292DfixSAYPART1Off');
    const FULL = 'ユキだけに決めさせないよ。一緒に行こう。ナギさん、通った先へ、台車を押して案内してくれる？';
    const M = (n, kinds) => Array.from({ length: n }, (_, k) => ({ sourceKind: (kinds && kinds[k]) || (k === 0 ? 'hero-utterance' : 'say-tag') }));
    const H = '北見 ハル';
    window.S = { cast: { hero: { name: H }, npcs: [{ name: 'ユキ' }, { name: 'ナギ' }] }, turns: [
      /* t0: the case — full input + the two halves written by the model, an NPC repeating a part, a new hero line, another speaker saying a part */
      { inputType: 'SAY', playerText: FULL, narrative: 'ハルはユキの肩に手を置いた。「ユキだけに決めさせないよ。一緒に行こう。」ナギの方を向く。「ナギさん、通った先へ、台車を押して案内してくれる？」ナギは首を傾けた。「台車を押して？」ハルは頷いた。「頼む」',
        _convSays: [{ who: H, say: FULL }, { who: H, say: 'ユキだけに決めさせないよ。一緒に行こう。' }, { who: H, say: 'ナギさん、通った先へ、台車を押して案内してくれる？' }, { who: 'ナギ', say: '台車を押して？' }, { who: H, say: '頼む' }, { who: 'ユキ', say: '一緒に行こう' }], _convSayMeta: M(6) },
      /* t1: a DO turn — stays */
      { inputType: 'DO', playerText: '台車の後ろを歩く', narrative: 'ハルは台車の後ろについた。「一緒に行こう」', _convSays: [{ who: H, say: '一緒に行こう。' }], _convSayMeta: M(1, ['say-tag']) },
      /* t2: SAY — the hero says ONE part again later in the turn (not a set that rebuilds the line): stays */
      { inputType: 'SAY', playerText: '待って。行かないで', narrative: 'ユキが振り向いた。ハルはもう一度言った。「行かないで」', _convSays: [{ who: H, say: '待って。行かないで' }, { who: 'ユキ', say: 'え？' }, { who: H, say: '行かないで' }], _convSayMeta: M(3) },
      /* t3: SAY — the halves rebuild the line, but one of them was fixed by hand: all stay */
      { inputType: 'SAY', playerText: 'うん、そうだね。戻ろう', narrative: 'ハルは息を吐いた。「うん、そうだね」それから言った。「戻ろう」', _convSays: [{ who: H, say: 'うん、そうだね。戻ろう' }, { who: H, say: 'うん、そうだね' }, { who: H, say: '戻ろう' }], _convSayMeta: M(3, ['hero-utterance', 'say-tag', 'manual']) },
      /* t4: SAY — the halves rebuild the line but the turn has no record of where its cards came from: all stay */
      { inputType: 'SAY', playerText: 'ここで待つ。先に行って', narrative: 'ハルは壁にもたれた。「ここで待つ」「先に行って」', _convSays: [{ who: H, say: 'ここで待つ。先に行って' }, { who: H, say: 'ここで待つ' }, { who: H, say: '先に行って' }] },
      /* t5: SAY — three short pieces rebuild the line: not shown again */
      { inputType: 'SAY', playerText: 'うん。行こう。今すぐ', narrative: 'ハルは頷いた。「うん」「行こう」「今すぐ」', _convSays: [{ who: H, say: 'うん。行こう。今すぐ' }, { who: H, say: 'うん' }, { who: H, say: '行こう' }, { who: H, say: '今すぐ' }], _convSayMeta: M(4) },
      /* t6: SAY — a card corrected by hand through the speaker-correction tool (protects) : all stay */
      { inputType: 'SAY', playerText: '鍵を貸して。すぐ返す', narrative: 'ハルは手を出した。「鍵を貸して」「すぐ返す」', _sfl: 1, _convSays: [{ who: H, say: '鍵を貸して。すぐ返す' }, { who: H, say: '鍵を貸して' }, { who: H, say: 'すぐ返す' }], _convSayMeta: M(3) }] };
    window.__v292DfixSFL1 = { protects: (t, ci) => !!(t && t._sfl && ci === 2) };
  }, [off]);
  await p.addScriptTag({ content: src });
  const r = await p.evaluate(() => { const ns = window.__v292Dfix66; ns.repair(); ns.repair(); ns.repair();
    return { cards: [...document.querySelectorAll('#dialogue-stream .v292-dlg-card')].map(c => (c.querySelector('.dlg-name') || {}).textContent + '|' + c.querySelector('.dlg-text').textContent + '|t' + c.getAttribute('data-t66')), st: window.__v292DfixSAYPART1.status(), data: window.S.turns.map(t => t._convSays.length).join(',') }; });
  await p.close(); return r;
}
const on = await run(false), off = await run(true); await b.close();
const has = (r, s) => r.cards.some(x => x.indexOf(s) >= 0), cnt = (r, t) => r.cards.filter(x => x.endsWith('|t' + t)).length;
const okOn = cnt(on, 0) === 4 && has(on, '案内してくれる？|t0') && !on.cards.some(x => /^北見 ハル\|ユキだけに決めさせないよ。一緒に行こう。\|t0$/.test(x)) && !on.cards.some(x => /^北見 ハル\|ナギさん、通った先へ、台車を押して案内してくれる？\|t0$/.test(x))
  && has(on, 'ナギ|台車を押して？|t0') && has(on, '北見 ハル|頼む|t0') && has(on, 'ユキ|一緒に行こう|t0') && cnt(on, 1) === 1 && cnt(on, 2) === 3 && has(on, '北見 ハル|行かないで|t2') && cnt(on, 3) === 3 && cnt(on, 4) === 3 && cnt(on, 5) === 1 && cnt(on, 6) === 3
  && on.st.skipped >= 5 && on.data === '6,1,3,3,3,4,3';
const okOff = cnt(off, 0) === 6 && cnt(off, 5) === 4 && off.st.skipped === 0 && off.st.off === true && off.data === '6,1,3,3,3,4,3';
console.log(okOn ? 'PASS SAYPART1: hero cards that together rebuild the input line are not shown again (2 halves, 3 pieces); a single repeated part, a hand-fixed card, a protected card and a turn without provenance stay; other speakers and saved cards unchanged' : 'FAIL SAYPART1 ' + JSON.stringify(on));
console.log(okOff ? 'PASS SAYPART1 kill: all cards as before' : 'FAIL SAYPART1 kill ' + JSON.stringify(off));
process.exit(okOn && okOff ? 0 : 1);
