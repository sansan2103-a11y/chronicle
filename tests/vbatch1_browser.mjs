// VBATCH1 in real browsers (Chromium and WebKit; optional, needs Playwright -> NOT registered in run_all.mjs).
// The real v292Dvault2-copygate.js runs alone in a page of a made-up https://*.pages.dev origin. EVERY request is answered by
// this script (the page, the script file, a fake /api/auth/me and /api/save) or aborted; nothing leaves this machine.
// Synthetic ids only, no keys, no real account.
// Checks (GPT #127-ZC gates 2 and 3):
//   A  10 ids, default, new Worker       -> one request of 10 per probe, as before
//   B  120 ids, kill key, new Worker      -> 50 / 50 / 20 per probe, as before
//   C  120 ids, default, new Worker      -> first probe 50 / 50 / 20, then ONE request of 120; hidden ids beyond the 50th stay refused
//   D  an old tab after a Worker rollback -> the short answer of the old Worker is NOT adopted; asked again 50 at a time
//   E  an incomplete answer and no repeat -> nothing adopted, the deny-list stays, authority is not renewed (fail-closed)
//   F  kill key                           -> 50 at a time again
// usage: node tests/vbatch1_browser.mjs [--only=chromium|webkit] [--json=out.json]      exit 0 = all passed, 1 = a check failed, 3 = Playwright missing
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..');
const args = process.argv.slice(2), opt = n => { const a = args.find(x => x.startsWith('--' + n + '=')); return a ? a.split('=').slice(1).join('=') : null; };
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch (e) { console.log('SKIP: playwright is not installed'); process.exit(3); }
const SRC = fs.readFileSync(path.join(root, 'v292Dvault2-copygate.js'), 'utf8');
const ORIGIN = 'https://vb-test.pages.dev';
const sid = i => 'sv' + String(i).padStart(8, '0');
const R = []; const A = (b, id, ok, d) => { R.push({ browser: b, id, ok: !!ok, d }); console.log((ok ? 'PASS ' : 'FAIL ') + b + ' ' + id + (d === undefined ? '' : ' | ' + JSON.stringify(d).slice(0, 260))); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), sorted = a => a.slice().sort();

async function scenario(browser, name, o) {
  /* o: { count, key, hidden[] } ; returns helpers bound to a fresh context */
  const server = { vb: true, cap: 1000, maxIds: undefined, judged: undefined, hidden: new Set(o.hidden || []), failSmall: false, calls: [], escaped: [] };
  const ctx = await browser.newContext();
  await ctx.route('**/*', async route => {
    const rq = route.request(), u = new URL(rq.url());
    if (u.origin !== ORIGIN) { server.escaped.push(rq.url()); return route.abort(); }
    if (u.pathname === '/' || u.pathname === '/index.html') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><title>vb</title><script src="/v292Dvault2-copygate.js"></script><body>vb</body>' });
    if (u.pathname === '/v292Dvault2-copygate.js') return route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: SRC });
    if (u.pathname === '/api/auth/me') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, accountId: 'acct-A', entitlement: 'owner', status: 'active' }) });
    if (u.pathname === '/api/save') {
      let b = null; try { b = JSON.parse(rq.postData() || 'null'); } catch (e) {}
      if (!b || b.op !== 'vault2visible' || !Array.isArray(b.ids)) return route.fulfill({ status: 400, contentType: 'application/json', body: '{"ok":false,"errorCode":"bad-op"}' });
      server.calls.push({ n: b.ids.length, ids: b.ids, expectAcct: b.expectAcct });
      if (server.failSmall && b.ids.length <= 50) return route.abort();
      const cap = server.cap, jd = b.ids.slice(0, cap);
      const out = { ok: true, hasVault: true, visible: jd.filter(x => !server.hidden.has(x)), acct: 'acct-A' };
      if (server.vb) { out.maxIds = server.maxIds === undefined ? cap : server.maxIds; out.judged = server.judged === undefined ? jd.length : server.judged; }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(out) });
    }
    return route.abort();
  });
  /* key: true = default (VBATCH1 on, nothing set); false = the kill key is set before the page loads */
  const seed = { rows: Array.from({ length: o.count }, (_, i) => ({ id: sid(i), title: 'story ' + i, updatedAt: '2026-12-01T00:00:00.000Z', turns: 3 })), key: !!o.key };
  await ctx.addInitScript(s => { try { if (!localStorage.getItem('__vb_seeded')) { localStorage.setItem('chr6_slots_meta', JSON.stringify(s.rows)); s.rows.forEach(r => localStorage.setItem('chr6_slot_' + r.id, '{"turns":[1]}')); if (!s.key) localStorage.setItem('v292DfixVBATCH1Off', '1'); localStorage.setItem('__vb_seeded', '1'); } } catch (e) {} }, seed);
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e && e.message || e)));
  await page.goto(ORIGIN + '/');
  await page.waitForFunction(() => window.__v292Dvault2CopyGate && window.__v292Dvault2CopyGate.status().effective === 'vault', null, { timeout: 20000 });
  const st = () => page.evaluate(() => { const s = window.__v292Dvault2CopyGate.status(); return { effective: s.effective, hidden: s.hidden.slice().sort(), vb: s.vb, answeredAt: s.answeredAt }; });
  const probe = async () => { const n0 = server.calls.length; await page.evaluate(() => window.__v292Dvault2CopyGate.refresh('test')); await page.waitForTimeout(150); return server.calls.slice(n0).map(c => c.n); };
  const write = id => page.evaluate(k => { try { localStorage.setItem(k, '{}'); return 'ok'; } catch (e) { return e && e.name; } }, 'chr6_snap_' + id + '_1790000000001');
  return { server, ctx, page, st, probe, write, errs, first: server.calls.map(c => c.n) };
}

