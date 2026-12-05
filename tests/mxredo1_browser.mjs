// MXREDO1: the 「🎨 作り直す」 button of a figure that has an automatic picture, and its panel (candidate → choose → go back). Stubs only: no network. Optional (needs Playwright).
import { createRequire } from 'module'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import fs from 'fs';
let chromium; try { ({ chromium } = createRequire(process.env.PW_ROOT || import.meta.url)('playwright')); } catch (e) { console.log('SKIP: playwright is not installed'); process.exit(3); }
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(root, 'v292DfixMXREDO1-redo.js'), 'utf8');
const b = await chromium.launch(); let fail = 0, n = 0;
const A = (c, m, d) => { n++; if (!c) { fail++; console.log('FAIL ' + m + (d !== undefined ? ' | ' + JSON.stringify(d).slice(0, 400) : '')); } };
const XID = 'ch_mx' + 'A'.repeat(22), XID2 = 'ch_mx' + 'B'.repeat(22);
async function page(keys, srv) {
  const p = await b.newPage({ viewport: { width: 390, height: 780 } });
  await p.route('http://mx.test/**', r => r.fulfill({ contentType: 'text/html', body: '<meta charset="utf-8"><div id="list" class="v292Dfix145-modal" style="position:fixed;inset:0;z-index:2147483647;background:#223;overflow:auto"><div class="v292Dfix145-card" data-name="白鈴" style="display:flex"><img data-av2="extra"><div>白鈴</div></div><div class="v292Dfix145-card" data-name="佐伯" style="display:flex"><div>佐伯</div></div><div class="v292Dfix145-card" data-name="縫灯" style="display:flex"><div>縫灯</div></div></div>' }));
  await p.goto('http://mx.test/');
  await p.evaluate(([keys, srv, XID, XID2]) => { for (const k in keys) localStorage.setItem(k, keys[k]);
    const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), c => c.charCodeAt(0)).buffer;
    const S = window.__srv = Object.assign({ cur: { asset_id: 'as_first0001', rev: 1 }, used: 0, n: 0, calls: [], relist: 0, reads: [], mode: '', all: ['as_first0001'], was: {} }, srv || {});
    window.__v292Dfix697 = { status: () => ({ storyId: 's1' }),
      assetV2Read: (op, a, cb) => { S.reads.push(a.asset_id); setTimeout(() => cb({ status: 200, bytes: PNG, type: 'image/png' }), 5); },
      assetV2Mx: (op, a, cb) => { S.calls.push(JSON.parse(JSON.stringify(Object.assign({ op }, a)))); const left = () => ({ extra: Math.max(0, 3 - S.used), acct: Math.max(0, 10 - S.used) });
        setTimeout(() => {
          if (op !== 'portrait.mx_redo' || a.story_id !== 's1' || a.extra_id !== XID) return cb({ status: 404, j: { errorCode: 'NOT_FOUND' } });
          if (S.mode === 'off') return cb({ status: 501, j: { errorCode: 'MX_REDO_OFF' } });
          if (S.mode === 'claimed') return cb({ status: 409, j: { errorCode: 'MX_REDO_CLAIMED' } });
          if (a.peek) return cb({ status: 200, j: { status: 'PEEK', current: S.cur, left: left(), others: S.all.filter(x => x !== S.cur.asset_id).reverse().map(x => ({ asset_id: x, was: S.was[x] ? 'USED' : 'CANDIDATE' })) } });
          if (a.adopt) { if (a.expected_rev !== S.cur.rev) return cb({ status: 409, j: { errorCode: 'POINTER_CONFLICT' } }); if (S.all.indexOf(a.adopt) < 0) return cb({ status: 404, j: { errorCode: 'NOT_FOUND' } }); S.was[S.cur.asset_id] = 1; S.cur = { asset_id: a.adopt, rev: S.cur.rev + 1 }; return cb({ status: 200, j: { pointer: S.cur } }); }
          if (S.mode === 'budget') return cb({ status: 402, j: { errorCode: 'BUDGET' } });
          if (S.mode === 'flight') return cb({ status: 200, j: { status: 'IN_FLIGHT' } });
          if (S.used >= 3) return cb({ status: 429, j: { errorCode: 'MX_CAP', cap: 'redoPerExtraDay' } });
          S.used++; S.n++; S.all.push('as_cand000' + S.n); cb({ status: 200, j: { status: 'CANDIDATE_CREATED', candidate: 'as_cand000' + S.n, current: S.cur, left: left() } });
        }, 10); } };
    window.__v292DfixMIDICON = { extraFor: (id, name) => id !== 's1' ? null : name === '白鈴' ? { extra_id: XID, asset_id: S.cur.asset_id } : name === '縫灯' ? { extra_id: XID2, asset_id: 'as_x', claimed_by: 'ch_reg' } : null, relist: (cb) => { S.relist++; cb && cb({}, null); } };
  }, [keys, srv || null, XID, XID2]);
  await p.addScriptTag({ content: src });
  return p;
}
const T = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent : null; }, sel);
const vis = (p, key) => p.evaluate((k) => { const e = document.querySelector('[data-mxredo="' + k + '"]'); return !!e && e.style.display !== 'none'; }, key);
const sweep = (p) => p.evaluate(() => window.__v292DfixMXREDO1.__t.sweep());
const wait = (p, ms) => p.waitForTimeout(ms);
// 1) default: no button, nothing called
{ const p = await page({}); await sweep(p);
  A(await p.evaluate(() => document.querySelectorAll('[data-mxredo-btn]').length) === 0 && await p.evaluate(() => window.__srv.calls.length) === 0 && await p.evaluate(() => window.__v292DfixMXREDO1.on()) === false, 'default OFF: no button, no request'); await p.close(); }
