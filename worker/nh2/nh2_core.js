/* ---- NH2 core (laneNH2・2026-12-05・r5) — the same text is inlined into the Pages module v292DfixNH1-nonhuman.js and the Worker. Pure functions, ES5.
   An unknown creature (no species word of the dictionaries) is described by free Japanese text in the label 「姿：…」 of the labeled appearance.
   nh2Tokens: look clues of a creature, used ONLY for a request that carries 「姿：…」, to check that the story sentences about the figure (its own name removed)
   and the 姿 text share a clue. Counted parts (legs, arms) and materials / insect words only match with the same value (六 ≠ 四, 真鍮 ≠ 陶器). ---- */
var NH2_VER = 'nh2';
var NH2_TOK = [   /* [regex (global), slot, valued 1|0] — valued: the token is slot:value (first capture group that matched) */
  [/殻|甲殻|外殻|甲羅/g, 'shell', 0],
  [/((?:[三四五六七八九十百千]|何|数|無数)(?:十|百)?)(?:本|対)(?:も)?の(?:脚|足|肢)|(?:脚|足|肢)が((?:[三四五六七八九十百千]|何|数|無数)(?:十|百)?)(?:本|対)|([四六八])本脚|(多)脚|(節)足/g, 'legs', 1],
  [/((?:[三四五六七八]|何|無数)(?:十)?)(?:本|対)(?:も)?の(?:腕|手)|(?:腕|手)が((?:[三四五六七八]|何|無数)(?:十)?)(?:本|対)|(多)腕/g, 'arms', 1],
  [/(?:^|[^季関調音礼使小一文章骨])節(?:が|の|に|ごと|を|は)|体節/g, 'segments', 0],
  [/顔(?:が|も|は|の)(?:な[いくかし]|無[いくかし])|頭(?:が|も|は|の)(?:な[いくかし]|無[いくかし])|目も鼻も口も(?:な|無)|目(?:が|も|は)(?:な[いくかし]|無[いくかし])/g, 'noface', 0],
  [/(真鍮|陶器|磁器|硝子|ガラス|水晶|青銅|蝋|針金|歯車|ゼンマイ|縫い目|継ぎ目|錆び)/g, 'material', 1],
  [/半透明|透明|透け|透き通/g, 'clear', 0],
  [/(?:光|灯|灯り|明かり|炎|火)を(?:閉じ込め|宿|灯|放|帯)|発光|光る|光って|燐光|明滅/g, 'glow', 0],
  [/穴(?:が|の|から|に)|空洞/g, 'hole', 0],
  [/(虫|蟲|蛹|ヤスデ|ムカデ|百足|蜘蛛|蛾|蟻|蜂|蠍|蛭)/g, 'insect', 1],
  [/人型|人の形|人ならぬ|人ならざる|人ではな|人間ではな|蛹型|虫型|獣型|異形/g, 'shape', 0],
  [/無数の(?:目|眼|瞳)|(?:目|眼)が(?:三つ|四つ|五つ|六つ|八つ|無数|いくつも)/g, 'eyes', 0]
];
var NH2_SAME = { '硝子': 'ガラス', '蟲': '虫', '百足': 'ムカデ', '磁器': '陶器' };
function nh2Tokens(text) {
  var t = String(text == null ? '' : text), o = {};
  for (var i = 0; i < NH2_TOK.length; i++) {
    var re = NH2_TOK[i][0], m; re.lastIndex = 0;
    while ((m = re.exec(t))) {
      if (!m[0]) { re.lastIndex++; continue; }
      if (!NH2_TOK[i][2]) { o[NH2_TOK[i][1]] = 1; break; }
      var v = ''; for (var g = 1; g < m.length; g++) if (m[g]) { v = m[g]; break; }
      o[NH2_TOK[i][1] + ':' + (NH2_SAME[v] || v)] = 1;
    }
  }
  return o;
}
/* r4 (2026-12-05, after the first real pictures): the counts the TEXT states as a total of THIS figure — only in a clause that names the figure (\u0001 = its name),
   only total forms (「六本の脚」「六本脚」「脚が六本ある／生え／伸び／出て／並」). 「脚が三本、四本と曲がる」(some of them) and another figure's legs in the next
   sentence / another clause are not totals of this figure. */
