# v46.69-nh2d candidate = w_v4668_nh2c.js (production, sha 54669457…) + NH2d (2026-12-06, Owner: the bell looks stuck on a face / a 怪異 should look uncanny).
#   Measured first (2026-12-06, real translator, 4 inputs): the 姿 translation already writes "… in place of a face / a head"; a changed translation instruction
#   did not change its wording. So the translation instruction is NOT changed. The changes are in how the picture order is assembled:
#   D2 a translated 姿 that says a thing is there in place of the face / head (or "headless") — GPT #NH2d (conditional GO):
#      (a) the waist-up framing sentence says "the top of the figure" instead of "the head" (it promised a head to draw the thing on);
#      (b) one affirmative sentence is added after the 姿 — face: "<thing> forms its entire face", head: "its head is <thing>" — only when exactly one
#          replacement is written and <thing> is a short phrase of its own. A headless figure gets (a) only.
#      Every other 姿 picture: the same order as before, byte for byte.
#   NOT included (GPT HOLD): "a 怪異 is always drawn with the uncanny variant" (D3) — the story's own setting stays in charge.
#   kill: env CHR_NH2D_OFF='1' → D2 off = v46.68-nh2c (root nh2d: 0).
import hashlib
SRC = '/home/claude/nh2_work/w_v4668_nh2c.js'
w = open(SRC, encoding='utf-8').read()
assert hashlib.sha256(w.encode()).hexdigest().startswith('54669457'), 'base is not production v46.68-nh2c'
def R(x, y, n=1):
    global w
    assert w.count(x) == n, (w.count(x), x[:90]); w = w.replace(x, y)
R("workerBuild: 'v46.68-nh2c',", "workerBuild: 'v46.69-nh2d', nh2d: ((String((env && env.CHR_NH2_OFF) || '') === '1' || String((env && env.CHR_NH2D_OFF) || '') === '1') ? 0 : 1),")
# D2
R("      if (p.__nh.shape) { o.shape = p.__nh.shape; o.view = p.__nh.view; o.traits = ''; return { prompt: nh2Prompt(o), style: null, ih1: '' }; }",
  """      if (p.__nh.shape) { o.shape = p.__nh.shape; o.view = p.__nh.view; o.traits = '';
        /* ★v46.69-nh2d D2 (GPT #NH2d): a thing in place of the face / head, or a headless figure.
           (a) the waist-up framing sentence does not promise a head; (b) ONE affirmative sentence after the 姿 — face: "<thing> forms its entire face", head: "its head is <thing>".
           (b) is added only when exactly one replacement is written and <thing> is a short phrase of its own (no other feature caught); otherwise the translation stays as it is. */
        if (String((env && env.CHR_NH2D_OFF) || '') !== '1') {
          const sh0 = String(o.shape), reR = /(?:^|, )((?:(?!, ).)+?) in place of (?:a |an |its |the )?(face|head)\\b/ig, all = []; let mR;
          while ((mR = reR.exec(sh0))) all.push(mR);
          const nIn = (sh0.match(/\\bin place of\\b/ig) || []).length, hl = /\\bheadless\\b/i.test(sh0);
          if (nIn || hl) {
            if (nIn === 1 && all.length === 1) { const th = all[0][1].trim(), part = all[0][2].toLowerCase();
              if (th && th.split(/\\s+/).length <= 9 && th.length <= 80 && !/\\b(?:wearing|dressed|uniform|figure|being|creature|body|and)\\b/i.test(th))
                o.shape = sh0 + (part === 'face' ? '. ' + th + ' forms its entire face' : '. its head is ' + th); }
            let pr2 = nh2Prompt(o);
            if (o.view === 'upper') pr2 = pr2.split('the head, the torso and the arms inside the frame').join('the top of the figure, the torso and the arms inside the frame');
            return { prompt: pr2, style: null, ih1: '' };
          }
        }
        return { prompt: nh2Prompt(o), style: null, ih1: '' }; }""")
open('/home/claude/nh2_work/w_v4669_nh2d.js', 'w', encoding='utf-8').write(w)
print(hashlib.sha256(w.encode()).hexdigest(), len(w))
