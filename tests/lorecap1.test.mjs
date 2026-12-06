// LORECAP1 (2026-12-06): LORE1 sends the world memo up to 2000 code points (was 400). Lore of 400 or less is unchanged; the kill key
// v292DfixLORE1CapOff gives the 400 cut back; capText() called without a cap (MEM3 r10) stays at 400. Node only, reads the shipped files. Synthetic text.
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); let fail = 0, n = 0;
const A = (c, m, d) => { n++; if (!c) { fail++; console.log('FAIL ' + m + (d !== undefined ? ' | ' + JSON.stringify(d).slice(0, 400) : '')); } };
const src = fs.readFileSync(path.join(root, 'v292DfixLORE1-world-lore.js'), 'utf8');
const mk = (ls) => { const L = new Map(Object.entries(ls || {})); const sb = { console: { log() {} }, setInterval() {}, localStorage: { getItem: (k) => (L.has(k) ? L.get(k) : null) } }; sb.window = sb; vm.createContext(sb); vm.runInContext(src, sb); return sb.__v292DfixLORE1; };
const cp = (s) => Array.from(s).length;
const P1 = '現代日本。海沿いの小さな町「潮見町」が舞台。古い商店街と漁港、丘の上の中学校がある。一見するとごく普通の静かな町。\n\nしかしある晩を境に、町とよく似ているのに何かが違う場所が現れる。濃い霧、止まった時計、聞き覚えのない鐘の音。';
const LIST = '\n\n【学校の七不思議】（生徒の間の噂）\n1. 誰もいない放送室から流れる校歌\n2. 一段増える観覧席の階段\n3. 向きが変わる得点板\n4. 跳ね続けるボール\n5. 一人多く写る卒業写真\n6. 床下から聞こえる波の音\n7. 鍵のかかった地下倉庫';
const MID = P1 + '\n\n【主な地名】' + '潮見港／浜通り商店街／潮見診療所／灯台。'.repeat(12) + LIST + '\n\n【町に潜む謎】（真相は未確定）移住者が多い理由／灯台の古い日誌。';   // 400 < len < 2000
const HUGE = MID + '\n\n' + '霧の夜には鐘が鳴る。'.repeat(300);   // > 2000
const NEW = mk({}), KILL = mk({ v292DfixLORE1CapOff: '1' });
A(cp(P1) <= 400 && cp(MID) > 400 && cp(MID) < 2000 && cp(HUGE) > 2000, 'fixture sizes', [cp(P1), cp(MID), cp(HUGE)]);
A(NEW.capNow() === 2000 && KILL.capNow() === 400 && NEW.cap === 400 && NEW.capFull === 2000, 'cap: 2000 by default, 400 with the kill key');
A(NEW.compose(P1).block === KILL.compose(P1).block && NEW.compose(P1).d.cut === false, 'lore of 400 or less: the block is the same with and without the kill key');
const m = NEW.compose(MID), k = KILL.compose(MID);
A(m.d.cut === false && m.d.sentCp === cp(MID) && m.block.includes('7. 鍵のかかった地下倉庫') && m.block.includes('【町に潜む謎】'), 'a 400-2000 lore is sent whole (the list and the last section arrive)', m.d);
A(k.d.cut === true && k.d.sentCp <= 400 && !k.block.includes('7. 鍵のかかった地下倉庫'), 'kill: cut at 400 as before (the list does not arrive)', k.d);
A(k.block === '\n' + KILL.markers.head + k.block.slice(1 + KILL.markers.head.length), 'kill: block shape unchanged') ;
const body = (b) => b.slice(b.indexOf('\n', 2) + 1, b.lastIndexOf('\n' + NEW.markers.end));
A(body(k.block) === NEW.capText(MID).text.replace(/^\s+|\s+$/g, ''), 'kill: the sent text is exactly the 400 cut (same function MEM3 uses)');
A(body(m.block).startsWith(body(k.block)), 'the new text begins with the old text (nothing reordered)');
const h = NEW.compose(HUGE);
A(h.d.cut === true && h.d.cutMode === 'sentence' && h.d.sentCp <= 2000 && h.d.sentCp > 1900 && /[。！？]$/.test(body(h.block)), 'over 2000: cut at the last sentence end inside 2000', h.d);
A(NEW.capText(HUGE).cp <= 400 && NEW.capText(HUGE).cut === true && NEW.capText(HUGE, 2000).cp === h.d.sentCp, 'capText() without a cap stays at 400 (MEM3 r10 range unchanged)');
A(m.block.split(NEW.markers.head).length - 1 === 1 && m.block.split(NEW.markers.end).length - 1 === 1, 'one head marker and one end marker');
const gm = NEW.compose(P1 + '\n\n【GM専用】黒幕は灯台守である。' + LIST);
A(!gm.block.includes('黒幕') && gm.d.gmRemoved === true, 'GM-only sections are still removed before sending');
const gmLate = NEW.compose(MID + '\n\n【GM専用・真相】地下倉庫の鍵は校長が持っている。\n\n【後日談】春には取り壊される予定。');
A(cp(MID) > 400 && !gmLate.block.includes('校長が持っている') && gmLate.block.includes('春には取り壊される予定') && gmLate.d.gmSections === 1, 'a GM-only section that sits after the first 400 characters is removed too; the public section after it still arrives', gmLate.d);
const ui = fs.readFileSync(path.join(root, 'v292Dfix873-scenario-creator.js'), 'utf8');
A(!/\/ 400 文字/.test(ui) && /合計が\{cap\}文字を超えています/.test(ui) && /function loreCap\(\)\{ return lsg\('v292DfixLORE1CapOff'\) === '1' \? 400 : 2000; \}/.test(ui), 'scenario creator shows the same limit (2000, or 400 with the kill key)');
console.log(fail ? 'FAIL lorecap1 ' + fail + '/' + n : 'OK lorecap1 ' + n + ' checks'); process.exit(fail ? 1 : 0);
