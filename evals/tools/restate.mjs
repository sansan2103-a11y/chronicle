// evals/tools/restate.mjs — how much of a turn only says again what the previous turns already said. Program metric (A). No network.
// usage: node evals/tools/restate.mjs turns.json [from] [to]     turns.json = ["narrative of turn 1", "narrative of turn 2", ...] or [{ "narrative": "..." }, ...]
// Prints, per turn: carry = share of narration sentences (dialogue removed, 8+ characters) that are 60%+ the same (character pairs) as a sentence of the previous 2 turns;
//                   mama = count of 「〜のまま／たまま／ないまま」; ell = count of 「……」; dash = count of 「——」. These are helper numbers: the wording itself is not forbidden.
import fs from 'node:fs';
export const strip = (x) => String(x == null ? '' : x).replace(/[\s　、。，．！？!?…「」『』]/g, '');
export function pairs(x) { const t = strip(x), o = new Set(); for (let i = 0; i + 2 <= t.length; i++) o.add(t.slice(i, i + 2)); return o; }
export function sim(a, b) { const A = pairs(a), B = pairs(b); if (!A.size || !B.size) return 0; let n = 0; A.forEach((p) => { if (B.has(p)) n++; }); return n / Math.min(A.size, B.size); }
export const sentences = (t) => String(t || '').replace(/<[^>]+>/g, '').replace(/「[^」]*」/g, '').split(/[。\n]/).map((x) => x.trim()).filter((x) => x.length >= 8);
export function measure(cur, prev) { const c = sentences(cur), old = [].concat(...prev.map(sentences)); const t = String(cur || '');
  return { carry: c.length ? c.filter((x) => old.some((y) => sim(x, y) >= 0.6)).length / c.length : 0, n: c.length, mama: (t.match(/のまま|たまま|ないまま/g) || []).length, ell: (t.match(/……/g) || []).length, dash: (t.match(/——|――|──/g) || []).length }; }
if (process.argv[1] && process.argv[1].endsWith('restate.mjs') && process.argv[2] === '--selftest') {
  const a = '佐伯は板から肩を抜かないまま、首だけ伸ばした。縫灯の四本腕が軋む。', b = '佐伯は板から肩を抜かないまま、首だけ澪へ向けた。「待て」風が上がってくる。紙の端がめくれた。';
  const m = measure(b, [a]); const ok = Math.abs(m.carry - 1 / 3) < 1e-9 && m.mama === 1 && measure('まったく別の文をここに書く。', [a]).carry === 0;
  console.log(ok ? 'OK restate selftest' : 'FAIL restate selftest ' + JSON.stringify(m)); process.exit(ok ? 0 : 1);
} else if (process.argv[2]) {
  const T = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).map((x) => (typeof x === 'string' ? x : x.narrative)); const a = Math.max(2, +process.argv[3] || 2), b = Math.min(T.length, +process.argv[4] || T.length);
  let s = 0; for (let i = a; i < b; i++) { const m = measure(T[i], [T[i - 1], T[i - 2]]); s += m.carry; console.log((i + 1) + '\tcarry ' + Math.round(m.carry * 100) + '%\tmama ' + m.mama + '\tell ' + m.ell + '\tdash ' + m.dash); }
  console.log('average carry ' + Math.round(s / Math.max(1, b - a) * 100) + '% over ' + (b - a) + ' turns');
}
