// GATEORDER1: what may run before the Vault send gate (v292Dvault2-sendgate.js), on both pages.
// 1) order : only the parts named in ALLOW are read before the gate. Anything the page reader below does not fully understand is a FAIL, never a pass.
// 2) silent: everything that runs before the gate (those parts and the inline scripts) sends nothing by itself - at load, in timers (10 minutes of
//    made-up time), in promises, and on page events - and throws nothing (a part that stops half-way would prove nothing).
// 3) the check itself: made-up bad pages and bad parts must be caught (the six of GPT #COWORK-3192 are the first ones).
// Synthetic only: the real files run in a vm sandbox whose network calls are recorded, never made.
// Limit: this is a made-up page, not a browser. An error that a part swallows by itself because something is missing here is not seen.
// usage: node tests/gateorder1.test.mjs [site_dir]
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';

export const GATE = 'v292Dvault2-sendgate.js';
// STORYOBS1 = watches the save path (reads only); NDI1 = stops direct requests to the picture services. Adding a name here needs its own review.
export const ALLOW = ['v292DfixSTORYOBS1-storystore-observe.js', 'v292DfixNDI1-no-direct-image.js'];

// ---------- the page, read from the top up to and including the gate ----------
// Before the gate only these may appear: doctype, comments, white space, <html>, <head>, <meta charset / name>, <script>. Everything else is a problem.
export function readTop(html) {
  const before = [], problems = [], bad = m => { problems.push(m); return { found: false, before, problems }; };
  let i = 0; const n = html.length, WS = /[\t\n\f\r ]/;
  while (i < n) {
    if (WS.test(html[i]) || html[i] === '\ufeff') { i++; continue; }
    if (html[i] !== '<') return bad('text before the gate: ' + html.slice(i, i + 30));
    if (html.startsWith('<!--', i)) {
      if (html[i + 4] === '>' || html.startsWith('->', i + 4)) return bad('an odd comment before the gate');   // a browser ends <!--> and <!---> at once
      const m = /--!?>/g; m.lastIndex = i + 4; const e = m.exec(html); if (!e) return bad('a comment that never ends'); if (e[0] === '--!>') return bad('an odd comment before the gate'); i = e.index + 3; continue;
    }
    const dt = /^<!doctype html>/i.exec(html.slice(i, i + 40)); if (dt) { i += dt[0].length; continue; }
    const tm = /^<([a-zA-Z][^\t\n\f\r />]*)/.exec(html.slice(i, i + 200)); if (!tm) return bad('something unreadable before the gate: ' + html.slice(i, i + 30));
    const tag = tm[1].toLowerCase(), attrs = new Map(); let p = i + tm[0].length;
    for (;;) {   // attributes, in the way a browser reads them (any case, spaces around =, with or without quotes)
      while (p < n && (WS.test(html[p]) || html[p] === '/')) p++;
      if (p >= n) return bad('a tag that never ends: <' + tag); if (html[p] === '>') { p++; break; }
      const a0 = p; while (p < n && !WS.test(html[p]) && !'/>='.includes(html[p])) p++; if (p === a0) return bad('an unreadable attribute in <' + tag);
      const name = html.slice(a0, p).toLowerCase(); while (p < n && WS.test(html[p])) p++;
      let val = ''; if (html[p] === '=') { p++; while (p < n && WS.test(html[p])) p++;
        if (html[p] === '"' || html[p] === "'") { const q = html.indexOf(html[p], p + 1); if (q < 0) return bad('a quote that never ends in <' + tag); val = html.slice(p + 1, q); p = q + 1; }
        else { const v0 = p; while (p < n && !WS.test(html[p]) && html[p] !== '>') p++; val = html.slice(v0, p); } }
      if (attrs.has(name)) return bad('<' + tag + '> has ' + name + ' twice'); attrs.set(name, val);
    }
    if (tag === 'html' || tag === 'head') { for (const k of attrs.keys()) if (k !== 'lang') return bad('<' + tag + '> with ' + k + ' before the gate'); i = p; continue; }
    if (tag === 'meta') { for (const k of attrs.keys()) if (!['charset', 'name', 'content'].includes(k)) return bad('<meta> with ' + k + ' before the gate'); i = p; continue; }
    if (tag !== 'script') return bad('<' + tag + '> before the gate');
    const em = /<\/script[\t\n\f\r ]*>/gi; em.lastIndex = p; const e = em.exec(html); if (!e) return bad('a <script> that never ends');
    const code = html.slice(p, e.index), src = attrs.get('src');
    if (/<\/?script/i.test(code) || /<!--/.test(code)) return bad('an unreadable inline script before the gate');
    for (const [k, v] of attrs) if (!(k === 'src' || k === 'id' || (k === 'type' && /^(text\/javascript)?$/i.test(v)))) return bad('<script> with ' + k + (v ? '=' + v : '') + ' at or before the gate');   // async, defer, module, onload ... change when or whether it runs
    i = e.index + e[0].length;
    if (src === undefined) { before.push({ code }); continue; }
    const f = /^([A-Za-z0-9._-]+\.js)(\?cb=[A-Za-z0-9._-]*)?$/.exec(src); if (!f) return bad('an address that is not a plain file name before the gate: ' + src);
    if (code.trim()) return bad('a <script src> with text inside before the gate');
    if (f[1] === GATE) return { found: true, before, problems };
    if (!ALLOW.includes(f[1])) problems.push('read before the gate: ' + f[1]);
    if (before.some(b => b.src === f[1])) problems.push('read twice before the gate: ' + f[1]);
    before.push({ src: f[1] });
  }
  return bad('the gate is not read at all');
}
export const orderProblems = html => readTop(html).problems;

