/* WellNext prototype — minimal runtime for .dc.html artboards (static hosting, e.g. Vercel). */
(function () {
  'use strict';

  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; }
    setState(patch, cb) {
      const p = typeof patch === 'function' ? patch(this.state, this.props) : patch;
      this.state = Object.assign({}, this.state, p || {});
      schedule(); if (cb) Promise.resolve().then(cb);
    }
    forceUpdate() { schedule(); }
  }

  let inst = null, tpl = [], root = null, pending = false;
  function schedule() { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; render(); }); }

  const HOLE = /\{\{\s*([^}]*?)\s*\}\}/g;
  function lookup(path, scope) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    if (/^(['"]).*\1$/.test(path)) return path.slice(1, -1);
    const parts = path.split('.');
    for (let i = scope.length - 1; i >= 0; i--) {
      if (scope[i] && Object.prototype.hasOwnProperty.call(scope[i], parts[0])) {
        let v = scope[i][parts[0]];
        for (let k = 1; k < parts.length; k++) v = v == null ? undefined : v[parts[k]];
        return v;
      }
    }
    return undefined;
  }
  function single(str) { const m = /^\s*\{\{\s*([^}]*?)\s*\}\}\s*$/.exec(str); return m ? m[1] : null; }
  function interp(str, scope) { return str.replace(HOLE, (_, p) => { const v = lookup(p, scope); return v == null ? '' : String(v); }); }

  const EVT = { onclick: 'click', onchange: 'change', oninput: 'input', onsubmit: 'submit', onkeydown: 'keydown', onmouseenter: 'mouseenter', onmouseleave: 'mouseleave', onfocus: 'focus', onblur: 'blur' };
  function dispatch(e) { const h = e.currentTarget.__h && e.currentTarget.__h[e.type]; if (typeof h === 'function') h(e); }

  function build(node, scope, out, ns) {
    if (node.nodeType === 3) {
      const t = node.nodeValue;
      out.push(document.createTextNode(t.indexOf('{{') < 0 ? t : interp(t, scope)));
      return;
    }
    if (node.nodeType !== 1) return;
    let tag = node.tagName.toLowerCase();
    let kids = node.childNodes;
    if (tag === 'template' && node.getAttribute('data-sc')) { tag = 'sc-' + node.getAttribute('data-sc'); kids = node.content.childNodes; }
    if (tag === 'sc-if') {
      const v = lookup(single(node.getAttribute('value') || '') || '', scope);
      if (v) kids.forEach((c) => build(c, scope, out, ns));
      return;
    }
    if (tag === 'sc-for') {
      const list = lookup(single(node.getAttribute('list') || '') || '', scope) || [];
      const as = node.getAttribute('as') || 'item';
      Array.prototype.forEach.call(list, (item, i) => {
        const s = scope.concat([{ [as]: item, $index: i }]);
        kids.forEach((c) => build(c, s, out, ns));
      });
      return;
    }
    const SVGNS = 'http://www.w3.org/2000/svg';
    const myNs = tag === 'svg' ? SVGNS : ns;
    const el = myNs ? document.createElementNS(myNs, node.tagName.toLowerCase() === 'template' ? tag : node.localName) : document.createElement(tag);
    for (const a of Array.from(node.attributes)) {
      const name = a.name, val = a.value;
      if (name.startsWith('hint-')) continue;
      const ev = EVT[name.toLowerCase()];
      if (ev) {
        const p = single(val); const fn = p ? lookup(p, scope) : null;
        (el.__h || (el.__h = {}))[ev] = fn; continue;
      }
      if (val.indexOf('{{') < 0) { el.setAttribute(name, val); continue; }
      const p = single(val);
      if (p !== null) {
        const v = lookup(p, scope);
        if (name.startsWith('aria-') || name.startsWith('data-')) { if (v != null) el.setAttribute(name, String(v)); }
        else if (v === true) el.setAttribute(name, '');
        else if (v === false || v == null) { /* omit */ }
        else el.setAttribute(name, String(v));
      } else el.setAttribute(name, interp(val, scope));
    }
    if (el.__h) for (const t in el.__h) el.addEventListener(t, dispatch);
    node.childNodes.forEach((c) => {
      const out2 = []; build(c, scope, out2, myNs); out2.forEach((k) => el.appendChild(k));
    });
    if (tag === 'select') el.__syncSelect = true;
    out.push(el);
  }

  function morph(oldN, newN) {
    if (oldN.nodeType !== newN.nodeType || (oldN.nodeType === 1 && oldN.tagName !== newN.tagName)) { oldN.replaceWith(newN); return; }
    if (oldN.nodeType === 3) { if (oldN.nodeValue !== newN.nodeValue) oldN.nodeValue = newN.nodeValue; return; }
    for (const a of Array.from(oldN.attributes)) if (!newN.hasAttribute(a.name)) oldN.removeAttribute(a.name);
    for (const a of Array.from(newN.attributes)) if (oldN.getAttribute(a.name) !== a.value) {
      oldN.setAttribute(a.name, a.value);
      if (a.name === 'checked' && 'checked' in oldN) oldN.checked = true;
    }
    if ('checked' in oldN && !newN.hasAttribute('checked') && oldN.type !== 'radio') oldN.checked = false;
    if (newN.__h) { if (!oldN.__h) oldN.__h = {}; for (const t in newN.__h) { if (!(t in oldN.__h)) oldN.addEventListener(t, dispatch); oldN.__h[t] = newN.__h[t]; } }
    if (oldN.__h) for (const t in oldN.__h) if (!newN.__h || !(t in newN.__h)) oldN.__h[t] = null;
    morphChildren(oldN, Array.from(newN.childNodes));
  }
  function morphChildren(parent, next) {
    const cur = Array.from(parent.childNodes);
    next.forEach((n, i) => { if (i < cur.length) morph(cur[i], n); else parent.appendChild(n); });
    for (let i = next.length; i < cur.length; i++) cur[i].remove();
  }

  function render() {
    if (!inst) return;
    let vals = {};
    try { vals = inst.renderVals ? inst.renderVals() || {} : {}; } catch (e) { console.error('[dc] renderVals', e); }
    const scope = [Object.assign({}, inst.props, vals)];
    const out = []; tpl.forEach((n) => build(n, scope, out));
    morphChildren(root, out);
  }

  function boot() {
    const host = document.querySelector('x-dc');
    const scr = document.querySelector('script[data-dc-script]');
    if (!host || !scr) return;
    const helmet = host.querySelector('helmet');
    if (helmet) { Array.from(helmet.children).forEach((c) => document.head.appendChild(c)); helmet.remove(); }
    tpl = Array.from(host.childNodes).map((n) => n.cloneNode(true));
    let props = {};
    try { props = JSON.parse(scr.getAttribute('data-props') || '{}'); } catch (e) {}
    const preview = props.$preview || {};
    const defaults = {};
    Object.keys(props).forEach((k) => { if (k !== '$preview' && props[k] && 'default' in props[k]) defaults[k] = props[k].default; });
    root = document.createElement('div'); root.id = 'dc-root';
    host.replaceWith(root);
    if (preview.width && preview.width <= 600) {
      document.body.classList.add('dc-device');
      const st = document.createElement('style');
      st.textContent = 'body.dc-device{min-height:100vh;margin:0;display:flex;justify-content:center;align-items:flex-start;padding:24px 0;box-sizing:border-box;background:#dde3ec}body.dc-device #dc-root{border-radius:28px;overflow:hidden;box-shadow:0 20px 50px rgba(15,23,42,.25);transform-origin:top center}@media (max-width:440px){body.dc-device{padding:0;background:#fff}body.dc-device #dc-root{border-radius:0;box-shadow:none;width:100%}body.dc-device #dc-root>div{width:100%!important;height:100vh!important}}';
      document.head.appendChild(st);
    } else if (preview.width && document.querySelector('x-dc') === null) {
      document.body.style.overflowX = 'auto';
    }
    let Comp;
    try { Comp = new Function('DCLogic', scr.textContent + '\n;return typeof Component !== "undefined" ? Component : null;')(DCLogic); }
    catch (e) { console.error('[dc] script', e); return; }
    if (!Comp) return;
    inst = new Comp(defaults);
    if (!inst.props) inst.props = defaults;
    render();
    if (typeof inst.componentDidMount === 'function') inst.componentDidMount();
    roleSwitch();
    window.addEventListener('beforeunload', () => { if (typeof inst.componentWillUnmount === 'function') inst.componentWillUnmount(); });
  }


  /* ---------- Role switcher (ลูกค้า / ร้านยา) ---------- */
  function roleSwitch() {
    try { if (window.self !== window.top) return; } catch (e) { return; }
    const file = (location.pathname.split('/').pop() || '');
    const role = /^P\d/.test(file) ? 'patient' : /^R\d/.test(file) ? 'pharmacy' : null;
    try { if (role) localStorage.setItem('wn-last-' + role, file); } catch (e) {}
    const last = (r, d) => { try { return localStorage.getItem('wn-last-' + r) || d; } catch (e) { return d; } };
    const st = document.createElement('style');
    st.textContent = '.wn-sw{position:fixed;top:13px;right:250px;z-index:2147483000;display:flex;align-items:center;gap:4px;padding:4px;border-radius:999px;background:rgba(17,24,39,.88);box-shadow:0 8px 24px rgba(0,0,0,.25);font-family:"IBM Plex Sans Thai Looped",system-ui,sans-serif;backdrop-filter:blur(6px)}' +
      '.wn-sw a{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 14px;border-radius:999px;color:#cbd5e1;text-decoration:none;font-size:13px;font-weight:600;white-space:nowrap}' +
      '.wn-sw a:hover{color:#fff}.wn-sw a.on{background:#fff;color:#0b2a7a}.wn-sw .home{padding:0 10px}' +
      'body.dc-device .wn-sw{top:24px;right:24px}@media (max-width:1100px){.wn-sw{top:auto;bottom:16px;right:16px}}' +
      '@media (max-width:600px){.wn-sw,body.dc-device .wn-sw{top:auto;left:auto;transform:none;bottom:calc(76px + env(safe-area-inset-bottom));right:8px;opacity:.92}.wn-sw a{height:30px;padding:0 10px;font-size:12px}.wn-sw .lbl{display:none}}';
    document.head.appendChild(st);
    const nav = document.createElement('nav');
    nav.className = 'wn-sw'; nav.setAttribute('aria-label', 'สลับมุมมองระบบ');
    const ic = (d) => '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' + d + '</svg>';
    nav.innerHTML =
      '<a class="home" href="index.html" title="หน้าเลือกระบบ" aria-label="หน้าเลือกระบบ">' + ic('<path d="M3 11l9-7 9 7"></path><path d="M5 10v10h14V10"></path>') + '</a>' +
      '<a href="' + last('patient', 'P01-Login.dc.html') + '"' + (role === 'patient' ? ' class="on" aria-current="true"' : '') + '>' + ic('<rect x="7" y="2" width="10" height="20" rx="2"></rect><path d="M11 18h2"></path>') + '<span class="lbl">ลูกค้า</span><span class="lbl" style="opacity:.6;font-weight:400">/ ผู้ป่วย</span></a>' +
      '<a href="' + last('pharmacy', 'R01-Login.dc.html') + '"' + (role === 'pharmacy' ? ' class="on" aria-current="true"' : '') + '>' + ic('<path d="M3 9l1-5h16l1 5"></path><path d="M4 9v11h16V9"></path><path d="M12 12v5M9.5 14.5h5"></path>') + '<span class="lbl">ร้านยา</span><span class="lbl" style="opacity:.6;font-weight:400">/ เภสัชกร</span></a>';
    document.body.appendChild(nav);
  }

  window.DCLogic = DCLogic;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
