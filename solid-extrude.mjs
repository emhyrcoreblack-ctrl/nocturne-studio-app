// solid-extrude.mjs · Núcleo de extrusión de NOCTURNE STUDIO
// Convierte perfiles de croquis (cerrados o encadenables) en regiones con huecos
// y construye el sólido extruido. La parte geométrica es pura (sin DOM ni THREE)
// para poder probarla con `node --test`.

export const SOLID_EPS = 1e-9;

/** Área con signo (positiva = antihoraria) de un polígono [{u,v}]. */
export function signedArea(poly) {
  let a = 0;
  for (let i = 0, n = poly.length; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n];
    a += p.u * q.v - q.u * p.v;
  }
  return a / 2;
}

/** Punto dentro de polígono (regla par-impar). */
export function pointInPolygon(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.v > pt.v) !== (b.v > pt.v) && pt.u < ((b.u - a.u) * (pt.v - a.v)) / (b.v - a.v) + a.u) inside = !inside;
  }
  return inside;
}

/** Quita puntos consecutivos repetidos y el cierre duplicado (último == primero). */
export function cleanLoop(points, tol = 1e-6) {
  const out = [];
  for (const p of points) {
    if (!Number.isFinite(p.u) || !Number.isFinite(p.v)) return [];
    const last = out[out.length - 1];
    if (!last || Math.hypot(p.u - last.u, p.v - last.v) > tol) out.push({ u: p.u, v: p.v });
  }
  while (out.length > 1 && Math.hypot(out[0].u - out[out.length - 1].u, out[0].v - out[out.length - 1].v) <= tol) out.pop();
  return out;
}

/**
 * Une trazos abiertos cuyos extremos coinciden y devuelve solo los lazos cerrados.
 * Cada trazo es [{u,v},...]. Los trazos que no cierran se descartan.
 */
export function chainOpenPaths(paths, tol = 1e-3) {
  const pool = paths.map((p) => cleanLoop(p, 1e-9)).filter((p) => p.length >= 2);
  const used = new Array(pool.length).fill(false);
  const near = (a, b) => Math.hypot(a.u - b.u, a.v - b.v) <= tol;
  const loops = [];
  for (let s = 0; s < pool.length; s++) {
    if (used[s]) continue;
    used[s] = true;
    let chain = pool[s].slice();
    let closed = false;
    for (let guard = 0; guard < pool.length + 2; guard++) {
      if (chain.length >= 3 && near(chain[0], chain[chain.length - 1])) { closed = true; break; }
      const end = chain[chain.length - 1];
      let found = -1, reverse = false;
      for (let k = 0; k < pool.length; k++) {
        if (used[k]) continue;
        if (near(pool[k][0], end)) { found = k; reverse = false; break; }
        if (near(pool[k][pool[k].length - 1], end)) { found = k; reverse = true; break; }
      }
      if (found < 0) break;
      used[found] = true;
      const next = reverse ? pool[found].slice().reverse() : pool[found];
      chain = chain.concat(next.slice(1));
    }
    if (closed) {
      const loop = cleanLoop(chain, 1e-9);
      if (loop.length >= 3) loops.push(loop);
    }
  }
  return loops;
}

function segmentsCrossProperly(p1, p2, p3, p4) {
  const d = (a, b, c) => (b.u - a.u) * (c.v - a.v) - (b.v - a.v) * (c.u - a.u);
  const d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3 = d(p1, p2, p3), d4 = d(p1, p2, p4);
  const e = 1e-9;
  return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e));
}

/** ¿Algún par de aristas (de lazos distintos o del mismo) se cruza? */
export function loopsCross(loops) {
  const segs = [];
  loops.forEach((loop, li) => {
    for (let i = 0; i < loop.length; i++) segs.push({ li, a: loop[i], b: loop[(i + 1) % loop.length] });
  });
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const s = segs[i], t = segs[j];
      if (s.li === t.li && (Math.abs(i - j) <= 1 || (i === 0 && j === segs.length - 1))) continue;
      if (segmentsCrossProperly(s.a, s.b, t.a, t.b)) return true;
    }
  }
  return false;
}

/**
 * Agrupa lazos en regiones {outer, holes}. Profundidad par = contorno, impar = hueco.
 * Devuelve { regions, error } donde error es un texto o null.
 */
