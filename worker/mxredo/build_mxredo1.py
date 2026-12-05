# v46.70-mxredo1 candidate (LOCAL ONLY — design GO by GPT #NH2d, shipping needs its own ruling) = w_v4668_nh2c.js (production, sha 54669457…) + MXREDO1:
#   a new op portrait.mx_redo — the Owner asks for a NEW picture of a figure that already has an automatic picture (an unregistered person or creature).
#     { story_id, extra_id }                         → 200 { status: 'CANDIDATE_CREATED', candidate, current } — one new picture, NOT adopted (the old one stays the picture)
#     { story_id, extra_id, adopt, expected_rev }    → 200 { pointer } — the Owner chose it (or goes back to an earlier picture of the same figure). Not billable.
#     { story_id, extra_id, peek: true }             → 200 { left: { extra, acct } } — how many are left today. Read only, not billable.
#   r2 (GPT #MXREDO1): the seed changes on every redo (seedOf(extra, now)); the budget checks run for the generating call only; refused before the provider = not counted;
#     after mx_claim (a registered character inherited the picture) → 409 MX_REDO_CLAIMED for both generate and adopt.
#   Why a new op: portrait.regenerate / candidates / adopt look the character up in the story's cast (an unregistered figure = 404), regenerate never passes 「姿」
#   (a creature would be redrawn by the human path) and its picture record has no mx part (after adopting it the figure would drop out of the extras list).
#   mx_redo reuses mx_ensure's own pieces: the stored record of the figure (name, kind, appearance — nothing is read from the device), nhPrepare (with 姿 when the
#   current picture was made by NH2), imgsafe (Japanese + English), the same leases, generate / putReady / adoptCore. Identity, name and appearance are not changed.
#   Limits: only on a manual request; 3 new pictures per figure per day and 10 per account per day (its own counters, beside the automatic ones); billable op
#   (budget 402 / picture caps / ledger health run first, as for mx_ensure). v1: the Owner's account (the nh2 switch), never a hidden (Vault) story.
#   kill: env CHR_MXREDO_OFF='1' → 501 MX_REDO_OFF (root mxredo: 0). Every other op: byte-for-byte the same code.
import hashlib
SRC = '/home/claude/nh2_work/w_v4668_nh2c.js'
w = open(SRC, encoding='utf-8').read()
assert hashlib.sha256(w.encode()).hexdigest().startswith('54669457'), 'base is not production v46.68-nh2c'
def R(x, y, n=1):
    global w
    assert w.count(x) == n, (w.count(x), x[:90]); w = w.replace(x, y)
