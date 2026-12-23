import test from 'node:test';
import assert from 'node:assert/strict';
import { rectangleConstraints, makeUVTransform, isIdentity, transformParams, transformConstraints, segmentHitsRect, selectByRect, normalizeAngle } from '../sketch-transform.mjs';

const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

test('mover suma el desplazamiento', () => {
  const T = makeUVTransform('move', { du: 3, dv: -2 });
  assert.deepEqual(T({ u: 1, v: 1 }), { u: 4, v: -1 });
});

test('girar 90° alrededor del origen lleva (1,0) a (0,1)', () => {
  const p = makeUVTransform('rotate', { ang: 90 })({ u: 1, v: 0 });
  assert.ok(near(p.u, 0) && near(p.v, 1));
});

test('girar alrededor de un pivote deja el pivote fijo', () => {
  const piv = { u: 5, v: 5 };
  const p = makeUVTransform('rotate', { ang: 37, pivot: piv })(piv);
  assert.ok(near(p.u, 5) && near(p.v, 5));
});

test('escalar x2 desde el centro duplica distancias al pivote', () => {
  const p = makeUVTransform('scale', { k: 2, pivot: { u: 1, v: 1 } })({ u: 3, v: 1 });
  assert.deepEqual(p, { u: 5, v: 1 });
});

test('escalar con factor inválido no cambia nada', () => {
  assert.deepEqual(makeUVTransform('scale', { k: -3 })({ u: 2, v: 2 }), { u: 2, v: 2 });
});

test('isIdentity detecta transformaciones nulas', () => {
  assert.ok(isIdentity('move', { du: 0, dv: 0 }));
  assert.ok(isIdentity('rotate', { ang: 360 }));
  assert.ok(isIdentity('scale', { k: 1 }));
  assert.ok(!isIdentity('move', { du: 0.1, dv: 0 }));
});

test('normalizeAngle', () => {
  assert.equal(normalizeAngle(270), -90);
  assert.equal(normalizeAngle(-180), 180);
});

test('transformParams mueve puntos y escala longitudes solo al escalar', () => {
  const map = ([x, y, z]) => [x + 1, y, z];
  const p = { center: [0, 0, 0], radius: 5, name: 'c', pts: [[0, 0, 0], [1, 0, 0]] };
  const moved = transformParams(p, map, 'move', 1);
  assert.deepEqual(moved.center, [1, 0, 0]);
  assert.equal(moved.radius, 5);
  assert.deepEqual(moved.pts, [[1, 0, 0], [2, 0, 0]]);
  assert.equal(transformParams(p, map, 'scale', 3).radius, 15);
  assert.equal(moved.name, 'c');
});

test('transformConstraints al girar: 90° intercambia, 30° quita, 180° conserva', () => {
  const list = [{ type: 'horizontal', a: 0 }, { type: 'vertical', a: 1 }, { type: 'parallel', a: 0, b: 2 }];
  assert.deepEqual(transformConstraints(list, 'rotate', 90).map((c) => c.type), ['vertical', 'horizontal', 'parallel']);
  assert.deepEqual(transformConstraints(list, 'rotate', 30).map((c) => c.type), ['parallel']);
  assert.equal(transformConstraints(list, 'rotate', 180).length, 3);
  assert.equal(transformConstraints(list, 'move', 45).length, 3);
});

test('segmentHitsRect: cruza, no cruza, dentro', () => {
  const r = { x0: 0, y0: 0, x1: 10, y1: 10 };
  assert.ok(segmentHitsRect({ x: -5, y: 5 }, { x: 15, y: 5 }, r));
  assert.ok(!segmentHitsRect({ x: -5, y: -5 }, { x: -1, y: 20 }, r));
  assert.ok(segmentHitsRect({ x: 2, y: 2 }, { x: 4, y: 4 }, r));
  assert.ok(!segmentHitsRect({ x: -5, y: 11 }, { x: 15, y: 11 }, r));
});

test('selección por ventana vs cruce', () => {
  const items = [
    { id: 'dentro', pts: [{ x: 2, y: 2 }, { x: 8, y: 2 }, { x: 8, y: 8 }, { x: 2, y: 8 }], closed: true },
    { id: 'cruza', pts: [{ x: -5, y: 5 }, { x: 15, y: 5 }], closed: false },
    { id: 'fuera', pts: [{ x: 20, y: 20 }, { x: 30, y: 30 }], closed: false },
    { id: 'rodea', pts: [{ x: -20, y: -20 }, { x: 40, y: -20 }, { x: 40, y: 40 }, { x: -20, y: 40 }], closed: true }
  ];
  const rect = { x0: 10, y0: 10, x1: 0, y1: 0 };
  assert.deepEqual(selectByRect(items, rect, false), ['dentro']);
  assert.deepEqual(selectByRect(items, rect, true).sort(), ['cruza', 'dentro']);
});

test('un rectángulo girado 30° conserva su forma: sustituye horizontal/vertical por perpendiculares y paralelas', () => {
  const rectCons = [{ type: 'horizontal', a: 0 }, { type: 'vertical', a: 1 }, { type: 'horizontal', a: 2 }, { type: 'vertical', a: 3 }];
  const out = transformConstraints(rectCons, 'rotate', 30, { isRect: true });
  assert.equal(out.filter((c) => c.type === 'perpendicular').length, 3);
  assert.equal(out.filter((c) => c.type === 'parallel').length, 2);
  assert.ok(!out.some((c) => c.type === 'horizontal' || c.type === 'vertical'));
  // sin la marca isRect (una línea suelta) no se inventa nada
  assert.equal(transformConstraints([{ type: 'horizontal', a: 0 }], 'rotate', 30).length, 0);
  assert.equal(rectangleConstraints().length, 5);
});
