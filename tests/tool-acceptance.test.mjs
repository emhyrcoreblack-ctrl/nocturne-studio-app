import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../Index.html', import.meta.url), 'utf8');
const matrix = JSON.parse(await readFile(new URL('./tool-acceptance.json', import.meta.url), 'utf8'));

test('project shell and CAD workspace are present in the canonical entry point', () => {
  for (const id of ['projectScreen', 'projectGrid', 'workspace', 'viewport', 'editorToolbar', 'drawToolsPanel', 'sceneError']) {
    assert.match(app, new RegExp('id="' + id + '"'), 'missing #' + id);
  }
  assert.match(app, /function enter\(id\)/);
  assert.match(app, /window\.startViewport\(\)/);
  assert.match(app, /window\.loadViewportProject\(id\)/);
});

test('acceptance matrix covers the current CAD tool inventory without false approvals', () => {
  assert.equal(matrix.application, 'NOCTURNE STUDIO');
  assert.ok(matrix.tools.length >= 15);
  for (const tool of matrix.tools) {
    assert.ok(tool.id && tool.buttonId && tool.label, 'tool metadata is incomplete');
    assert.match(app, new RegExp('id="' + tool.buttonId + '"'), 'missing button ' + tool.buttonId);
    assert.ok(tool.manualScenarios.length >= 3, tool.id + ' needs manual scenarios');
    assert.notEqual(tool.status, 'approved', tool.id + ' cannot be approved without recorded device evidence');
  }
  assert.ok(matrix.globalAcceptance.length >= 8);
});

test('linear, radius, diameter and angle dimension models are implemented', () => {
  assert.match(app, /function dimConstraint\(d\)/);
  assert.match(app, /d\.kind==='linear'[\s\S]*?k:'dist'/);
  assert.match(app, /d\.kind==='angle'[\s\S]*?k:'ang'/);
  assert.match(app, /k:'rad'[\s\S]*?d\.kind==='diameter'\?d\.value\/2:d\.value/);
  assert.match(app, /function dimMeasure\(S,d\)/);
  assert.match(app, /d\.mode==='horizontal'\?Math\.abs\(B\.u-A\.u\):d\.mode==='vertical'\?Math\.abs\(B\.v-A\.v\)/);
});

test('dimension placement supports line segments, two points, circles, arcs and angles', () => {
  assert.match(app, /function dimMake\(S,sel,L\)/);
  assert.match(app, /sel\[0\]\.t==='circ'/);
  assert.match(app, /sel\[0\]\.t==='seg'/);
  assert.match(app, /sel\.every\(isPt\)/);
  assert.match(app, /sel\.every\(e=>e\.t==='seg'\)/);
  assert.match(app, /function dimHit\(x,y\)/);
  assert.match(app, /function dimPlace\(x,y\)/);
});

test('dimension interaction has a complete pointer lifecycle and remains in dimension mode', () => {
  assert.match(app, /function dimPointer\(type,e\)/);
  for (const phase of ['down', 'move', 'cancel']) assert.ok(app.includes("type==='" + phase + "'"));
  assert.match(app, /dimPointer\('down',event\)/);
  assert.match(app, /dimPointer\('move',event\)/);
  assert.match(app, /dimPointer\('cancel',event\)/);
  assert.match(app, /dimPointer\('up',event\)/);
  assert.match(app, /function startSketchDimension\(\)\{setTool\(activeTool==='dimension'\?'select':'dimension'\);\}/);
});