R("workerBuild: 'v46.68-nh2c',", "workerBuild: 'v46.70-mxredo1', mxredo: (String((env && env.CHR_MXREDO_OFF) || '') === '1' ? 0 : 1),")
R("'portrait.mx_ensure': 'ASSET_V2_DELEGATED',\n  'portrait.mx_claim': 'ASSET_V2_DELEGATED'", "'portrait.mx_ensure': 'ASSET_V2_DELEGATED',\n  'portrait.mx_claim': 'ASSET_V2_DELEGATED', 'portrait.mx_redo': 'ASSET_V2_DELEGATED'")
R("'portrait.mx_list': mxList, 'portrait.mx_ensure': mxEnsureTraced, 'portrait.mx_claim': mxClaim };", "'portrait.mx_list': mxList, 'portrait.mx_ensure': mxEnsureTraced, 'portrait.mx_claim': mxClaim, 'portrait.mx_redo': mxRedo };")
R("  'portrait.mx_list': 1, 'portrait.mx_ensure': 1, 'portrait.mx_claim': 1 };   /* ★MIDICON2 */", "  'portrait.mx_list': 1, 'portrait.mx_ensure': 1, 'portrait.mx_claim': 1, 'portrait.mx_redo': 1 };   /* ★MIDICON2 ★MXREDO1 */")
R("  'portrait.mx_ensure': 1, 'portrait.mx_claim': 1 };   /* ★MIDICON2 */", "  'portrait.mx_ensure': 1, 'portrait.mx_claim': 1, 'portrait.mx_redo': 1 };   /* ★MIDICON2 ★MXREDO1 */")
R("const CHR_AV2_BILLABLE_OPS = { 'portrait.ensure_first': 1, 'portrait.regenerate': 1, 'portrait.mx_ensure': 1 };", "const CHR_AV2_BILLABLE_OPS = { 'portrait.ensure_first': 1, 'portrait.regenerate': 1, 'portrait.mx_ensure': 1, 'portrait.mx_redo': 1 };\n/* ★MXREDO1 (GPT #MXREDO1 ②): choosing a picture (adopt) and asking how many are left (peek) make no picture — the budget / picture-cap / lease checks of a billable op are for the generating call only, so an empty budget never blocks adopting or going back. */\nconst chrAv2Bills = (op, body) => CHR_AV2_BILLABLE_OPS[op] === 1 && !(op === 'portrait.mx_redo' && body && ((typeof body.adopt === 'string' && body.adopt) || body.peek === true));")
R("  if (CHR_AV2_BILLABLE_OPS[op] === 1) {\n    let g = null;", "  if (chrAv2Bills(op, body)) {\n    let g = null;")
R("  if (CHR_AV2_BILLABLE_OPS[op] === 1 && chrCustLeaseApplies(env, op, __pubEnv, __clExists)) {", "  if (chrAv2Bills(op, body) && chrCustLeaseApplies(env, op, __pubEnv, __clExists)) {")
R("    async give(u, bucket) { await env.DB.prepare('UPDATE write_quota SET n = n - 1 WHERE u=?1 AND bucket=?2 AND n > 0').bind(String(u), String(bucket)).run(); },",
  "    async give(u, bucket) { await env.DB.prepare('UPDATE write_quota SET n = n - 1 WHERE u=?1 AND bucket=?2 AND n > 0').bind(String(u), String(bucket)).run(); },\n    async used(u, bucket) { const r = await env.DB.prepare('SELECT n FROM write_quota WHERE u=?1 AND bucket=?2').bind(String(u), String(bucket)).first(); return (r && +r.n) || 0; },   /* ★MXREDO1: read only (how many are left) */")
