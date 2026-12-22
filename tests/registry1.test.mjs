// REGISTRY1: "is this unit test really run?" is answered from what run_all.mjs actually started, not from its text.
// (GPT #COWORK-3192 T1-2: looking for the file name in the text also passed when the name was only written in a comment.)
import path from 'node:path'; import { fileURLToPath } from 'node:url';

export const NEEDS_MORE = /_(browser|integration\w*|rig)\.mjs$/;   // these need a browser or a Worker copy: named as NOT RUN, never counted as PASS
// wraps spawnSync: keeps, per test file of `dir`, the exit code of every start
export function recorder(spawnSync, dir) {
  const ran = new Map();
  const spawn = (cmd, args, opt) => { const r = spawnSync(cmd, args, opt), f = Array.isArray(args) && args[0]; if (typeof f === 'string' && path.dirname(path.resolve(f)) === path.resolve(dir)) { const k = path.basename(f); ran.set(k, (ran.get(k) || []).concat([r && !r.error && Number.isInteger(r.status) ? r.status : 'did not start or end'])); } return r; };
  return { spawn, ran };
}
export function judge(files, ran) {
  const notRun = files.filter(f => NEEDS_MORE.test(f)), units = files.filter(f => !NEEDS_MORE.test(f));
  return { notRun, leftOut: units.filter(f => !ran.has(f)), notOk: [...ran].filter(([, c]) => c.some(x => x !== 0)).map(([f, c]) => f + ' (' + c.join(',') + ')') };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let fail = 0, n = 0; const A = (ok, m) => { n++; if (!ok) { fail++; console.log('FAIL ' + m); } };
  const D = '/made/up/tests', go = (starts, files) => { const R = recorder((c, a) => (a[0].includes('dead') ? { error: new Error('x'), status: null } : { status: a[0].includes('red') ? 1 : 0 }), D); for (const a of starts) R.spawn('node', a); return judge(files, R.ran); };
  A(go([[D + '/a.test.mjs']], ['a.test.mjs']).leftOut.length === 0, 'a started test counts');
  A(go([], ['a.test.mjs']).leftOut.join() === 'a.test.mjs', 'a test that is only written in a comment (never started) is left out');
  A(go([['--check', D + '/a.test.mjs']], ['a.test.mjs']).leftOut.length === 1, 'checking the syntax of a test is not running it');
  A(go([['/elsewhere/a.test.mjs']], ['a.test.mjs']).leftOut.length === 1, 'a file of the same name in another folder does not count');
  A(go([[D + '/red.test.mjs']], ['red.test.mjs']).notOk.length === 1, 'a started test that fails is reported even if nobody looks at its result');
  A(go([[D + '/dead.test.mjs']], ['dead.test.mjs']).notOk.length === 1, 'a test that did not start or was cut off is reported');
  const b = go([], ['x_browser.mjs', 'y_integration_s2.mjs', 'copygate_rig.mjs', 'c.cjs']); A(b.notRun.length === 3 && b.leftOut.join() === 'c.cjs', 'browser / Worker tests are NOT RUN; a .cjs unit test must be run');
  console.log(fail ? 'NG registry1 ' + fail + '/' + n : 'OK registry1 ' + n + ' checks'); process.exit(fail ? 1 : 0);
}
