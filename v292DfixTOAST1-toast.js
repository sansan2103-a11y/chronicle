/* ★TOAST1（2026-11-30・既定 ON・全端末。kill: localStorage v292DfixTOAST1Off='1'）
   実測（コード読み・台帳 2680）: index.html は「保存の順番待ちに入れなかった」(_dadmHold) と「前のターンが保存できていません」(fix543) の知らせを
   showToast(msg, true) で出すつもりだが、全体の showToast はどこにも定義されていなかった（fix138・fix492 の同名関数は部品の内側だけ）。
   呼び出しは try/catch の中なので、例外が握りつぶされて何も出ない＝「押したのに何も起きない」。同じ欄の UI.setStatus は送信の後始末で消える。
   ここでは全体の showToast を 1 つだけ用意する。表示だけ（保存・送信・物語の中身には触れない。通信しない。自動で何かをやり直さない）。
   r2（実機 G1）: 新しい物語を開いた直後は登場キャラ一覧（z-index 最大）が自動で開いていて、知らせがその下に隠れ ✕ も押せなかった → z-index を最大にする（後から足した要素が上に来る）。
   すでに全体の showToast があるときは何もしない。文は textContent で入れる（HTML として解釈しない）。 */
(function(){
  'use strict';
  var G = window, VER = 'toast1-20261130-b', ID = 'v292DfixTOAST1';
  function ls(k){ try { return G.localStorage.getItem(k); } catch(e){ return null; } }
  var st = { shown: 0, last: null, installed: false };
  function show(msg, isErr){
    try {
      var t = String(msg == null ? '' : msg).slice(0, 300); if (!t) return;
      st.shown++; st.last = { at: Date.now(), err: !!isErr, len: t.length };
      var d0 = G.document.getElementById(ID); if (d0 && d0.parentNode) d0.parentNode.removeChild(d0);
      var d = G.document.createElement('div'); d.id = ID; d.setAttribute('role', isErr ? 'alert' : 'status');
      d.style.cssText = 'position:fixed;left:50%;bottom:150px;transform:translateX(-50%);z-index:2147483647;max-width:86vw;display:flex;gap:10px;align-items:center;'
        + 'padding:10px 14px;border-radius:10px;font-size:13px;line-height:1.5;font-family:system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.5);'
        + (isErr ? 'background:#3a1418;color:#ffd9d9;border:1px solid #a04040;' : 'background:#2b3a4a;color:#e3efff;border:1px solid #4a6078;');
      var s = G.document.createElement('span'); s.textContent = t; d.appendChild(s);
      var x = G.document.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', '閉じる');
      x.style.cssText = 'background:none;border:0;cursor:pointer;flex:none;font-size:14px;color:inherit;opacity:.75';
      var gone = function(){ try { if (d.parentNode) d.parentNode.removeChild(d); } catch(e){} };
      x.onclick = gone; d.appendChild(x);
      (G.document.body || G.document.documentElement).appendChild(d);
      G.setTimeout(gone, isErr ? 20000 : 8000);
    } catch(e){}
  }
  try {
    if (ls('v292DfixTOAST1Off') !== '1' && typeof G.showToast !== 'function') { G.showToast = show; st.installed = true; }
  } catch(e){}
  G.__v292DfixTOAST1 = { VER: VER, status: function(){ return JSON.parse(JSON.stringify(st)); } };
})();
