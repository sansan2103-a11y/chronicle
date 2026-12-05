# v46.68-nh2c candidate = w_v4666_nh2b.js (production, sha a6bf30a0…) + NH2c (2026-12-05): creatures described by what they wear and carry (no creature clue word).
#   C1 nh2Evidence r5: OK also when two different words (2+ kanji / 2+ katakana, a few general words left out) of the 姿 text are written in the story sentences
#      about the figure (its own name removed). The leg / arm count rule is unchanged.
#   C2 a 姿 request whose handle is read as a description only because it holds a look word (白鈴: 鈴 = an accessory word) is treated as a proper name
#      when the handle is kanji only, 2–4 letters, not a role word, not a 「…女／影／鬼…」 ending, and something is left after the look words (mxNh2Name).
#      Only for a request that carries 「姿：…」 (the Owner's account, nh1 ON, not a hidden story — as before). People and every other request: unchanged.
#   kill: env CHR_NH2C_OFF='1' → C1 and C2 off = v46.66-nh2b (root nh2c: 0). CHR_NH2_OFF='1' still switches all of NH2 off.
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
R("""    const desc = ga || mxIsDesc(nk);
    const vr = ga ?""", """    const desc = ga || (mxIsDesc(nk) && !(nh2Req && mxNh2Name(nk)));   /* ★v46.68-nh2c C2: a 姿 request of such a name is a named figure */
    const vr = ga ?""")
R("""      const e2 = nh2Evidence(cue2, nh2Req.ja);""", """      const e2 = nh2Evidence(cue2, nh2Req.ja, String((env && env.CHR_NH2C_OFF) || '') === '1');   /* ★v46.68-nh2c C1 */""")
open('/home/claude/nh2_work/w_v4668_nh2c.js', 'w', encoding='utf-8').write(w)
print(hashlib.sha256(w.encode()).hexdigest(), len(w))
