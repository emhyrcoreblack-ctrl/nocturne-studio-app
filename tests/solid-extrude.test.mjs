import test from 'node:test';
import assert from 'node:assert/strict';
import {
  signedArea, pointInPolygon, cleanLoop, chainOpenPaths, buildRegions, regionsArea,
  extrusionSpan, profilesFromItems, loopsCross, regionsBounds
} from '../solid-extrude.mjs';

const rect = (x0, y0, x1, y1) => [{u:x0,v:y0},{u:x1,v:y0},{u:x1,v:y1},{u:x0,v:y1}];
const circle = (cx, cy, r, n = 64) => Array.from({length: n + 1}, (_, i) => ({u: cx + r*Math.cos(i/n*2*Math.PI), v: cy + r*Math.sin(i/n*2*Math.PI)}));

test('área y punto en polígono', () => {
  assert.equal(signedArea(rect(0,0,4,3)), 12);
  assert.ok(pointInPolygon({u:1,v:1}, rect(0,0,4,3)));
  assert.ok(!pointInPolygon({u:5,v:1}, rect(0,0,4,3)));
});

test('cleanLoop quita el cierre duplicado del círculo', () => {
  assert.equal(cleanLoop(circle(0,0,1)).length, 64);
});

test('un rectángulo con un círculo dentro es una región con un hueco', () => {
  const { regions, error } = buildRegions([rect(0,0,10,10), circle(5,5,2)]);
  assert.equal(error, null);
  assert.equal(regions.length, 1);
  assert.equal(regions[0].holes.length, 1);
  const expected = 100 - Math.abs(signedArea(cleanLoop(circle(5,5,2))));
  assert.ok(Math.abs(regionsArea(regions) - expected) < 1e-9);
});

test('isla dentro de un hueco vuelve a ser región (anidación par/impar)', () => {
  const { regions } = buildRegions([rect(0,0,20,20), rect(2,2,18,18), rect(8,8,12,12)]);
  assert.equal(regions.length, 2);
  assert.equal(regions.find(r => r.holes.length === 1).holes.length, 1);
});

test('dos perfiles separados dan dos regiones', () => {
  const { regions } = buildRegions([rect(0,0,2,2), rect(5,0,7,2)]);
  assert.equal(regions.length, 2);
});

test('perfiles que se cruzan se rechazan con mensaje', () => {
  const { regions, error } = buildRegions([rect(0,0,4,4), rect(2,2,6,6)]);
  assert.equal(regions.length, 0);
  assert.match(error, /cruzan/);
  assert.ok(loopsCross([rect(0,0,4,4), rect(2,2,6,6)]));
});

test('sin perfiles devuelve error', () => {
  assert.match(buildRegions([]).error, /No hay perfiles/);
});

test('cuatro líneas sueltas se encadenan en un lazo cerrado (aunque vayan en distinto sentido)', () => {
  const paths = [
    [{u:0,v:0},{u:4,v:0}],
    [{u:4,v:3},{u:4,v:0}],
    [{u:4,v:3},{u:0,v:3}],
    [{u:0,v:3},{u:0,v:0}]
  ];
  const loops = chainOpenPaths(paths);
  assert.equal(loops.length, 1);
  assert.equal(Math.abs(signedArea(loops[0])), 12);
});

test('trazos que no cierran se descartan', () => {
  assert.equal(chainOpenPaths([[{u:0,v:0},{u:4,v:0}],[{u:4,v:0},{u:4,v:3}]]).length, 0);
});

test('extrusionSpan: arriba, abajo, simétrico, dos lados', () => {
  assert.deepEqual(extrusionSpan('up', 10), {d1:10,d2:0});
  assert.deepEqual(extrusionSpan('down', 10), {d1:0,d2:10});
  assert.deepEqual(extrusionSpan('sym', 10), {d1:5,d2:5});
  assert.deepEqual(extrusionSpan('two', 10, 3), {d1:10,d2:3});
  assert.deepEqual(extrusionSpan('up', -4), {d1:0,d2:0});
});

test('profilesFromItems proyecta al plano XZ (u=X, v=-Z) y calcula el desfase', () => {
  const plane = { u:[1,0,0], v:[0,0,-1], normal:[0,1,0] };
  const items = [{ closed: true, points: [{x:0,y:2,z:0},{x:4,y:2,z:0},{x:4,y:2,z:-3},{x:0,y:2,z:-3}] }];
  const { loops, offset } = profilesFromItems(items, plane);
  assert.equal(offset, 2);
  assert.equal(Math.abs(signedArea(loops[0])), 12);
  const b = regionsBounds(buildRegions(loops).regions);
  assert.equal(b.width, 4);
  assert.equal(b.height, 3);
});
