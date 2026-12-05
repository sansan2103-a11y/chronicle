# NH2c client patch (r2, after GPT's conditional GO): applied to the modules of commit 512f32d
import subprocess
REPO='/home/claude/chronicle'
def base(f): return subprocess.run(['git','-C',REPO,'show','512f32d:'+f],capture_output=True,check=True).stdout.decode('utf-8')
def R(s,a,b,n=1):
    assert s.count(a)==n,(s.count(a),a[:80]); return s.replace(a,b)
ind=lambda t:''.join(('  '+l if l.strip() else l) for l in t.splitlines(True))
old=open('/home/claude/nh2_work/nh2_core_r4.js',encoding='utf-8').read(); new=open('/home/claude/nh2_work/nh2_core.js',encoding='utf-8').read()
# ---- NH1 module
s=base('v292DfixNH1-nonhuman.js')
s=R(s,ind(old),ind(new))
s=R(s,"        .then(function (j) { nh2Cap.p = 0; if (j && typeof j === 'object') nh2Cap.v = (j.nh2 === NH2_VER); }, function () { nh2Cap.p = 0; });",
      "        .then(function (j) { nh2Cap.p = 0; if (j && typeof j === 'object') { nh2Cap.v = (j.nh2 === NH2_VER); nh2Cap.c = (j.nh2c === 1); } }, function () { nh2Cap.p = 0; });")
s=R(s,"        .then(function (j) { var v = !!(j && typeof j === 'object' && j.nh2 === NH2_VER); if (j && typeof j === 'object') nh2Cap.v = v; fin(v); }, function () { fin(false); });",
      "        .then(function (j) { var v = !!(j && typeof j === 'object' && j.nh2 === NH2_VER); if (j && typeof j === 'object') { nh2Cap.v = v; nh2Cap.c = (j.nh2c === 1); } fin(v); }, function () { fin(false); });")
s=R(s,"  function nh2Draft(appr, rosterKind, names) {",
"""  /* ★NH2c（2026-12-05・止める v292DfixNH2cOff）: 服や持ち物で特徴づく異形（看護服・琺瑯のナース帽・顔の代わりのベル）。
     ① nh2Evidence の「姿 の語が 2 つ以上、本文のその人物の文に出ている」 ② MIDICON の「見た目の語（鈴）を含む名前（白鈴）でも 姿 の道に入れる」。
     Worker のルートが nh2c: 1 と答えたときだけ使う（Worker が前の版・kill のときは ①② とも使わない＝前の動き）。 */
  function nh2cOn() { return lsGet('v292DfixNH2cOff') !== '1' && nh2Cap.c === true; }
  function nh2Draft(appr, rosterKind, names) {""")
s=R(s,"nh2On: nh2On, nh2Fresh: nh2Fresh, nh2Draft: nh2Draft, nh2Tokens: nh2Tokens,","nh2On: nh2On, nh2Fresh: nh2Fresh, nh2Draft: nh2Draft, nh2cOn: nh2cOn, nh2Words: nh2Words, nh2WordHits: nh2WordHits, nh2Tokens: nh2Tokens,")
s=R(s,"nh2Cap: function (v) { if (v === true || v === false || v === null) nh2Cap.v = v; return nh2Cap.v; },","nh2Cap: function (v, c) { if (v === true || v === false || v === null) nh2Cap.v = v; if (c === true || c === false || c === null) nh2Cap.c = c; return nh2Cap.v; },")
open(REPO+'/v292DfixNH1-nonhuman.js','wb').write(s.encode('utf-8'))
# ---- MIDICON module
s=base('v292DfixMIDICON-auto-icon.js')
s=R(s,"  function isDesc(nk) {",
"""  /* ★NH2c（2026-12-05・止める v292DfixNH2cOff）: 名前に見た目の語（鈴＝持ち物の語）が入っているため「説明の呼び名」と読まれる異形（白鈴）。
     説明の呼び名の扱い（3 ターン・説明の呼び名の上限・同じ人物の確認）はそのままにして、姿 の道にだけ入れる。条件は Worker（mxNh2Name）と同じ:
     漢字だけ 2〜4 字・役割名でない・「〜女／影／鬼」などで終わらない・見た目の語を除いても字が残る（白衣・黒髪 のように全部が見た目の語なら対象外）。
     さらに端末では、名簿の種別が怪異で 姿 の下書きが作れる（名簿の外見に異形の手がかりがある）ときだけ。 */
  function nh2cShape(nk) {
    if (!/^[\\u4e00-\\u9fff\\u3005]{2,4}$/.test(nk) || isRoleish(nk)) return false;
    for (var i = 0; i < DESC_TAIL.length; i++) if (nk.length > DESC_TAIL[i].length && endsWith(nk, DESC_TAIL[i])) return false;
    for (var j = 0; j < DESC_TAIL1.length; j++) if (nk.length > 1 && endsWith(nk, DESC_TAIL1[j])) return false;
    var rest = nk; for (var k = 0; k < VIS.length; k++) { VIS[k][1].lastIndex = 0; rest = rest.replace(VIS[k][1], ''); VIS[k][1].lastIndex = 0; }
    return rest.length > 0;
  }
  function nh2cName(c, desc, id) {
    try {
      if (!desc || !c || !c.e || !nh2cShape(c.nk)) return false;
      var N = nh2N(id); return !!(N && typeof N.nh2cOn === 'function' && N.nh2cOn());
    } catch (e) { return false; }
  }
  /* ★NH2c: ほかの人物の名前（登録キャラ・呼び名・名簿・絵のある脇役）。本文の中でその人の持ち物として書かれた語を、この異形の根拠に数えないために使う */
  function nh2cOthers(cast, bindings, ros, f) {
    var o = []; cast.forEach(function (x) { if (x && x.status !== 'DELETED' && x.name) o.push(flat(x.name)); }); Object.keys(bindings).forEach(function (b) { o.push(flat(b)); });
    ros.forEach(function (e) { if (e && typeof e.handle === 'string') o.push(norm(e.handle)); });
    X.extras.forEach(function (x) { (x.forms || []).forEach(function (n) { o.push(n); }); });
    return o.filter(function (x, i, a) { return x && x.length >= 2 && f.indexOf(x) < 0 && !f.some(function (y) { return y.indexOf(x) >= 0 || x.indexOf(y) >= 0; }) && a.indexOf(x) === i; })
      .sort(function (a, b) { return b.length - a.length; });
  }
  function isDesc(nk) {""")
