import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDxf, unitScaleCm, bulgePoints, sampleBSpline, arcThreePoints } from '../dxf-import.mjs';
import { buildDxf } from '../dxf-export.mjs';

const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const wrap = (entities, header = '') => `0\nSECTION\n2\nHEADER\n${header}0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${entities}0\nENDSEC\n0\nEOF\n`;

test('ida y vuelta: lo que exporta la app se vuelve a leer igual', () => {
  const ents = [
    { kind: 'line', a: { x: 0, y: 0 }, b: { x: 100, y: 25.5 }, layer: 'CROQUIS_1' },
    { kind: 'circle', c: { x: 50, y: 50 }, r: 12.5, layer: 'CROQUIS_1' },
    { kind: 'arc', c: { x: 0, y: 0 }, r: 30, a0: 10, a1: 120, layer: 'B' },
    { kind: 'point', p: { x: 1, y: 2 }, layer: 'B' },
    { kind: 'poly', pts: [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 30 }], closed: true, layer: 'A' },
  ];
  const r = parseDxf(buildDxf(ents, [{ name: 'A', color: 7 }, { name: 'B', color: 3 }, { name: 'CROQUIS_1', color: 7 }], { units: 4 }));
  assert.equal(r.units, 4);
  assert.equal(r.entities.length, 5);
  const by = (k) => r.entities.filter((e) => e.kind === k);
  assert.ok(near(by('line')[0].b.x, 100) && near(by('line')[0].b.y, 25.5));
  assert.ok(near(by('circle')[0].r, 12.5) && near(by('circle')[0].c.x, 50));
  assert.ok(near(by('arc')[0].a0, 10) && near(by('arc')[0].a1, 120) && near(by('arc')[0].r, 30));
  assert.equal(by('poly')[0].closed, true);
  assert.equal(by('poly')[0].pts.length, 3);
  assert.equal(by('line')[0].layer, 'CROQUIS_1');
  assert.deepEqual(r.skipped, {});
});

test('unidades: mm por defecto, cm, metros y pulgadas', () => {
  assert.equal(unitScaleCm(undefined), 0.1);
  assert.equal(unitScaleCm(0), 0.1);
  assert.equal(unitScaleCm(4), 0.1);
  assert.equal(unitScaleCm(5), 1);
  assert.equal(unitScaleCm(6), 100);
  assert.equal(unitScaleCm(1), 2.54);
});

test('LWPOLYLINE con arco (bulge 1 = semicírculo) genera puntos sobre el arco', () => {
  const r = parseDxf(wrap('0\nLWPOLYLINE\n8\n0\n90\n2\n70\n0\n10\n0\n20\n0\n42\n1\n10\n10\n20\n0\n'));
  const p = r.entities[0];
  assert.equal(p.kind, 'poly');
  assert.ok(p.pts.length > 10);
  p.pts.forEach((q) => assert.ok(near(Math.hypot(q.x - 5, q.y - 0), 5, 1e-6), 'sobre la circunferencia'));
  assert.ok(near(p.pts[p.pts.length - 1].x, 10) && near(p.pts[p.pts.length - 1].y, 0));
});

test('bulgePoints: signo negativo = horario', () => {
  const up = bulgePoints({ x: 0, y: 0 }, { x: 10, y: 0 }, 1);
  const down = bulgePoints({ x: 0, y: 0 }, { x: 10, y: 0 }, -1);
  assert.ok(up[Math.floor(up.length / 2)].y < 0 || up[Math.floor(up.length / 2)].y > 0);
  assert.ok(up[Math.floor(up.length / 2)].y * down[Math.floor(down.length / 2)].y < 0, 'lados opuestos');
});

test('POLYLINE/VERTEX estilo R12 se lee como polilínea', () => {
  const v = (x, y) => `0\nVERTEX\n8\n0\n10\n${x}\n20\n${y}\n30\n0\n`;
  const r = parseDxf(wrap('0\nPOLYLINE\n8\n0\n66\n1\n70\n1\n' + v(0, 0) + v(10, 0) + v(10, 10) + '0\nSEQEND\n8\n0\n'));
  assert.equal(r.entities.length, 1);
  assert.equal(r.entities[0].closed, true);
  assert.equal(r.entities[0].pts.length, 3);
});