R("""  /* portrait.mx_list: read only. handle + picture of each extra, and which registered character inherited it (derived, no write). */""",
"""  /* ★MXREDO1 (v46.70, GPT #NH2d design GO): portrait.mx_redo — a NEW picture of a figure that already has an automatic one, on the Owner's own request.
     The new picture is a candidate (never adopted here); { adopt, expected_rev } switches the figure's picture to a READY picture of the SAME figure (new or earlier).
     Everything about the figure comes from the record of its current picture (gen_json.mx) — the device sends only the ids. */
  const MXREDO_CAP = Object.freeze({ perExtraDay: 3, acctDay: 10 });
  async function mxRedo({ account_id, story_id, extra_id, adopt, expected_rev, peek }) {
    if (String((env && env.CHR_MXREDO_OFF) || '') === '1') return err(501, 'MX_REDO_OFF');
    const gate = await mxGate(account_id); if (gate) return gate;
    if (typeof deps.mxRedoOwner !== 'function' || deps.mxRedoOwner(account_id) !== true) return err(501, 'MX_REDO_OFF');   /* v1: the Owner's account — its own check (CHR_NH2_ALL does not widen it) */
    const st = await mxGuard(account_id, story_id); if (!st) return NOT_FOUND;
    if (st.__mxVault) return err(422, 'MX_REDO_VAULT', { retry: false });   /* v1: never for a hidden story (nothing is read, nothing leaves) */
    if (!mxIsId(extra_id)) return NOT_FOUND;
    const xp = await pointerOf(account_id, story_id, extra_id); if (!xp) return NOT_FOUND;
    const src = await q1("SELECT gen_json FROM asset_v2 WHERE asset_id=? AND account_id=? AND story_id=? AND character_id=? AND state='READY'", xp.asset_id, account_id, story_id, extra_id);
    if (!src) return NOT_FOUND;
    let g0 = null; try { g0 = JSON.parse(src.gen_json); } catch (e) { g0 = null; }
    const mx0 = g0 && g0.mx; if (!mx0 || typeof mx0.key !== 'string' || !MX_KINDS[mx0.kind]) return NOT_FOUND;
    /* a registered character has inherited this picture (mx_claim): the registered side's own 「絵を変える」 is the way from then on — no new picture, no switch here */
    const dead = new Set((st.cast || []).filter(c => c && c.status === 'DELETED').map(c => c.character_id));   /* a character that this snapshot does not know yet (registered a moment ago) counts as live */
    const claimed = async () => { for (const r of await qa("SELECT character_id, CASE WHEN json_valid(gen_json) THEN json_extract(gen_json,'$.mx_claim_from') END AS f FROM asset_v2 WHERE account_id=? AND story_id=? AND provenance='CLONE_COPY' AND state='READY'", account_id, story_id))
      if (r.f === extra_id && !dead.has(r.character_id)) return true; return false; };
    if (await claimed()) return err(409, 'MX_REDO_CLAIMED', { retry: false });
    const day = deps.day(), BX = 'mx:rx:' + story_id + ':' + extra_id + ':' + day, BA = 'mx:ra:' + day;
    const left = async () => { try { if (typeof deps.quota.used !== 'function') return null; return { extra: Math.max(0, MXREDO_CAP.perExtraDay - (await deps.quota.used(account_id, BX))), acct: Math.max(0, MXREDO_CAP.acctDay - (await deps.quota.used(account_id, BA))) }; } catch (e) { return null; } };
    if (peek === true) {   /* read only: nothing is counted, nothing is made. others = the READY pictures of THIS figure that are not in use (made before / used before) — from asset_v2 and portrait_pointer_log, so a closed panel or a reload loses nothing */
      const was = new Set((await qa('SELECT from_asset_id AS a FROM portrait_pointer_log WHERE account_id=? AND story_id=? AND character_id=? AND from_asset_id IS NOT NULL', account_id, story_id, extra_id)).map(r => r.a));
      const others = [];
      for (const r of await qa("SELECT asset_id, created_at, gen_json AS g FROM asset_v2 WHERE account_id=? AND story_id=? AND character_id=? AND state='READY' ORDER BY created_at DESC LIMIT 16", account_id, story_id, extra_id)) {
        if (r.asset_id === xp.asset_id || others.length >= 8) continue; let k = null; try { k = JSON.parse(r.g).mx.key; } catch (e) { k = null; }
        if (k === mx0.key) others.push({ asset_id: r.asset_id, created_at: r.created_at, was: was.has(r.asset_id) ? 'USED' : 'CANDIDATE' }); }
      return ok({ status: 'PEEK', extra_id, current: xp, others, left: await left(), caps: MXREDO_CAP });
    }
    if (typeof adopt === 'string' && adopt) {   /* the Owner chose a picture of THIS figure: same account / story / figure, READY, and the same recorded name */
      const a = await q1('SELECT gen_json FROM asset_v2 WHERE asset_id=? AND account_id=? AND story_id=? AND character_id=?', adopt, account_id, story_id, extra_id);
      if (!a) return NOT_FOUND;
      let g1 = null; try { g1 = JSON.parse(a.gen_json); } catch (e) { g1 = null; }
      if (!g1 || !g1.mx || g1.mx.key !== mx0.key) return err(409, 'MX_REDO_MISMATCH', { retry: false });
      /* the same lease as mx_ensure / mx_redo / (from v46.70) mx_claim of this figure: choosing a picture and a registered character inheriting it never interleave */
      const rid = opaque('run'); if (!(await mxLease(account_id, story_id, extra_id, rid, LIMITS.LEASE_MS))) return ok({ status: 'IN_FLIGHT', extra_id });
      try { if (await claimed()) return err(409, 'MX_REDO_CLAIMED', { retry: false });
        return await adoptCore({ account_id, story_id, character_id: extra_id, asset_id: adopt, expected_rev }, 'USER_ADOPT'); } finally { await mxUnlease(account_id, story_id, extra_id, rid); }
    }
    const prof = { v: 1, appearance: sanitizeAppearance(mx0.appearance) }; const K = MX_KINDS[mx0.kind];
    if (mx0.gender === '女性' || mx0.gender === '男性') prof.gender = mx0.gender;
    if (K.species) prof.species = K.species;
    if (K.traits && Array.isArray(mx0.traits)) { const tr = {}; for (const id of mx0.traits) if (typeof id === 'string' && Object.prototype.hasOwnProperty.call(MX_TRAITS, id)) tr[MX_TRAITS[id][0]] = MX_TRAITS[id][1]; if (Object.keys(tr).length) prof.traits = tr; }
    if (!prof.appearance) return err(422, 'MX_THIN', { retry: false, why: 'REDO_NO_APPEARANCE' });
    const nh2Was = g0.nh2 === NH2_VER;   /* the current picture was drawn from 「姿」 → the new one too (after the same translation and checks) */
    const style = stylePresetForStory(st, artOff); if (!style) return ART_PRESET_REJECT();
    { const sx = imgSafeRefuse('mx_ensure', 'ja', prof, null, style.id); if (sx) return sx; }
    const run_id = opaque('run');
    if (!(await mxLease(account_id, story_id, extra_id, run_id, MX_LEASE_MS))) return ok({ status: 'IN_FLIGHT', extra_id });
    let acctHeld = false;
    try {
      acctHeld = await mxLease(account_id, MX_ACCT_SID, MX_ACCT_CID, run_id, MX_LEASE_MS);
      if (!acctHeld) return ok({ status: 'IN_FLIGHT', extra_id, scope: 'account' });
      if (await claimed()) return err(409, 'MX_REDO_CLAIMED', { retry: false });   /* checked again inside the lease */
      const c = await mxTake(account_id, [[BX, MXREDO_CAP.perExtraDay, 'redoPerExtraDay'], [BA, MXREDO_CAP.acctDay, 'redoAcctDay']]);
      if (c) return err(429, 'MX_CAP', { retry: false, cap: c });
      const back = () => mxGive(account_id, [BX, BA]);   /* refused BEFORE the provider = not counted; after the provider was called (even on a failure) the count stays */
      let p2 = prof;
      { const names = [mx0.key, ...(Array.isArray(mx0.vars) ? mx0.vars : []), ...(st.cast || []).map(x => (x && typeof x.name === 'string') ? x.name : ''), ...Object.keys(st.bindings || {})];
        const nh = await nhPrepare(account_id, p2, st, nh2Was ? { nh2: true, names } : undefined); if (nh) p2 = nh; }
      if (nh2Was && !(p2.__nh && p2.__nh.shape)) { await back(); return err(422, 'MX_THIN', { retry: false, why: 'NH2_UNRESOLVED' }); }   /* never redrawn by another path */
      if (p8eBlocked(p2)) { const rx = await er1xResolve(account_id, p2); if (!rx.p) { await back(); return P8E_REJECT(rx.why, rx.diag); } p2 = rx.p; }
      if (!chrImgSafeOff(env) && !p2.__er1x) p2 = await imgSafeClassifyNh(account_id, p2, prof);
      { const sx = imgSafeRefuse('mx_ensure', 'en', prof, p2, style.id); if (sx) { await back(); return sx; } }
      const trk = { s: 'pre', got: false, t0: now() };
      try {
        const out = await generate(p2, await seedOf(extra_id, now()), null, style, trk);
        trk.s = 'post_provider';
        const asset_id = await putReady(account_id, story_id, extra_id, out.data, out.mime, { ...out.gen, profile_v: 1, mx: { ...mx0, redo: 1 }, ...(p2.__er1x ? { er1x: p2.__er1x.v, er1x_en: p2.__er1x.en, er1x_used: p2.__er1x.used, er1x_drop: p2.__er1x.drop, er1x_img_rules: p2.__er1x.rules } : {}) }, 'SERVER_RUN', 'mx_redo', trk);
        return ok({ status: 'CANDIDATE_CREATED', extra_id, candidate: asset_id, current: xp, left: await left() });
      } catch (e) { if (e instanceof Retry || e instanceof Reject) throw e; if (e instanceof P8EBlock) { await back(); return P8E_REJECT(); } if (e instanceof ImgSafeBlock) { await back(); return IMGSAFE_REJECT(e.v); } return GEN_FAIL(trk, e); }
    } finally {
      if (acctHeld) await mxUnlease(account_id, MX_ACCT_SID, MX_ACCT_CID, run_id);
      await mxUnlease(account_id, story_id, extra_id, run_id);
    }
  }
  /* portrait.mx_list: read only. handle + picture of each extra, and which registered character inherited it (derived, no write). */""")