export function buildRegions(rawLoops) {
  const loops = rawLoops
    .map((l) => { const c = cleanLoop(l); c.smooth = !!l.smooth; return c; })
    .filter((l) => l.length >= 3 && Math.abs(signedArea(l)) > 1e-8);
  if (!loops.length) return { regions: [], error: 'No hay perfiles cerrados para extruir.' };
  if (loopsCross(loops)) return { regions: [], error: 'Hay perfiles que se cruzan o se solapan. Sepáralos o recórtalos.' };
  const areas = loops.map((l) => Math.abs(signedArea(l)));
  const contains = (i, j) => {
    // ¿el lazo j está dentro del lazo i? voto por mayoría de vértices
    let inside = 0;
    for (const p of loops[j]) if (pointInPolygon(p, loops[i])) inside++;
    return inside > loops[j].length / 2;
  };
  const parents = loops.map(() => []);
  for (let i = 0; i < loops.length; i++) {
    for (let j = 0; j < loops.length; j++) {
      if (i !== j && areas[i] > areas[j] && contains(i, j)) parents[j].push(i);
    }
  }
  const depth = parents.map((p) => p.length);
  const regions = [];
  const regionOf = new Map();
  loops.forEach((l, i) => {
    if (depth[i] % 2 === 0) {
      const region = { outer: l, holes: [] };
      regions.push(region);
      regionOf.set(i, region);
    }
  });
  loops.forEach((l, i) => {
    if (depth[i] % 2 === 1) {
      // padre directo: el contenedor más pequeño
      const direct = parents[i].slice().sort((a, b) => areas[a] - areas[b])[0];
      const region = regionOf.get(direct);
      if (region) region.holes.push(l);
    }
  });
  return { regions, error: null };
}

/** Área neta de las regiones (contorno menos huecos). */
export function regionsArea(regions) {
  return regions.reduce(
    (sum, r) => sum + Math.abs(signedArea(r.outer)) - r.holes.reduce((s, h) => s + Math.abs(signedArea(h)), 0),
    0
  );
}

/** Caja envolvente en (u,v) de las regiones. */
export function regionsBounds(regions) {
  let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
  regions.forEach((r) => r.outer.forEach((p) => {
    minU = Math.min(minU, p.u); maxU = Math.max(maxU, p.u);
    minV = Math.min(minV, p.v); maxV = Math.max(maxV, p.v);
  }));
  return { minU, minV, maxU, maxV, width: maxU - minU, height: maxV - minV };
}

/** direction: 'up' | 'down' | 'sym' | 'two'. Devuelve las alturas a cada lado del plano. */
export function extrusionSpan(direction, distance, distance2 = 0) {
  const d = Math.max(0, Number(distance) || 0);
  const d2 = Math.max(0, Number(distance2) || 0);
  if (direction === 'down') return { d1: 0, d2: d };
  if (direction === 'sym') return { d1: d / 2, d2: d / 2 };
  if (direction === 'two') return { d1: d, d2 };
  return { d1: d, d2: 0 };
}

/**
 * Convierte los objetos de un croquis en lazos (u,v) sobre su plano.
 * items: [{ points:[{x,y,z}], closed:boolean }]
 * plane: { u:[x,y,z], v:[x,y,z], normal:[x,y,z] }
 */
export function profilesFromItems(items, plane) {
  const dot = (p, a) => p.x * a[0] + p.y * a[1] + p.z * a[2];
  const closedLoops = [];
  const openPaths = [];
  let offset = 0, haveOffset = false;
  for (const item of items) {
    const pts = (item.points || []).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
    if (pts.length < 2) continue;
    if (!haveOffset) { offset = dot(pts[0], plane.normal); haveOffset = true; }
    const uv = pts.map((p) => ({ u: dot(p, plane.u), v: dot(p, plane.v) }));
    if (item.closed) { uv.smooth = !!item.smooth; closedLoops.push(uv); }
    else openPaths.push(item.smooth ? refineCurve(uv, false) : uv);
  }
  return { loops: closedLoops.concat(chainOpenPaths(openPaths)), offset };
}

/** Spline Catmull-Rom centrípeta (Barry-Goldman) entre p1 y p2, t en [0,1]. */
function crPoint(p0, p1, p2, p3, t) {
  const d = (a, b) => Math.max(Math.sqrt(Math.hypot(b.u - a.u, b.v - a.v)), 1e-6);
  const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
  const tt = t1 + (t2 - t1) * t;
  const lerp = (a, b, ta, tb) => { const k = (tt - ta) / (tb - ta); return { u: a.u + (b.u - a.u) * k, v: a.v + (b.v - a.v) * k }; };
  const A1 = lerp(p0, p1, t0, t1), A2 = lerp(p1, p2, t1, t2), A3 = lerp(p2, p3, t2, t3);
  const B1 = lerp(A1, A2, t0, t2), B2 = lerp(A2, A3, t1, t3);
  return lerp(B1, B2, t1, t2);
}

/**
 * Afina una polilínea que representa una curva (círculo, arco, elipse, spline...).
 * Pasa por todos los puntos originales, conserva las esquinas (giro > cornerDeg)
 * y subdivide los tramos suaves hasta ~stepDeg grados por segmento.
 */
