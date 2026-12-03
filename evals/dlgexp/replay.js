/* dlgexp replay.js — paste into the DevTools console of a logged-in Chronicle production page (same origin as the app, e.g. the Pages origin).
 * It POSTs each captured generation body to the same endpoint the app uses for story generation, with the same headers the app sends
 * (Content-Type: application/json, x-chronicle-csrf: 1; auth = the HttpOnly session cookie via credentials:'include'). No secrets are embedded.
 *
 *   const out = await replay(BUNDLE, { gapMs: 4000, reps: 1 });   // BUNDLE = contents of req/bundle.json  ({ "dlg-01.A": {...body...}, ... })
 *   copy(JSON.stringify(out));                                     // then save as outputs.json and run: node judge_prep.mjs outputs.json <outdir>
 *
 * Notes
 *  - Endpoint '/api/openrouter.ai' is what the app sends to on the Pages origin (fix247 rewrites openrouter → <worker>/openrouter.ai, fix893 rewrites
 *    the Worker URL → same-origin /api/openrouter.ai). On the github.io origin the app calls the Worker directly instead — use the Pages origin.
 *  - The body is sent byte-for-byte as captured EXCEPT two routing fields the Worker strips before the provider sees anything:
 *      chrStoryId   → '__none__' (these are synthetic bodies, not derived from a stored story; the Worker's Vault gate admits '__none__')
 *      chrExpectAcct→ the account of THIS page's session (read from the non-secret marker localStorage.v292Dfix837_sess.acct; override with opts.acct)
 *    Without a matching chrExpectAcct the Worker refuses (409 VAULT2_PRINCIPAL_MISMATCH); without the field at all it may answer CLIENT_UPDATE_REQUIRED.
 *  - By default it uses a pristine fetch from a same-origin about:blank iframe, so the page's ~20 fetch wrappers (which match URLs containing
 *    'openrouter.ai' and can rewrite bodies / max_tokens) do NOT touch the body a second time. opts.pageFetch=true uses window.fetch instead.
 *  - Each call is a real paid generation. Order is interleaved per repetition (A,B,C,A,B,C…) so drift affects arms equally.
 */
async function replay(bodies, opts) {
  opts = opts || {};
  const gapMs = opts.gapMs == null ? 4000 : +opts.gapMs, reps = Math.max(1, +opts.reps || 1);
  const endpoint = location.origin + (opts.endpoint || '/api/openrouter.ai');
  let acct = opts.acct || null;
  if (!acct) { try { acct = (JSON.parse(localStorage.getItem('v292Dfix837_sess') || 'null') || {}).acct || null; } catch (e) {} }
  if (!acct) throw new Error('replay: no account marker on this page (log in first, or pass opts.acct)');
  let F = window.fetch.bind(window), ifr = null;
  if (!opts.pageFetch) { ifr = document.createElement('iframe'); ifr.style.display = 'none'; ifr.src = 'about:blank'; document.body.appendChild(ifr); F = ifr.contentWindow.fetch.bind(ifr.contentWindow); }
  const items = Array.isArray(bodies) ? bodies.map((x, i) => ({ name: x.name || ('#' + i), body: x.body })) : Object.keys(bodies).map(k => ({ name: k, body: bodies[k] }));
  const out = [], sleep = (ms) => new Promise(r => setTimeout(r, ms));
  try {
    for (let r = 0; r < reps; r++) for (const it of items) {
      const b = JSON.parse(typeof it.body === 'string' ? it.body : JSON.stringify(it.body));
      b.chrStoryId = '__none__'; b.chrExpectAcct = acct;
      const t0 = Date.now(); const rec = { name: it.name, rep: r, at: new Date(t0).toISOString(), model: b.model };
      try {
        const res = await F(endpoint, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', 'x-chronicle-csrf': '1' }, body: JSON.stringify(b) });
        const txt = await res.text(); rec.status = res.status; rec.ms = Date.now() - t0;
        let j = null; try { j = JSON.parse(txt); } catch (e) {}
        const ch = j && j.choices && j.choices[0];
        if (ch && ch.message) { rec.content = String(ch.message.content || ''); rec.finish_reason = ch.finish_reason || null; rec.usage = j.usage || null; rec.provider = j.provider || null; rec.servedModel = j.model || null; }
        else rec.raw = txt.slice(0, 4000);
      } catch (e) { rec.error = String(e && e.message || e); rec.ms = Date.now() - t0; }
      out.push(rec);
      console.log('[replay]', out.length + '/' + items.length * reps, rec.name, 'r' + r, rec.status || rec.error, rec.content ? rec.content.length + ' chars' : '', rec.finish_reason || '');
      if (rec.status === 401 || rec.status === 403 || rec.status === 409) { console.warn('[replay] stopping on', rec.status, rec.raw); return out; }
      if (gapMs) await sleep(gapMs);
    }
  } finally { if (ifr) ifr.remove(); }
  return out;
}
