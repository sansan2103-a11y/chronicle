# v46.69-nh2d candidate = w_v4668_nh2c.js (production, sha 54669457…) + NH2d (2026-12-06, Owner: the bell looks stuck on a face / a 怪異 should look uncanny).
#   Measured first (2026-12-06, real translator, 4 inputs): the 姿 translation already writes "… in place of a face / a head"; a changed translation instruction
#   did not change its wording. So the translation instruction is NOT changed. The changes are in how the picture order is assembled:
#   D2 a translated 姿 that says a thing is there in place of the face / head (or "headless"):
#      (a) the waist-up framing sentence says "the top of the figure" instead of "the head" (it promised a head to draw the thing on);
#      (b) one affirmative sentence is added after the 姿: "its face is the <thing>" (picture models follow a positive statement better than "in place of").
#      Every other 姿 picture: the same order as before, byte for byte (apart from D3).
#   D3 a 姿 picture whose label kind is 怪異・化け物・怪物・魔物 uses the uncanny variant of the story's art preset (cold light, subdued colours, mood "unsettling")
#      whatever the story's own setting. The line style of the preset is unchanged. Dictionary creatures (幽霊・狐 …), people and 妖怪 / 霊 labels: as before.
#   kill: env CHR_NH2D_OFF='1' → D2 and D3 off = v46.68-nh2c (root nh2d: 0).
import hashlib
SRC = '/home/claude/nh2_work/w_v4668_nh2c.js'
w = open(SRC, encoding='utf-8').read()
assert hashlib.sha256(w.encode()).hexdigest().startswith('54669457'), 'base is not production v46.68-nh2c'
def R(x, y, n=1):
    global w
    assert w.count(x) == n, (w.count(x), x[:90]); w = w.replace(x, y)
R("workerBuild: 'v46.68-nh2c',", "workerBuild: 'v46.69-nh2d', nh2d: ((String((env && env.CHR_NH2_OFF) || '') === '1' || String((env && env.CHR_NH2D_OFF) || '') === '1') ? 0 : 1),")
# D3
R("      tone: story && story.nhTone === 'horror' ? 'horror' : 'normal', er1x: (todo.length || nh2S) ? 1 : 0,",
  "      tone: ((story && story.nhTone === 'horror') || (shape && String((env && env.CHR_NH2D_OFF) || '') !== '1' && /怪異|化け物|怪物|魔物/.test(String(P.kindJa || '')))) ? 'horror' : 'normal',   /* ★v46.69-nh2d D3: a 姿 picture of a 怪異 is uncanny whatever the story's setting */\n      er1x: (todo.length || nh2S) ? 1 : 0,")
# D2
R("      if (p.__nh.shape) { o.shape = p.__nh.shape; o.view = p.__nh.view; o.traits = ''; return { prompt: nh2Prompt(o), style: null, ih1: '' }; }",
  """      if (p.__nh.shape) { o.shape = p.__nh.shape; o.view = p.__nh.view; o.traits = '';
        /* ★v46.69-nh2d D2: a thing in place of the face / head. (a) the framing sentence does not promise a head; (b) one affirmative sentence: "its face is the <thing>". */
        if (String((env && env.CHR_NH2D_OFF) || '') !== '1') {
          const sh0 = String(o.shape), mR = /(?:^|, )((?:(?!, ).)+?) in place of (?:a |an |its |the )?(face|head)\\b/i.exec(sh0), hl = /\\bheadless\\b/i.test(sh0);
          if (mR || hl) {
            if (mR) { const th = mR[1].replace(/^(?:a|an|the) /i, '').trim(); if (th && th.length <= 120) o.shape = sh0 + '. its ' + mR[2].toLowerCase() + ' is the ' + th; }
            let pr2 = nh2Prompt(o);
            if (o.view === 'upper') pr2 = pr2.split('the head, the torso and the arms inside the frame').join('the top of the figure, the torso and the arms inside the frame');
            return { prompt: pr2, style: null, ih1: '' };
          }
        }
        return { prompt: nh2Prompt(o), style: null, ih1: '' }; }""")
open('/home/claude/nh2_work/w_v4669_nh2d.js', 'w', encoding='utf-8').write(w)
print(hashlib.sha256(w.encode()).hexdigest(), len(w))