test('ELLIPSE completa y parcial', () => {
  const full = parseDxf(wrap('0\nELLIPSE\n8\n0\n10\n0\n20\n0\n11\n10\n21\n0\n40\n0.5\n41\n0\n42\n6.283185307179586\n')).entities[0];
  assert.equal(full.closed, true);
  full.pts.forEach((q) => assert.ok(near((q.x / 10) ** 2 + (q.y / 5) ** 2, 1, 1e-9)));
  const part = parseDxf(wrap('0\nELLIPSE\n8\n0\n10\n0\n20\n0\n11\n10\n21\n0\n40\n0.5\n41\n0\n42\n1.5707963267948966\n')).entities[0];
  assert.equal(part.closed, false);
  assert.ok(near(part.pts[0].x, 10) && near(part.pts[part.pts.length - 1].y, 5));
});

test('SPLINE cúbica: pasa por los extremos y mantiene la forma', () => {
  const knots = [0, 0, 0, 0, 1, 1, 1, 1];
  const ctrl = [{ x: 0, y: 0 }, { x: 10, y: 20 }, { x: 20, y: 20 }, { x: 30, y: 0 }];
  const pts = sampleBSpline(3, knots, ctrl, null, 20);
  assert.ok(near(pts[0].x, 0) && near(pts[0].y, 0));
  assert.ok(near(pts[pts.length - 1].x, 30, 1e-6) && near(pts[pts.length - 1].y, 0, 1e-6));
  const mid = pts[Math.floor(pts.length / 2)];
  assert.ok(near(mid.x, 15, 0.2) && mid.y > 10);
  const text = wrap('0\nSPLINE\n8\n0\n70\n8\n71\n3\n72\n8\n73\n4\n' + knots.map((k) => '40\n' + k + '\n').join('') + ctrl.map((p) => `10\n${p.x}\n20\n${p.y}\n30\n0\n`).join(''));
  assert.equal(parseDxf(text).entities[0].kind, 'poly');
});

test('arcThreePoints: arco de 0° a 90° pasa por 45°', () => {
  const a = arcThreePoints({ c: { x: 0, y: 0 }, r: 10, a0: 0, a1: 90 });
  assert.ok(near(a.start.x, 10) && near(a.end.y, 10));
  assert.ok(near(a.through.x, 10 * Math.SQRT1_2) && near(a.through.y, 10 * Math.SQRT1_2));
  assert.ok(near(arcThreePoints({ c: { x: 0, y: 0 }, r: 1, a0: 350, a1: 10 }).sweepDeg, 20));
});

test('entidades no soportadas se cuentan, y los archivos inválidos fallan con mensaje claro', () => {
  const r = parseDxf(wrap('0\nTEXT\n8\n0\n0\nHATCH\n8\n0\n0\nINSERT\n8\n0\n0\nLINE\n8\n0\n10\n0\n20\n0\n11\n1\n21\n1\n'));
  assert.equal(r.entities.length, 1);
  assert.deepEqual(r.skipped, { TEXT: 1, HATCH: 1, INSERT: 1 });
  assert.throws(() => parseDxf('esto no es un dxf'), /DXF/);
  assert.throws(() => parseDxf('AutoCAD Binary DXF\r\n\x1a\x00'), /binario/);
});

test('límite de entidades: avisa que se truncó', () => {
  const many = Array.from({ length: 30 }, (_, i) => `0\nLINE\n8\n0\n10\n${i}\n20\n0\n11\n${i}\n21\n1\n`).join('');
  const r = parseDxf(wrap(many), { maxEntities: 10 });
  assert.equal(r.entities.length, 10);
  assert.equal(r.skipped.__truncated, 20);
});
