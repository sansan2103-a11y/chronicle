// =====================================================================
// Chronicle TRPG - v292DfixLE3: iPhone 幅だけ、ゲーム画面の上のバーを 1 行にして「展開の描写」を広げる（Owner #129 / UX-09）
// ---------------------------------------------------------------------
//   ・幅 520px 以下（iPhone 縦）だけ。PC / iPad / 横向きは 1 byte も変わらない（CSS は media query の中だけ）。
//   ・上のバー: 「◈ CHRONICLE　🏠 ホーム　☰」の 1 行。☰ を 1 回押すと 調整 / キャラ / 設定 / カード / 記憶 / 見る が出る（もう 1 回で閉じる）。
//   ・ボタンは動かさない・作り直さない（DOM の移動 0）。CSS で出し分けるだけ＝fix243（調整の ▾ 件数）・fix145・fix313-315 は従来どおり。
//   ・「展開の描写」: 上のバーが減った分を、会話ログ（従来の高さのまま）ではなく展開の描写へ回す。
//   ・状態表示（topStatus）は 1 行にするため、バーの下へ重ねて出す（文字があるときだけ・場所は取らない）。
//   ・kill: localStorage v292DfixLE3Off='1'（☰ を作らず CSS も入れない）
// =====================================================================
(function(){
  'use strict';
  if (window.__v292DfixLE3) return; window.__v292DfixLE3 = true;
  try { if (localStorage.getItem('v292DfixLE3Off') === '1') return; } catch(e){}
  var MQ = '(max-width:520px)';
  var le3bOff = false; try { le3bOff = localStorage.getItem('v292DfixLE3bOff') === '1'; } catch(e){}
  var le3cOff = false; try { le3cOff = localStorage.getItem('v292DfixLE3cOff') === '1'; } catch(e){}
  var IDS = ['v243-toggle', 'v313-btn', 'v314-btn', 'v315-btn'], CLS = ['v292Dfix145-charlist-btn', 'le3-set'];
  var pre = 'html body #topbar';
  function sel(prefix, tail){ var a = []; IDS.forEach(function(i){ a.push(prefix + ' #' + i + (tail || '')); }); CLS.forEach(function(c){ a.push(prefix + ' .' + c + (tail || '')); }); return a.join(','); }
  var css = '#le3-menu-btn{display:none}\n'
    + '@media ' + MQ + '{\n'
    + pre + '{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:max(6px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) 6px max(8px,env(safe-area-inset-left));row-gap:6px;column-gap:6px;}\n'
    + pre + ' h1{order:1;flex:1 1 0;min-width:0;margin:0;font-size:15px;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}\n'
    + pre + ' #v527-home{order:2;}\n'
    + pre + ' #le3-menu-btn{order:3;display:inline-flex !important;align-items:center;justify-content:center;min-width:44px;min-height:32px;padding:4px 12px;border-radius:8px;cursor:pointer;font:inherit;font-size:17px;line-height:1;background:var(--s2,#17172a);color:var(--tx,#e0def0);border:1px solid var(--border,rgba(139,118,240,.3));}\n'
    + pre + '.le3-open #le3-menu-btn{background:var(--s3,#2a2a46);border-color:#7a7ac0;}\n'
    + pre + ' > :where(*:not(h1):not(#v527-home):not(#le3-menu-btn):not(#topStatus)){order:9;flex:1 1 calc(50% - 3px);min-width:0;}\n'
    + sel(pre + ':not(.le3-open)') + '{display:none !important;}\n'
    /* ★LE3b（2026-12-06・Owner「調整を開いていじってそのまま閉じると見にくいまま」・kill v292DfixLE3bOff='1'）: ☰ を閉じたら、調整の中身（fix243 が畳む画風・アイコン・主人公の喋り方・文体など）も隠す。
       今までは ☰ を閉じても 調整 が開いたままだと中身だけが上のバーに残り、画面の 3 分の 1 を取っていた。調整の開閉の記憶（fix243）は変えない＝次に ☰ を開くと前のまま出る。 */
    + (le3bOff ? '' : pre + ':not(.le3-open) .v243-foldable{display:none !important;}\n')
    + pre + '.le3-open::before{content:"";order:4;flex:0 0 100%;height:0;}\n'
    + (le3cOff ? '' : pre + '.le3-open{z-index:60;box-shadow:0 10px 24px rgba(0,0,0,.55);}\n')
    + sel(pre + '.le3-open') + '{order:5;display:inline-flex !important;align-items:center;justify-content:center;flex:0 0 calc((100% - 12px) / 3);min-width:0;box-sizing:border-box;padding-left:4px;padding-right:4px;white-space:nowrap;}\n'
    + pre + ' #topStatus{position:absolute;left:8px;right:8px;top:100%;z-index:40;margin:0;padding:3px 10px;font-size:11px;line-height:1.4;border-radius:0 0 8px 8px;background:rgba(20,20,34,.94);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;order:0;}\n'
    + pre + ' #topStatus:empty{display:none;}\n'
    /* 展開の描写へ空きを回す: 会話ログは従来とほぼ同じ高さのまま、展開の描写は上限（50%）を外して残りを全部使う */
    + 'html body.v100-split #narrative-col, html body.v292-mobile #narrative-col{flex:1 1 auto !important;max-height:none !important;min-height:0 !important;}\n'
    + 'html body.v100-split #dialogue-col, html body.v292-mobile #dialogue-col{flex:0 0 auto !important;height:clamp(110px,calc((100dvh - 290px) / 2),232px) !important;max-height:35vh !important;min-height:0 !important;}\n'
    + 'html body #composer{padding-bottom:max(6px,env(safe-area-inset-bottom)) !important;}\n'
    + '}';
  // PHMENU1: 既存ナビ・保存処理を使う。幅を戻すか閉じたら装飾を解除する。
  var modern = !le3bOff && !le3cOff;
  try { if (localStorage.getItem('v292DfixPHMENU1Off') === '1') modern = false; } catch(e){}
  var items = [
    ["h1", '', '<path d="M12 1 23 13 12 25 1 13Z M12 6 18.5 13 12 20 5.5 13Z"/><path d="m12 10 2 3-2 3-2-3Z" fill="currentColor" stroke="none"/>'],
    ["#v527-home", 'ホーム', '<path d="M3 10 12 3l9 7v10H3ZM9 20v-7h6v7"/>'],
    ["#le3-menu-btn", 'メニューを閉じる', '<path d="M6 6l12 12M18 6 6 18"/>'],
    ["#v243-toggle", '調整', '<path d="M3 5h5m4 0h9M3 12h11m4 0h3M3 19h3m4 0h11"/><circle cx="10" cy="5" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="19" r="2"/>'],
    [".v292Dfix145-charlist-btn", 'キャラ', '<circle cx="9" cy="8" r="3.6"/><path d="M2 20v-1a6.9 5.5 0 0 1 14 0v1m-1-15a3.5 3.5 0 0 1 0 6.5m3 3q4 1 4 5"/>'],
    ["#v313-btn", 'カード', '<path d="M5 7V4a1 1 0 0 1 1-1h12q1 0 1 1v3"/><rect x="3" y="7" width="18" height="14" rx="2.5"/><path d="M9 11h6"/>'],
    ["#v314-btn", '記憶', '<path d="M12 6q-5-3-10-1v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M5 9q2-1 4 .2M5 13q2-1 4 .2M16 5v6l1.5-1.5L19 11V4.6"/>'],
    [".le3-set", '設定', '<path d="M10 2h4l.8 3 2.1 1.2 3-.8 2 3.5-2.2 2.3v2l2.2 2.1-2 3.5-3-.9-2.1 1.2L14 22h-4l-.8-2.9-2.1-1.2-3 .9-2-3.5 2.2-2.1v-2L2.1 9l2-3.6 3 .8L9.2 5Z"/><circle cx="12" cy="12" r="3.4"/>'],
    ["#v315-btn", '見る', '<path d="M2 12Q12-3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>']
  ];
  if (modern) {
    css += `@media (max-width:520px){
&{background:#191927;gap:0!important;padding:max(5px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) 0 max(14px,env(safe-area-inset-left))!important;border-bottom:1px solid #403b59;border-radius:0 0 20px 20px;box-shadow:0 16px 28px #03031088;box-sizing:border-box;max-height:94vh;max-height:94dvh;overflow-y:auto;overscroll-behavior:contain;align-content:flex-start;color:#e7e5f4}
& > h1,& #v527-home,& #le3-menu-btn{display:flex;align-items:center;justify-content:center;font-size:0!important;gap:7px;height:44px;min-height:44px;box-sizing:border-box;padding:0!important;border:0!important;background:transparent!important;color:#d4d1e6}
& > h1{justify-content:flex-start;gap:5px;letter-spacing:0}
& > h1::after{content:"CHRONICLE";font:700 clamp(13px,4vw,17px) Arial,sans-serif;letter-spacing:.12em;color:#eeedff}
& #v527-home{gap:4px;margin:0 10px 0 0;min-width:68px}
& #v527-home::after{content:"ホーム";font-size:12px;font-weight:600}
& #le3-menu-btn{background:#2b2940!important;border-radius:12px}
&::before{border-top:1px solid #343248;margin:5px 0 0}
& > :is(#v243-toggle,.v292Dfix145-charlist-btn,#v313-btn,#v314-btn,.le3-set,#v315-btn){
 position:relative;flex:1 1 12%!important;min-width:0!important;max-width:none;margin:0!important;padding:0!important;gap:5px;flex-direction:column;height:66px;
 font-size:0!important;line-height:1;border:0!important;border-bottom:1px solid #383549!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;color:#c3c0d6!important}
& #v243-toggle .v243-caret{display:none}
& > :is(#v243-toggle,.v292Dfix145-charlist-btn,#v313-btn,#v314-btn,.le3-set,#v315-btn)::after{content:attr(aria-label);font:500 12px/1.3 system-ui,sans-serif}
&:not(.v243-collapsed) #v243-toggle{color:#c6afff!important;background:linear-gradient(currentColor,currentColor) bottom center/38px 3px no-repeat!important}
&:not(.v243-collapsed) #v243-toggle::after{font-weight:700}
& :is(button,select):focus-visible{outline:2px solid #c9afff;outline-offset:-2px}
& > :is(#hv1-adj,#v292-artpreset-wrap,#ux72-icon-wrap){margin:0!important;flex:1 1 100%!important;box-sizing:border-box;min-width:0;max-width:100%;border-bottom:1px solid #343248;padding:0 4px;color:#e2dff2!important}
& #hv1-adj,& #v292-artpreset-wrap{order:12;flex-direction:row!important;flex-wrap:wrap;align-items:center;gap:0!important;justify-content:space-between;min-height:48px}
& #v292-artpreset-wrap{order:13;padding:0 4px!important}
& #hv1-adj .hv1-cap,& #v292-artpreset-wrap > span:first-child{font-size:0!important;opacity:1}
& #hv1-adj .hv1-cap::after{content:"主人公の台詞";font:600 14px system-ui}
& #v292-artpreset-wrap > span:first-child::after{content:"画風";font:600 14px system-ui}
& :is(#hv1-adj,#v292-artpreset-wrap) select{appearance:none;-webkit-appearance:none;flex:0 1 auto!important;width:auto!important;min-width:0;max-width:calc(100% - 86px)!important;min-height:44px;padding:0 22px 0 0!important;font:600 16px/1.4 system-ui!important;direction:ltr;text-align:right;text-align-last:right;color:#cbb7ff!important;border:none!important;background:transparent url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='m3 6 5 5 5-5' stroke='%23cbb7ff' stroke-width='1.5' fill='none'/%3E%3C/svg%3E") no-repeat center right/16px!important}
& select option{color:#eceaf8;background:#202034}
& select:disabled{opacity:.65}
& #hv1-adj .hv1-note,& #v292-artpreset-note{flex:1 1 100%;text-align:left!important;white-space:normal;text-wrap:pretty;letter-spacing:-.035em;color:#bdbad1!important;font-size:12px;line-height:1.55;padding-bottom:10px;max-width:none;margin:0!important}
& #ux72-icon-wrap{order:14;padding:12px 4px}
& #ux72-icon-wrap .ux72-row{width:100%;gap:clamp(6px,3vw,14px);align-items:flex-start}
& #ux72-icon-wrap.le3-choices > span:first-child,& #ux72-icon-wrap.le3-choices select{display:none!important}
& .le3-choice{display:flex;flex:1 1 0;min-width:0;flex-direction:column;gap:7px;font:600 12px system-ui;text-align:left}
& .le3-options{display:flex;background:#0f0f1d;box-shadow:inset 0 0 0 1px #393750;border-radius:11px}
& .le3-options button{flex:1 1 0;min-width:0;min-height:44px;margin:0;padding:0;border:3px solid transparent;border-radius:11px;background:transparent;background-clip:padding-box;color:#c2bfd8;white-space:nowrap;font:500 clamp(11px,3.25vw,13px) system-ui;cursor:pointer}
& .le3-options button[aria-pressed=true]{background-color:#59478c;box-shadow:inset 0 0 0 1px #9075c8;color:white;font-weight:bold}
& .le3-options button:disabled{opacity:.55;cursor:default}
& #v292-health{color:var(--le3-health,#c2bfd8)!important;order:15;flex-direction:row!important;align-items:center!important;font-weight:600;flex:1 1 100%!important;margin:0!important;border:none!important;background:none!important;font-size:13px!important;padding:0 4px!important;min-height:42px;justify-content:flex-start;gap:9px}
& #v292-health::before{content:"";width:7px;height:7px;background:currentColor;border-radius:50%}
& #topStatus:not(:empty){position:static;order:20;flex:1 1 100%;box-sizing:border-box;max-width:100%}
@media (max-width:345px){
 & #hv1-adj select{font-size:14px!important}
}
@media (max-width:319px){
 & #ux72-icon-wrap .ux72-row{flex-direction:column}
 & .le3-choice{width:100%;flex:auto}
 & .le3-options button{font-size:13px}
}
}`.replace(/&/g, pre + '.le3-open.le3-modern');
    css += '@media ' + MQ + '{';
    items.forEach(function(item,i){
      var key = pre + '.le3-open.le3-modern > ' + item[0], size = [23,18,22][i] || 22;
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 '+(i ? 24 : 26)+'" stroke="black" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" fill="none">'+item[2]+'</svg>';
      var mask = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '") center/contain no-repeat';
      if (i >= 3) css += key + '{order:' + (i+2) + '!important}';
      css += key + '::before{content:"";width:'+size+'px;height:'+size+'px;flex:none;background:'+(i ? 'currentColor' : '#bca7ff')+';-webkit-mask:'+mask+';mask:'+mask+'}';
    });
    css += '}';
  }
  // UX72 が提供する 3 択だけをボタンにする。仕様が異なる場合は select のまま。
  var wide = true;
  try { wide = localStorage.getItem('v292DfixPCMENU1Off') !== '1'; } catch(e){}
  function desktop(){ return wide && window.matchMedia && window.matchMedia('(min-width:768px)').matches; }
  if (modern && wide) {
    css += `@media(min-width:768px){
&{display:flex;flex-flow:row wrap;reading-flow:flex-visual;gap:0 4px!important;align-items:center;padding:0 clamp(12px,1.5vw,22px)!important;box-sizing:border-box;background:#171725!important;border-bottom:1px solid #35334a!important;box-shadow:0 5px 20px #04040c21;color:#dfddef;overflow:visible!important;position:relative;z-index:12}
&>[hidden]{display:none!important}
&>h1{order:0;display:flex;align-items:center;gap:9px;letter-spacing:0;font-size:0!important;margin:0!important;flex:0 0 auto!important;height:48px}
&>h1::after{content:"CHRONICLE";font:700 16px Arial,sans-serif;letter-spacing:.14em;color:#f1efff}
& #topStatus{min-width:0;margin:0!important;flex:0 1 auto;max-width:14%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
& #topStatus:empty{display:none}
&>#v292-health{order:1!important;margin:0 0 0 13px!important;min-height:0;flex-direction:row!important;display:inline-flex;align-items:center;gap:7px;font:500 12px system-ui!important;padding:3px 0 3px 15px!important;border:none!important;border-left:1px solid #413e58!important;border-radius:0!important;background:none!important;color:var(--le3-health,#aca7c9)!important;white-space:nowrap}
& #v292-health::before{content:"";height:6px;width:6px;border-radius:50%;background:currentColor}
&>:is(#v527-home,#v243-toggle,.v292Dfix145-charlist-btn,#v313-btn,#v314-btn,.le3-set,#v315-btn){
display:inline-flex;align-items:center;justify-content:center;gap:7px;flex:0 0 auto!important;height:38px;box-sizing:border-box;margin:0!important;padding:0 clamp(8px,1vw,16px)!important;background:transparent!important;font-size:0!important;border:0!important;box-shadow:none!important;border-radius:9px!important;color:#cfcbdf!important;white-space:nowrap;cursor:pointer}
&>:is(#v527-home,#v243-toggle,.v292Dfix145-charlist-btn,#v313-btn,#v314-btn,.le3-set,#v315-btn)::after{content:attr(aria-label);font:500 14px/1.2 system-ui,sans-serif;letter-spacing:.02em}
&>:is(#v527-home,#v243-toggle,.v292Dfix145-charlist-btn,#v313-btn,#v314-btn,.le3-set,#v315-btn):hover{color:#f6f4ff!important;background:#29283d!important}
& #v527-home{order:2!important;margin-left:auto!important}
& #v243-toggle .v243-caret{display:none}
&:not(.v243-collapsed) #v243-toggle{background:#342d53!important;color:#d8c6ff!important}
& #v243-toggle::after{padding-right:18px;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='13' height='13' viewBox='0 0 16 16'%3E%3Cpath d='M3 10l5-5 5 5' stroke='%23ccb9ff' stroke-width='1.7' stroke-linecap='round' fill='none'/%3E%3C/svg%3E") center right no-repeat}
&.v243-collapsed #v243-toggle::after{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='13' height='13' viewBox='0 0 16 16'%3E%3Cpath d='M3 6l5 5 5-5' stroke='%23ccb9ff' stroke-width='1.7' stroke-linecap='round' fill='none'/%3E%3C/svg%3E")}
&:not(.v243-collapsed)::after{content:"";flex:0 0 100%;order:11;border-top:1px solid #363349;height:0}
&>:is(#hv1-adj,#v292-artpreset-wrap,#ux72-icon-wrap){order:12!important;flex:1 1 1px!important;max-width:none!important;min-width:0!important;position:relative;box-sizing:border-box;gap:10px!important;height:48px;align-items:center!important;flex-direction:row!important;justify-content:flex-start;white-space:nowrap;margin:0!important;color:#c2bed8!important;padding:0!important}
&>#hv1-adj{flex-grow:1.16!important}
&>#v292-artpreset-wrap{order:13!important;flex-grow:.83!important;justify-content:center}
&>#ux72-icon-wrap{order:14!important;flex-grow:1.86!important;justify-content:flex-end}
& #hv1-adj .hv1-cap,& #v292-artpreset-wrap>span:first-child{font-size:0!important;opacity:1}
& #hv1-adj .hv1-cap::after,& #v292-artpreset-wrap>span:first-child::after{content:"主人公の台詞";font:500 13px system-ui;color:#cac6df}
& #v292-artpreset-wrap>span:first-child::after{content:"画風"}
& :is(#hv1-adj,#v292-artpreset-wrap) select{font:600 13px system-ui!important;appearance:none;-webkit-appearance:none;height:34px;box-sizing:border-box;min-width:0;flex:0 1 auto;width:auto!important;padding:0 28px 0 11px!important;color:#e4dafd!important;border:1px solid #494262!important;border-radius:8px!important;background:#26243a url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 16 16'%3E%3Cpath d='M3 6l5 5 5-5' stroke='%23ccb9ff' stroke-width='1.6' stroke-linecap='round' fill='none'/%3E%3C/svg%3E") center right 9px no-repeat!important}
& #hv1-adj .hv1-note,& #v292-artpreset-note{position:absolute;top:calc(100% - 6px);left:0;opacity:0!important;pointer-events:none;z-index:2;width:290px!important;max-width:85vw!important;margin:0!important;padding:10px 14px!important;border:1px solid #494360;border-radius:10px;white-space:normal!important;color:#e1dcf1!important;text-align:left;font:13px/1.6 system-ui!important;background:#25233a;box-shadow:0 6px 18px #03030a77}
& :is(#hv1-adj,#v292-artpreset-wrap):is(:hover,:focus-within) :is(.hv1-note,#v292-artpreset-note):not(:empty){opacity:1!important}
& #ux72-icon-wrap.le3-choices>span:first-child,& #ux72-icon-wrap.le3-choices select{display:none!important}
& #ux72-icon-wrap .ux72-row{gap:clamp(10px,1.8vw,28px);width:100%;align-items:center;justify-content:flex-end}
& .le3-choice{display:flex;align-items:center;gap:10px;color:#cac6df;font:500 13px system-ui}
& .le3-options{display:flex;background:#10101e;border:1px solid #3d3956;border-radius:9px;padding:2px}
& .le3-options button{margin:0!important;min-width:clamp(29px,3vw,40px);color:#c6c2d9!important;font:500 13px system-ui!important;padding:0 6px!important;box-sizing:border-box;line-height:1;border-radius:6px!important;background:transparent!important;height:28px!important;border:1px solid transparent!important;cursor:pointer}
& .le3-options button:hover{background:#2c2942!important}
& .le3-options button[aria-pressed=true]{background:#574582!important;border-color:#9574de!important;color:white!important}
& :is(button,select):focus-visible{outline:2px solid #ccb4ff;outline-offset:2px}
& select option{color:#eeeafb;background:#1e1c2e}
& :is(button,select):disabled{opacity:.52;cursor:default}
}
@media(min-width:768px) and (max-width:1080px){
& .le3-choice{gap:5px;font-size:12px}
& #ux72-icon-wrap .ux72-row{gap:10px}
& .le3-options button{padding-inline:4px!important;font-size:12px!important}
& #hv1-adj .hv1-cap::after{content:"主人公"}
& #hv1-adj,& #v292-artpreset-wrap{gap:6px!important}
& #v292-health{margin-left:6px!important;padding-left:10px!important}
}
@media(min-width:768px) and (max-width:899px){
& {padding-inline:10px!important;gap:0!important}
&>h1{gap:4px}
&>h1::after{font-size:14px;letter-spacing:.07em}
& #v292-health{padding-left:6px!important}
&>:is(#v527-home,#v243-toggle,.v292Dfix145-charlist-btn,#v313-btn,#v314-btn,.le3-set,#v315-btn){gap:4px!important;padding-inline:7px!important}
&>:is(#v527-home,#v243-toggle,.v292Dfix145-charlist-btn,#v313-btn,#v314-btn,.le3-set,#v315-btn)::after{font-size:13px}
&>:is(#hv1-adj,#v292-artpreset-wrap,#ux72-icon-wrap){height:72px!important;justify-content:center;align-items:center}
&>:is(#hv1-adj,#v292-artpreset-wrap){flex-direction:column!important;gap:5px!important}
& #hv1-adj .hv1-cap::after{content:"主人公の台詞"}
& .le3-choice{flex-direction:column;gap:5px}
& .le3-options button{min-width:37px}
& #ux72-icon-wrap .ux72-row{justify-content:space-evenly;gap:5px}
& .le3-choice,& #ux72-icon-wrap .ux72-row{flex:1 1 auto}
}
`.replace(/&/g,pre + '.le3-wide.le3-modern');
    css += '@media(min-width:768px){';
    items.forEach(function(item,i){
      if (i===2) return;
      var key = pre + '.le3-wide.le3-modern > ' + item[0], size = i===0?23:18;
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 '+(i ? 24 : 26)+'" stroke="black" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" fill="none">'+item[2]+'</svg>';
      var mask = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '") center/contain no-repeat';
      if (i>=3) css+=key+'{order:'+(i+1)+'!important}';
      css += key + '::before{content:"";width:'+size+'px;height:'+size+'px;flex:none;background:'+(i ? 'currentColor' : '#bca7ff')+';-webkit-mask:'+mask+';mask:'+mask+'}';
    });
    css+='}';
  }

  function choices(w){
    var row = w.querySelector('.ux72-row');
    if (!row) return;
    var sels = Array.from(row.querySelectorAll('select'));
    var valid = sels.length && sels.every(function(s){
      return /^(size|zoom)$/.test(s.dataset.ux72) && s.options.length === 3 && s.selectedIndex >= 0;
    });
    var groups = row.querySelectorAll('.le3-choice');
    if (!valid || groups.length !== sels.length || sels.some(function(s,i){ return groups[i].source !== s || groups[i].opts.some(function(o,j){ return o !== s.options[j]; }); })){
      groups.forEach(function(g){ g.remove(); });
      w.classList.remove('le3-choices');
      if (!valid) return;
      sels.forEach(function(s){
        var g = document.createElement('span'), opts = document.createElement('span');
        g.source = s; g.opts = Array.from(s.options); g.className = 'le3-choice'; g.textContent = s.dataset.ux72 === 'size' ? 'アイコンの大きさ' : '顔の拡大';
        opts.className = 'le3-options'; opts.setAttribute('role','group'); opts.setAttribute('aria-label',g.textContent);
        Array.from(s.options).forEach(function(o,i){
          var btn = document.createElement('button'); btn.type = 'button';
          btn.addEventListener('click', function(){
            if (!s.isConnected || s.disabled || s.options[i] !== o || o.disabled) return;
            if (s.selectedIndex !== i){ s.selectedIndex = i; s.dispatchEvent(new Event('change',{bubbles:true})); }
            choices(w);
          });
          opts.appendChild(btn);
        });
        g.appendChild(opts); row.appendChild(g);
      });
      groups = row.querySelectorAll('.le3-choice');
      w.classList.add('le3-choices');
    }
    sels.forEach(function(s,i){
      groups[i].querySelectorAll('button').forEach(function(btn,j){
        var o = s.options[j], txt = o.text.replace(/^顔\s*/,''), on = String(j === s.selectedIndex);
        if (btn.textContent !== txt) btn.textContent = txt;
        if (btn.getAttribute('aria-pressed') !== on) btn.setAttribute('aria-pressed', on);
        if (btn.disabled !== (s.disabled || o.disabled)) btn.disabled = s.disabled || o.disabled;
      });
    });
  }
  var labelled = new Map();
  function decorate(b){
    if (!modern) return;
    var pc=desktop();
    b.classList.toggle('le3-wide',!!pc);
    if ((!pc && (!isOpen() || !phone())) || !b.querySelector('#v243-toggle')){
      if (!b.classList.contains('le3-modern')) return;
      b.classList.remove('le3-modern');
      labelled.forEach(function(old,el){
        ['aria-label','aria-expanded'].forEach(function(k,i){
          if (i && el.id !== 'v243-toggle') return;
          if (old[i] === null) el.removeAttribute(k); else el.setAttribute(k,old[i]);
        });
      });
      b.style.removeProperty('--le3-health');
      labelled.clear();
      b.querySelectorAll('.le3-choice').forEach(function(g){ g.remove(); });
      var wrap = b.querySelector('#ux72-icon-wrap'); if (wrap) wrap.classList.remove('le3-choices');
      return;
    }
    items.forEach(function(item){
      if (!item[1] || (pc && item[0]==='#le3-menu-btn')) return;
      var el = b.querySelector(item[0]); if (!el) return;
      if (!labelled.has(el)) labelled.set(el,[el.getAttribute('aria-label'),el.getAttribute('aria-expanded')]);
      if (el.getAttribute('aria-label') !== item[1]) el.setAttribute('aria-label',item[1]);
      if (el.id === 'v243-toggle'){
        var expanded = String(!b.classList.contains('v243-collapsed'));
        if (el.getAttribute('aria-expanded') !== expanded) el.setAttribute('aria-expanded',expanded);
      }
    });
    var badge = b.querySelector('#v292-health');
    if (badge && badge.style.color && b.style.getPropertyValue('--le3-health') !== badge.style.color)
      b.style.setProperty('--le3-health', badge.style.color);
    var w = b.querySelector('#ux72-icon-wrap'); if (w) choices(w);
    if (!b.classList.contains('le3-modern')) b.classList.add('le3-modern');
  }
  function inject(){
    try {
      var st = document.getElementById('v292DfixLE3-style');
      if (!st){ st = document.createElement('style'); st.id = 'v292DfixLE3-style'; (document.head || document.documentElement).appendChild(st); }
      if (st.textContent !== css) st.textContent = css;
    } catch(e){}
  }
  function bar(){ return document.getElementById('topbar'); }
  function isOpen(){ var b = bar(); return !!(b && b.classList.contains('le3-open')); }
  /* ★LE3c（2026-12-06・Owner の iPhone のスクショ・kill v292DfixLE3cOff='1' → 前の動き）: ☰ を開いたメニューは、下の画面を押し下げずに上へ重ねて出す。
     前は開いた分だけ下が押され、調整 まで開くと「展開の描写」が細い帯まで縮み、会話ログが DO／SAY／STORY の行に重なっていた。
     やり方: 開く直前のバーの高さを覚え、開いて増えた分だけバーの下の余白を負にする（下の配置は閉じているときと同じ）。調整 の開閉で高さが変わったら測り直す。閉じたら余白を戻す。520px 以下だけ。 */
  var closedH = 0, ro = null;
  function phone(){ try { return !!(window.matchMedia && window.matchMedia(MQ).matches); } catch(e){ return false; } }
  function fit(){
    var b = bar(); if (!b || le3cOff) return;
    decorate(b);
    if (!isOpen() || !phone() || !(closedH > 0)){ if (b.style.marginBottom) b.style.marginBottom = ''; return; }
    var h = b.offsetHeight, mb = h > closedH ? (closedH - h) + 'px' : '';
    if (b.style.marginBottom !== mb) b.style.marginBottom = mb;
  }
  function setOpen(v){
    var b = bar(); if (!b) return;
    if (v && !isOpen() && !le3cOff) closedH = phone() ? b.offsetHeight : 0;
    b.classList.toggle('le3-open', !!v);
    var t = document.getElementById('le3-menu-btn'); if (t){ t.setAttribute('aria-expanded', v ? 'true' : 'false'); t.textContent = v ? '✕' : '☰'; }
    fit();
    if (!le3cOff && !ro && typeof ResizeObserver === 'function'){ try { ro = new ResizeObserver(function(){ fit(); }); ro.observe(b); } catch(e){ ro = null; } }
  }
  function tag(){
    var b = bar(); if (!b) return false;
    /* 設定ボタン（id なし）に目印 class を付ける。ほかのスクリプトは class を見ていないので影響なし */
    Array.prototype.forEach.call(b.children, function(c){ try { if (c.tagName === 'BUTTON' && !c.id && /^\s*⚙?\s*設定\s*$/.test(c.textContent || '') && !c.classList.contains('le3-set')) c.classList.add('le3-set'); } catch(e){} });
    if (!document.getElementById('le3-menu-btn')){
      var t = document.createElement('button'); t.type = 'button'; t.id = 'le3-menu-btn'; t.textContent = '☰'; t.setAttribute('aria-label', 'メニュー（調整・キャラ・設定・カード・記憶・見る）'); t.setAttribute('aria-expanded', 'false');
      t.addEventListener('click', function(ev){ try { ev.stopPropagation(); } catch(e){} setOpen(!isOpen()); });
      b.appendChild(t);
    }
    return true;
  }
  function arm(){
    inject();
    if (!tag()){ setTimeout(arm, 400); return; }
    var b = bar();
    if (modern){
      new MutationObserver(function(){ if (isOpen() || desktop()) fit(); }).observe(b, {attributes:true,childList:true,attributeFilter:['class']});
      fit();
      b.addEventListener('change',function(){ if (isOpen() || desktop()) fit(); });
      // iOS の本文など click が生じない場所。スクロール開始時は pointercancel になる。
      document.addEventListener('pointerup', function(e){
        if (e.pointerType !== 'touch' || !e.isPrimary || !b.classList.contains('le3-modern') || b.contains(e.target)) return;
        if (e.target.closest('button,a,input,textarea,select,label,[role="button"],[contenteditable]')) return;
        setOpen(false);
      }, {capture:true,passive:true});
      window.addEventListener('storage',function(){ if (isOpen()) setTimeout(fit,100); });
    }
    /* メニューの項目を押したら閉じる（調整だけは開いたまま＝調整の中身が見える） */
    b.addEventListener('click', function(ev){
      try { var el = ev.target; while (el && el !== b){ if (el.tagName === 'BUTTON'){ if (el.id === 'le3-menu-btn' || el.id === 'v243-toggle') return; if (el.classList.contains('le3-set') || el.classList.contains('v292Dfix145-charlist-btn') || el.id === 'v313-btn' || el.id === 'v314-btn' || el.id === 'v315-btn') setTimeout(function(){ setOpen(false); }, 0); return; } el = el.parentNode; } } catch(e){}
    });
    document.addEventListener('click', function(ev){ try { if (isOpen() && !(bar() && bar().contains(ev.target))) setOpen(false); } catch(e){} });
    document.addEventListener('keydown', function(ev){ try { if (ev && ev.key === 'Escape' && isOpen()) setOpen(false); } catch(e){} });
    try { new MutationObserver(function(){ tag(); }).observe(b, { childList: true }); } catch(e){}
    try { setInterval(function(){ inject(); tag(); fit(); }, 2000); } catch(e){}
    try { window.addEventListener('resize', function(){ if (modern && isOpen() && !phone()){ setOpen(false); } else if (isOpen() && !phone()){ var bb = bar(); if (bb && bb.style.marginBottom) bb.style.marginBottom = ''; } else fit(); }); } catch(e){}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arm); else arm();
  window.__v292DfixLE3api = { open: function(){ setOpen(true); }, close: function(){ setOpen(false); }, isOpen: isOpen };
  try { console.log('[v292DfixLE3] iphone nav armed'); } catch(e){}
})();
