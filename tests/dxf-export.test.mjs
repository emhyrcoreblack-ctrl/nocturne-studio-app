import test from 'node:test';
import assert from 'node:assert/strict';
import { dxfNum, dxfLayerName, arcFromThreePoints, buildDxf, countEntities } from '../dxf-export.mjs';

const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

test('dxfNum recorta ceros y evita -0', () => {
  assert.equal(dxfNum(12.5), '12.5');
  assert.equal(dxfNum(3), '3');
  assert.equal(dxfNum(-0.0000001), '0');
  assert.equal(dxfNum(1 / 3), '0.333333');
  assert.equal(dxfNum(NaN), '0');
});

test('dxfLayerName: mayúsculas, sin acentos ni símbolos', () => {
  assert.equal(dxfLayerName('Croquis 1'), 'CROQUIS_1');
  assert.equal(dxfLayerName('Planta Ñandú/2'), 'PLANTA_NANDU_2');
  assert.equal(dxfLayerName(''), 'CROQUIS');
  assert.ok(dxfLayerName('x'.repeat(80)).length <= 31);
});

test('arco antihorario por tres puntos: de (1,0) a (-1,0) pasando por (0,1)', () => {
  const a = arcFromThreePoints({ u: 1, v: 0 }, { u: 0, v: 1 }, { u: -1, v: 0 });
  assert.ok(near(a.c.x, 0) && near(a.c.y, 0) && near(a.r, 1));
  assert.ok(near(a.a0, 0) && near(a.a1, 180));
});

test('arco horario: de (1,0) a (-1,0) pasando por (0,-1) se emite antihorario de 180° a 360°', () => {
  const a = arcFromThreePoints({ u: 1, v: 0 }, { u: 0, v: -1 }, { u: -1, v: 0 });
  assert.ok(near(a.r, 1));
  assert.ok(near(a.a0, 180) && near(a.a1, 0));
});

test('tres puntos alineados no forman arco', () => {
  assert.equal(arcFromThreePoints({ u: 0, v: 0 }, { u: 1, v: 1 }, { u: 2, v: 2 }), null);
});

test('buildDxf produce un DXF R12 completo y ordenado', () => {
  const ents = [
    { kind: 'line', a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, layer: 'A' },
    { kind: 'circle', c: { x: 5, y: 5 }, r: 2.5, layer: 'A' },
    { kind: 'arc', c: { x: 0, y: 0 }, r: 1, a0: 0, a1: 90, layer: 'B' },
    { kind: 'point', p: { x: 1, y: 2 }, layer: 'B' },
    { kind: 'poly', pts: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }], closed: true, layer: 'A' }
  ];
  const txt = buildDxf(ents, [{ name: 'A', color: 7 }, { name: 'B', color: 3 }]);
  const lines = txt.split('\r\n');
  assert.equal(lines[lines.length - 2], 'EOF');
  assert.ok(txt.includes('AC1009'));
  ['LINE', 'CIRCLE', 'ARC', 'POINT', 'POLYLINE', 'VERTEX', 'SEQEND'].forEach((k) => assert.ok(txt.includes('\r\n' + k + '\r\n'), k));
  // Pares código/valor: nº de líneas par (sin contar la última vacía)
  assert.equal((lines.length - 1) % 2, 0);
  assert.equal((txt.match(/\r\nVERTEX\r\n/g) || []).length, 3);
  // El polilínea cerrada lleva el indicador 70=1
  assert.match(txt, / 70\r\n1\r\n {2}0\r\nVERTEX/);
  assert.deepEqual(countEntities(ents), { line: 1, circle: 1, arc: 1, point: 1, poly: 1 });
});

test('polilíneas con menos de 2 puntos se ignoran', () => {
  const txt = buildDxf([{ kind: 'poly', pts: [{ x: 0, y: 0 }], closed: false, layer: '0' }]);
  assert.ok(!txt.includes('POLYLINE'));
});
