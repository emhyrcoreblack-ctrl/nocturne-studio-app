// dxf-import.mjs · Lector de DXF (ASCII) para croquis 2D. Lógica pura, sin DOM ni THREE.
// Soporta LINE, CIRCLE, ARC, POINT, LWPOLYLINE (con arcos «bulge»), POLYLINE/VERTEX (R12),
// ELLIPSE y SPLINE (B-spline). Lo demás se cuenta en `skipped` para avisar al usuario.

const TWO_PI = Math.PI * 2;
const deg = (r) => (r * 180) / Math.PI;

/** Factor para convertir las unidades del DXF ($INSUNITS) a centímetros. Sin dato → milímetros. */
export function unitScaleCm(units) {
  const table = { 1: 2.54, 2: 30.48, 3: 160934.4, 4: 0.1, 5: 1, 6: 100, 7: 100000, 8: 0.00000254, 9: 0.00254, 10: 91.44, 13: 0.0001, 14: 10, 15: 1000, 16: 10000 };
  return table[units] ?? 0.1;
}
export function unitName(units) {
  return { 1: 'pulgadas', 2: 'pies', 4: 'milímetros', 5: 'centímetros', 6: 'metros', 10: 'yardas', 14: 'decímetros' }[units] || 'milímetros (supuesto)';
}

/** Puntos de un tramo con «bulge» (arco) entre p0 y p1, incluyendo p0 y excluyendo p1. */
export function bulgePoints(p0, p1, bulge, stepDeg = 4) {
  if (!bulge || Math.abs(bulge) < 1e-9) return [{ x: p0.x, y: p0.y }];
  const theta = 4 * Math.atan(bulge);               // ángulo total (con signo; + = antihorario)
  const chord = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  if (chord < 1e-12) return [{ x: p0.x, y: p0.y }];
  const r = chord / (2 * Math.sin(Math.abs(theta) / 2));
  const mx = (p0.x + p1.x) / 2, my = (p0.y + p1.y) / 2;
  const h = Math.sqrt(Math.max(0, r * r - (chord / 2) ** 2)) * (theta > 0 ? 1 : -1);
  const nx = -(p1.y - p0.y) / chord, ny = (p1.x - p0.x) / chord;
  const cx = mx - nx * h, cy = my - ny * h;
  const a0 = Math.atan2(p0.y - cy, p0.x - cx);
  const n = Math.max(2, Math.ceil(Math.abs(theta) / ((stepDeg * Math.PI) / 180)));
  const out = [];
  for (let i = 0; i < n; i++) { const a = a0 + (theta * i) / n; out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }); }
  return out;
}

/** Evalúa una B-spline (opcionalmente racional) con De Boor. Devuelve puntos {x,y}. */
export function sampleBSpline(degree, knots, ctrl, weights, samplesPerSpan = 16) {
  const n = ctrl.length;
  if (degree < 1 || n < degree + 1 || knots.length !== n + degree + 1) return null;
  const t0 = knots[degree], t1 = knots[n];
  if (!(t1 > t0)) return null;
  const w = weights && weights.length === n ? weights : ctrl.map(() => 1);
  const evalAt = (t) => {
    let k = degree;
    while (k < n - 1 && t >= knots[k + 1]) k++;
    const d = [];
    for (let j = 0; j <= degree; j++) { const i = k - degree + j; d.push({ x: ctrl[i].x * w[i], y: ctrl[i].y * w[i], w: w[i] }); }
    for (let r = 1; r <= degree; r++) {
      for (let j = degree; j >= r; j--) {
        const i = k - degree + j;
        const den = knots[i + degree - r + 1] - knots[i];
        const a = den === 0 ? 0 : (t - knots[i]) / den;
        d[j] = { x: (1 - a) * d[j - 1].x + a * d[j].x, y: (1 - a) * d[j - 1].y + a * d[j].y, w: (1 - a) * d[j - 1].w + a * d[j].w };
      }
    }
    const p = d[degree];
    return { x: p.x / p.w, y: p.y / p.w };
  };
  const spans = Math.max(1, n - degree);
  const total = Math.min(600, spans * samplesPerSpan);
  const pts = [];
  for (let i = 0; i <= total; i++) pts.push(evalAt(i === total ? t1 - (t1 - t0) * 1e-12 : t0 + ((t1 - t0) * i) / total));
  pts[pts.length - 1] = evalAt(t1 - (t1 - t0) * 1e-12);
  return pts;
}