var NH2_TOTAL = {
  legs: /((?:[三四五六七八九十百千]|何|数|無数)(?:十|百)?)(?:本|対)(?:も)?の(?:脚|足|肢)|([四六八])本脚|(?:脚|足|肢)が((?:[三四五六七八九十百千]|何|数|無数)(?:十|百)?)(?:本|対)(?:も)?(?:あ[るりっ]|生え|伸び|出て|並)/g,
  arms: /((?:[三四五六七八]|何|無数)(?:十)?)(?:本|対)(?:も)?の(?:腕|手)|(?:腕|手)が((?:[三四五六七八]|何|無数)(?:十)?)(?:本|対)(?:も)?(?:あ[るりっ]|生え|伸び|出て|並)/g
};
function nh2Totals(cueNoName, slot) {
  var out = [], re = NH2_TOTAL[slot];
  if (!re) return out;
  String(cueNoName == null ? '' : cueNoName).split(/[。！？!?\n、]/).forEach(function (c) {
    if (c.indexOf('\u0001') < 0) return;
    var m; re.lastIndex = 0;
    while ((m = re.exec(c))) {
      if (!m[0]) { re.lastIndex++; continue; }
      var v = ''; for (var g = 1; g < m.length; g++) if (m[g]) { v = m[g]; break; }
      if (v && out.indexOf(v) < 0) out.push(v);
    }
  });
  return out;
}
/* r5 (2026-12-05): a figure described by what it wears and carries (a nurse uniform, an enamel cap, a bell wrapped in cloth where the face should be) has none of
   the clues above. nh2Words: the words of a text — runs of 2+ kanji or 2+ katakana, a few general words left out. No list of creature words is added: the check
   below asks whether the words of the 姿 text themselves are written in the story sentences about the figure. */
var NH2_STOP = { '存在': 1, '様子': 1, '代わり': 1, '部分': 1, '全身': 1, '身体': 1, '人間': 1, '大きさ': 1, '高さ': 1, '長さ': 1, '場所': 1, '周囲': 1, '一部': 1, '全体': 1, '自分': 1, '相手': 1, '本人': 1 };
function nh2Words(text) {
  var t = String(text == null ? '' : text), o = {}, m, re = /[\u4e00-\u9fff\u3005]{2,}|[\u30a1-\u30fa\u30fc]{2,}/g;
  while ((m = re.exec(t))) { if (!NH2_STOP[m[0]]) o[m[0]] = 1; }
  return Object.keys(o).sort();
}
/* r5: the words of the 姿 text that are written in the story sentences about the figure. cue: its own name = \u0001, every other known name = \u0002.
   Not counted: a word inside a longer word already counted / the same letters twice (看護 inside 看護服); a word in a sentence that names only someone else;
   a word whose nearest name before it in its clause is someone else's (「\u0002の看護服」). A sentence without any name (it goes on about the figure) counts. */
function nh2WordHits(cue, shapeJa) {
  var ws = nh2Words(shapeJa).sort(function (a, b) { return (b.length - a.length) || (a < b ? -1 : a > b ? 1 : 0); });
  var S = String(cue == null ? '' : cue).split(/[。！？!?\n]/), used = [], out = [];
  ws.forEach(function (w) {
    for (var i = 0; i < S.length; i++) {
      var s = S[i]; if (s.indexOf('\u0002') >= 0 && s.indexOf('\u0001') < 0) continue;
      var at = -1, hit = false;
      while (!hit && (at = s.indexOf(w, at + 1)) >= 0) {
        var end = at + w.length, clash = false;
        for (var u = 0; u < used.length; u++) if (used[u][0] === i && at < used[u][2] && end > used[u][1]) { clash = true; break; }
        if (clash) continue;
        var pre = s.slice(s.lastIndexOf('、', at) + 1, at);
        if (pre.lastIndexOf('\u0002') > pre.lastIndexOf('\u0001')) continue;
        out.push(w); hit = true;
      }
      if (hit) {   /* every place this word is written is taken (a shorter word inside it is not a second word anywhere) */
        for (var k = 0; k < S.length; k++) { var q = -1; while ((q = S[k].indexOf(w, q + 1)) >= 0) used.push([k, q, q + w.length]); }
        return;
      }
    }
  });
  return out.sort();
}
/* the evidence check of a 姿 request. cueNoName: the story sentences about the figure with its own name replaced by \u0001 (other known names by \u0002); shapeJa: the 姿 text.
   OK = a creature clue in both (as before) OR two different words of the 姿 text written in those sentences (r5, nh2WordHits; noWords = true switches this second way off = r4).
   A count of legs / arms the text contradicts = refused.
   → { ok, why: '' | 'FEW' | 'CONFLICT_LEGS' | 'CONFLICT_ARMS', text: [tokens], look: [tokens], both: [tokens], words: [words of the 姿 text found in the sentences] } */
