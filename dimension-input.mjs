// dimension-input.mjs
// Calculadora numérica reutilizable para cotas y cualquier herramienta que pida una medida
// (cota lineal/radio/diámetro/ángulo, equidistancia, número de copias, extrusión, etc.).
// Sin dependencias. Unidades base: longitud en cm, ángulos en grados.
//
// Uso:
//   import { requestNumber } from './dimension-input.mjs';
//   const cm = await requestNumber({ title:'Cota lineal', initial:12.5, kind:'length', min:0, minExclusive:true });
//   const n  = await requestNumber({ title:'Instancias', initial:6, kind:'count', integer:true, min:2, max:100 });
//   if (cm === null) return; // cancelado

const LEN = { mm: .1, cm: 1, m: 100, in: 2.54, ft: 30.48, '"': 2.54, "'": 30.48 };
const ANG = { deg: 1, '°': 1, rad: 180 / Math.PI };
const fail = msg => { throw new Error(msg); };

// Evalúa "12+3", "(5-1)*2", "1/2in", "5ft 3in", "45°"… sin eval(). Devuelve cm (length) o grados (angle).
export function evaluateExpression(text, { kind = 'length', unit = 'cm' } = {}) {
  const table = kind === 'length' ? LEN : kind === 'angle' ? ANG : {};
  const defF = kind === 'length' ? (LEN[unit] ?? 1) : 1;
  const src = String(text).replace(/×/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/,/g, '.').toLowerCase();
  const tok = [];
  for (let i = 0; i < src.length;) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    let m = /^(\d+\.?\d*|\.\d+)/.exec(src.slice(i));
    if (m) { tok.push({ t: 'n', v: parseFloat(m[1]) }); i += m[1].length; continue; }
    if ('+-*/()'.includes(c)) { tok.push({ t: c }); i++; continue; }
    m = /^([a-z°]+|["'])/.exec(src.slice(i));
    if (m) { tok.push({ t: 'u', v: m[1] }); i += m[1].length; continue; }
    fail('Carácter no válido: ' + c);
  }
  if (!tok.length) fail('Escribe una medida');
  let p = 0;
  const peek = () => tok[p] && tok[p].t, base = v => v.n * (v.f ?? defF);
  const add = (a, b, s) => a.f === b.f ? { n: a.n + s * b.n, f: a.f } : { n: base(a) + s * base(b), f: 1 };
  function expr() {
    let a = term();
    for (;;) {
      if (peek() === '+' || peek() === '-') { const s = tok[p++].t === '+' ? 1 : -1; a = add(a, term(), s); }
      else if (peek() === 'n' && a.f != null) a = add(a, term(), 1); // "5ft 3in"
      else return a;
    }
  }
  function term() {
    let a = unary();
    while (peek() === '*' || peek() === '/') {
      const op = tok[p++].t, b = unary();
      if (op === '*') { if (a.f != null && b.f != null) fail('No se pueden multiplicar dos medidas'); a = { n: a.n * b.n, f: a.f ?? b.f }; }
      else { if (b.n === 0) fail('División entre cero'); a = a.f != null && b.f != null ? { n: base(a) / base(b), f: null } : { n: a.n / b.n, f: a.f ?? b.f }; }
    }
    return a;
  }
  function unary() {
    if (peek() === '-') { p++; const a = unary(); return { n: -a.n, f: a.f }; }
    if (peek() === '+') { p++; return unary(); }
    let a = primary();
    if (peek() === 'u') {
      const u = tok[p++].v, f = table[u];
      if (f === undefined) fail('Unidad no válida: ' + u);
      if (a.f != null) fail('Unidad repetida');
      a = { n: a.n, f };
    }
    return a;
  }
  function primary() {
    if (peek() === 'n') return { n: tok[p++].v, f: null };
    if (peek() === '(') { p++; const a = expr(); if (peek() !== ')') fail('Falta cerrar el paréntesis'); p++; return a; }
    fail('Expresión incompleta');
  }
  const r = expr();
  if (p < tok.length) fail(peek() === ')' ? 'Sobra un paréntesis' : 'Expresión incompleta');
  const out = base(r);
  if (!Number.isFinite(out)) fail('Resultado no válido');
  return Math.round(out * 1e6) / 1e6;
}

const CSS = `
.ni-back{position:fixed;inset:0;z-index:2147483000;background:transparent;touch-action:none}
.ni-card{touch-action:none;position:fixed;left:0;top:0;width:248px;max-width:calc(100vw - 8px);box-sizing:border-box;padding:0 8px 8px;background:var(--ni-bg,#1a2533);color:var(--ni-fg,#edf3fb);border:1px solid var(--ni-line,#3b4c63);border-radius:14px;box-shadow:0 8px 26px #000a;font:14px/1.25 Inter,system-ui,sans-serif;user-select:none;-webkit-user-select:none;outline:0}
.ni-card *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
.ni-top{display:flex;align-items:center;gap:6px;height:32px;margin:0 -8px;padding:0 4px 0 10px;cursor:grab;touch-action:none}
.ni-grip{opacity:.5;font-size:13px;letter-spacing:-3px}
.ni-title{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:700;font-size:13px}
.ni-row{display:flex;gap:6px;align-items:center}
.ni-expr{flex:1;min-width:0;height:42px;padding:0 10px;line-height:40px;border:1px solid var(--ni-acc2,#5a7595);border-radius:10px;background:var(--ni-field,#0d1622);font-size:22px;font-weight:650;text-align:right;overflow-x:auto;white-space:nowrap;font-variant-numeric:tabular-nums;touch-action:none;scrollbar-width:none}
.ni-meta{display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:28px;padding:2px 2px 0;touch-action:none}
.ni-out{font-size:12px;color:var(--ni-ok,#91c6ff);min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ni-out[data-bad="1"]{color:var(--ni-bad,#ff9c9c)}
.ni-actions{display:flex;gap:4px;flex:none}
.ni-units{display:flex;gap:4px;margin:2px 0 6px}
.ni-pad{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}
.ni-card button{padding:0;border:1px solid var(--ni-line,#3b4c63);border-radius:9px;background:var(--ni-key,#29394d);color:inherit;font:inherit;cursor:pointer;touch-action:manipulation}
.ni-card button:active{background:var(--ni-acc2,#3b5a7d)}
.ni-card button:focus-visible{outline:2px solid #8ebaff;outline-offset:1px}
.ni-top button{width:30px;height:30px;border:0;background:transparent;font-size:15px}
.ni-yes,.ni-no{flex:none;width:42px;height:42px;font-size:20px;font-weight:700}
.ni-yes{background:var(--ni-acc,#285d91)!important;border-color:#4789c5!important}
.ni-actions button{height:26px;padding:0 8px;font-size:11px}
.ni-units button{flex:1;height:28px;font-size:12px}
.ni-units button.on{background:var(--ni-acc,#31577f);border-color:#76a9df}
.ni-pad button{height:36px;font-size:17px}
.ni-op{background:var(--ni-op,#223247)!important}
.ni-card button[disabled]{opacity:.3}
.ni-card.ni-min .ni-body{display:none}
`;

let lastPos = null, folded = false;

export function requestNumber(opts = {}) {
  const o = { title: 'Medida', kind: 'length', initial: '', min: -Infinity, max: Infinity, minExclusive: false, maxExclusive: false, integer: false, allowNegative: false, unit: 'cm', ...opts };
  const isLen = o.kind === 'length', suffix = isLen ? ' cm' : o.kind === 'angle' ? '°' : '';
  return new Promise(resolve => {
    if (!document.getElementById('ni-css')) { const s = document.createElement('style'); s.id = 'ni-css'; s.textContent = CSS; document.head.appendChild(s); }
    const prev = document.activeElement, el = document.createElement('div');
    el.className = 'ni-back';
    const keys = ['C|clear|ni-op', '⌫|back|ni-op', '(|(|ni-op', ')|)|ni-op', '7', '8', '9', '÷|/|ni-op', '4', '5', '6', '×|*|ni-op', '1', '2', '3', '−|-|ni-op', '0', '.', '±|sign|ni-op', '+|+|ni-op'];
    const pad = keys.map(k => { const [l, v = l, c = ''] = k.split('|'); return `<button type="button" data-k="${v}" class="${c}"${v === 'sign' && !o.allowNegative ? ' disabled aria-hidden="true"' : ''}>${l}</button>`; }).join('');
    const units = isLen ? `<div class="ni-units">${['mm', 'cm', 'm', 'in', 'ft'].map(u => `<button type="button" data-u="${u}" class="${u === o.unit ? 'on' : ''}">${u}</button>`).join('')}</div>` : '';
    const acts = (o.actions || []).map(a => `<button type="button" data-a="${a.id}"></button>`).join('');
    el.innerHTML = `<div class="ni-card" role="dialog" aria-modal="true" tabindex="-1"><div class="ni-top"><span class="ni-grip" aria-hidden="true">⋮⋮</span><strong class="ni-title"></strong><button type="button" data-k="fold" aria-label="Mostrar u ocultar teclado"></button></div>`
      + `<div class="ni-row"><div class="ni-expr" aria-live="polite"></div><button type="button" class="ni-no" data-k="cancel" aria-label="Cancelar">✕</button><button type="button" class="ni-yes" data-k="apply" aria-label="Aplicar">✓</button></div>`
      + `<div class="ni-meta"><span class="ni-out"></span><span class="ni-actions">${acts}</span></div><div class="ni-body">${units}<div class="ni-pad">${pad}</div></div></div>`;
    const card = el.firstChild, expr = el.querySelector('.ni-expr'), out = el.querySelector('.ni-out'), foldBtn = el.querySelector('[data-k="fold"]');
    el.querySelector('.ni-title').textContent = o.title;
    el.querySelectorAll('[data-a]').forEach((b, i) => { b.textContent = o.actions[i].label; });
    if (o.readOnly) { card.querySelector('.ni-body').hidden = true; card.querySelector('.ni-yes').hidden = true; foldBtn.hidden = true; }
    let buf = o.initial === '' || o.initial == null ? '' : String(+Number(o.initial).toFixed(6)), fresh = buf !== '', unit = o.unit, value = null;

    const clamp = () => {
      const r = card.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
      const x = Math.min(Math.max(4, r.left), Math.max(4, W - r.width - 4)), y = Math.min(Math.max(4, r.top), Math.max(4, H - r.height - 4));
      card.style.left = x + 'px'; card.style.top = y + 'px'; return { x, y };
    };
    const place = () => {
      const r = card.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
      let x = (W - r.width) / 2, y = 72;
      if (o.anchor) { x = o.anchor.x - r.width / 2; y = o.anchor.y + 14; if (y + r.height > H - 8) y = o.anchor.y - r.height - 40; }
      else if (lastPos) { x = lastPos.x; y = lastPos.y; }
      card.style.left = x + 'px'; card.style.top = y + 'px'; clamp();
    };
    const setFold = f => { folded = f; card.classList.toggle('ni-min', f); foldBtn.textContent = f ? '▴' : '▾'; clamp(); };

    const check = v => {
      if (o.nonZero && Math.abs(v) < 1e-3) return 'Debe ser distinto de cero';
      if (o.integer && Math.abs(v - Math.round(v)) > 1e-9) return 'Debe ser un número entero';
      if (v < o.min || (o.minExclusive && v === o.min)) return `Debe ser ${o.minExclusive ? 'mayor que' : 'al menos'} ${o.min}${suffix}`;
      if (v > o.max || (o.maxExclusive && v === o.max)) return `Debe ser ${o.maxExclusive ? 'menor que' : 'como máximo'} ${o.max}${suffix}`;
      return '';
    };
    const refresh = () => {
      expr.textContent = buf.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−') || '0';
      expr.scrollLeft = expr.scrollWidth;
      value = null; let msg = '', bad = true;
      if (!buf.trim()) msg = 'Escribe una medida';
      else try {
        const v = evaluateExpression(buf, { kind: o.kind, unit }), c = check(v);
        if (c) msg = c; else { value = v; bad = false; msg = '= ' + v.toLocaleString('es-PE', { maximumFractionDigits: 4 }) + suffix; }
      } catch (e) { msg = e.message; }
      out.textContent = msg; out.dataset.bad = bad ? '1' : '0';
      if (o.onValue) { try { o.onValue(value); } catch (e) { console.error(e); } }
    };
    const close = v => { document.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', clamp); el.remove(); try { prev && prev.focus && prev.focus(); } catch (_) {} resolve(v); };
    const press = k => {
      if (k === 'cancel') return close(null);
      if (k === 'fold') return setFold(!folded);
      if (k === 'apply') { if (value === null) { navigator.vibrate && navigator.vibrate(30); return; } return close(value); }
      if (k === 'clear') buf = '';
      else if (k === 'back') buf = fresh ? '' : buf.slice(0, -1);
      else if (k === 'sign') { if (!o.allowNegative) return; const t = buf.trim(); buf = /^-\(.*\)$/.test(t) ? t.slice(2, -1) : /^-?[\d.]+$/.test(t) ? (t[0] === '-' ? t.slice(1) : '-' + t) : t ? `-(${t})` : '-'; }
      else { if (fresh && /[\d.(]/.test(k)) buf = ''; buf += k; }
      fresh = false; refresh();
    };
    function onKey(e) {
      const k = e.key, map = { Enter: 'apply', Escape: 'cancel', Backspace: 'back', Delete: 'clear', x: '*', X: '*', ',': '.' };
      const v = map[k] || (/^[\d.+\-*/()]$/.test(k) ? k : null);
      if (!v || (o.readOnly && v !== 'cancel') || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); e.stopPropagation(); press(v);
    }
    // Arrastrar desde la cabecera, el campo o la línea de resultado (no desde los botones)
    let drag = null;
    card.addEventListener('pointerdown', e => {
      if (e.target.closest('button') || e.target.closest('.ni-pad') || e.target.closest('.ni-units')) return;
      const r = card.getBoundingClientRect(); drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
      try { card.setPointerCapture(e.pointerId); } catch (_) {}
    });
    card.addEventListener('pointermove', e => { if (!drag || drag.id !== e.pointerId) return; card.style.left = (e.clientX - drag.dx) + 'px'; card.style.top = (e.clientY - drag.dy) + 'px'; clamp(); e.preventDefault(); });
    const endDrag = e => { if (!drag || drag.id !== e.pointerId) return; drag = null; const r = card.getBoundingClientRect(); lastPos = { x: r.left, y: r.top }; };
    card.addEventListener('pointerup', endDrag); card.addEventListener('pointercancel', endDrag);
    card.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      navigator.vibrate && navigator.vibrate(8);
      if (b.dataset.a) return close({ action: b.dataset.a });
      if (b.dataset.u) { unit = b.dataset.u; el.querySelectorAll('[data-u]').forEach(x => x.classList.toggle('on', x === b)); fresh = false; return refresh(); }
      press(b.dataset.k);
    });
    document.addEventListener('keydown', onKey, true); window.addEventListener('resize', clamp);
    document.body.appendChild(el); setFold(folded && !o.readOnly); refresh(); place(); card.focus({ preventScroll: true });
  });
}
