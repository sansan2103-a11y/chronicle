// === v292Dfix53: comprehensive readability fix (PC + mobile, all elements) ===
(function(){
  if (window.__v292Dfix53Active) return;
  window.__v292Dfix53Active = true;
  
  const STYLE_ID = 'v292Dfix53-readability-style';
  
  function injectCSS() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      /* === Baseline: high-contrast text for all elements === */
      html, body {
        color: #ececf4 !important;
      }
      
      /* All text-bearing elements */
      h1, h2, h3, h4, h5, h6,
      p, span, label, div, a,
      .dlg-text, .narr-block, .narr-block *,
      .narr-block p, .dialogue-card, .dialogue-card *,
      .ptext, .speaker, .speaker-name,
      #narrative-stream, #narrative-stream *,
      #dialogue-stream, #dialogue-stream *,
      #story, #story *,
      #convo, #convo *,
      .cta, .button, button,
      [role="button"],
      .v292-grow, .v292-grow *,
      #settingsOv, #settingsOv * {
        color: #ececf4 !important;
      }
      
      /* Inputs and textareas */
      input, textarea, select {
        color: #ececf4 !important;
        background-color: #1d1d3e !important;
      }
      
      input::placeholder, textarea::placeholder {
        color: #9999b8 !important;
        opacity: 1 !important;
      }
      
      /* Buttons */
      button, .button, [role="button"], .cta {
        color: #ececf4 !important;
      }
      
      /* Settings panel specific */
      #settingsOv {
        color: #ececf4 !important;
      }
      #settingsOv input,
      #settingsOv textarea,
      #settingsOv select,
      #settingsOv label,
      #settingsOv button,
      #settingsOv div,
      #settingsOv span,
      #settingsOv p {
        color: #ececf4 !important;
      }
      
      /* Header elements */
      header, .header, .topbar, .v15-topbar,
      header *, .header *, .topbar *, .v15-topbar * {
        color: #ececf4 !important;
      }
      
      /* Action suggest buttons */
      .suggest, .suggest-btn, [class*="suggest"] {
        color: #ececf4 !important;
      }
      
      /* Mode toggle buttons (DO/SAY/STORY) */
      .mode-btn, [data-mode], .v15-mode {
        color: #ececf4 !important;
      }
      
      /* Mobile-specific: ensure 16px font size to prevent iOS auto-zoom */
      @media (max-width: 480px) {
        input, textarea, select {
          font-size: 16px !important;
        }
        body, p, span, div, label {
          font-size: 14px;
        }
      }
    `;
    document.head.appendChild(style);
    console.log('[v292Dfix53] readability v2 CSS injected');
  }
  
  // 初期表示では全体、それ以降は追加領域と style 変更だけを確認する。
  function adjust(el) {
    const style = el.style;
    if (style && style.color && /^(?:#000|#000000|rgb\(0,0,0\)|black)$/.test(style.color.toLowerCase().replace(/\s/g, ''))) style.color = '#ececf4';
  }
  function scrubInlineBlack(root = document) {
    if (root.nodeType === 1) adjust(root);
    root.querySelectorAll('[style]').forEach(adjust);
  }

  injectCSS();
  scrubInlineBlack();
  
  // Re-inject on DOMContentLoaded and after delays (to handle late-loaded panels)
  if (document.readyState !== 'complete') {
    document.addEventListener('DOMContentLoaded', () => {
      injectCSS();
      scrubInlineBlack();
    });
  }
  setTimeout(() => { injectCSS(); scrubInlineBlack(); }, 500);
  setTimeout(() => { injectCSS(); scrubInlineBlack(); }, 1500);
  setTimeout(() => { injectCSS(); scrubInlineBlack(); }, 3000);
  
  // MutationObserver for dynamic elements
  if (typeof MutationObserver !== 'undefined') {
    const obs = new MutationObserver(changes => {
      for (const change of changes) {
        if (change.type === 'attributes') {
          if (change.target.isConnected) adjust(change.target);
        } else for (const node of change.addedNodes) {
          if (node.nodeType === 1 && node.isConnected) scrubInlineBlack(node);
        }
      }
      if (!document.getElementById(STYLE_ID)) injectCSS();
    });
    obs.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style']
    });
  }
})();
