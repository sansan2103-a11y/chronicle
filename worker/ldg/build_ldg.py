# v46.67-ldgretry1 candidate = v46.66-nh2b + LDGRETRY1 (a clear KV 429 at the usage put is retried after a wait, re-reading first)
src='/home/claude/nh2_work/w_v4666_nh2b.js'; out='/home/claude/ldg_work/w_v4667_ldgretry1.js'
s=open(src,encoding='utf-8').read()
def R(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:80]); s=s.replace(a,b)
R("workerBuild: 'v46.66-nh2b', nh2:","workerBuild: 'v46.67-ldgretry1', nh2:")
R("ledgerSerial: (chrP4SerOn(env) ? 1 : 0),","ledgerSerial: (chrP4SerOn(env) ? 1 : 0), ledgerRetry: (chrLdgRetryOn(env) ? CHR_LDG_RETRY_V : 0),")
R("    const wrote = chrP4SerOn(env) ? await chrP4Serial(env, codeKey, body4) : await body4();",
  "    const wrote = await chrLdgWrite(env, function (need) { const f = function () { return body4(need); }; return chrP4SerOn(env) ? chrP4Serial(env, codeKey, f) : f(); }, function () { return stage; });   /* ★LDGRETRY1 */",2)
R("    const body4 = async function () {","    const body4 = async function (need) {",2)
R("      if (!rec || typeof rec !== 'object') return false;\n      const m = month();","      if (!rec || typeof rec !== 'object') return false;\n      if (need && !need(rec)) { stage = 'stale'; throw new Error('LDG_STALE_READ'); }   /* ★LDGRETRY1 r3: after a 429, the other writer's put must be visible before we add */\n      const m = month();",2)
R("function chrP4Serial(env, key, fn) {",'''/* ★LDGRETRY1 (v46.67, GPT 2026-12-05): the usage write of a paid call is read -> add -> put of one KV key, and KV refuses a second put of the
   same key within one second (429). Before this, that one refusal became a pending row and stopped every paid call until the admin recovery
   (incident 2026-12-05). A clear 429 at the put means nothing was written, so: wait, read again, add once, put again — at most 2 more tries
   (1.2 s, 2.4 s). Anything else — a failed read, an error that is not a 429 (outcome unknown), the third 429 — is a failure exactly as before
   (pending row -> LEDGER_UNHEALTHY). Only the usage write is repeated, never the paid call. The stop itself is unchanged.
   Not solved here (KV cannot): two writers more than a second apart that both read the same old value lose one addition (no 429 happens, as before
   this change). The D1 shadow ledger (ledger_event / ledger_balance, posted once per paid call before this write, outside the retry) holds every call.
   Off: env CHR_LEDGER_RETRY_OFF='1' (= the v46.66 timing). Test hook: CHR_LEDGER_RETRY_WAIT_MS='a,b' (0..5000 each, at most 2). */
const CHR_LDG_RETRY_V = 'r4';
const CHR_LDG_RETRY_ST = { retries: 0, recovered: 0, gaveUp: 0, stale: 0 };
/* r4 (GPT's counterexample): KV accepts at most one put of a key per second, so the put that caused our 429 is the only accepted one in the last second.
   A record whose lastUsed is inside that second (+0.1 s for the clock) is that write; an older one (for example 1.3 s old) is a late read and is not used. */
function chrLdgSeenMs(env) { const n = Math.floor(Number(env && env.CHR_LEDGER_RETRY_SEEN_MS)); return (isFinite(n) && n >= 1 && n <= 5000 && String((env && env.CHR_LEDGER_RETRY_SEEN_MS) || '').trim() !== '') ? n : 1100; }
function chrLdgRetryOn(env) { return String((env && env.CHR_LEDGER_RETRY_OFF) || '') !== '1'; }
function chrLdgRetryWaits(env) {
  const raw = String((env && env.CHR_LEDGER_RETRY_WAIT_MS) || '').trim();
  if (raw) { const a = raw.split(',').map(function (x) { return Math.floor(Number(x)); }).filter(function (n) { return isFinite(n) && n >= 0 && n <= 5000; }).slice(0, 2); if (a.length) return a; }
  return [1200, 2400];
}
/* r2 (GPT): only the KV binding's own refusal of a put ("KV PUT failed: 429 Too Many Requests" = the write was not accepted). A 429 anywhere else in a
   message, another operation, or any other error is not a clear refusal and is never retried. */
function chrLdgIs429(e) { const m = String((e && e.message) || ''); return /^KV PUT failed: 429(?:\\s|$)/.test(m); }
async function chrLdgWrite(env, run, stageOf) {
  const waits = chrLdgRetryOn(env) ? chrLdgRetryWaits(env) : [], seenMs = chrLdgSeenMs(env);
  let need = null;
  for (let i = 0; ; i++) {
    try { const r = await run(need); if (i > 0) CHR_LDG_RETRY_ST.recovered++; return r; }
    catch (e) {
      const st = stageOf(), refused = (st === 'put' && chrLdgIs429(e)), stale = (st === 'stale');
      if (i >= waits.length || !(refused || stale)) { if (i > 0) CHR_LDG_RETRY_ST.gaveUp++; throw e; }
      /* r3 (GPT: a KV read can be late): the 429 proves that another writer's put of this key was accepted within the last second. The next read is
         used only if it shows that write (lastUsed inside that second); an older record = a late read -> wait and read again, and if it never
         shows, fail as before (pending row). So a late read cannot silently drop the other writer's addition. */
      if (refused) { const t = Date.now(); need = function (rec) { const lu = Date.parse(String((rec && rec.lastUsed) || '')); return isFinite(lu) && lu >= t - seenMs; }; }
      else CHR_LDG_RETRY_ST.stale++;
      CHR_LDG_RETRY_ST.retries++;
      await new Promise(function (res) { setTimeout(res, waits[i]); });
    }
  }
}
function chrP4Serial(env, key, fn) {''')
open(out,'w',encoding='utf-8').write(s); print('built',len(s))
