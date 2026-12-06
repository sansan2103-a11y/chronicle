// OPENTAG1 (2026-12-06): the opening's own instruction (G.startScene in index.html) ends with one line asking for <say> tags from the first spoken line;
// the kill key gives the old text; fix415's display mask matches both; nothing else carries the line. Node only, reads the shipped files.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); let fail = 0, n = 0;
const A = (c, m, d) => { n++; if (!c) { fail++; console.log('FAIL ' + m + (d !== undefined ? ' | ' + JSON.stringify(d).slice(0, 400) : '')); } };
const raw = fs.readFileSync(path.join(root, 'index.html')); const html = raw.toString('utf8');
const i = html.indexOf('startScene() {'), j = html.indexOf('setMode(m) {', i); const body = html.slice(i, j);
const m = body.match(/document\.getElementById\('inp'\)\.value = ([\s\S]*?);\n\s*this\.setMode\('STORY'\); this\.submit\(\);/);
A(!!m, 'startScene sets the input and submits it as STORY');
const mk = (off) => { const localStorage = { getItem: (k) => (off && k === 'v292DfixOPENTAG1Off') ? '1' : null }; const l = '県立A高校・旧校舎の入口前', h = '東 澄'; return eval(m[1]); };   // eslint-disable-line no-eval
const on = mk(false), off = mk(true), OLD = '物語の幕開け。県立A高校・旧校舎の入口前の景色と空気を遠景から描き、ゆっくり東 澄のいる場面へズームインする（冒頭から東 澄を出さなくてよい）', REM = '台詞は最初の一言から必ず <say who="名前">…</say> で書く。';
A(on === OLD + '\n' + REM, 'default: the old instruction + one line', on);
A(off === OLD, 'kill v292DfixOPENTAG1Off: exactly the old instruction', off);
A(html.split('台詞は最初の一言から必ず').length - 1 === 1, 'the line is written in exactly one place of index.html (the opening only; the comment words it differently)');
const R = eval(fs.readFileSync(path.join(root, 'v292Dfix415-opening-mask.js'), 'utf8').match(/var OPENING_RE = (\/.*\/);/)[1]); const norm = (x) => x.replace(/\s+/g, '');   // eslint-disable-line no-eval
A(R.test(norm(on)) && R.test(norm(off)) && R.test(norm(on.replace(/<[^>]*>/g, ''))), 'fix415 masks the opening with the line, without it, and with the tag stripped');
A(!R.test(norm(OLD + '\nそのあと澪が戸を開ける。')) && !R.test(norm('澪は戸を開ける。\n' + REM)), 'fix415 does not mask an input the player wrote');
A(raw.filter((b) => b === 0).length === 1, 'index.html still has its 1 NUL byte (bytes-safe edit)', raw.filter((b) => b === 0).length);
console.log(fail ? 'FAIL opentag1 ' + fail + '/' + n : 'OK opentag1 ' + n + ' checks'); process.exit(fail ? 1 : 0);
