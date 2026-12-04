// LP1b/LP1c (水守町 長期プレイ): the same short line in different turns gets one card per turn; each card's beat comes from its own turn. Optional (needs Playwright).
import { createRequire } from 'module'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
let chromium; try { ({ chromium } = createRequire(process.env.PW_ROOT || import.meta.url)('playwright')); } catch (e) { console.log('SKIP: playwright is not installed'); process.exit(3); }
import fs from 'fs';
const src = fs.readFileSync(path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'v292Dfix66-renderhook-repair.js'),'utf8');
const b = await chromium.launch(); 
async function run(off, live, undo){
  const p = await b.newPage();
  await p.route('http://lp1.test/**', r => r.fulfill({ contentType: 'text/html', body: '<meta charset="utf-8"><div id="dialogue-stream"></div>' }));
  await p.goto('http://lp1.test/'); if (live) await p.evaluate(() => { window.__live = 1; }); if (undo) await p.evaluate(() => { window.__undo = 1; });
  await p.evaluate(([off])=>{ if(off){localStorage.setItem('v292DfixLP1bOff','1');localStorage.setItem('v292DfixLP1cOff','1');} else {localStorage.removeItem('v292DfixLP1bOff');localStorage.removeItem('v292DfixLP1cOff');}
    window.S={cast:{hero:{name:'篠原 澪'},npcs:[{name:'柊 真白'},{name:'美優'}]},turns:[
      {narrative:'真白は左足を床から浮かせたまま体重を澪に預け直す。「……うん」と真白が頷いた。',_convSays:[{who:'柊 真白',say:'……うん'}]},
      {narrative:'美優が台車の取っ手を握った。「……うん」',_convSays:[{who:'美優',say:'……うん'}]},
      {narrative:'廊下は暗い。',_convSays:[]},
      {narrative:'美優は小さく手を振った。「……うん」',_convSays:[{who:'美優',say:'……うん'}]},
      {narrative:'真白「……平気」と言って笑った。',_convSays:[{who:'柊 真白',say:'……平気'}]},
      {narrative:'真白は包帯を見下ろした。「……平気」',_convSays:[{who:'柊 真白',say:'……平気'}]},
      {narrative:'美優は台車の横で言った。「だから、鏡の話なんか出さなきゃよかったんだよ」',_convSays:[{who:'美優',say:'だから、鏡の話なんか出さなきゃよかったんだよ'}]},
      {narrative:'美優はもう一度くり返した。「だから、鏡の話なんか出さなきゃよかったんだよ」',_convSays:[{who:'美優',say:'だから、鏡の話なんか出さなきゃよかったんだよ'}]}]};
    if (window.__live) { const st = document.getElementById('dialogue-stream'); st.innerHTML = '<div class="v292-dlg-card" id="live1"><div class="dlg-body"><div class="dlg-name">柊 真白</div><div class="dlg-text">……平気</div></div></div>'; } },[off]);
  await p.addScriptTag({content: src});
  const r = await p.evaluate(()=>{ const ns=window.__v292Dfix66; ns.repair(); ns.repair(); ns.repair();
    if (window.__live) { const c = document.getElementById('live1'); return [c && c.querySelector('.dlg-beat') ? 'beat' : 'nobeat']; }
    if (window.__undo) { const n0 = document.querySelectorAll('#dialogue-stream .v292-dlg-card').length; const t = window.S.turns.pop(); ns.repair(); const n1 = document.querySelectorAll('#dialogue-stream .v292-dlg-card').length; window.S.turns.push(t); ns.repair(); ns.repair(); const n2 = document.querySelectorAll('#dialogue-stream .v292-dlg-card').length; return [n0, n1, n2]; }
    return [...document.querySelectorAll('#dialogue-stream .v292-dlg-card')].map(c=>(c.querySelector('.dlg-name')||{}).textContent+'|'+c.querySelector('.dlg-text').textContent+'|'+((c.querySelector('.dlg-beat')||{}).textContent||'')+'|t'+c.getAttribute('data-t66')); });
  await p.close(); return r;
}
const on = await run(false), off = await run(true), liveOn = await run(false, true), liveOff = await run(true, true), undo = await run(false, false, true); await b.close();
const want = ['柊 真白|……うん|と真白が頷いた。|t0','美優|……うん|台車の取っ手を握った。|t1','美優|……うん|小さく手を振った。|t3','柊 真白|……平気|と言って笑った。|t4','柊 真白|……平気|真白は包帯を見下ろした。|t5',
  '美優|だから、鏡の話なんか出さなきゃよかったんだよ|台車の横で言った。|t6','美優|だから、鏡の話なんか出さなきゃよかったんだよ|もう一度くり返した。|t7'];
const okOn = JSON.stringify(on) === JSON.stringify(want), okOff = off.length === 4;
console.log(okOn ? 'PASS LP1b/c: 7 cards, one per turn (also the same long line in two turns running), beats from their own turn (3 repairs = same cards)' : 'FAIL LP1b/c ' + JSON.stringify(on));
console.log(okOff ? 'PASS LP1b/c kill: the old 4 cards' : 'FAIL LP1b/c kill ' + JSON.stringify(off));
const okLive = liveOn[0] === 'nobeat' && liveOff[0] === 'beat';
console.log(okLive ? 'PASS LP1c r2: a card whose turn is unknown and whose line occurs in several turns gets no beat (kill: ' + liveOff[0] + ')' : 'FAIL LP1c r2 ' + JSON.stringify([liveOn, liveOff]));
const okUndo = JSON.stringify(undo) === '[7,7,7]';
console.log(okUndo ? 'PASS LP1b: a turn taken back and played again with the same line = no missing and no extra card' : 'FAIL LP1b undo ' + JSON.stringify(undo));
process.exit(okOn && okOff && okLive && okUndo ? 0 : 1);
