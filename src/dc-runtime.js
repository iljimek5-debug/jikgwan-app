// Minimal runtime for .dc.html screens (x-dc templates + DCLogic classes), built on Preact.
// Exposes window.DCApp.start(sources, { entry }).
(function () {
  const { h, render, Component } = window.preact;

  // ---------- template compile ----------
  const HOLE_ONLY = /^\s*\{\{\s*([^}]*?)\s*\}\}\s*$/;
  const HOLE = /\{\{\s*([^}]*?)\s*\}\}/g;
  const BOOL_ATTRS = new Set(['disabled', 'checked', 'selected', 'readonly', 'required', 'multiple', 'hidden', 'autofocus', 'open', 'novalidate']);
  const TEXTLIKE_SKIP = new Set(['checkbox', 'radio', 'file', 'submit', 'button', 'reset']);

  function parseValue(raw) {
    const m = raw.match(HOLE_ONLY);
    if (m) return { k: 'raw', p: m[1] };
    if (raw.indexOf('{{') !== -1) {
      const parts = [];
      let last = 0;
      raw.replace(HOLE, (all, p, idx) => {
        if (idx > last) parts.push(raw.slice(last, idx));
        parts.push({ p });
        last = idx + all.length;
        return all;
      });
      if (last < raw.length) parts.push(raw.slice(last));
      return { k: 'str', parts };
    }
    return { k: 'lit', v: raw };
  }

  function compileNode(node) {
    if (node.nodeType === 3) {
      const t = node.nodeValue;
      if (t.indexOf('{{') === -1) return { t: 'text', v: t };
      return { t: 'textH', parts: parseValue(t).k === 'raw' ? [{ p: parseValue(t).p }] : parseValue(t).parts };
    }
    if (node.nodeType !== 1) return null;
    const tag = node.localName;
    const children = [];
    for (const c of node.childNodes) { const n = compileNode(c); if (n) children.push(n); }
    const attrs = {};
    for (const a of node.attributes) {
      if (a.name.startsWith('hint-')) continue;
      attrs[a.name] = parseValue(a.value);
    }
    if (tag === 'sc-for') return { t: 'for', list: attrs.list, as: (attrs.as && attrs.as.v) || 'item', children };
    if (tag === 'sc-if') return { t: 'if', value: attrs.value, children };
    if (tag === 'dc-import') {
      const name = attrs.name && attrs.name.v;
      delete attrs.name;
      return { t: 'import', name, attrs };
    }
    return { t: 'el', tag, svg: node.namespaceURI === 'http://www.w3.org/2000/svg', attrs, children };
  }

  // ---------- evaluation ----------
  function lookup(path, scope) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (path === 'undefined' || path === '') return undefined;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    if (/^(['"]).*\1$/.test(path)) return path.slice(1, -1);
    const segs = path.split('.');
    let v = scope[segs[0]];
    for (let i = 1; i < segs.length; i++) { if (v == null) return undefined; v = v[segs[i]]; }
    return v;
  }
  function evalVal(val, scope) {
    if (!val) return undefined;
    if (val.k === 'lit') return val.v;
    if (val.k === 'raw') return lookup(val.p, scope);
    return val.parts.map((x) => (typeof x === 'string' ? x : stringify(lookup(x.p, scope)))).join('');
  }
  function stringify(v) { return v == null || v === false ? '' : String(v); }

  function kebabToCamel(s) { return s.replace(/-([a-z])/g, (_, c) => c.toUpperCase()); }

  function buildChildren(list, scope, ctx, out) {
    for (const n of list) {
      const r = build(n, scope, ctx);
      if (r == null) continue;
      if (Array.isArray(r)) for (const x of r) out.push(x); else out.push(r);
    }
    return out;
  }

  function build(n, scope, ctx) {
    switch (n.t) {
      case 'text': return n.v;
      case 'textH': return n.parts.map((x) => (typeof x === 'string' ? x : stringify(lookup(x.p, scope)))).join('');
      case 'if': return evalVal(n.value, scope) ? buildChildren(n.children, scope, ctx, []) : null;
      case 'for': {
        const arr = evalVal(n.list, scope);
        if (!arr || !arr.length) return null;
        const out = [];
        for (let i = 0; i < arr.length; i++) {
          const s = Object.create(scope);
          s[n.as] = arr[i];
          s.$index = i;
          buildChildren(n.children, s, ctx, out);
        }
        return out;
      }
      case 'import': {
        const C = registry[n.name];
        if (!C) return null;
        const props = {};
        for (const k in n.attrs) props[kebabToCamel(k)] = evalVal(n.attrs[k], scope);
        return h(C, props);
      }
      case 'el': {
        const props = {};
        const tag = n.tag;
        const inputType = tag === 'input' ? ((n.attrs.type && evalVal(n.attrs.type, scope)) || 'text').toLowerCase() : null;
        for (const k in n.attrs) {
          let v = evalVal(n.attrs[k], scope);
          let name = k;
          if (name === 'class') name = 'class';
          if (BOOL_ATTRS.has(name) && n.attrs[k].k === 'lit') v = v === 'false' ? false : true;
          if (name.startsWith('on')) {
            if (typeof v !== 'function') continue;
            if (name === 'onchange' && (tag === 'textarea' || (tag === 'input' && !TEXTLIKE_SKIP.has(inputType)))) name = 'oninput';
            if (props[name]) { const a = props[name], b = v; v = (e) => { a(e); b(e); }; }
          }
          props[name] = v;
        }
        if (ctx.rootFix && ctx.depth === 0 && typeof props.style === 'string') {
          props.style = props.style.replace(/(^|;)\s*width:\s*390px/, '$1width:100%').replace(/(^|;)\s*height:\s*844px/, '$1height:100%');
        }
        ctx.depth++;
        const kids = buildChildren(n.children, scope, ctx, []);
        ctx.depth--;
        return h(tag, props, kids);
      }
    }
    return null;
  }

  // ---------- components ----------
  const registry = {};

  class DCLogic extends Component {
    renderVals() { return {}; }
    render() {
      const def = this.constructor.__dc;
      let vals;
      try { vals = this.renderVals() || {}; } catch (e) { console.error('[' + def.name + '] renderVals', e); vals = {}; }
      const ctx = { rootFix: !!this.props.__screen, depth: 0 };
      const out = buildChildren(def.tree, vals, ctx, []);
      return out.length === 1 ? out[0] : h('div', { style: 'display:contents' }, out);
    }
  }
  window.DCLogic = DCLogic;

  function compileScreen(name, src) {
    const doc = new DOMParser().parseFromString(src, 'text/html');
    const xdc = doc.querySelector('x-dc');
    let css = '';
    const tree = [];
    for (const c of xdc.childNodes) {
      if (c.nodeType === 1 && c.localName === 'helmet') {
        c.querySelectorAll('style').forEach((s) => { css += s.textContent + '\n'; });
        continue;
      }
      if (c.nodeType === 3 && !c.nodeValue.trim()) continue;
      const n = compileNode(c);
      if (n) tree.push(n);
    }
    const scriptEl = doc.querySelector('script[data-dc-script]');
    let Cls;
    try {
      Cls = new Function('DCLogic', (scriptEl ? scriptEl.textContent : 'class Component extends DCLogic {}') + '\n;return Component;')(DCLogic);
    } catch (e) {
      console.error('[' + name + '] script error', e);
      Cls = class extends DCLogic {};
    }
    Cls.__dc = { name, tree, css, title: (doc.querySelector('title') || {}).textContent || name };
    Cls.displayName = name;
    registry[name] = Cls;
    return Cls;
  }

  // ---------- router / app ----------
  function screenFromHash(entry) {
    const m = location.hash.match(/^#\/([A-Za-z0-9_]+)/);
    return m && registry[m[1]] ? m[1] : entry;
  }

  function start(sources, opts) {
    const entry = opts.entry || 'Main';
    for (const name in sources) compileScreen(name, sources[name]);

    const styleEl = document.getElementById('screen-css');
    const mount = document.getElementById('app');
    let current = null;

    function show(name) {
      if (name === current) return;
      current = name;
      const C = registry[name];
      styleEl.textContent = C.__dc.css;
      document.title = '직관갈래 · ' + C.__dc.title;
      render(null, mount); // fresh state per visit, like the prototype
      render(h(C, { __screen: true, key: name + Date.now() }), mount);
    }

    function go(name) {
      if (location.hash !== '#/' + name) location.hash = '#/' + name;
      else show(name);
    }

    window.addEventListener('hashchange', () => show(screenFromHash(entry)));

    // Links: run after element handlers (bubble). Respect preventDefault from handlers.
    mount.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || !mount.contains(a)) return;
      if (e.defaultPrevented) return;
      const href = a.getAttribute('href') || '';
      const m = href.match(/(?:^|\/)([A-Za-z0-9_]+)\.dc\.html(?:$|[?#])/);
      if (m && registry[m[1]]) { e.preventDefault(); go(m[1]); return; }
      if (/^(https?:|tel:|mailto:)/i.test(href)) { if (!a.target) a.target = '_blank'; a.rel = 'noopener'; return; } // let the browser open it
      e.preventDefault(); // "#" and anything else: stay
    });
    // Forms never reload the page.
    mount.addEventListener('submit', (e) => e.preventDefault());

    show(screenFromHash(entry));
  }

  window.DCApp = { start, registry };
})();