# r3 (GPT #MXREDO1-2): the Owner check of its own; mx_claim takes the figure's lease too (not under the kill)
R("    nh2Enabled: (a) => String(env.CHR_NH2_OFF || '') !== '1' &&", "    mxRedoOwner: (a) => !!av2Ent && typeof av2Ent === 'object' && String(av2Ent.status || '') === 'active' && String(av2Ent.entitlement || '') === 'owner' && !!chrAv2Hex(a) && chrAv2Hex(a) === String(av2Ent.id),   // ★MXREDO1: the Owner's account only — independent of CHR_NH2_ALL / CHR_NH2_OFF\n    nh2Enabled: (a) => String(env.CHR_NH2_OFF || '') !== '1' &&")
R("""    if (!(await mxLease(account_id, story_id, character_id, run_id, LIMITS.LEASE_MS))) return ok({ status: 'IN_FLIGHT' });   // same lease key as ensure_first of that character
    try {
      const cur = await pointerOf(account_id, story_id, character_id);""",
"""    if (!(await mxLease(account_id, story_id, character_id, run_id, LIMITS.LEASE_MS))) return ok({ status: 'IN_FLIGHT' });   // same lease key as ensure_first of that character
    /* ★MXREDO1 (GPT #MXREDO1-2 ②): also the lease of the unregistered figure itself — a new picture being made / chosen for it (mx_redo) and this inheriting never interleave.
       Not taken under env CHR_MXREDO_OFF=1 (= exactly the code before). */
    const xl = String((env && env.CHR_MXREDO_OFF) || '') !== '1';
    if (xl && !(await mxLease(account_id, story_id, extra_id, run_id, LIMITS.LEASE_MS))) { await mxUnlease(account_id, story_id, character_id, run_id); return ok({ status: 'IN_FLIGHT' }); }
    try {
      const cur = await pointerOf(account_id, story_id, character_id);""")
R("""      return r.status === 200 ? ok({ status: 'CLAIMED', pointer: r.body.pointer }) : ok({ status: 'LOST_RACE', candidate: naid });
    } finally { await mxUnlease(account_id, story_id, character_id, run_id); }""",
"""      return r.status === 200 ? ok({ status: 'CLAIMED', pointer: r.body.pointer }) : ok({ status: 'LOST_RACE', candidate: naid });
    } finally { if (xl) await mxUnlease(account_id, story_id, extra_id, run_id); await mxUnlease(account_id, story_id, character_id, run_id); }""")
open('/home/claude/nh2_work/w_v4670_mxredo1.js', 'w', encoding='utf-8').write(w)
print(hashlib.sha256(w.encode()).hexdigest(), len(w))