export function refineCurve(points, closed, opts = {}) {
  const cornerRad = ((opts.cornerDeg ?? 28) * Math.PI) / 180;
  const stepRad = ((opts.stepDeg ?? 0.7) * Math.PI) / 180;
  const maxSub = opts.maxSub ?? 16;
  const P = closed ? cleanLoop(points, 1e-9) : points.filter((p, i, a) => i === 0 || Math.hypot(p.u - a[i - 1].u, p.v - a[i - 1].v) > 1e-9);
  const n = P.length;
  if (n < 3) return points.map((p) => ({ u: p.u, v: p.v }));
  const turn = (i) => {
    if (!closed && (i <= 0 || i >= n - 1)) return Infinity;
    const a = P[(i - 1 + n) % n], b = P[i], c = P[(i + 1) % n];
    const x1 = b.u - a.u, y1 = b.v - a.v, x2 = c.u - b.u, y2 = c.v - b.v;
    if (Math.hypot(x1, y1) < 1e-12 || Math.hypot(x2, y2) < 1e-12) return 0;
    return Math.abs(Math.atan2(x1 * y2 - y1 * x2, x1 * x2 + y1 * y2));
  };
  const T = P.map((_, i) => turn(i));
  const corner = T.map((t) => t > cornerRad);
  const segCount = closed ? n : n - 1;
  const out = [];
  for (let i = 0; i < segCount; i++) {
    const ib = (i + 1) % n;
    const a = P[i], b = P[ib];
    out.push({ u: a.u, v: a.v });
    const ta = corner[i] ? 0 : T[i], tb = corner[ib] ? 0 : T[ib];
    const m = Math.min(Math.max(Math.ceil(Math.max(ta, tb) / stepRad), 1), maxSub);
    if (m <= 1) continue;
    const p0 = corner[i] ? { u: 2 * a.u - b.u, v: 2 * a.v - b.v } : P[(i - 1 + n) % n];
    const p3 = corner[ib] ? { u: 2 * b.u - a.u, v: 2 * b.v - a.v } : P[(ib + 1) % n];
    for (let k = 1; k < m; k++) out.push(crPoint(p0, a, b, p3, k / m));
  }
  if (!closed) out.push({ u: P[n - 1].u, v: P[n - 1].v });
  return out;
}

/** Afina los lazos marcados como curvos (loop.smooth). Conserva el resto tal cual. */
export function refineRegions(regions, opts) {
  const f = (loop) => (loop.smooth ? refineCurve(loop, true, opts) : loop);
  return regions.map((r) => ({ outer: f(r.outer), holes: r.holes.map(f) }));
}

/**
 * Normales suavizadas por ángulo de pliegue para una malla "sopa de triángulos"
 * (3 vértices por triángulo, sin índices). Las caras que forman menos de
 * creaseRad comparten normal; las aristas vivas se conservan.
 */
export function computeCreasedNormals(pos, creaseRad = Math.PI / 6) {
  const tris = Math.floor(pos.length / 9);
  const fn = new Float32Array(tris * 3);
  const area = new Float32Array(tris);
  const keys = new Array(tris * 3);
  const buckets = new Map();
  const q = (x) => Math.round(x * 1e4);
  for (let t = 0; t < tris; t++) {
    const o = t * 9;
    const ax = pos[o], ay = pos[o + 1], az = pos[o + 2];
    const ux = pos[o + 3] - ax, uy = pos[o + 4] - ay, uz = pos[o + 5] - az;
    const vx = pos[o + 6] - ax, vy = pos[o + 7] - ay, vz = pos[o + 8] - az;
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    const len = Math.hypot(cx, cy, cz);
    area[t] = len / 2;
    if (len > 0) { fn[t * 3] = cx / len; fn[t * 3 + 1] = cy / len; fn[t * 3 + 2] = cz / len; }
    for (let k = 0; k < 3; k++) {
      const key = q(pos[o + k * 3]) + ',' + q(pos[o + k * 3 + 1]) + ',' + q(pos[o + k * 3 + 2]);
      keys[t * 3 + k] = key;
      const b = buckets.get(key);
      if (b) b.push(t); else buckets.set(key, [t]);
    }
  }
  const out = new Float32Array(pos.length);
  const cosT = Math.cos(creaseRad);
  for (let t = 0; t < tris; t++) {
    const fx = fn[t * 3], fy = fn[t * 3 + 1], fz = fn[t * 3 + 2];
    for (let k = 0; k < 3; k++) {
      let sx = 0, sy = 0, sz = 0;
      for (const u of buckets.get(keys[t * 3 + k])) {
        const dotp = fx * fn[u * 3] + fy * fn[u * 3 + 1] + fz * fn[u * 3 + 2];
        if (u === t || dotp >= cosT) { sx += fn[u * 3] * area[u]; sy += fn[u * 3 + 1] * area[u]; sz += fn[u * 3 + 2] * area[u]; }
      }
      const l = Math.hypot(sx, sy, sz);
      const o = t * 9 + k * 3;
      if (l > 0) { out[o] = sx / l; out[o + 1] = sy / l; out[o + 2] = sz / l; } else { out[o] = fx; out[o + 1] = fy; out[o + 2] = fz; }
    }
  }
  return out;
}