function groupsOf(text) {
  const lines = String(text).split(/\r\n|\n|\r/);
  const g = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = parseInt(lines[i].trim(), 10);
    if (Number.isNaN(code)) continue;
    g.push([code, lines[i + 1].trim()]);
  }
  return g;
}
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };

/**
 * Interpreta un DXF. Devuelve { units, entities, skipped, truncated }.
 * Lanza Error si el archivo no parece un DXF de texto.
 */
export function parseDxf(text, opts = {}) {
  const maxEntities = opts.maxEntities ?? 5000;
  if (/^AutoCAD Binary DXF/.test(String(text).slice(0, 40))) throw new Error('Este es un DXF binario. Expórtalo como DXF de texto (ASCII).');
  const g = groupsOf(text);
  if (!g.some(([c, v]) => c === 0 && v === 'SECTION') || !g.some(([c, v]) => c === 0 && v === 'EOF')) throw new Error('El archivo no parece un DXF de texto válido.');
  // unidades
  let units = 0;
  for (let i = 0; i < g.length - 1; i++) if (g[i][0] === 9 && g[i][1] === '$INSUNITS' && g[i + 1][0] === 70) { units = parseInt(g[i + 1][1], 10) || 0; break; }
  // sección ENTITIES
  let start = -1, end = g.length;
  for (let i = 0; i < g.length - 1; i++) {
    if (g[i][0] === 0 && g[i][1] === 'SECTION' && g[i + 1][0] === 2 && g[i + 1][1] === 'ENTITIES') { start = i + 2; break; }
  }
  if (start < 0) throw new Error('El DXF no tiene sección de entidades (ENTITIES).');
  for (let i = start; i < g.length; i++) if (g[i][0] === 0 && g[i][1] === 'ENDSEC') { end = i; break; }
  const chunks = [];
  for (let i = start; i < end; i++) {
    if (g[i][0] === 0) chunks.push({ type: g[i][1], g: [] }); else if (chunks.length) chunks[chunks.length - 1].g.push(g[i]);
  }
  const entities = [], skipped = {};
  const skip = (t) => { skipped[t] = (skipped[t] || 0) + 1; };
  const first = (c, code, d = 0) => { const f = c.g.find((x) => x[0] === code); return f ? num(f[1]) : d; };
  const layerOf = (c) => { const f = c.g.find((x) => x[0] === 8); return f ? f[1] : '0'; };
  const add = (e) => { if (entities.length < maxEntities) entities.push(e); else skipped.__truncated = (skipped.__truncated || 0) + 1; };
  const polyFrom = (verts, closed, layer) => {
    const pts = [];
    const n = verts.length, cnt = closed ? n : n - 1;
    for (let i = 0; i < cnt; i++) pts.push(...bulgePoints(verts[i], verts[(i + 1) % n], verts[i].bulge));
    if (!closed) pts.push({ x: verts[n - 1].x, y: verts[n - 1].y });
    return { kind: 'poly', pts, closed, layer, curve: verts.some((v) => v.bulge) };
  };
  for (let ci = 0; ci < chunks.length; ci++) {
    const c = chunks[ci], layer = layerOf(c);
    switch (c.type) {
      case 'LINE': add({ kind: 'line', a: { x: first(c, 10), y: first(c, 20) }, b: { x: first(c, 11), y: first(c, 21) }, layer }); break;
      case 'CIRCLE': { const r = first(c, 40); if (r > 0) add({ kind: 'circle', c: { x: first(c, 10), y: first(c, 20) }, r, layer }); break; }
      case 'ARC': { const r = first(c, 40); if (r > 0) add({ kind: 'arc', c: { x: first(c, 10), y: first(c, 20) }, r, a0: first(c, 50), a1: first(c, 51), layer }); break; }
      case 'POINT': add({ kind: 'point', p: { x: first(c, 10), y: first(c, 20) }, layer }); break;
      case 'LWPOLYLINE': {
        const verts = []; let cur = null;
        for (const [code, v] of c.g) {
          if (code === 10) { cur = { x: num(v), y: 0, bulge: 0 }; verts.push(cur); }
          else if (code === 20 && cur) cur.y = num(v);
          else if (code === 42 && cur) cur.bulge = num(v);
        }
        if (verts.length >= 2) add(polyFrom(verts, (first(c, 70) & 1) === 1, layer)); else skip('LWPOLYLINE');
        break;
      }
      case 'POLYLINE': {
        const flags = first(c, 70);
        const verts = [];
        let j = ci + 1;
        for (; j < chunks.length && chunks[j].type !== 'SEQEND'; j++) {
          if (chunks[j].type !== 'VERTEX') continue;
          const vf = first(chunks[j], 70);
          if (vf & 16 || vf & 128) continue; // puntos de control de spline / mallas
          verts.push({ x: first(chunks[j], 10), y: first(chunks[j], 20), bulge: first(chunks[j], 42) });
        }
        ci = j;
        if (flags & 16 || flags & 64) { skip('POLYLINE (malla 3D)'); break; }
        if (verts.length >= 2) add(polyFrom(verts, (flags & 1) === 1, layer)); else skip('POLYLINE');
        break;
      }
      case 'ELLIPSE': {
        const cx = first(c, 10), cy = first(c, 20), mx = first(c, 11), my = first(c, 21), ratio = first(c, 40, 1);
        let s = first(c, 41, 0), e = first(c, 42, TWO_PI);
        const a = Math.hypot(mx, my), b = a * ratio;
        if (!(a > 0) || !(b > 0)) { skip('ELLIPSE'); break; }
        if (e <= s) e += TWO_PI;
        const full = Math.abs(e - s - TWO_PI) < 1e-6;
        const phi = Math.atan2(my, mx), cp = Math.cos(phi), sp = Math.sin(phi);
        const n = Math.max(24, Math.ceil(((e - s) / TWO_PI) * 180)), pts = [];
        for (let i = 0; i <= n; i++) { if (full && i === n) break; const t = s + ((e - s) * i) / n; const ex = a * Math.cos(t), ey = b * Math.sin(t); pts.push({ x: cx + ex * cp - ey * sp, y: cy + ex * sp + ey * cp }); }
        add({ kind: 'poly', pts, closed: full, layer, curve: true });
        break;
      }
      case 'SPLINE': {
        const degree = Math.round(first(c, 71, 3));
        const knots = c.g.filter((x) => x[0] === 40).map((x) => num(x[1]));
        const weights = c.g.filter((x) => x[0] === 41).map((x) => num(x[1]));
        const ctrl = []; const fit = [];
        let cur = null, curFit = null;
        for (const [code, v] of c.g) {
          if (code === 10) { cur = { x: num(v), y: 0 }; ctrl.push(cur); } else if (code === 20 && cur) cur.y = num(v);
          else if (code === 11) { curFit = { x: num(v), y: 0 }; fit.push(curFit); } else if (code === 21 && curFit) curFit.y = num(v);
        }
        let pts = ctrl.length ? sampleBSpline(degree, knots, ctrl, weights, 16) : null;
        if (!pts && fit.length >= 2) pts = fit;
        if (!pts || pts.length < 2) { skip('SPLINE'); break; }
        const closed = (first(c, 70) & 1) === 1;
        add({ kind: 'poly', pts, closed, layer, curve: true });
        break;
      }
      case 'VERTEX': case 'SEQEND': break;
      default: skip(c.type);
    }
  }
  return { units, entities, skipped };
}

/** Datos de un arco DXF como inicio, punto intermedio y final (en el mismo sistema de coordenadas). */
export function arcThreePoints(e) {
  let sweep = ((e.a1 - e.a0) % 360 + 360) % 360;
  if (sweep < 1e-9) sweep = 360;
  const at = (d) => ({ x: e.c.x + e.r * Math.cos((d * Math.PI) / 180), y: e.c.y + e.r * Math.sin((d * Math.PI) / 180) });
  return { start: at(e.a0), through: at(e.a0 + sweep / 2), end: at(e.a0 + sweep), sweepDeg: sweep };
}
export { deg };
