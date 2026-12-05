# v46.67-ldgretry1 candidate = v46.66-nh2b + LDGRETRY1 (a clear KV 429 at the usage put is retried after a wait, re-reading first)
src='/home/claude/nh2_work/w_v4666_nh2b.js'; out='/home/claude/ldg_work/w_v4667_ldgretry1.js'
s=open(src,encoding='utf-8').read()
def R(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:80]); s=s.replace(a,b)
R("workerBuild: 'v46.66-nh2b', nh2:","workerBuild: 'v46.67-ldgretry1', nh2:")
R("ledgerSerial: (chrP4SerOn(env) ? 1 : 0),","ledgerSerial: (chrP4SerOn(env) ? 1 : 0), ledgerRetry: (chrLdgRetryOn(env) ? CHR_LDG_RETRY_V : 0),")
R("    const wrote = chrP4SerOn(env) ? await chrP4Serial(env, codeKey, body4) : await body4();",
  "    const wrote = await chrLdgWrite(env, function () { return chrP4SerOn(env) ? chrP4Serial(env, codeKey, body4) : body4(); }, function () { return stage; });   /* ★LDGRETRY1 */",2)
R("function chrP4Serial(env, key, fn) {",'''/* ★LDGRETRY1 (v46.67, GPT 2026-12-05): the usage write of a paid call is read -> add -> put of one KV key, and KV refuses a second put of the
   same key within one second (429). Before this, that one refusal became a pending row and stopped every paid call until the admin recovery
   (incident 2026-12-05). A clear 429 at the put means nothing was written, so: wait, read again, add once, put again — at most 2 more tries
   (1.2 s, 2.4 s). Anything else — a failed read, an error that is not a 429 (outcome unknown), the third 429 — is a failure exactly as before
   (pending row -> LEDGER_UNHEALTHY). Only the usage write is repeated, never the paid call. The stop itself is unchanged.
   Not solved here (KV cannot): two writers that read the same old value more than a second apart lose one addition (needs the D1 ledger).
   Off: env CHR_LEDGER_RETRY_OFF='1' (= the v46.66 timing). Test hook: CHR_LEDGER_RETRY_WAIT_MS='a,b' (0..5000 each, at most 2). */
const CHR_LDG_RETRY_V = 'r1';
const CHR_LDG_RETRY_ST = { retries: 0, recovered: 0, gaveUp: 0 };
function chrLdgRetryOn(env) { return String((env && env.CHR_LEDGER_RETRY_OFF) || '') !== '1'; }
function chrLdgRetryWaits(env) {
  const raw = String((env && env.CHR_LEDGER_RETRY_WAIT_MS) || '').trim();
  if (raw) { const a = raw.split(',').map(function (x) { return Math.floor(Number(x)); }).filter(function (n) { return isFinite(n) && n >= 0 && n <= 5000; }).slice(0, 2); if (a.length) return a; }
  return [1200, 2400];
}
function chrLdgIs429(e) { const m = String((e && e.message) || e || ''); return /(^|[^0-9])429([^0-9]|$)/.test(m); }
async function chrLdgWrite(env, run, stageOf) {
  const waits = chrLdgRetryOn(env) ? chrLdgRetryWaits(env) : [];
  for (let i = 0; ; i++) {
    try { const r = await run(); if (i > 0) CHR_LDG_RETRY_ST.recovered++; return r; }
    catch (e) {
      if (i >= waits.length || stageOf() !== 'put' || !chrLdgIs429(e)) { if (i > 0) CHR_LDG_RETRY_ST.gaveUp++; throw e; }
      CHR_LDG_RETRY_ST.retries++;
      await new Promise(function (res) { setTimeout(res, waits[i]); });
    }
  }
}
function chrP4Serial(env, key, fn) {''')
open(out,'w',encoding='utf-8').write(s); print('built',len(s))
