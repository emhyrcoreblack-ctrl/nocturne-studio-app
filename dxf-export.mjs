// dxf-export.mjs · Exportación de croquis 2D a DXF (formato R12, ASCII).
// R12 es el más compatible: lo abren AutoCAD, FreeCAD, LibreCAD, Fusion, SolidWorks, Rhino,
// Blender y la mayoría de programas de corte láser y CAM. Solo usa LINE, CIRCLE, ARC,
// POINT y POLYLINE/VERTEX. Lógica pura (sin DOM ni THREE) para poder probarla.

const CRLF = '\r\n';

/** Número DXF: hasta 6 decimales, sin ceros sobrantes ni "-0". */
export function dxfNum(n) {
  if (!Number.isFinite(n)) return '0';
  const s = (Math.abs(n) < 5e-7 ? 0 : n).toFixed(6).replace(/\.?0+$/, '');
  return s === '-0' || s === '' ? '0' : s;
}

/** Nombre de capa válido en DXF R12: mayúsculas, sin acentos, A-Z 0-9 $ - _ , máx. 31. */
export function dxfLayerName(name, fallback = 'CROQUIS') {
  const clean = String(name || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase().replace(/[^A-Z0-9$\-_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 31);
  return clean || fallback;
}

const deg = (r) => (r * 180) / Math.PI;
const mod360 = (d) => ((d % 360) + 360) % 360;

/**
 * Arco que pasa por a (inicio), m (medio) y b (fin), en coordenadas (u,v).
 * Devuelve { c:{x,y}, r, a0, a1 } con ángulos en grados y sentido antihorario (como exige DXF),
 * o null si los tres puntos están alineados.
 */
export function arcFromThreePoints(a, m, b) {
  const d = 2 * (a.u * (m.v - b.v) + m.u * (b.v - a.v) + b.u * (a.v - m.v));
  if (Math.abs(d) < 1e-12) return null;
  const aa = a.u * a.u + a.v * a.v, mm = m.u * m.u + m.v * m.v, bb = b.u * b.u + b.v * b.v;
  const cu = (aa * (m.v - b.v) + mm * (b.v - a.v) + bb * (a.v - m.v)) / d;
  const cv = (aa * (b.u - m.u) + mm * (a.u - b.u) + bb * (m.u - a.u)) / d;
  const r = Math.hypot(a.u - cu, a.v - cv);
  if (!(r > 1e-12)) return null;
  const TWO = Math.PI * 2;
  const sa = Math.atan2(a.v - cv, a.u - cu);
  const ma = (Math.atan2(m.v - cv, m.u - cu) - sa + TWO) % TWO;
  const ea = (Math.atan2(b.v - cv, b.u - cu) - sa + TWO) % TWO;
  const ccw = ma <= ea; // si el punto medio se alcanza antes que el final yendo antihorario
  const startDeg = mod360(deg(sa)), endDeg = mod360(deg(Math.atan2(b.v - cv, b.u - cu)));
  return ccw ? { c: { x: cu, y: cv }, r, a0: startDeg, a1: endDeg } : { c: { x: cu, y: cv }, r, a0: endDeg, a1: startDeg };
}

/**
 * entities: [{ kind:'line', a:{x,y}, b:{x,y}, layer }
 *             { kind:'circle', c:{x,y}, r, layer }
 *             { kind:'arc', c:{x,y}, r, a0, a1, layer }       (grados, antihorario)
 *             { kind:'point', p:{x,y}, layer }
 *             { kind:'poly', pts:[{x,y}], closed, layer }]
 * layers: [{ name, color }]  (color = índice DXF)
 * opts.units: código $INSUNITS (4 = milímetros).
 */
export function buildDxf(entities, layers = [], opts = {}) {
  const out = [];
  const g = (code, value) => { out.push(String(code).padStart(3, ' ')); out.push(String(value)); };
  const layerList = layers.length ? layers : [{ name: '0', color: 7 }];

  g(0, 'SECTION'); g(2, 'HEADER');
  g(9, '$ACADVER'); g(1, 'AC1009');
  g(9, '$INSUNITS'); g(70, opts.units ?? 4);
  g(0, 'ENDSEC');

  g(0, 'SECTION'); g(2, 'TABLES');
  g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 1);
  g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, '0.0');
  g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, layerList.length);
  layerList.forEach((l) => { g(0, 'LAYER'); g(2, l.name); g(70, 0); g(62, l.color ?? 7); g(6, 'CONTINUOUS'); });
  g(0, 'ENDTAB');
  g(0, 'ENDSEC');

  g(0, 'SECTION'); g(2, 'ENTITIES');
  for (const e of entities) {
    const layer = e.layer || layerList[0].name;
    if (e.kind === 'line') {
      g(0, 'LINE'); g(8, layer);
      g(10, dxfNum(e.a.x)); g(20, dxfNum(e.a.y)); g(30, '0');
      g(11, dxfNum(e.b.x)); g(21, dxfNum(e.b.y)); g(31, '0');
    } else if (e.kind === 'circle') {
      g(0, 'CIRCLE'); g(8, layer);
      g(10, dxfNum(e.c.x)); g(20, dxfNum(e.c.y)); g(30, '0'); g(40, dxfNum(e.r));
    } else if (e.kind === 'arc') {
      g(0, 'ARC'); g(8, layer);
      g(10, dxfNum(e.c.x)); g(20, dxfNum(e.c.y)); g(30, '0'); g(40, dxfNum(e.r));
      g(50, dxfNum(e.a0)); g(51, dxfNum(e.a1));
    } else if (e.kind === 'point') {
      g(0, 'POINT'); g(8, layer); g(10, dxfNum(e.p.x)); g(20, dxfNum(e.p.y)); g(30, '0');
    } else if (e.kind === 'poly' && e.pts && e.pts.length >= 2) {
      g(0, 'POLYLINE'); g(8, layer); g(66, 1); g(10, '0'); g(20, '0'); g(30, '0'); g(70, e.closed ? 1 : 0);
      e.pts.forEach((p) => { g(0, 'VERTEX'); g(8, layer); g(10, dxfNum(p.x)); g(20, dxfNum(p.y)); g(30, '0'); });
      g(0, 'SEQEND'); g(8, layer);
    }
  }
  g(0, 'ENDSEC');
  g(0, 'EOF');
  return out.join(CRLF) + CRLF;
}

/** Cuenta entidades por tipo (para el resumen que ve el usuario). */
export function countEntities(entities) {
  const c = { line: 0, circle: 0, arc: 0, point: 0, poly: 0 };
  entities.forEach((e) => { if (c[e.kind] !== undefined) c[e.kind]++; });
  return c;
}