// 2) the key ON: one button, on the unregistered figure that has an automatic picture and is not inherited
{ const p = await page({ v292DfixMXREDO1On: '1' }); await sweep(p); await sweep(p);
  const info = await p.evaluate(() => [...document.querySelectorAll('.v292Dfix145-card')].map(c => [c.getAttribute('data-name'), c.querySelectorAll('[data-mxredo-btn]').length]));
  A(JSON.stringify(info) === JSON.stringify([['白鈴', 1], ['佐伯', 0], ['縫灯', 0]]), 'ON: the button only on the figure with an automatic picture (not on a registered one, not on an inherited one); a second sweep adds nothing', info);
  A(await p.evaluate(() => window.__srv.calls.length) === 0, 'showing the button sends nothing');
  await p.click('[data-mxredo-btn]'); await wait(p, 120);
  A(await p.evaluate(() => !!document.querySelector('[data-mxredo-panel]')) && /残り 3 回/.test(await T(p, '[data-mxredo-panel]')) && /白鈴（自動アイコン）/.test(await T(p, '[data-mxredo-panel]')), 'the panel: the name and 「残り 3 回」 (peek)', await T(p, '[data-mxredo-panel]'));
  A(JSON.stringify(await p.evaluate(() => window.__srv.calls)) === JSON.stringify([{ op: 'portrait.mx_redo', story_id: 's1', extra_id: XID, peek: true }]) && await p.evaluate(() => window.__srv.reads.join()) === 'as_first0001' && await p.evaluate(() => getComputedStyle(document.querySelector('[data-mxredo-strip]')).display) === 'none', 'opening = one read-only request (ids only) + the current picture; no strip while there is no other picture');
  A(await vis(p, 'make') && !(await vis(p, 'use')) && !(await vis(p, 'keep')) && !(await vis(p, 'back')), 'before making: only 「新しい絵を作る」');
  A(await p.evaluate(() => { const pn = document.querySelector('[data-mxredo-panel]'), e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return !!e && pn.contains(e); }), 'the panel is drawn ON TOP of the character list (which sits at the highest z-index)');
  A(/利用料/.test(await T(p, '[data-mxredo-panel]')), 'the cost note is shown before making');
  await p.click('[data-mxredo="make"]'); await wait(p, 120);
  A(await vis(p, 'use') && await vis(p, 'keep') && /残り 2 回/.test(await T(p, '[data-mxredo-panel]')) && await p.evaluate(() => window.__v292DfixMXREDO1.status().panel.cand) === 'as_cand0001' && await p.evaluate(() => window.__srv.cur.asset_id) === 'as_first0001', 'made: the candidate beside the current picture, 「残り 2 回」, the picture in use is unchanged');
  A(await p.evaluate(() => document.querySelectorAll('[data-mxredo-panel] img').length) === 3 && await p.evaluate(() => document.querySelectorAll('[data-mxredo-other]').length) === 1, 'both pictures are shown, and the new one is also in the strip of other pictures');
  await p.click('[data-mxredo="use"]'); await wait(p, 120);
  const c3 = await p.evaluate(() => window.__srv.calls.filter(c => !c.peek)[1]);
  A(JSON.stringify(c3) === JSON.stringify({ op: 'portrait.mx_redo', story_id: 's1', extra_id: XID, adopt: 'as_cand0001', expected_rev: 1 }) && await p.evaluate(() => window.__srv.cur.asset_id) === 'as_cand0001' && await p.evaluate(() => window.__srv.relist) === 1 && await vis(p, 'back') && !(await vis(p, 'use')), '「この絵にする」: adopt with the rev, the list is read once more, 「元に戻す」 appears', c3);
  await p.click('[data-mxredo="back"]'); await wait(p, 120);
  A(await p.evaluate(() => window.__srv.cur.asset_id) === 'as_first0001' && await p.evaluate(() => window.__srv.cur.rev) === 3 && await p.evaluate(() => window.__srv.relist) === 2 && !(await vis(p, 'back')), '「元に戻す」: the first picture again (rev 3)');
  await p.click('[data-mxredo="make"]'); await wait(p, 120); await p.click('[data-mxredo="keep"]'); await wait(p, 60);
  A(await p.evaluate(() => window.__srv.cur.asset_id) === 'as_first0001' && !(await vis(p, 'use')) && await p.evaluate(() => window.__srv.calls.filter(c => c.adopt).length) === 2, '「元のまま」: nothing is sent, the picture stays');
  await p.click('[data-mxredo="make"]'); await wait(p, 120);
  A(/残り 0 回/.test(await T(p, '[data-mxredo-panel]')) && await p.evaluate(() => document.querySelector('[data-mxredo="make"]').disabled) === true && await vis(p, 'use'), 'the third one: 「残り 0 回」, no more making, choosing still possible');
  await p.click('[data-mxredo="use"]'); await wait(p, 120);
  A(await p.evaluate(() => window.__srv.cur.asset_id) === 'as_cand0003', 'choosing the last candidate works at the cap');
  await p.click('[aria-label="閉じる"]'); A(await p.evaluate(() => !document.querySelector('[data-mxredo-panel]')), 'closed');
  await p.evaluate(() => localStorage.setItem('v292DfixMXREDO1Off', '1')); await sweep(p);
  A(await p.evaluate(() => document.querySelectorAll('[data-mxredo-btn]').length) === 0, 'kill: the button goes away'); await p.close(); }