function nh2Evidence(cueNoName, shapeJa, noWords) {
  var tt = nh2Tokens(cueNoName), at = nh2Tokens(shapeJa), tk = Object.keys(tt).sort(), ak = Object.keys(at).sort();
  var both = ak.filter(function (k) { return tt[k] === 1; });
  var words = noWords ? [] : nh2WordHits(cueNoName, shapeJa);
  var of = function (ks, s) { return ks.filter(function (k) { return k.indexOf(s + ':') === 0; }); };
  var why = '';
  ['legs', 'arms'].forEach(function (s) {   /* r4: a total of this figure that is none of the counts of the 姿 text */
    var a = of(ak, s), b = nh2Totals(cueNoName, s);
    if (!why && a.length && b.length && !b.some(function (v) { return at[s + ':' + (NH2_SAME[v] || v)] === 1; })) why = 'CONFLICT_' + s.toUpperCase();
  });
  if (!why && !both.length && words.length < 2) why = 'FEW';
  return { ok: !why, why: why, text: tk, look: ak, both: both, words: words };
}
/* the free description of a labeled appearance: 「【人外（怪異）】姿：真鍮色の蛹型の存在・楕円の殻…」 → { ja: '真鍮色の蛹型の存在、楕円の殻…', vals: [...] } (null when there is none) */
function nh2ShapeOf(text) {
  var t = String(text == null ? '' : text).normalize('NFC').trim(), h = NH1_HEAD.exec(t);
  if (!h) return null;
  var vals = [];
  t.slice(h[0].length).split('／').forEach(function (seg) {
    var m = /^姿：(.*)$/.exec(seg.trim()); if (!m) return;
    m[1].split('・').map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (v) { if (vals.indexOf(v) < 0) vals.push(v); });
  });
  return vals.length ? { ja: vals.join('、').slice(0, 300), vals: vals } : null;
}
/* the image prompt of a figure with a translated 姿. o = the nh1Prompt input + shape (English) + view ('upper' | 'whole'). No negation words are added here. */
function nh2Prompt(o) {
  var st = NH1_STYLE[o.presetId] || NH1_STYLE['chronicle_dark_vn_v1@1'], tone = o.tone === 'horror' ? 'horror' : 'normal';
  var b = String(o.base || ''), humanoid = o.form === 'mixed';
  var ps = (o.parts || []).filter(function (p) { return p && p.en; }).map(function (p) { return { slot: p.slot, en: NH1B_EN[p.en] || p.en }; }).sort(function (x, y) { return NH1_ORDER.indexOf(x.slot) - NH1_ORDER.indexOf(y.slot); });
  var plan = ps.filter(function (p) { return NH1_PLAN[p.slot]; }).map(function (p) { return p.en; });
  var feat = ps.filter(function (p) { return !NH1_PLAN[p.slot]; }).map(function (p) { return p.en; });
  var frame = (o.view === 'upper' ? 'waist-up figure centered and filling the frame, the head, the torso and the arms inside the frame'
    : 'the whole body in view from top to bottom, centered and filling the frame, every limb inside the frame') + ', simple uncluttered background';
  var subj = b || (humanoid ? 'uncanny human-shaped being' : 'strange non-human creature');
  var details = (o.details || []).filter(Boolean).join(', ');
  var out = st[tone] + '. ' + frame + '. portrait of one ' + subj + '. its body: ' + String(o.shape || '') +
    (plan.length ? '. body plan: ' + plan.join(', ') : '') + (feat.length ? '. distinctive features: ' + feat.join(', ') : '') +
    (details ? '. details: ' + details : '') + (o.traits ? '. traits: ' + o.traits : '') + '. mood: ' + (tone === 'horror' ? 'unsettling, uncanny stillness' : 'otherworldly') +
    '. the body drawn exactly as described';
  return out.slice(0, 1800);
}
/* ---- NH2 core end ---- */
