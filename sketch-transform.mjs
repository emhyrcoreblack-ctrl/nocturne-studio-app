// sketch-transform.mjs · Lógica pura de selección por ventana y transformaciones 2D
// (sin DOM ni THREE) para poder probarla con `node --test`.

const LENGTH_KEYS = new Set(['radius', 'radiusX', 'radiusY', 'rx', 'ry', 'width', 'height', 'length', 'apothem', 'spacing', 'distance', 'offset']);

/** Normaliza un ángulo a (-180, 180]. */
export function normalizeAngle(deg) {
  let a = ((deg % 360) + 360) % 360;
  if (a > 180) a -= 360;
  return a;
}

/** Devuelve una función (u,v) -> (u,v) para mover, rotar o escalar. */
export function makeUVTransform(mode, opts = {}) {
  const piv = opts.pivot || { u: 0, v: 0 };
  if (mode === 'move') {
    const du = Number(opts.du) || 0, dv = Number(opts.dv) || 0;
    return (q) => ({ u: q.u + du, v: q.v + dv });
  }
  if (mode === 'rotate') {
    const a = ((Number(opts.ang) || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    return (q) => ({ u: piv.u + (q.u - piv.u) * c - (q.v - piv.v) * s, v: piv.v + (q.u - piv.u) * s + (q.v - piv.v) * c });
  }
  const k = Number.isFinite(opts.k) && opts.k > 0 ? opts.k : 1;
  return (q) => ({ u: piv.u + (q.u - piv.u) * k, v: piv.v + (q.v - piv.v) * k });
}

/** ¿La transformación deja todo como estaba? */
export function isIdentity(mode, opts = {}) {
  if (mode === 'move') return Math.abs(opts.du || 0) < 1e-9 && Math.abs(opts.dv || 0) < 1e-9;
  if (mode === 'rotate') return Math.abs(normalizeAngle(opts.ang || 0)) < 1e-9;
  return Math.abs((opts.k ?? 1) - 1) < 1e-9;
}

const isPoint3 = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === 'number' && Number.isFinite(x));

/**
 * Transforma los parámetros de una figura: los puntos 3D se pasan por mapPoint3
 * ([x,y,z] -> [x,y,z]) y, al escalar, se multiplican las longitudes conocidas.
 */
export function transformParams(params, mapPoint3, mode, k = 1) {
  const out = {};
  for (const [key, val] of Object.entries(params || {})) {
    if (isPoint3(val)) out[key] = mapPoint3(val);
    else if (Array.isArray(val) && val.length && val.every(isPoint3)) out[key] = val.map((p) => mapPoint3(p));
    else if (mode === 'scale' && typeof val === 'number' && LENGTH_KEYS.has(key)) out[key] = val * k;
    else out[key] = val;
  }
  return out;
}


/**
 * Restricciones propias de un rectángulo con cualquier orientación (4 puntos, lados 0..3):
 * tres perpendiculares y dos paralelas. Con solo las perpendiculares el solver iterativo
 * no converge; las paralelas lo hacen estable (comprobado con casos de prueba).
 */
export function rectangleConstraints() {
  return [
    { id: 'auto-p01', type: 'perpendicular', a: 0, b: 1, enabled: true },
    { id: 'auto-p12', type: 'perpendicular', a: 1, b: 2, enabled: true },
    { id: 'auto-p23', type: 'perpendicular', a: 2, b: 3, enabled: true },
    { id: 'auto-q02', type: 'parallel', a: 0, b: 2, enabled: true },
    { id: 'auto-q13', type: 'parallel', a: 1, b: 3, enabled: true }
  ];
}

/**
 * Restricciones propias de una figura (horizontal/vertical...) tras girar:
 * 0°/180° se conservan, 90°/270° intercambian horizontal<->vertical, otro ángulo las quita.
 */
export function transformConstraints(list, mode, angDeg = 0, opts = {}) {
  const copy = JSON.parse(JSON.stringify(list || []));
  if (mode !== 'rotate') return copy;
  const a = Math.abs(normalizeAngle(angDeg));
  const tol = 0.01;
  if (a < tol || Math.abs(a - 180) < tol) return copy;
  if (Math.abs(a - 90) < tol) {
    return copy.map((c) => (c && c.type === 'horizontal' ? { ...c, type: 'vertical' } : c && c.type === 'vertical' ? { ...c, type: 'horizontal' } : c));
  }
  const hadHV = copy.some((c) => c && (c.type === 'horizontal' || c.type === 'vertical'));
  const kept = copy.filter((c) => !(c && (c.type === 'horizontal' || c.type === 'vertical')));
  // Un rectángulo girado deja de ser "horizontal/vertical": se sustituye por lados perpendiculares y paralelos.
  return opts.isRect && hadHV ? kept.concat(rectangleConstraints()) : kept;
}

/** Segmento a-b vs rectángulo r={x0,y0,x1,y1} (Liang–Barsky). */
export function segmentHitsRect(a, b, r) {
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dy = b.y - a.y;
  const clip = (p, q) => {
    if (p === 0) return q >= 0;
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
    return true;
  };
  return clip(-dx, a.x - r.x0) && clip(dx, r.x1 - a.x) && clip(-dy, a.y - r.y0) && clip(dy, r.y1 - a.y);
}

const inRect = (p, r) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;

/**
 * Selección por ventana. items: [{id, pts:[{x,y}], closed}] en píxeles.
 * crossing=false → solo las figuras completamente dentro; true → las que tocan el recuadro.
 */
export function selectByRect(items, rect, crossing) {
  const r = { x0: Math.min(rect.x0, rect.x1), y0: Math.min(rect.y0, rect.y1), x1: Math.max(rect.x0, rect.x1), y1: Math.max(rect.y0, rect.y1) };
  const ids = [];
  for (const it of items) {
    const pts = it.pts || [];
    if (!pts.length) continue;
    if (!crossing) {
      if (pts.every((p) => inRect(p, r))) ids.push(it.id);
      continue;
    }
    let hit = pts.some((p) => inRect(p, r));
    if (!hit) {
      const n = it.closed ? pts.length : pts.length - 1;
      for (let i = 0; i < n && !hit; i++) hit = segmentHitsRect(pts[i], pts[(i + 1) % pts.length], r);
    }
    if (hit) ids.push(it.id);
  }
  return ids;
}
