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
.ni-back{position:fixed;inset:0;z-index:2147483000;background:#0008;display:flex;align-items:flex-end;justify-content:center;touch-action:none;-webkit-tap-highlight-color:transparent}
.ni-sheet{display:flex;flex-direction:column;box-sizing:border-box;width:min(440px,100%);max-height:100dvh;overflow:auto;overscroll-behavior:contain;padding:12px 12px calc(12px + env(safe-area-inset-bottom));background:var(--ni-bg,#1a2533);color:var(--ni-fg,#edf3fb);border:1px solid var(--ni-line,#3b4c63);border-bottom:0;border-radius:18px 18px 0 0;box-shadow:0 -10px 30px #0008;font:15px/1.3 Inter,system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:manipulation;outline:0}
.ni-sheet *{box-sizing:border-box;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.ni-top{min-height:44px;display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}
.ni-title{font-weight:750;font-size:15px}
.ni-x{width:44px;height:44px;margin:0;padding:0;border:0;background:transparent;color:inherit;font-size:24px;border-radius:12px}
.ni-expr{min-height:52px;padding:8px 12px;border:1px solid var(--ni-acc2,#5a7595);border-radius:12px;background:var(--ni-field,#0d1622);font-size:26px;font-weight:650;text-align:right;overflow-x:auto;white-space:nowrap;font-variant-numeric:tabular-nums}
.ni-out{min-height:22px;padding:4px 4px 6px;text-align:right;font-size:13px;color:var(--ni-ok,#91c6ff)}
.ni-out[data-bad="1"]{color:var(--ni-bad,#ff9c9c)}
.ni-units{display:flex;gap:6px;margin:0 0 8px}
.ni-units button{flex:1;min-height:40px}
.ni-pad{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.ni-sheet button{min-height:48px;padding:0;border:1px solid var(--ni-line,#3b4c63);border-radius:12px;background:var(--ni-key,#29394d);color:inherit;font:inherit;font-size:20px;cursor:pointer}
.ni-sheet button:active{background:var(--ni-acc2,#3b5a7d)}
.ni-sheet button:focus-visible{outline:2px solid #8ebaff;outline-offset:2px}
.ni-op{background:var(--ni-op,#223247)!important}
.ni-units button.on{background:var(--ni-acc,#31577f);border-color:#76a9df}
.ni-sheet button[disabled]{opacity:.3}
.ni-left{display:contents}.ni-actions{display:flex;gap:6px;margin:0 0 8px}.ni-actions button{flex:1;min-height:44px;font-size:14px}.ni-ro .ni-pad,.ni-ro .ni-units,.ni-ro .ni-ok{display:none}.ni-ro .ni-foot{grid-template-columns:1fr}.ni-foot{order:2;display:grid;grid-template-columns:1fr 2fr;gap:6px;margin-top:8px}
.ni-foot button{font-size:16px;font-weight:700}
.ni-ok{background:var(--ni-acc,#285d91)!important;border-color:#4789c5!important}
@media (orientation:landscape) and (max-height:560px){
.ni-sheet.ni-ro{grid-template-columns:1fr}
.ni-back{align-items:stretch;justify-content:flex-end}
.ni-sheet{width:min(560px,100%);height:100dvh;border-radius:18px 0 0 18px;border:1px solid var(--ni-line,#3b4c63);border-right:0;flex-direction:row;display:grid;grid-template-columns:1fr 1.15fr;grid-template-rows:100%;gap:0 12px;padding:8px 12px calc(8px + env(safe-area-inset-bottom)) 12px}
.ni-left{display:flex;flex-direction:column;justify-content:space-between;min-width:0}.ni-foot{order:0;margin-top:0}
.ni-sheet button{min-height:42px;font-size:18px}.ni-pad{gap:5px;grid-auto-rows:1fr;min-height:0}.ni-expr{font-size:22px;min-height:46px}
}`;

export function requestNumber(opts = {}) {
  const o = { title: 'Medida', kind: 'length', initial: '', min: -Infinity, max: Infinity, minExclusive: false, maxExclusive: false, integer: false, allowNegative: false, unit: 'cm', ...opts };
  const isLen = o.kind === 'length', suffix = isLen ? ' cm' : o.kind === 'angle' ? '°' : '';
  return new Promise(resolve => {
    if (!document.getElementById('ni-css')) { const s = document.createElement('style'); s.id = 'ni-css'; s.textContent = CSS; document.head.appendChild(s); }
    const prev = document.activeElement, el = document.createElement('div');
    el.className = 'ni-back';
    const keys = ['C|clear|ni-op', '⌫|back|ni-op', '(|(|ni-op', ')|)|ni-op', '7', '8', '9', '÷|/|ni-op', '4', '5', '6', '×|*|ni-op', '1', '2', '3', '−|-|ni-op', '0', '.', '±|sign|ni-op', '+|+|ni-op'];
    const pad = keys.map(k => { const [l, v = l, c = ''] = k.split('|'); return `<button type="button" data-k="${v}" class="${c}"${v === 'sign' && !o.allowNegative ? ' disabled aria-hidden="true"' : ''}>${l}</button>`; }).join('');
    const acts = (o.actions || []).length ? `<div class="ni-actions">${o.actions.map(a => `<button type="button" data-a="${a.id}"></button>`).join('')}</div>` : '';
    const units = isLen ? ['mm', 'cm', 'm', 'in', 'ft'].map(u => `<button type="button" data-u="${u}" class="${u === o.unit ? 'on' : ''}">${u}</button>`).join('') : '';
    el.innerHTML = `<div class="ni-sheet" role="dialog" aria-modal="true" tabindex="-1"><div class="ni-left"><div><div class="ni-top"><strong class="ni-title"></strong><button type="button" class="ni-x" data-k="cancel" aria-label="Cerrar">×</button></div><div class="ni-expr" aria-live="polite"></div><div class="ni-out"></div>${units ? `<div class="ni-units">${units}</div>` : ''}${acts}</div><div class="ni-foot"><button type="button" data-k="cancel">Cancelar</button><button type="button" class="ni-ok" data-k="apply">Aplicar</button></div></div><div class="ni-pad">${pad}</div></div>`;
    const sheet = el.firstChild, expr = el.querySelector('.ni-expr'), out = el.querySelector('.ni-out');
    el.querySelector('.ni-title').textContent = o.title;
    el.querySelectorAll('[data-a]').forEach((b, i) => { b.textContent = o.actions[i].label; });
    if (o.readOnly) { sheet.classList.add('ni-ro'); el.querySelector('.ni-foot [data-k="cancel"]').textContent = 'Cerrar'; }
    sheet.setAttribute('aria-label', o.title);
    let buf = o.initial === '' || o.initial == null ? '' : String(+Number(o.initial).toFixed(6)), fresh = buf !== '', unit = o.unit, value = null;

    const check = v => {
      if (o.nonZero && Math.abs(v) < 1e-3) return 'Debe ser distinto de cero';
      if (o.integer && Math.abs(v - Math.round(v)) > 1e-9) return 'Debe ser un número entero';
      if (v < o.min || (o.minExclusive && v === o.min)) return `Debe ser ${o.minExclusive ? 'mayor que' : 'al menos'} ${o.min}${suffix}`;
      if (v > o.max || (o.maxExclusive && v === o.max)) return `Debe ser ${o.maxExclusive ? 'menor que' : 'como máximo'} ${o.max}${suffix}`;
      return '';
    };
    const refresh = () => {
      expr.textContent = buf.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−') || '0';
      value = null; let msg = '', bad = true;
      if (!buf.trim()) msg = 'Escribe una medida';
      else try {
        const v = evaluateExpression(buf, { kind: o.kind, unit }), c = check(v);
        if (c) msg = c; else { value = v; bad = false; msg = '= ' + v.toLocaleString('es-PE', { maximumFractionDigits: 4 }) + suffix; }
      } catch (e) { msg = e.message; }
      out.textContent = msg; out.dataset.bad = bad ? '1' : '0';
    };
    const close = v => { document.removeEventListener('keydown', onKey, true); el.remove(); try { prev && prev.focus && prev.focus(); } catch (_) {} resolve(v); };
    const press = k => {
      if (k === 'cancel') return close(null);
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
    el.addEventListener('click', e => {
      if (e.target === el) return close(null);
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      navigator.vibrate && navigator.vibrate(8);
      if (b.dataset.a) return close({ action: b.dataset.a });
      if (b.dataset.u) { unit = b.dataset.u; el.querySelectorAll('[data-u]').forEach(x => x.classList.toggle('on', x === b)); fresh = false; return refresh(); }
      press(b.dataset.k);
    });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(el); refresh(); sheet.focus({ preventScroll: true });
  });
}