/** Sustituye las normales planas de una geometría sin índices por normales suavizadas. */
export function applyCreasedNormals(THREE, geometry, creaseRad = Math.PI / 6) {
  if (geometry.index) return;
  const pos = geometry.getAttribute('position');
  if (!pos || !pos.array) return;
  geometry.setAttribute('normal', new THREE.BufferAttribute(computeCreasedNormals(pos.array, creaseRad), 3));
}

/**
 * Construye el grupo THREE del sólido. `THREE` se inyecta para no importar nada aquí.
 * Devuelve THREE.Group (con matriz ya orientada al plano del croquis).
 */
export function createExtrusionGroup(THREE, regions, plane, offset, d1, d2, options = {}) {
  const group = new THREE.Group();
  const depth = d1 + d2;
  if (!(depth > SOLID_EPS)) return group;
  const color = options.color ?? 0xc9b27a;
  const ghost = !!options.ghost;
  const material = new THREE.MeshStandardMaterial({
    color,
    metalness: options.metalness ?? 0.15,
    roughness: options.roughness ?? 0.55,
    transparent: ghost,
    opacity: ghost ? 0.55 : 1,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1
  });
  const edgeMaterial = new THREE.LineBasicMaterial({ color: ghost ? 0xe8c45b : 0x0d141e, transparent: true, opacity: ghost ? 0.9 : 0.75 });
  const toVec = (p) => new THREE.Vector2(p.u, p.v);
  const fine = options.refine === false ? regions : refineRegions(regions);
  group.userData.area = regionsArea(fine);
  fine.forEach((region) => {
    const shape = new THREE.Shape(region.outer.map(toVec));
    shape.holes = region.holes.map((h) => new THREE.Path(h.map(toVec)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1, curveSegments: 1 });
    geometry.translate(0, 0, -d2);
    if (options.smoothNormals !== false) applyCreasedNormals(THREE, geometry, options.crease ?? Math.PI / 6);
    const mesh = new THREE.Mesh(geometry, material);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 35), edgeMaterial);
    group.add(mesh, edges);
  });
  const u = new THREE.Vector3(...plane.u), v = new THREE.Vector3(...plane.v), n = new THREE.Vector3(...plane.normal);
  const m = new THREE.Matrix4().makeBasis(u, v, n);
  m.setPosition(n.clone().multiplyScalar(offset));
  group.matrixAutoUpdate = false;
  group.matrix.copy(m);
  group.matrixWorldNeedsUpdate = true;
  group.userData.isSolid = true;
  return group;
}

/**
 * Geometrías listas para exportar (una por región), ya en coordenadas del mundo.
 * Malla más fina que la de pantalla, normales suavizadas, sin UV y escalada por `scale`
 * (1 unidad de la app = 1 cm; GLB/OBJ usan 0.01 para metros y STL usa 10 para milímetros).
 */
export function buildExportGeometries(THREE, regions, plane, offset, d1, d2, scale = 1, opts = {}) {
  const depth = d1 + d2;
  if (!(depth > SOLID_EPS)) return [];
  const fine = refineRegions(regions, { stepDeg: 0.35, maxSub: 32, ...(opts.refine || {}) });
  const toVec = (p) => new THREE.Vector2(p.u, p.v);
  const u = new THREE.Vector3(...plane.u), v = new THREE.Vector3(...plane.v), n = new THREE.Vector3(...plane.normal);
  const m = new THREE.Matrix4().makeBasis(u, v, n);
  m.setPosition(n.clone().multiplyScalar(offset));
  return fine.map((region) => {
    const shape = new THREE.Shape(region.outer.map(toVec));
    shape.holes = region.holes.map((h) => new THREE.Path(h.map(toVec)));
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1, curveSegments: 1 });
    g.translate(0, 0, -d2);
    applyCreasedNormals(THREE, g, opts.crease ?? Math.PI / 6);
    g.deleteAttribute('uv');
    g.clearGroups();
    g.applyMatrix4(m);
    if (scale !== 1) g.scale(scale, scale, scale);
    return g;
  });
}

/** Libera geometrías y materiales de un grupo creado por createExtrusionGroup. */
export function disposeGroup(group) {
  if (!group) return;
  const seen = new Set();
  group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    mats.forEach((m) => { if (!seen.has(m)) { seen.add(m); m.dispose(); } });
  });
}
