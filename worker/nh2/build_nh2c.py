# v46.68-nh2c candidate = w_v4666_nh2b.js (production, sha a6bf30a0…) + NH2c (2026-12-05): creatures described by what they wear and carry (no creature clue word).
#   C1 nh2Evidence r5: OK also when two different words (2+ kanji / 2+ katakana, a few general words left out) of the 姿 text are written in the story sentences
#      about the figure (its own name removed). The leg / arm count rule is unchanged.
#   C2 a 姿 request whose handle is read as a description only because it holds a look word (白鈴: 鈴 = an accessory word) is let into the 姿 path
#      when the handle is kanji only, 2–4 letters, not a role word, not a 「…女／影／鬼…」 ending, and something is left after the look words (mxNh2Name).
#      It stays a description name for the rest (three turns, the description cap, cls 'desc'). Only for a request that carries 「姿：…」
#      (the Owner's account, nh1 ON, not a hidden story — as before). People and every other request: unchanged.
#   C3 a 姿 request whose 姿 shares 3+ words (and half of the shorter word list) with the 姿 of a figure of this story that already has a picture: 409 (maybe the same figure).
#   kill: env CHR_NH2C_OFF='1' → C1, C2 and C3 off = v46.66-nh2b (root nh2c: 0). CHR_NH2_OFF='1' still switches all of NH2 off.
#   Not included: LDGRETRY1 (frozen, v46.67 candidate).
import hashlib
SRC = '/home/claude/nh2_work/w_v4666_nh2b.js'
w = open(SRC, encoding='utf-8').read()
assert hashlib.sha256(w.encode()).hexdigest().startswith('a6bf30a0'), 'base is not production v46.66-nh2b'
def R(x, y, n=1):
    global w
    assert w.count(x) == n, (w.count(x), x[:90]); w = w.replace(x, y)
R("workerBuild: 'v46.66-nh2b', nh2: (String((env && env.CHR_NH2_OFF) || '') === '1' ? 0 : 'nh2'),",
  "workerBuild: 'v46.68-nh2c', nh2: (String((env && env.CHR_NH2_OFF) || '') === '1' ? 0 : 'nh2'), nh2c: ((String((env && env.CHR_NH2_OFF) || '') === '1' || String((env && env.CHR_NH2C_OFF) || '') === '1') ? 0 : 1),")
R(open('/home/claude/nh2_work/nh2_core_r4.js', encoding='utf-8').read(), open('/home/claude/nh2_work/nh2_core.js', encoding='utf-8').read())
R("""  const MX_FEM = /(?:女子高生|女医|""",
"""  /* ★v46.68-nh2c C2: a handle that mxIsDesc reads as a description only because it holds a look word (白鈴: 鈴). Kanji only, 2–4 letters, no role word,
     no description ending (also 1 letter: 女・影・鬼 …), and something left after the look words (白衣・黒髪 = all look words = still a description).
     Used only for a request that carries 「姿：…」. */
  const MX_NH2_NAME = new RegExp('^[\\\\p{Script=Han}々]{2,4}$', 'u');
  function mxNh2Name(nk) {
    if (String((env && env.CHR_NH2C_OFF) || '') === '1') return false;
    if (!MX_NH2_NAME.test(nk) || mxIsRoleish(nk)) return false;
    for (const t of MX_DESC_TAIL) if (nk.length > t.length && nk.endsWith(t)) return false;
    for (const t of MX_DESC_TAIL1) if (nk.length > 1 && nk.endsWith(t)) return false;
    let rest = nk; for (const [, re] of MX_VIS) { re.lastIndex = 0; rest = rest.replace(re, ''); re.lastIndex = 0; }
    return rest.length > 0;
  }
  const MX_FEM = /(?:女子高生|女医|""")
R("""    const nh2Req = (nh2Asked && !ga && !st.__mxVault && !mxIsDesc(nk) && (await nh2OnFor(account_id))) ? nh2Asked : null;""",
  """    const nh2Req = (nh2Asked && !ga && !st.__mxVault && (!mxIsDesc(nk) || mxNh2Name(nk)) && (await nh2OnFor(account_id))) ? nh2Asked : null;   /* ★v46.68-nh2c C2 */""")
