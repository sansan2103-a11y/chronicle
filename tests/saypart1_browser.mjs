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
    window.S = { cast: { hero: { name: '北見 ハル' }, npcs: [{ name: 'ユキ' }, { name: 'ナギ' }] }, turns: [
      /* t0: the case — full input + the two halves written by the model, an NPC repeating a part, and a new hero line */
      { inputType: 'SAY', playerText: FULL, narrative: 'ハルはユキの肩に手を置いた。「ユキだけに決めさせないよ。一緒に行こう。」ナギの方を向く。「ナギさん、通った先へ、台車を押して案内してくれる？」ナギは首を傾けた。「台車を押して？」ハルは頷いた。「頼む」',
        _convSays: [{ who: '北見 ハル', say: FULL }, { who: '北見 ハル', say: 'ユキだけに決めさせないよ。一緒に行こう。' }, { who: '北見 ハル', say: 'ナギさん、通った先へ、台車を押して案内してくれる？' }, { who: 'ナギ', say: '台車を押して？' }, { who: '北見 ハル', say: '頼む' }, { who: 'ユキ', say: '一緒に行こう' }] },
      /* t1: a DO turn — the hero says a part of last turn's line again: stays (not a SAY turn) */
      { inputType: 'DO', playerText: '台車の後ろを歩く', narrative: 'ハルは台車の後ろについた。「一緒に行こう」', _convSays: [{ who: '北見 ハル', say: '一緒に行こう。' }] },
      /* t2: a SAY turn whose first card is not the hero's (old data shape): nothing is skipped */
      { inputType: 'SAY', playerText: '待って。行かないで', narrative: 'ユキが振り向いた。「待って。行かないで」', _convSays: [{ who: 'ユキ', say: '待って。行かないで' }, { who: '北見 ハル', say: '行かないで' }] },
      /* t3: a SAY turn — a short hero piece (under 4 characters) stays; the whole line again (same length) is left to the existing rules */
      { inputType: 'SAY', playerText: 'うん、そうだね。戻ろう', narrative: 'ハルは息を吐いた。「うん」それから言った。「戻ろう」', _convSays: [{ who: '北見 ハル', say: 'うん、そうだね。戻ろう' }, { who: '北見 ハル', say: 'うん' }, { who: '北見 ハル', say: '戻ろう' }] }] };
  }, [off]);
  await p.addScriptTag({ content: src });
  const r = await p.evaluate(() => { const ns = window.__v292Dfix66; ns.repair(); ns.repair(); ns.repair();
    return { cards: [...document.querySelectorAll('#dialogue-stream .v292-dlg-card')].map(c => (c.querySelector('.dlg-name') || {}).textContent + '|' + c.querySelector('.dlg-text').textContent + '|t' + c.getAttribute('data-t66')), st: window.__v292DfixSAYPART1.status(), data: window.S.turns.map(t => t._convSays.length).join(',') }; });
  await p.close(); return r;
}
const on = await run(false), off = await run(true); await b.close();
const has = (r, s) => r.cards.some(x => x.indexOf(s) >= 0);
const okOn = on.cards.filter(x => /t0$/.test(x)).length === 4 && has(on, '案内してくれる？|t0') && !on.cards.some(x => /^北見 ハル\|ユキだけに決めさせないよ。一緒に行こう。\|t0$/.test(x)) && !on.cards.some(x => /^北見 ハル\|ナギさん、通った先へ、台車を押して案内してくれる？\|t0$/.test(x))
  && has(on, 'ナギ|台車を押して？|t0') && has(on, '北見 ハル|頼む|t0') && has(on, 'ユキ|一緒に行こう|t0') && has(on, '北見 ハル|一緒に行こう。|t1') && has(on, '北見 ハル|行かないで|t2') && has(on, '北見 ハル|うん|t3') && has(on, '北見 ハル|戻ろう|t3')
  && on.st.skipped >= 2 && on.data === '6,1,2,3';
const okOff = off.cards.filter(x => /t0$/.test(x)).length === 6 && off.st.skipped === 0 && off.st.off === true && off.data === '6,1,2,3';
console.log(okOn ? 'PASS SAYPART1: the two halves of the hero line are not shown again (full line + NPC echo + new hero line + another speaker stay); other turns untouched; saved cards unchanged' : 'FAIL SAYPART1 ' + JSON.stringify(on));
console.log(okOff ? 'PASS SAYPART1 kill: all 6 cards as before' : 'FAIL SAYPART1 kill ' + JSON.stringify(off));
process.exit(okOn && okOff ? 0 : 1);