for (const bname of ['chromium', 'webkit']) {
  if (opt('only') && opt('only') !== bname) continue;
  const browser = await pw[bname].launch();
  const P = (id, ok, d) => A(bname, id, ok, d);
  try {
    { const X = await scenario(browser, 'A', { count: 10, key: true, hidden: [sid(3)] }); const p2 = await X.probe(), p3 = await X.probe(), s = await X.st();
      P('A 10 件・既定・新 Worker: 毎回 10 件の要求 1 本（従来と同じ）', same(X.first, [10]) && same(p2, [10]) && same(p3, [10]) && same(s.hidden, [sid(3)]) && s.effective === 'vault' && s.vb.fallbacks === 0, { first: X.first, p2, cap: s.vb.cap });
      P('A 隠した物語の新しい鍵は書けない・見える物語は書ける', (await X.write(sid(3))) === 'SecurityError' && (await X.write(sid(4))) === 'ok');
      P('A ページのエラー 0・外への通信 0', X.errs.length === 0 && X.server.escaped.length === 0, { errs: X.errs.slice(0, 2), escaped: X.server.escaped.length }); await X.ctx.close(); }
    { const X = await scenario(browser, 'B', { count: 120, key: false, hidden: [sid(3), sid(70), sid(115)] }); const p2 = await X.probe(), s = await X.st();
      P('B 120 件・kill・新 Worker: 50 / 50 / 20（従来と同じ）', same(X.first, [50, 50, 20]) && same(p2, [50, 50, 20]) && s.vb.on === false && s.vb.cap === 50 && same(s.hidden, sorted([sid(3), sid(70), sid(115)])), { first: X.first, p2 }); await X.ctx.close(); }
    { const hid = [sid(3), sid(70), sid(115)];
      const X = await scenario(browser, 'C', { count: 120, key: true, hidden: hid }); const s1 = await X.st(), p2 = await X.probe(), s2 = await X.st();
      P('C 120 件・既定・新 Worker: 最初は 50 / 50 / 20、次から 120 件を 1 本', same(X.first, [50, 50, 20]) && s1.vb.cap === 1000 && same(p2, [120]) && s2.vb.lastReqs === 1, { first: X.first, p2, cap: s1.vb.cap });
      P('C 1 本にまとめても隠した集合は同じ（51 件目より後ろを含む）', same(s2.hidden, sorted(hid)) && s2.effective === 'vault' && s2.vb.fallbacks === 0, { hidden: s2.hidden.length });
      P('C 51 件目より後ろの隠した物語は書けない・隣の見える物語は書ける', (await X.write(sid(70))) === 'SecurityError' && (await X.write(sid(115))) === 'SecurityError' && (await X.write(sid(71))) === 'ok');
      const same120 = same(X.server.calls[3].ids, X.server.calls.slice(0, 3).flatMap(c => c.ids)) && X.server.calls[3].expectAcct === X.server.calls[0].expectAcct;
      P('C まとめた要求の id と順序・アカウントの欄は 50 件ずつのときと同じ', same120);
      /* D: this tab has learned 1000; the Worker is rolled back; meanwhile a story was hidden elsewhere */
      X.server.vb = false; X.server.cap = 50; X.server.hidden.add(sid(60));
      const pD = await X.probe(), sD = await X.st();
      P('D 学習済みの古いタブ × 戻した Worker: 120 件の短い答えは採用せず、その場で 50 / 50 / 20 で聞き直す', same(pD, [120, 50, 50, 20]) && sD.vb.cap === 50 && sD.vb.fallbacks === 1, { pD, cap: sD.vb.cap, fb: sD.vb.fallbacks });
      P('D 結果は完全な答え（51 件目より後ろが「隠した」に化けない・新しく隠した 1 件は反映）', same(sD.hidden, sorted(hid.concat([sid(60)]))) && sD.effective === 'vault' && (await X.write(sid(61))) === 'ok' && (await X.write(sid(60))) === 'SecurityError', { hidden: sD.hidden.length });
      const pD2 = await X.probe(); P('D その後は 50 件ずつのまま', same(pD2, [50, 50, 20]), { pD2 });
      /* F: new Worker again -> learned again; then kill */
      X.server.vb = true; X.server.cap = 1000; await X.probe(); const pF0 = await X.probe();
      await X.page.evaluate(() => localStorage.setItem('v292DfixVBATCH1Off', '1')); const pF = await X.probe(), sF = await X.st();
      P('F kill: まとめていた状態（1 本）から、次の確認で 50 / 50 / 20 に戻る', same(pF0, [120]) && same(pF, [50, 50, 20]) && sF.vb.on === false && sF.vb.cap === 50, { pF0, pF });
      P('C〜F ページのエラー 0・外への通信 0', X.errs.length === 0 && X.server.escaped.length === 0, { errs: X.errs.slice(0, 2) }); await X.ctx.close(); }
    { /* E: an incomplete answer (cap advertised 1000, only 100 judged) and the 50-at-a-time repeat fails */
      const X = await scenario(browser, 'E', { count: 120, key: true, hidden: [sid(3)] }); await X.probe(); const s0 = await X.st();
      X.server.cap = 100; X.server.maxIds = 1000; X.server.failSmall = true; X.server.hidden.delete(sid(3)); X.server.hidden.add(sid(110));
      const pE = await X.probe(), sE = await X.st();
      P('E 不完全な答え（120 件中 100 件だけ判定）＋聞き直しが失敗: 何も採用しない（権威を更新しない・隠した集合は前のまま）', pE[0] === 120 && sE.answeredAt === s0.answeredAt && same(sE.hidden, [sid(3)]) && sE.vb.fallbacks === 1, { pE, hidden: sE.hidden });
      P('E 不完全な答えが「見える」と言った物語も、採用していないので書けないまま', (await X.write(sid(3))) === 'SecurityError');
      X.server.failSmall = false; X.server.cap = 1000; X.server.maxIds = undefined; const pE2 = await X.probe(), sE2 = await X.st();
      P('E 完全な答えが届けば回復（判定されなかった 110 番目は「隠した」として反映）', same(pE2, [50, 50, 20]) && same(sE2.hidden, [sid(110)]) && sE2.effective === 'vault' && (await X.write(sid(110))) === 'SecurityError', { pE2, hidden: sE2.hidden });
      P('E ページのエラー 0・外への通信 0', X.errs.length === 0 && X.server.escaped.length === 0, { errs: X.errs.slice(0, 2) }); await X.ctx.close(); }
  } catch (e) { P('実行中の例外', false, String(e && e.stack || e).slice(0, 300)); }
  await browser.close();
}
const pass = R.filter(x => x.ok).length, fail = R.length - pass;
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify({ pass, fail, results: R }, null, 1));
console.log('\n' + pass + ' PASS / ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