# C2 (r2, GPT's condition): the name stays a description name for everything else — three turns of evidence, the description cap (storyDesc), cls 'desc'.
#   Only the look check differs: a 姿 request is judged by nh2Evidence instead of the two-look-slot / gender-hair rules of a human description.
R("""    let dmeta = null;
    if (desc) {
      const ts = mxSlotsU(cue, nhOn), as = mxSlotsU(prof.appearance, nhOn); const both = [...as].filter(s => ts.has(s)).sort();""",
"""    let dmeta = null;
    if (desc && !nh2Req) {   /* ★v46.68-nh2c C2: a 姿 request of a description-like name was judged by nh2Evidence above (gender / hair axes are for human looks) */
      const ts = mxSlotsU(cue, nhOn), as = mxSlotsU(prof.appearance, nhOn); const both = [...as].filter(s => ts.has(s)).sort();""")
# C1 (r2): other known names → \u0002 (their clothes and things are not this figure's)
R("""      let cue2 = ev.near.join('。'); for (const f of forms) if (f) cue2 = cue2.split(f).join('\\u0001');
      const e2 = nh2Evidence(cue2, nh2Req.ja);""",
"""      let cue2 = ev.near.join('。'); for (const f of forms) if (f) cue2 = cue2.split(f).join('\\u0001');
      const c1off = String((env && env.CHR_NH2C_OFF) || '') === '1';
      if (!c1off) {   /* ★v46.68-nh2c C1: the other known names (registered characters, bound names, figures that have a picture) → \\u0002 */
        const oth = [...(st.cast || []).filter(c => c && c.status !== 'DELETED' && typeof c.name === 'string').map(c => mxNorm(c.name)), ...Object.keys(st.bindings || {}).map(mxNorm), ...extras.flatMap(x => [x.n, ...x.vars])]
          .filter((x, i, a) => x && x.length >= 2 && !forms.some(f => f && (f.indexOf(x) >= 0 || x.indexOf(f) >= 0)) && a.indexOf(x) === i).sort((a, b) => b.length - a.length);
        for (const o of oth) cue2 = cue2.split(o).join('\\u0002');
      }
      const e2 = nh2Evidence(cue2, nh2Req.ja, c1off);""")
# C3: the same 姿 as a figure that already has a picture in this story = maybe the same figure under another name → no second picture
R("""      out.push({ id: r.id, n: mxNorm(mx.key), vars: Array.isArray(mx.vars) ? mx.vars.map(mxNorm) : [], cls: mx.cls === 'desc' ? 'desc' : 'named', ax: mxAxes(typeof mx.appearance === 'string' ? mx.appearance : ''),""",
"""      out.push({ id: r.id, n: mxNorm(mx.key), vars: Array.isArray(mx.vars) ? mx.vars.map(mxNorm) : [], cls: mx.cls === 'desc' ? 'desc' : 'named', app: typeof mx.appearance === 'string' ? mx.appearance : '', ax: mxAxes(typeof mx.appearance === 'string' ? mx.appearance : ''),""")
R("""    let gaA = null;
    if (ga) { gaA = mxGaAnchors(sanitizeAppearance(appearance));""",
"""    if (nh2Req && String((env && env.CHR_NH2C_OFF) || '') !== '1') {   /* ★v46.68-nh2c C3: a 姿 that shares most of its words with the 姿 of a figure of this story that already has a picture
         = maybe the same figure under another name → C, never a second picture (as EXTRA_APPEARANCE_MATCH does for human looks) */
      const w1 = nh2Words(nh2Req.ja);
      for (const x of extras) { const sx = nh2ShapeOf(sanitizeAppearance(x.app)); if (!sx) continue; const w2 = nh2Words(sx.ja), sh = w1.filter(w => w2.includes(w));
        if (sh.length >= 3 && sh.length * 2 >= Math.min(w1.length, w2.length)) return err(409, 'MX_IDENTITY_UNRESOLVED', { retry: false, cls: 'C', why: 'EXTRA_SHAPE_MATCH', extra_id: x.id }); }
    }
    let gaA = null;
    if (ga) { gaA = mxGaAnchors(sanitizeAppearance(appearance));""")
open('/home/claude/nh2_work/w_v4668_nh2c.js', 'w', encoding='utf-8').write(w)
print(hashlib.sha256(w.encode()).hexdigest(), len(w))
