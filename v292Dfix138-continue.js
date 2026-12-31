// =====================================================================
// Chronicle TRPG — v292Dfix138+139+140: "続きを書く" reinforcement
//
//   fix138 — prompt-side progression boost (in features.js, see _drama
//            override block in fix105 build-wrap)
//
//   fix139 — wrap "続きを書く" button: before generating, call LLM to
//            produce a specific next-step proposal, then submit that as
//            the playerText. Makes the AI's autonomous "continue" much
//            more directed and dramatic.
//
//   fix140 — add "✨展開を提案" button next to "続きを書く": shows 3
//            candidate next-steps for the user to pick from (or close
//            and ignore). Click a candidate → submit as playerText.
//
//   Both share buildProposalPrompt() — reads long-mem (fix135-137) +
//   last 3 turns to ground the proposal in story state.
// =====================================================================
(function v292Dfix138(){
  'use strict';
  if (window.__v292Dfix138) return;
  window.__v292Dfix138 = true;

  var TAG = '[v292Dfix138:continue]';
  var ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
  var CONTINUE_TRIGGER = /続きを(?:自然に)?進めて|^続きを書/;

  function getKey(){ try { var c = JSON.parse(localStorage.getItem(window.__chr6Key ? window.__chr6Key() : 'chr6') || '{}').cfg || {}; return c.orKey || ''; } catch(e){ return ''; } }
  /* v292Dm3: 退役 ID literal（hermes-4-405b）を廃し、model routing を __CHR_MODEL_REGISTRY へ集約する。
     resolve('') は primary を返すので、保存値が無いときも退役 ID は載らない。
     legacy 保存値（旧 primary）はここで effective mapping され、主経路 S1 と同じ model が送られる。
     registry 不在時は従来どおり保存値をそのまま使う（fail-open）。 */
  function getModel(){ var _v = ''; try { var c = JSON.parse(localStorage.getItem(window.__chr6Key ? window.__chr6Key() : 'chr6') || '{}').cfg || {}; _v = c.orModel || ''; } catch(e){ _v = ''; }
    try { var R = window.__CHR_MODEL_REGISTRY; if (R && R.resolve) return R.resolve(_v); } catch(e){}
    return _v; }
  function getState(){ try { if (typeof S !== 'undefined' && S) return S; } catch(e){} return window.S || null; }

  // ---------- LLM call (XHR, async) ----------
  function llmCall(prompt, temp, maxTok, cb){
    var key = getKey();
    if (!key){ cb(null); return; }
    var body;
    try {
      var _m = getModel();
      var _b = {
        model: _m,
        temperature: temp != null ? temp : 0.85,
        max_tokens: maxTok || 500,
        messages: [{ role: 'user', content: prompt }]
      };
      /* ■RP-1 REQUEST_POLICY_COVERAGE（GPT 裁定 2026-09-29）: 主経路・longmem・roster と同じく
         model-specific request policy（DS V4.1 Flash = reasoning:{effort:'none'}）を 1 回だけ適用する。
         未適用だと推論が max_tokens を使い切り、HTTP 200 でも content=null →「提案を取得できませんでした」。
         registry 不在なら従来 body（fail-open）。kill: v292Drp1Off='1' → 従来どおり適用しない。 */
      if (localStorage.getItem('v292Drp1Off') !== '1') {
        try { var _R = window.__CHR_MODEL_REGISTRY; if (_R && _R.applyRequestPolicy) _R.applyRequestPolicy(_b, _m); } catch(e){}
      }
      body = JSON.stringify(_b);
    } catch(e){ cb(null); return; }
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', ENDPOINT, true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('Authorization', 'Bearer ' + key);
      xhr.timeout = 20000;
      xhr.onload = function(){
        if (xhr.status >= 200 && xhr.status < 300){
          try {
            var j = JSON.parse(xhr.responseText);
            var c = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
            cb(c || null);
          } catch(e){ cb(null); }
        } else { cb(null); }
      };
      xhr.onerror   = function(){ cb(null); };
      xhr.ontimeout = function(){ cb(null); };
      xhr.send(body);
    } catch(e){ cb(null); }
  }

  // ---------- shared prompt builder (uses long-mem for grounding) ----------
  function buildProposalPrompt(askThree){
    var st = getState();
    if (!st || !st.turns || !st.turns.length) return null;
    var summary = '', worldinfo = [], events = [];
    try {
      const m=window.__longmem
      if(m?.forNarration)({summary,world:worldinfo,events}=m.forNarration(''))
      else if(m&&!window.__v292Dfix697?.checkChanges){
        summary=m.getSummary()||'';worldinfo=m.getWorldInfoFor('')||[];events=m.getKeyEvents()||[]
      }
    } catch(e){}
    var n = Math.min(3, st.turns.length);
    var lastTurns = st.turns.slice(-n).map(function(t, i){
      var idx = st.turns.length - n + i;
      var pt = (t.playerText || '').slice(0, 80);
      var nr = (t.narrative || '').slice(0, 800);
      return '[T' + idx + '] ' + pt + '\n' + nr;
    }).join('\n\n');
    var hero = (st.cast && st.cast.hero && st.cast.hero.name) || '主人公';
    var instruction = askThree
      ? '次に起こすべき「自然で、かつ物語を一段階前へ進める展開」を、雰囲気・方向の違う3案提案してください。各案30〜60字の日本語1行。' +
        '場所転換／新キャラ登場／状況急変／重要事実発覚／時間経過／関係性変化 のいずれかを動かす。物語のトーンを保ち、主人公(' + hero + ')が勝手に動かないようにする。' +
        '出力は番号付きで3行のみ。説明や前置きは一切不要。例：\n1. xxx\n2. yyy\n3. zzz'
      : '次に起こすべき「自然で、かつ物語を一段階前へ進める展開」を1つ、30〜60字の日本語1行で提案してください。' +
        '場所転換／新キャラ登場／状況急変／重要事実発覚／時間経過／関係性変化 のいずれかを動かす。物語のトーンを保ち、主人公(' + hero + ')が勝手に動かないようにする。' +
        '出力は提案文1行のみ。説明や前置きは一切不要。';
    return '日本語のホラーTRPGの次の展開を提案してください。\n\n' +
      'これまでのあらすじ：\n' + (summary || '(なし)') + '\n\n' +
      '登場人物・場所・物：\n' + (worldinfo.length ? worldinfo.map(function(w){return '- ' + w.name + '(' + w.type + ')：' + w.desc;}).join('\n') : '(なし)') + '\n\n' +
      '重要事象：\n' + (events.length ? events.map(function(e){return '- T' + e.turnIdx + '：' + e.event;}).join('\n') : '(なし)') + '\n\n' +
      '直近' + n + 'ターン：\n' + lastTurns + '\n\n' +
      '指示：' + instruction;
  }

  // ---------- submission helper ----------
  // v292Dfix140d: G.submit() takes NO arguments — it reads textarea#inp + current mode.
  // Correct flow: set textarea value → set mode → call G.submit().
  function submitAsStory(text){
    try {
      var t = String(text || '').trim();
      if (!t) return false;
      var ta = document.getElementById('inp');
      if (!ta) return false;
      ta.value = t;
      try { ta.dispatchEvent(new Event('input', { bubbles: true })); } catch(_){}
      try { ta.dispatchEvent(new Event('change', { bubbles: true })); } catch(_){}
      if (typeof G !== 'undefined' && G){
        if (typeof G.setMode === 'function'){
          try { G.setMode('STORY'); } catch(_){}
        }
        if (typeof G.submit === 'function'){
          G.submit();
          return true;
        }
      }
    } catch(e){
      try { console.warn(TAG, 'submitAsStory err:', e && e.message); } catch(_){}
    }
    return false;
  }

  // ---------- fix139: DISABLED (v292Dfix142) ----------
  // Original idea: "続きを書く" presses → LLM proposes next step → submit as playerText.
  // User feedback: this hijacks the simple "let AI continue" UX — the LLM-injected
  // proposal becomes the STORY title and shapes the prose direction, which feels
  // unexpected ("勝手に方向誘導される"). Reverted to original behavior: "続きを書く"
  // sends "続きを自然に進めてください" as before, and fix138 (drama boost on detection
  // of that phrase) still kicks in transparently. Users who DO want LLM-driven
  // direction can use the "✨展開を提案" button (fix140) instead.
  function findContinueButton(){
    var btns = document.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++){
      var t = (btns[i].textContent || '').trim();
      if (t === '続きを書く') return btns[i];
    }
    return null;
  }
  function wrapContinueButton(){
    // intentionally no-op — original "続きを書く" behavior preserved
    return;
  }

  // ---------- fix140: "✨展開を提案" button + 3-candidate popup ----------
  // v292Dfix140b: place ON THE LEFT of 「続きを書く」, inherit its class for visual parity
  function injectProposeButton(){
    try {
      if (document.querySelector('.v292Dfix140-propose-btn')) return;
      var anchor = findContinueButton();
      if (!anchor || !anchor.parentNode) return;
      var nb = document.createElement('button');
      // inherit anchor's CSS class so layout/font/padding match exactly
      nb.className = (anchor.className || '') + ' v292Dfix140-propose-btn';
      nb.textContent = '✨展開を提案';
      nb.onclick = function(){
        if (nb.disabled) return;
        if (!getKey()){ showToast('OpenRouter APIキーが必要です（設定で登録）'); return; }
        nb.disabled = true;
        var origText = nb.textContent;
        nb.textContent = '✨3案を生成中…';
        var restored140 = false;
        var restore140 = function(){
          if (restored140) return; restored140 = true;
          nb.disabled = false;
          nb.textContent = origText;
        };
        var hardT = setTimeout(function(){
          if (!restored140){
            restore140();
            showToast('提案の生成がタイムアウトしました。もう一度お試しください');
          }
        }, 25000);
        var prompt = buildProposalPrompt(true);
        if (!prompt){ clearTimeout(hardT); restore140(); return; }
        // v292Dfix141: silent auto-retry once on transient failure, toast (not alert) on UI
        var attempt = function(retry){
          llmCall(prompt, 0.95, 700, function(content){
            if (!content && retry > 0){
              try { console.warn(TAG, 'fix140 retry (transient fail), remaining:', retry); } catch(_){}
              setTimeout(function(){ attempt(retry - 1); }, 1500);
              return;
            }
            clearTimeout(hardT); restore140();
            if (!content){ showToast('提案を取得できませんでした（数秒後にもう一度押してみてください）'); return; }
            var options = parseOptions(content);
            if (!options.length){
              if (retry > 0){
                try { console.warn(TAG, 'fix140 parse retry'); } catch(_){}
                setTimeout(function(){ attempt(retry - 1); }, 800);
                return;
              }
              showToast('提案を解析できませんでした');
              return;
            }
            showCandidates(options);
          });
        };
        attempt(1);  // 1 silent retry
      };
      // INSERT TO THE LEFT of 続きを書く
      anchor.parentNode.insertBefore(nb, anchor);
      try { console.log(TAG, 'fix140 ✨展開を提案 button injected (left of 続きを書く)'); } catch(_){}
    } catch(e){}
  }

  // v292Dfix140b: robust parser handling multiple bullet/number formats
  function parseOptions(content){
    var s = String(content || '').trim();
    if (!s) return [];
    var lines = s.split(/\r?\n/);
    var options = [];
    // Pattern A: numbered/bulleted lines (1./2)/①/-/・/* etc.)
    for (var i = 0; i < lines.length && options.length < 3; i++){
      var L = lines[i].trim();
      if (!L) continue;
      // Match many leading markers: 1. 1) 1： 1: ①②③ - ・ * • > 」 「
      var m = L.match(/^[\s>「]*(?:\d+[\.\)、：:]?|[①②③④⑤⑥⑦⑧⑨⑩]|[\-\*・•])\s*[「]?\s*(.+?)\s*[」]?\s*$/);
      if (m && m[1] && m[1].length >= 5){
        options.push(m[1].slice(0, 150));
      }
    }
    if (options.length >= 1) return options.slice(0, 3);
    // Pattern B: fallback — split by sentence/paragraph, take first 3 chunks
    var chunks = s.split(/[\n。\.]/).map(function(c){return c.trim();}).filter(function(c){return c.length >= 8;});
    return chunks.slice(0, 3).map(function(c){return c.slice(0, 150);});
  }

  // v292Dfix141: toast (replaces alert() — non-blocking, auto-fades after 3s)
  function showToast(msg){
    try {
      var t = document.createElement('div');
      t.className = 'v292Dfix141-toast';
      t.style.cssText = 'position:fixed; left:50%; bottom:120px; transform:translateX(-50%); background:rgba(40,40,60,0.95); border:1px solid #6a6aaa; color:#e0e0e0; padding:10px 18px; border-radius:8px; z-index:2147483647; font-size:13px; max-width:80vw; box-shadow:0 4px 16px rgba(0,0,0,0.5); opacity:0; transition:opacity 0.25s;';
      t.textContent = String(msg || '');
      document.body.appendChild(t);
      requestAnimationFrame(function(){ t.style.opacity = '1'; });
      setTimeout(function(){ t.style.opacity = '0'; setTimeout(function(){ if (t.parentNode) t.parentNode.removeChild(t); }, 300); }, 3000);
    } catch(e){ try { console.warn(TAG, 'toast err:', msg); } catch(_){} }
  }

  // v292Dfix140c: modal with backdrop (guaranteed visible, never hidden behind anything)
  function closePopup(){
    var p = document.querySelector('.v292Dfix140-backdrop');
    if (p && p.parentNode) p.parentNode.removeChild(p);
    var p2 = document.querySelector('.v292Dfix140-popup');
    if (p2 && p2.parentNode) p2.parentNode.removeChild(p2);
  }
  function showCandidates(options){
    closePopup();
    // Backdrop (full-screen semi-transparent overlay) — z-index max-1
    var bd = document.createElement('div');
    bd.className = 'v292Dfix140-backdrop';
    bd.style.cssText = [
      'position:fixed', 'top:0', 'left:0', 'right:0', 'bottom:0',
      'background:rgba(0,0,0,0.55)', 'z-index:2147483646', 'cursor:pointer'
    ].join(';');
    bd.onclick = closePopup;  // click outside → close
    document.body.appendChild(bd);
    // Centered modal popup — z-index max
    var pop = document.createElement('div');
    pop.className = 'v292Dfix140-popup';
    pop.style.cssText = [
      'position:fixed', 'left:50%', 'top:50%', 'transform:translate(-50%, -50%)',
      'background:#1a1a2a', 'border:2px solid #8a8aff', 'padding:18px 22px',
      'border-radius:12px', 'z-index:2147483647', 'max-width:640px', 'width:90vw',
      'max-height:80vh', 'overflow-y:auto',
      'box-shadow:0 12px 48px rgba(0,0,0,0.8), 0 0 32px rgba(138,138,255,0.3)',
      'color:#e0e0e0', 'font-size:14px', 'line-height:1.65',
      'font-family:inherit'
    ].join(';');
    pop.onclick = function(e){ e.stopPropagation(); };  // clicks inside don't close
    var hdr = document.createElement('div');
    hdr.style.cssText = 'margin-bottom:12px; opacity:0.85; font-size:13px; color:#a0a0ff;';
    hdr.textContent = '💡 次の展開の候補（クリックで採用）';
    pop.appendChild(hdr);
    var marks = ['①', '②', '③', '④', '⑤'];
    options.forEach(function(opt, idx){
      var item = document.createElement('div');
      item.className = 'v292Dfix140-item';
      item.style.cssText = 'background:#2a2a3a; border:1px solid #555; padding:12px 14px; margin-bottom:8px; border-radius:7px; cursor:pointer; transition:background 0.15s, border-color 0.15s;';
      item.textContent = (marks[idx] || (idx+1) + '.') + ' ' + opt;
      item.onmouseover = function(){ item.style.background = '#3a3a4f'; item.style.borderColor = '#8a8aff'; };
      item.onmouseout  = function(){ item.style.background = '#2a2a3a'; item.style.borderColor = '#555'; };
      item.onclick = function(e){
        e.stopPropagation();
        closePopup();
        submitAsStory(opt);
      };
      pop.appendChild(item);
    });
    var close = document.createElement('button');
    close.textContent = '✕ 閉じる（提案を採用しない）';
    close.style.cssText = 'margin-top:10px; background:#3a3a4a; border:1px solid #666; color:#ddd; padding:8px 14px; border-radius:6px; cursor:pointer; font-size:13px; width:100%; transition:background 0.15s;';
    close.onmouseover = function(){ close.style.background = '#4a4a5f'; };
    close.onmouseout  = function(){ close.style.background = '#3a3a4a'; };
    close.onclick = function(e){ e.stopPropagation(); closePopup(); };
    pop.appendChild(close);
    document.body.appendChild(pop);
    // ESC key closes
    var escHandler = function(e){
      if (e.key === 'Escape'){ closePopup(); document.removeEventListener('keydown', escHandler); }
    };
    document.addEventListener('keydown', escHandler);
  }

  // ---------- install: poll for buttons every 2s (UI may re-render) ----------
  function installAll(){
    try { wrapContinueButton(); } catch(e){}
    try { injectProposeButton(); } catch(e){}
  }
  setTimeout(installAll, 600);
  setTimeout(installAll, 1500);
  setTimeout(installAll, 3500);
  setInterval(installAll, 2500);

  try { console.log(TAG, 'continue-enhance active (fix139 cont-LLM + fix140 propose-3)'); } catch(_){}
})();