// 3) refusals: a message, no picture change
for (const [mode, re] of [['off', /今は使えません/], ['claimed', /登録キャラに引き継がれています/]]) { const p = await page({ v292DfixMXREDO1On: '1' }, { mode }); await sweep(p); await p.click('[data-mxredo-btn]'); await wait(p, 120);
  A(re.test(await T(p, '[data-mxredo-msg]')) && await p.evaluate(() => document.querySelector('[data-mxredo="make"]').disabled) === true, mode + ': the message, making is not offered', await T(p, '[data-mxredo-msg]')); await p.close(); }
for (const [mode, re] of [['budget', /今月の利用上限/], ['flight', /いま別の絵を作っています/]]) { const p = await page({ v292DfixMXREDO1On: '1' }); await sweep(p); await p.click('[data-mxredo-btn]'); await wait(p, 120);
  await p.evaluate((m) => { window.__srv.mode = m; }, mode); await p.click('[data-mxredo="make"]'); await wait(p, 120);
  A(re.test(await T(p, '[data-mxredo-msg]')) && !(await vis(p, 'use')) && await p.evaluate(() => window.__srv.cur.asset_id) === 'as_first0001', mode + ': the message, no candidate, the picture stays', await T(p, '[data-mxredo-msg]')); await p.close(); }
// 3b) reopened after a reload: the pictures made before and the one used before are offered again (from the server), and can be chosen
{ const p = await page({ v292DfixMXREDO1On: '1' }, { cur: { asset_id: 'as_cand0001', rev: 2 }, all: ['as_first0001', 'as_cand0001', 'as_cand0002'], was: { as_first0001: 1 }, used: 2, n: 2 }); await sweep(p); await p.click('[data-mxredo-btn]'); await wait(p, 200);
  const th = await p.evaluate(() => [...document.querySelectorAll('[data-mxredo-other]')].map(e => [e.getAttribute('data-mxredo-other'), e.textContent]));
  A(JSON.stringify(th) === JSON.stringify([['as_cand0002', '候補'], ['as_first0001', '前の絵']]) && /残り 1 回/.test(await T(p, '[data-mxredo-panel]')) && !(await vis(p, 'use')), 'after a reload: the strip shows the unused candidate and the picture used before', th);
  await p.click('[data-mxredo-other="as_first0001"]'); await wait(p, 80);
  A(await vis(p, 'use') && await vis(p, 'keep') && /選んだ絵/.test(await T(p, '[data-mxredo-panel]')), 'a picture of the strip is put on the right, with 「この絵にする／元のまま」');
  await p.click('[data-mxredo="use"]'); await wait(p, 200);
  const th2 = await p.evaluate(() => [...document.querySelectorAll('[data-mxredo-other]')].map(e => [e.getAttribute('data-mxredo-other'), e.textContent]));
  A(await p.evaluate(() => window.__srv.cur.asset_id) === 'as_first0001' && await p.evaluate(() => window.__srv.cur.rev) === 3 && JSON.stringify(th2) === JSON.stringify([['as_cand0002', '候補'], ['as_cand0001', '前の絵']]), 'going back to the first picture after a reload; the strip is refreshed from the server', th2); await p.close(); }
// 4) nothing is written to localStorage by the module
{ const p = await page({ v292DfixMXREDO1On: '1' }); await sweep(p); await p.click('[data-mxredo-btn]'); await wait(p, 120); await p.click('[data-mxredo="make"]'); await wait(p, 120);
  A(JSON.stringify(await p.evaluate(() => Object.keys(localStorage).sort())) === JSON.stringify(['v292DfixMXREDO1On']), 'localStorage: only the test key'); await p.close(); }
await b.close();
console.log(fail ? ('FAIL mxredo1_browser ' + fail + '/' + n) : ('OK mxredo1_browser ' + n + ' checks')); process.exit(fail ? 1 : 0);