test('dimension hover inference highlights only explicit points and vertices', () => {
  assert.match(app, /function dimHitAtCursor\\(x,y\\)[\\s\\S]*?tryPoint\\(\\{t:'pt'/);
  assert.doesNotMatch(app.match(/function dimHitAtCursor\\(x,y\\)[\\s\\S]*?return best;/)?.[0] || '', /tryPoint\\(\\{t:'seg'|tryPoint\\(\\{t:'circ'/);
  assert.match(app, /function dimHit\\(x,y\\)[\\s\\S]*?tryIt\\(\\{t:'seg'/);
  assert.match(app, /function dimResolveCursor\\(x,y,ax\\)[\\s\\S]*?const point=dimTo3/);
  assert.doesNotMatch(app, /const snapped=resolveSnap\\(event,raw\\)/);
  assert.match(app, /dimHover=dimHitAtCursor\\(e\\.clientX,e\\.clientY\\)/);
  assert.match(app, /dn\\.moved\\?null:dimHit\\(e\\.clientX,e\\.clientY\\)/);
  assert.match(app, /function dimDraftAt\\(x,y\\)[\\s\\S]*?dimResolveCursor\\(x,y,ax\\)/);
});

test('dimension annotations render extension lines, arrows and editable labels', () => {
  assert.match(app, /function dimGeom\(S,d,sc\)/);
  assert.match(app, /function dimEnsure\(\)/);
  assert.match(app, /function dimLabel\(d\)/);
  assert.match(app, /el\.className='dim-label'/);
  assert.match(app, /function positionDimLabels\(\)/);
  assert.match(app, /function dimDrag\(d,L\)/);
  assert.match(app, /openDimEditor\(id\)/);
});

test('dimension calculator uses the safe expression parser and validates length versus angle', () => {
  assert.match(app, /if\(opts\.angle\)\{/);
  assert.match(app, /function requestDimensionValue\(title,initial,opts=\{\}\)/);
  assert.match(app, /data-calc-apply/);
  assert.match(app, /data-calc-cancel/);
  assert.match(app, /data-unit="cm"/);
  assert.match(app, /data-unit="ft"/);
  assert.match(app, /data-unit="in"/);
  assert.match(app, /if\(opts\.angle\)\{/);
  assert.doesNotMatch(app, /\beval\s*\(|new Function\s*\(/);
});

test('dimension changes are solved parametrically and reject conflicting geometry', () => {
  assert.match(app, /function solveAll\(pins\)/);
  assert.match(app, /if\(!dsSolve\(S,cons\)\)return \{ok:false,reason:/);
  assert.match(app, /function openDimEditor\(id\)/);
  assert.match(app, /const r=solveAll\(dimPins\(d\)\)/);
  assert.match(app, /if\(!r\.ok\)\{d\.value=old;dimHint\(r\.reason\);return;\}/);
});

test('dimensions are persisted and restored with project history', () => {
  assert.match(app, /function dimSerialize\(\)/);
  assert.match(app, /dimensions:dimSerialize\(\)/);
  assert.match(app, /dimensions=data&&Array\.isArray\(data\.dimensions\)/);
  assert.match(app, /function captureDrawingState\(\)/);
  assert.match(app, /function applyDrawingHistory\(index\)/);
  assert.match(app, /function undoDrawing\(\)/);
  assert.match(app, /function redoDrawing\(\)/);
});

test('dimension toolbar controls and palette activation are available', () => {
  for (const id of ['radiusDimensionTool', 'diameterDimensionTool', 'linearDimensionTool']) {
    assert.match(app, new RegExp('<button id="' + id + '"[^>]*>'));
  }
  assert.match(app, /data-palette-dimension="auto"/);
  assert.doesNotMatch(app, /data-palette-dimension="auto"[^>]*disabled/);
  assert.match(app, /function dimInit\(\)/);
  assert.match(app, /bindDimensionActivation|startSketchDimension/);
});

test('parametric and geometry modules are imported by the CAD module', () => {
  assert.match(app, /from '\.\/cad-geometry\.mjs'/);
  assert.match(app, /from '\.\/parametric-sketch\.mjs'/);
  assert.match(app, /from '\.\/dimension-expression\.mjs'/);
  assert.match(app, /function buildParametricSketchModel\(/);
  assert.match(app, /function syncSketchParams\(/);
});