// ---------- one sandbox; every attempt to reach the network and every error is recorded ----------
const HORIZON = 600000, MAX_STEPS = 20000, tick = () => new Promise(r => setImmediate(r)), real = ms => new Promise(r => setTimeout(r, ms));
export async function run(pieces) {
  const sent = [], errors = [], timers = [], handlers = [], observers = []; let now = 0, seq = 0; const T0 = Date.UTC(2026, 0, 1);
  const note = (how, u) => { sent.push(how + ' ' + String(u && u.url || u).slice(0, 120)); }, oops = (where, e) => { errors.push(where + ': ' + String(e && e.message || e).slice(0, 160)); };
  const store = () => { const d = new Map(); const S = function Storage() {}; S.prototype = { getItem: k => d.has(String(k)) ? d.get(String(k)) : null, setItem: (k, v) => { d.set(String(k), String(v)); }, removeItem: k => { d.delete(String(k)); }, key: i => [...d.keys()][i] ?? null, clear: () => d.clear(), get length() { return d.size; } }; return new S(); };
  class Event { constructor(t, o) { this.type = String(t); this.isTrusted = true; this.bubbles = false; this.timeStamp = now; Object.assign(this, o || {}); } preventDefault() {} stopPropagation() {} stopImmediatePropagation() {} composedPath() { return []; } }
  const fire = (tgt, ev) => { ev.target = ev.target || tgt; ev.currentTarget = tgt; for (const h of handlers.filter(h => h[0] === tgt && h[1] === ev.type)) { try { typeof h[2] === 'function' ? h[2].call(tgt, ev) : h[2] && h[2].handleEvent && h[2].handleEvent(ev); } catch (e) { oops('on ' + ev.type, e); } }
    const p = tgt['on' + ev.type]; if (typeof p === 'function') { try { p.call(tgt, ev); } catch (e) { oops('on' + ev.type, e); } } };
  const target = o => { o.addEventListener = (t, f) => { handlers.push([o, String(t), f]); }; o.removeEventListener = (t, f) => { const k = handlers.findIndex(h => h[0] === o && h[1] === t && h[2] === f); if (k >= 0) handlers.splice(k, 1); }; o.dispatchEvent = ev => { fire(o, ev); return true; }; return o; };
  const html = (how, h) => { if (/\b(src|href|srcset|action|data|poster|on\w+)\s*=|url\(|@import/i.test(String(h))) note(how, h); };
  class Element { constructor(tag) { this.tagName = String(tag || 'div').toUpperCase(); this.style = new CSSStyleDeclaration(); this.attrs = {}; target(this); }
    setAttribute(k, v) { this.attrs[k] = v; if (/^(src|href|srcset|action|formaction|data|poster|ping|background)$/i.test(k)) note('<' + this.tagName + ' ' + k + '>', v); else if (/^style$/i.test(k)) html('style', v); } setAttributeNS(_, k, v) { this.setAttribute(String(k).split(':').pop(), v); } getAttribute(k) { return this.attrs[k] ?? null; } removeAttribute(k) { delete this.attrs[k]; } hasAttribute(k) { return k in this.attrs; }
    appendChild(c) { return c; } append() {} prepend() {} insertBefore(c) { return c; } removeChild(c) { return c; } replaceChild(c) { return c; } remove() {} querySelector() { return null; } querySelectorAll() { return []; } closest() { return null; } insertAdjacentHTML(_, h) { html('insertAdjacentHTML', h); } submit() { note('form.submit', this.attrs.action); } requestSubmit() { note('form.submit', this.attrs.action); } click() { if (this.tagName === 'A') note('a.click', this._href); fire(this, new Event('click')); } get classList() { return { add() {}, remove() {}, contains: () => false, toggle() {} }; } }
  class CSSStyleDeclaration { setProperty(k, v) { html('css', v); } set cssText(v) { html('css', v); } get cssText() { return ''; } set backgroundImage(v) { html('css', v); } set background(v) { html('css', v); } }
  for (const k of ['src', 'href', 'srcset', 'action', 'data', 'poster']) Object.defineProperty(Element.prototype, k, { configurable: true, enumerable: true, get() { return this['_' + k] || ''; }, set(v) { this['_' + k] = v; note('<' + this.tagName + ' ' + k + '>', v); } });
  for (const k of ['innerHTML', 'outerHTML']) Object.defineProperty(Element.prototype, k, { configurable: true, enumerable: true, get() { return ''; }, set(v) { html(k, v); } });
  class HTMLElement extends Element {} class HTMLImageElement extends HTMLElement { constructor() { super('img'); } }
  for (const k of ['src', 'srcset']) Object.defineProperty(HTMLImageElement.prototype, k, Object.getOwnPropertyDescriptor(Element.prototype, k));
  class XMLHttpRequest { constructor() { target(this); } open(m, u) { this.u = u; } setRequestHeader() {} getResponseHeader() { return null; } send() { note('xhr', this.u); } abort() {} }
  const mk = how => class { constructor(u) { note(how, u); target(this); } close() {} postMessage() {} send() {} createDataChannel() { return {}; } };
  const watcher = class { constructor(f) { this.f = f; } observe(t) { observers.push([this, t]); } unobserve() {} disconnect() {} takeRecords() { return []; } };
  const doc = target({ readyState: 'loading', hidden: false, visibilityState: 'visible', cookie: '', title: '', referrer: '', createElement: t => String(t).toLowerCase() === 'img' ? new HTMLImageElement() : new HTMLElement(t), createElementNS: (_, t) => new HTMLElement(t), createTextNode: () => ({}), createDocumentFragment: () => new HTMLElement('fragment'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], getElementsByTagName: () => [], getElementsByClassName: () => [], hasFocus: () => true, write: h => html('document.write', h), writeln: h => html('document.write', h), currentScript: null });
  doc.documentElement = new HTMLElement('html'); doc.head = new HTMLElement('head'); doc.body = new HTMLElement('body');
  const PAGE = 'https://site.invalid/index.html?story=made0up', loc = { search: '?story=made0up', hash: '', host: 'site.invalid', hostname: 'site.invalid', origin: 'https://site.invalid', pathname: '/index.html', protocol: 'https:', toString: () => PAGE, reload() { note('location.reload', PAGE); }, replace(u) { note('location.replace', u); }, assign(u) { note('location.assign', u); } };
  Object.defineProperty(loc, 'href', { get: () => PAGE, set(u) { note('location.href', u); } });
  const ls = store(), ss = store(), quiet = { log() {}, warn() {}, error() {}, info() {}, debug() {}, table() {}, group() {}, groupEnd() {} };
  const RD = Date, FakeDate = class extends RD { constructor(...a) { super(...(a.length ? a : [T0 + now])); } static now() { return T0 + now; } };
  const add = (f, ms, every, args) => { const id = ++seq; timers.push({ id, at: now + Math.max(every ? 1 : 0, +ms || 0), every: every ? Math.max(1, +ms || 0) : 0, f, args }); return id; }, drop = id => { const k = timers.findIndex(t => t.id === id); if (k >= 0) timers.splice(k, 1); };
  const w = target({ console: quiet, document: doc, localStorage: ls, sessionStorage: ss, Storage: ls.constructor, name: '', closed: false, innerWidth: 390, innerHeight: 800, screen: { width: 390, height: 800 }, isSecureContext: true, Date: FakeDate,
    navigator: { userAgent: 'test', language: 'ja', languages: ['ja'], platform: 'test', maxTouchPoints: 0, onLine: true, sendBeacon: u => { note('beacon', u); return true; }, serviceWorker: { register: u => { note('serviceWorker', u); return Promise.resolve({}); }, ready: new Promise(() => {}), addEventListener() {} }, storage: { estimate: () => Promise.resolve({ usage: 1, quota: 1e9 }), persist: () => Promise.resolve(true), persisted: () => Promise.resolve(true) }, locks: { request: (n, o, f) => Promise.resolve((typeof o === 'function' ? o : f)({ name: n })), query: () => Promise.resolve({ held: [], pending: [] }) } },
    history: { state: null, length: 1, replaceState() {}, pushState() {}, back() {}, go() {} }, performance: { now: () => now, timeOrigin: T0, mark() {}, measure() {}, getEntriesByType: () => [], getEntriesByName: () => [] },
    fetch: u => { note('fetch', u); return Promise.resolve(new Response('{}')); }, XMLHttpRequest, WebSocket: mk('WebSocket'), EventSource: mk('EventSource'), Worker: mk('Worker'), SharedWorker: mk('SharedWorker'), RTCPeerConnection: mk('RTCPeerConnection'), WebTransport: mk('WebTransport'), BroadcastChannel: class { constructor() { target(this); } postMessage() {} close() {} }, MessageChannel, open: u => { note('window.open', u); return null; }, importScripts: u => { note('importScripts', u); },
    Image: HTMLImageElement, Audio: class extends HTMLElement { constructor(u) { super('audio'); if (u !== undefined) note('Audio', u); } }, FontFace: class { constructor(_, u) { this.u = u; } load() { note('FontFace', this.u); return Promise.resolve(this); } }, Element, HTMLElement, HTMLImageElement, HTMLSourceElement: class extends HTMLElement {}, HTMLIFrameElement: class extends HTMLElement {}, HTMLScriptElement: class extends HTMLElement {}, HTMLLinkElement: class extends HTMLElement {}, HTMLMediaElement: class extends HTMLElement {}, HTMLAnchorElement: class extends HTMLElement {}, HTMLInputElement: class extends HTMLElement {}, HTMLTextAreaElement: class extends HTMLElement {}, Node: Element, CSSStyleDeclaration,
    MutationObserver: watcher, PerformanceObserver: watcher, IntersectionObserver: watcher, ResizeObserver: watcher, Response, Request, Headers, URL, URLSearchParams, Blob, FormData, AbortController, AbortSignal, Event, CustomEvent: class extends Event {}, TextEncoder, TextDecoder, crypto: globalThis.crypto, structuredClone, atob, btoa,
    setTimeout: (f, ms, ...a) => add(f, ms, false, a), setInterval: (f, ms, ...a) => add(f, ms, true, a), clearTimeout: drop, clearInterval: drop, requestAnimationFrame: f => add(f, 16, false, [now + 16]), cancelAnimationFrame: drop, requestIdleCallback: f => add(f, 50, false, [{ didTimeout: false, timeRemaining: () => 10 }]), cancelIdleCallback: drop, queueMicrotask: f => { Promise.resolve().then(f).catch(e => oops('microtask', e)); }, matchMedia: () => target({ matches: false }), getComputedStyle: () => ({ getPropertyValue: () => '' }), alert() {}, confirm: () => false, prompt: () => null, scrollTo() {} });
  Object.defineProperty(w, 'location', { get: () => loc, set(u) { note('location', u); } }); doc.location = loc; doc.defaultView = w;
  w.window = w; w.self = w; w.globalThis = w; w.top = w; w.parent = w; w.frames = w; const cx = vm.createContext(w);
  const ex = (code, name) => { if (/\bimport\s*\(/.test(code)) note('import() in the text of', name); return new vm.Script(code, { filename: name }).runInContext(cx); };   // node does not hand import() to this sandbox, so the word itself counts
  const rej = e => oops('promise', e); process.on('unhandledRejection', rej);
  const settle = async () => { let k = '', still = 0; for (let j = 0; j < 200 && still < 4; j++) { await tick(); const s = sent.length + '/' + errors.length + '/' + timers.length + '/' + seq; still = s === k ? still + 1 : 0; k = s; } };
  let steps = 0; const elapse = async upTo => { while (timers.length) { const t = timers.reduce((a, b) => b.at < a.at || (b.at === a.at && b.id < a.id) ? b : a); if (t.at > upTo) break; if (++steps > MAX_STEPS) { errors.push('more than ' + MAX_STEPS + ' timer calls: not followed to the end'); break; }
    now = Math.max(now, t.at); if (t.every) t.at = now + t.every; else timers.splice(timers.indexOf(t), 1); const s0 = seq;
    try { typeof t.f === 'function' ? t.f.apply(w, t.args) : ex(String(t.f), 'timer text'); } catch (e) { oops('timer', e); } if (steps < 400 || seq !== s0) await settle(); else if (steps % 50 === 0) await tick(); } now = Math.max(now, upTo); await settle(); };
  try {
    for (const p of pieces) { try { ex(p.code, p.name); } catch (e) { oops(p.name, e); } await settle(); }
    await real(15); await elapse(2000);
    const state = s => { doc.readyState = s; fire(doc, new Event('readystatechange')); }, seen = hid => { doc.hidden = hid; doc.visibilityState = hid ? 'hidden' : 'visible'; fire(doc, new Event('visibilitychange')); };
    state('interactive'); fire(doc, new Event('DOMContentLoaded')); fire(w, new Event('DOMContentLoaded', { target: doc })); await elapse(now + 1000); state('complete'); fire(w, new Event('load', { target: doc })); await elapse(now + 1000); fire(w, new Event('pageshow', { persisted: false })); await settle();
    for (const [o, el] of observers.splice(0)) { try { const r = [{ type: 'childList', target: el, addedNodes: [], removedNodes: [], isIntersecting: true, contentRect: {} }]; o.f(Object.assign(r, { getEntries: () => [] }), o); } catch (e) { oops('observer', e); } } await settle();
    const sure = ['focus', 'blur', 'online', 'offline', 'resize', 'scroll', 'click', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'keydown', 'input', 'message', 'popstate', 'hashchange', 'storage', 'freeze', 'resume', 'error', 'unhandledrejection'];
    const types = [...new Set([...sure, ...handlers.map(h => h[1])])].filter(t => !['load', 'DOMContentLoaded', 'readystatechange', 'visibilitychange', 'pagehide', 'pageshow', 'beforeunload', 'unload'].includes(t));
    for (const t of types) { const more = { key: 'x', code: 'KeyX', newValue: '1', oldValue: null, storageArea: ls, url: PAGE, message: 'made up', filename: 'x.js', lineno: 1, reason: new Error('made up'), error: new Error('made up'), data: null, detail: {}, touches: [], persisted: true, state: null };
      for (const tgt of new Set([doc, w, ...handlers.filter(h => h[1] === t).map(h => h[0])])) fire(tgt, new Event(t, Object.assign({}, more, tgt === w || tgt === doc ? {} : { target: tgt }))); await settle(); }
    await elapse(HORIZON); seen(true); await elapse(now + 60000); seen(false); await elapse(now + 60000); seen(true); fire(w, new Event('pagehide', { persisted: true })); fire(w, new Event('beforeunload')); fire(w, new Event('unload')); await elapse(now + 60000);
    for (let j = 0; j < 3; j++) { await real(15); await settle(); await elapse(now + 60000); }   // answers that need real time (hashing) and the timers they start
  } finally { process.off('unhandledRejection', rej); }
  return { sent, errors, w, settle };
}
export const pieces = (site, html) => readTop(html).before.map((s, i) => s.src !== undefined ? { name: s.src, code: fs.readFileSync(path.join(site, s.src), 'utf8') } : { name: 'inline#' + i, code: s.code });

// ---------- made-up bad examples ----------
export const BAD_PAGE = [
  ['#3192-1 spaces around =', '<script src = "other.js"></script>'], ['#3192-2 capital letters', '<SCRIPT SRC="other.js"></SCRIPT>'], ['#3192-3 no quotes', '<script src=other.js></script>'],
  ['another real part', '<script src="v292DfixF0S-nonspeech-shadow.js?cb=1"></script>'], ['another host', '<script src="https://cdn.invalid/a.js"></script>'], ['another host without the scheme', '<script src=//cdn.invalid/a.js></script>'], ['an allowed name in another folder', '<script src="x/v292DfixNDI1-no-direct-image.js"></script>'], ['an encoded name', '<script src="v292DfixNDI1-no-direct-image.js&#47;x"></script>'], ['a line break inside the tag', '<script\nsrc\n=\n"other.js"\n></script>'], ['a > inside a quote', '<script id=">" src="other.js"></script>'], ['a slash after the tag name', '<script/src="other.js"></script>'], ['src twice', '<script src="v292DfixNDI1-no-direct-image.js" src="other.js"></script>'],
  ['a module', '<script type="module">import "./other.js"</script>'], ['an import map', '<script type="importmap">{}</script>'], ['async', '<script async src="v292DfixNDI1-no-direct-image.js"></script>'], ['onload on a script', '<script src="v292DfixNDI1-no-direct-image.js" onload="fetch(1)"></script>'], ['a picture with onerror', '<img src=x onerror="fetch(1)">'], ['a frame', '<iframe src="other.html"></iframe>'], ['an outside style sheet', '<link rel="stylesheet" href="https://x.invalid/a.css">'], ['a base address', '<base href="https://x.invalid/">'], ['a refresh', '<meta http-equiv="refresh" content="0;url=https://x.invalid">'], ['an svg script', '<svg><script href="other.js"></script></svg>'], ['a comment that ends at once', '<!--><script src="other.js"></script><!-- -->'], ['a comment that ends in the odd way', '<!-- --!><script src="other.js"></script><!-- -->'], ['a script that is not closed', '<script>var a;'], ['a closing tag with a space', '<script>var a;</script ><script src="other.js"></script >'], ['the end of an inline script in capitals', '<script>var a;</SCRIPT><script src="other.js"></script>']];
export const BAD_PART = [
  ['#3192-4 through a promise', "Promise.resolve().then(function(){ return Promise.resolve(); }).then(function(){ fetch('https://x.invalid/a'); })", 'sent'], ['#3192-5 after checking the event type', "window.addEventListener('load', function(ev){ if (ev.type === 'load') fetch('https://x.invalid/a'); })", 'sent'], ['#3192-6 an error in a timer', "setTimeout(function(){ throw new Error('boom'); }, 10)", 'errors'],
  ['at load', "fetch('https://x.invalid/a')", 'sent'], ['in a timer after 5 minutes', "setTimeout(function(){ fetch('https://x.invalid/a'); }, 300000)", 'sent'], ['in a timer that first looks at the clock', "var t0=Date.now();setInterval(function(){ if (Date.now()-t0 > 120000) fetch('https://x.invalid/a'); }, 5000)", 'sent'], ['after an answer', "(async function(){ var h=await crypto.subtle.digest('SHA-256', new Uint8Array(3)); await new Promise(function(r){ setTimeout(r, 50); }); navigator.sendBeacon('https://x.invalid/a', 'b'); })()", 'sent'], ['on document visibilitychange when hidden', "document.addEventListener('visibilitychange', function(){ if (document.hidden) navigator.sendBeacon('https://x.invalid/a'); })", 'sent'], ['by window.onload', "window.onload=function(e){ if (e.target===document) fetch('https://x.invalid/a'); }", 'sent'], ['when the page is ready', "document.onreadystatechange=function(){ if (document.readyState==='complete') fetch('https://x.invalid/a'); }", 'sent'], ['on an event of its own', "window.addEventListener('chr:mine', function(){ fetch('https://x.invalid/a'); })", 'sent'],
  ['by a picture', "new Image().src='https://x.invalid/a'", 'sent'], ['by XMLHttpRequest', "var x=new XMLHttpRequest();x.open('GET','https://x.invalid/a');x.send()", 'sent'], ['by a script tag', "var s=document.createElement('script');s.src='https://x.invalid/a.js';document.head.appendChild(s)", 'sent'], ['by setAttribute', "document.createElement('iframe').setAttribute('src','https://x.invalid/a')", 'sent'], ['by document.write', "document.write('<img src=\"https://x.invalid/a\">')", 'sent'], ['by a WebSocket', "new WebSocket('wss://x.invalid')", 'sent'], ['by import()', "import('https://x.invalid/a.js').catch(function(){})", 'sent'], ['by moving the page', "location.href='https://x.invalid/a'", 'sent'], ['by code in text', "setTimeout(\"fetch('https://x.invalid/a')\", 10)", 'sent'], ['by css', "document.body.style.cssText='background:url(https://x.invalid/a)'", 'sent'],
  ['an error at load', "nothingHere()", 'errors'], ['an error in a promise', "Promise.resolve().then(function(){ nothingHere(); })", 'errors'], ['an error on an event', "window.addEventListener('load', function(){ nothingHere(); })", 'errors'], ['a timer that never stops', "(function f(){ setTimeout(f, 0); })()", 'errors']];

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const site = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  let fail = 0, n = 0; const A = (ok, m) => { n++; if (!ok) { fail++; console.log('FAIL ' + m); } };
  for (const page of ['index.html', 'home.html']) {
    const html = fs.readFileSync(path.join(site, page), 'utf8'), top = readTop(html); A(top.found && top.problems.length === 0, page + ' order: ' + top.problems.join(', ')); if (top.problems.length) continue;
    const r = await run(pieces(site, html));
    A(r.errors.length === 0, page + ' an error before the gate (the rest would not be proven): ' + r.errors.slice(0, 4).join(' | ')); A(r.sent.length === 0, page + ' something is sent before the gate: ' + r.sent.slice(0, 4).join(' | '));
    // the parts really were active, and an ordinary request still goes through them exactly once (to the recorder)
    const names = Object.getOwnPropertyNames(r.w); if (top.before.some(b => b.src === ALLOW[0])) A(names.some(k => /STORYOBS1/.test(k)), page + ' STORYOBS1 left no mark');
    r.w.fetch('https://api.invalid/x'); await r.settle(); A(r.sent.length === 1 && /^fetch https:\/\/api\.invalid\/x/.test(r.sent[0]), page + ' an ordinary request passes once: ' + r.sent.join(' | '));
    if (top.before.some(b => b.src === ALLOW[1])) { r.w.fetch('https://image.pollinations.ai/prompt/x'); await r.settle(); A(r.sent.length === 1, page + ' NDI1 stops a direct picture request'); }
    const at = html.search(/<script/), G = '<script src="' + GATE, put = x => html.slice(0, at) + x + html.slice(at);
    for (const [why, x] of BAD_PAGE) A(readTop(put(x)).problems.length > 0, page + ' not caught: ' + why);
    for (const x of ['<!doctype html><!-- ', '<!doctype html><script>var a;', '<!doctype html><script src="', '<!doctype html>']) A(readTop(x).problems.length > 0, page + ' not caught: a page that breaks off: ' + x);
    for (const x of ['<script defer src="' + GATE, '<script type="text/plain" src="' + GATE, '<script src="other/' + GATE, '<!-- <script src="' + GATE]) A(readTop(html.replace(G, x)).problems.length > 0, page + ' not caught: the gate itself is changed to ' + x);
    A(readTop(html.split(GATE).join('v292Dvault2-gone.js')).problems.length > 0, page + ' not caught: the gate is gone');
    for (const x of ['<!-- <script src="other.js"></script> -->', '<meta charset="utf-8">\n', '<script>var ok = 1;</script>']) A(readTop(put(x)).problems.length === 0, page + ' a harmless line must pass: ' + x);
  }
  const alone = await run([{ name: 'ok', code: "setInterval(function(){}, 1000); window.addEventListener('load', function(){}); Promise.resolve(1).then(function(){});" }]); A(!alone.sent.length && !alone.errors.length, 'a quiet part must pass: ' + alone.sent.concat(alone.errors).join(' | '));
  for (const [why, code, where] of BAD_PART) { const r = await run([{ name: 'bad', code }]); A(r[where].length >= 1, 'not caught: a part that sends or breaks ' + why); }
  console.log(fail ? 'NG gateorder1 ' + fail + '/' + n : 'OK gateorder1 ' + n + ' checks'); process.exit(fail ? 1 : 0);
}
