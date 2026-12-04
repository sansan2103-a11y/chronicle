/* ---- NH2 core (laneNH2・2026-12-05) — the same text is inlined into the Pages module v292DfixNH1-nonhuman.js and the Worker. Pure functions, ES5.
   An unknown creature (no species word of the dictionaries) is described by free Japanese text in the label 「姿：…」 of the labeled appearance.
   nh2Slots: generic look slots of a creature, used ONLY for mx_ensure's "a look clue in the story text AND in the appearance" check and as the non-human cue. ---- */
var NH2_VER = 'nh2';
var NH2_SLOT = [
  [/殻|甲殻|外殻|甲羅/, 'shell'],
  [/(?:[三四五六七八九十百千]|何|数|無数)(?:十|百)?(?:本|対)(?:も)?の(?:脚|足|肢)|(?:脚|足|肢)が(?:[三四五六七八九十百千]|何|数|無数)(?:十|百)?(?:本|対)|[四六八]本脚|多脚|節足/, 'legs'],
  [/(?:[三四五六七八]|何|無数)(?:本|対)(?:も)?の(?:腕|手)|(?:腕|手)が(?:[三四五六七八]|何|無数)(?:十)?(?:本|対)|多腕/, 'arms'],
  [/(?:^|[^季関調音礼使小一文章骨])節(?:が|の|に|ごと|を|は)|体節/, 'segments'],
  [/顔(?:が|も|は|の)(?:な[いくかし]|無[いくかし])|頭(?:が|も|は|の)(?:な[いくかし]|無[いくかし])|目も鼻も口も(?:な|無)|目(?:が|も|は)(?:な[いくかし]|無[いくかし])/, 'noface'],
  [/真鍮|陶器|磁器|硝子|ガラス|水晶|青銅|蝋|針金|歯車|ゼンマイ|縫い目|継ぎ目|錆び/, 'material'],
  [/半透明|透明|透け|透き通/, 'clear'],
  [/(?:光|灯|灯り|明かり|炎|火)を(?:閉じ込め|宿|灯|放|帯)|発光|光る|光って|燐光|明滅/, 'glow'],
  [/穴(?:が|の|から|に)|空洞/, 'hole'],
  [/虫|蟲|蛹|ヤスデ|ムカデ|百足|蜘蛛|蛾|蟻|蜂|蠍|蛭/, 'insect'],
  [/人型|人の形|人ならぬ|人ならざる|人ではな|人間ではな|蛹型|虫型|獣型|異形/, 'shape'],
  [/無数の(?:目|眼|瞳)|(?:目|眼)が(?:三つ|四つ|五つ|六つ|八つ|無数|いくつも)/, 'eyes']
];
function nh2Slots(text) {
  var t = String(text == null ? '' : text), o = {};
  for (var i = 0; i < NH2_SLOT.length; i++) if (NH2_SLOT[i][0].test(t)) o['nh2_' + NH2_SLOT[i][1]] = 1;
  return o;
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
/* the image prompt of a figure with a translated 姿. o = the nh1Prompt input + shape (English). No negation words are added here. */
function nh2Prompt(o) {
  var st = NH1_STYLE[o.presetId] || NH1_STYLE['chronicle_dark_vn_v1@1'], tone = o.tone === 'horror' ? 'horror' : 'normal';
  var b = String(o.base || ''), humanoid = o.form === 'mixed';
  var ps = (o.parts || []).filter(function (p) { return p && p.en; }).map(function (p) { return { slot: p.slot, en: NH1B_EN[p.en] || p.en }; }).sort(function (x, y) { return NH1_ORDER.indexOf(x.slot) - NH1_ORDER.indexOf(y.slot); });
  var plan = ps.filter(function (p) { return NH1_PLAN[p.slot]; }).map(function (p) { return p.en; });
  var feat = ps.filter(function (p) { return !NH1_PLAN[p.slot]; }).map(function (p) { return p.en; });
  var frame = (humanoid ? 'waist-up figure centered and filling the frame, the head and every limb inside the frame'
    : 'the whole creature in view, centered and filling the frame, every limb inside the frame') + ', simple uncluttered background';
  var subj = b || (humanoid ? 'uncanny human-shaped being' : 'strange non-human creature');
  var details = (o.details || []).filter(Boolean).join(', ');
  var out = st[tone] + '. ' + frame + '. portrait of one ' + subj + '. its body: ' + String(o.shape || '') +
    (plan.length ? '. body plan: ' + plan.join(', ') : '') + (feat.length ? '. distinctive features: ' + feat.join(', ') : '') +
    (details ? '. details: ' + details : '') + (o.traits ? '. traits: ' + o.traits : '') + '. mood: ' + (tone === 'horror' ? 'unsettling, uncanny stillness' : 'otherworldly') +
    '. the body drawn exactly as described';
  return out.slice(0, 1800);
}
/* ---- NH2 core end ---- */
