import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const matrix = JSON.parse(await readFile(new URL('./tool-acceptance.json', import.meta.url), 'utf8'));

test('acceptance matrix declares the expected CAD toolset without claiming unverified tools are approved', () => {
  assert.equal(matrix.schemaVersion, 1);
  assert.equal(matrix.application, 'NOCTURNE STUDIO');
  assert.equal(matrix.tools.length, 20);
  assert.equal(new Set(matrix.tools.map(tool => tool.id)).size, matrix.tools.length);
  for (const tool of matrix.tools) {
    assert.equal(tool.status, 'not_verified', tool.id);
    assert.ok(Array.isArray(tool.manualScenarios) && tool.manualScenarios.length >= 3, tool.id);
    assert.ok(Array.isArray(tool.automatedCoverage), tool.id);
  }
});

test('global acceptance criteria cover geometry, inference, history, persistence and input devices', () => {
  const criteria = matrix.globalAcceptance.join(' ').toLowerCase();
  for (const phrase of ['geometry', 'inference', 'undo', 'saved projects', 'touch', 'browser errors']) {
    assert.ok(criteria.includes(phrase), phrase);
  }
});
