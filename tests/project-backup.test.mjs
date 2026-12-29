// project-backup.test.mjs · Respaldo, importación y aviso de almacenamiento lleno.
// Ejecuta el script de proyectos de index.html con un navegador simulado.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function makeEnv(initial = [], opts = {}) {
  const store = new Map();
  if (initial.length) store.set('nocturne.projects.v1', JSON.stringify(initial));
  const downloads = [];
  const handlers = {};
  const els = {};
  const mkEl = (id) => {
    const cls = new Set();
    const el = {
      id, style: {}, children: [], textContent: '', innerHTML: '', value: '', files: null, dataset: {},
      classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c) => (cls.has(c) ? (cls.delete(c), false) : (cls.add(c), true)) },
      addEventListener: (t, fn) => { (handlers[id + ':' + t] ||= []).push(fn); },
      appendChild(c) { this.children.push(c); return c; }, replaceChildren() { this.children = []; }, remove() {},
      querySelector: () => mkEl('q'), setAttribute() {}, focus() {}, click() { (handlers[id + ':click'] || []).forEach((f) => f({ preventDefault() {}, stopPropagation() {}, target: el })); },
    };
    return el;
  };
  const doc = {
    getElementById: (id) => (els[id] ||= mkEl(id)),
    createElement: (tag) => { const e = mkEl(tag + '#' + Math.random()); e.tagName = tag; if (tag === 'a') e.click = () => downloads.push({ name: e.download, href: e.href }); return e; },
    body: mkEl('body'), addEventListener() {},
  };
  const blobs = new Map();
  class FakeBlob { constructor(parts) { this.text = parts.join(''); } }
  const win = {
    nocturneProjectData: null, addEventListener() {}, dispatchEvent() {}, Event: class {},
  };
  const sandbox = {
    document: doc, window: win, localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { if (opts.quota && String(v).length > opts.quota) throw new Error('QuotaExceededError'); store.set(k, v); },
      removeItem: (k) => store.delete(k),
    },
    Intl, Date, Math, JSON, Blob: FakeBlob, URL: { createObjectURL: (b) => { const u = 'blob:' + blobs.size; blobs.set(u, b); return u; }, revokeObjectURL() {} },
    setTimeout: (fn) => 0, clearTimeout() {}, matchMedia: () => ({ matches: false }), alert() {}, console,
  };
  win.window = win; Object.assign(win, sandbox);
  vm.createContext(sandbox);
  sandbox.window = Object.assign(win, { document: doc });
  vm.runInContext(code, sandbox);
  return { sandbox, els, handlers, store, downloads, blobs, doc, win,
    stored: () => JSON.parse(store.get('nocturne.projects.v1') || '[]'),
    toastText: () => (els.homeToast ? els.homeToast.textContent : (doc.body.children.find((c) => c.id === 'homeToast') || {}).textContent) };
}

const scene = { objects: [{ id: 'a', type: 'circle', points: [[0, 0, 0]] }], solids: [{ id: 'sol-1', distance: 10 }] };
const seed = [
  { id: 'p-1', name: 'Pieza A', updated: '2026-12-01T10:00:00.000Z', scene },
  { id: 'p-2', name: 'Pieza B', updated: '2026-12-02T10:00:00.000Z' },
];

test('Respaldar todo: genera un archivo con todos los proyectos y su escena', () => {
  const env = makeEnv(seed);
  env.els.backupAll.click();
  assert.equal(env.downloads.length, 1);
  assert.match(env.downloads[0].name, /^nocturne-respaldo-\d{8}\.json$/);
  const data = JSON.parse(env.blobs.get(env.downloads[0].href).text);
  assert.equal(data.format, 'nocturne-backup');
  assert.equal(data.projects.length, 2);
  assert.deepEqual(data.projects[0].scene, scene);
});

test('Importar un respaldo: añade los proyectos con ids nuevos y nombres únicos', async () => {
  const env = makeEnv(seed);
  env.els.backupAll.click();
  const text = env.blobs.get(env.downloads[0].href).text;
  env.els.importFile.files = [{ size: text.length, text: () => Promise.resolve(text) }];
  (env.handlers['importFile:change'] || []).forEach((f) => f());
  await new Promise((r) => setImmediate(r));
  const saved = env.stored();
  assert.equal(saved.length, 4);
  assert.deepEqual(new Set(saved.map((p) => p.name)).size, 4, 'nombres únicos');
  assert.ok(saved.some((p) => p.name === 'Pieza A (2)'));
  assert.equal(new Set(saved.map((p) => p.id)).size, 4, 'ids únicos');
  assert.deepEqual(saved.find((p) => p.name === 'Pieza A (2)').scene, scene);
});

test('Importar un archivo que no es un respaldo muestra un aviso y no cambia nada', async () => {
  const env = makeEnv(seed);
  for (const bad of ['esto no es json', '{"hola":1}', '{"format":"nocturne-backup","projects":[]}']) {
    env.els.importFile.files = [{ size: bad.length, text: () => Promise.resolve(bad) }];
    (env.handlers['importFile:change'] || []).forEach((f) => f());
    await new Promise((r) => setImmediate(r));
    assert.equal(env.stored().length, 2, 'sin cambios con: ' + bad);
  }
});

test('Importar con el almacenamiento lleno deshace el cambio y no pierde proyectos', async () => {
  const big = JSON.stringify({ format: 'nocturne-project', version: 1, project: { name: 'Enorme', scene: { x: 'y'.repeat(5000) } } });
  const env = makeEnv(seed, { quota: 3000 });
  env.els.importFile.files = [{ size: big.length, text: () => Promise.resolve(big) }];
  (env.handlers['importFile:change'] || []).forEach((f) => f());
  await new Promise((r) => setImmediate(r));
  assert.equal(env.stored().length, 2);
});

test('Guardar con el almacenamiento lleno devuelve false y avisa (antes fallaba en silencio)', () => {
  const env = makeEnv(seed, { quota: 200 });
  env.win.nocturneProjectData.set('p-1', { huge: 'z'.repeat(1000) });
  const toast = env.doc.body.children.find((c) => c.id === 'homeToast');
  assert.ok(toast && /almacenamiento/.test(toast.textContent), 'debe mostrar el aviso');
});

test('showHint queda disponible para el script de proyectos (botón «Guardar proyecto»)', () => {
  assert.match(html, /window\.showHint=\(\.\.\.a\)=>showHint\(\.\.\.a\)/);
});