s=R(s,"        var n2 = null; { var N2a = (!desc && !ga) ? nh2N(id) : null;",
      "        var n2 = null; { var c2 = !ga && nh2cName(c, desc, id); var N2a = ((!desc || c2) && !ga) ? nh2N(id) : null;")
s=R(s,"          if (n2) { var sh2 = N2a.nh2ShapeOf(n2.app), cue2 = ev.near.join('。'); f.forEach(function (x) { if (x) cue2 = cue2.split(x).join('\\u0001'); });\n            var e2 = N2a.nh2Evidence(cue2, sh2 ? sh2.ja : '');",
      "          if (n2) { var sh2 = N2a.nh2ShapeOf(n2.app), cue2 = ev.near.join('。'), c1on = typeof N2a.nh2cOn === 'function' && N2a.nh2cOn(); f.forEach(function (x) { if (x) cue2 = cue2.split(x).join('\\u0001'); });\n            if (c1on) nh2cOthers(cast, bindings, ros, f).forEach(function (x) { cue2 = cue2.split(x).join('\\u0002'); });   /* ★NH2c */\n            var e2 = N2a.nh2Evidence(cue2, sh2 ? sh2.ja : '', !c1on);")
i0=s.index("        else if (!n2 && !desc && !both.length) row.why = 'FEW_FEATURES_NAMED';"); a0="        else if (desc && (both.length < 2 || !both.some(function (s) { return s !== 'hair'; }))) row.why = 'FEW_FEATURES:' + both.sort().join('+');"
i1=s.index(a0,i0); assert i1-i0<600
s=s[:i1]+"        else if (desc && !n2 && (both.length < 2 || !both.some(function (s) { return s !== 'hair'; }))) row.why = 'FEW_FEATURES:' + both.sort().join('+');   /* ★NH2c: a 姿 draft was checked above */"+s[i1+len(a0):]
s=R(s,"          if (desc) {\n            var hx = axes(f.join('。')), wx = axes(ev.win.join('。')), da = { g: tailGender(c.nk) || hx.g, hc: hx.hc || wx.hc, hl: hx.hl || wx.hl };",
      "          if (desc && !n2) {   /* ★NH2c: 性別・髪の照合は人の外見の説明名だけ（姿 の異形は Worker が「同じ姿の絵が既にあるか」を見る） */\n            var hx = axes(f.join('。')), wx = axes(ev.win.join('。')), da = { g: tailGender(c.nk) || hx.g, hc: hx.hc || wx.hc, hl: hx.hl || wx.hl };")
s=R(s,"isRoleish: isRoleish, apposition: apposition,","isRoleish: isRoleish, nh2cShape: nh2cShape, apposition: apposition,")
open(REPO+'/v292DfixMIDICON-auto-icon.js','wb').write(s.encode('utf-8'))
print('ok')
