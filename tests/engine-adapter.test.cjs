const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../src/engines/deepnest/adapter.js'), 'utf8');

function load(base) {
  const scope = { NestingTextil: { SvgNestAdapter: base } };
  scope.window = scope;
  vm.runInNewContext(source, scope);
  return scope.NestingTextil.DeepnestAdapter;
}

test('holes profile forwards search settings, shared geometry, callbacks and cancellation unchanged', async () => {
  let received;
  const result = { svg_resultados: [{ physical: 'mm' }], largo_ocupado_mm: 125.5 };
  const adapter = load({ async nestOnce(...args) { received = args; return result; } });
  const pieces = Object.freeze([{ id: 'contorno', cantidad_total: 3 }]);
  const canvas = Object.freeze({ ancho: 1600, alto: 2400 });
  const memo = {}, signal = new AbortController().signal, onProgreso = () => {};
  const options = Object.freeze({ geometryMemo: memo, signal, onProgreso, populationSize: 12,
    mutationRate: 7, curveTolerance: 0.025, spacing: 3, iteracionesMax: 8, rotations: 2,
    useHoles: true, exploreConcave: true, futureOption: { token: 1 } });
  assert.equal(await adapter.nestOnce(pieces, canvas, options), result);
  assert.equal(received[0], pieces); assert.equal(received[1], canvas);
  assert.notEqual(received[2], options);
  assert.deepEqual({ ...received[2] }, options);
  assert.equal(received[2].geometryMemo, memo);
  assert.equal(received[2].signal, signal); assert.equal(received[2].onProgreso, onProgreso);
});

test('preserves multiple SVGs, physical extent and partial results without inventing waste', async () => {
  const result = Object.freeze({ placements: [], fitsCompletely: false, unplaced: ['missing'],
    svg_resultados: [{ id: 'a' }, { id: 'b' }], largo_ocupado_mm: 1234.56, futureResult: { value: 2 } });
  const adapter = load({ nestOnce: async () => result });
  const actual = await adapter.nestOnce([], {});
  assert.equal(actual, result);
  assert.equal(actual.svg_resultados.length, 2);
  assert.equal(actual.largo_ocupado_mm, 1234.56);
  assert.equal(Object.hasOwn(actual, 'waste_percent'), false);
});

test('profile defaults do not override explicit false or zero settings', async () => {
  let received;
  const adapter = load({ async nestOnce(p, c, options) { received = options; return {}; } });
  await adapter.nestOnce([], {}, { spacing: 0, mutationRate: 0, useHoles: false, exploreConcave: false });
  assert.equal(received.spacing, 0); assert.equal(received.mutationRate, 0);
  assert.equal(received.useHoles, false); assert.equal(received.exploreConcave, false);
  await adapter.nestOnce([], {}, { fidelity: 'quick' });
  assert.equal(received.useHoles, true); assert.equal(received.iteracionesMax, 3); assert.equal(received.rotations, 2);
});

test('propagates geometry errors and AbortError without retrying another mode', async () => {
  for (const error of [new Error('Invalid contour'), Object.assign(new Error('Cancelled'), { name: 'AbortError' })]) {
    let calls = 0;
    const adapter = load({ async nestOnce() { calls++; throw error; } });
    await assert.rejects(adapter.nestOnce([], {}), actual => actual === error);
    assert.equal(calls, 1);
  }
  await assert.rejects(load(null).nestOnce([], {}), /SVGnest no está disponible/);
});

test('both compatibility IDs identify the actual backend and effective holes setting', () => {
  const registry = require('../src/engines/registry');
  require('../src/engines/svgnest/adapter');
  require('../src/engines/deepnest/adapter');
  for (const id of ['deepnest', 'svgnest']) {
    const info = registry.describeExecution(id);
    assert.equal(info.backend, 'svgnest-js'); assert.equal(info.native, false);
    assert.equal(info.adapter, id); assert.equal(info.use_holes, id === 'deepnest');
  }
  assert.equal(registry.describeExecution('deepnest', { useHoles: false }).display_name, 'SVGnest · estándar');
  assert.equal(registry.describeExecution('svgnest', { useHoles: true }).display_name, 'SVGnest · con huecos');
  assert.throws(() => registry.describeExecution('not-installed'), /desconocido/);
});
test('motor defaults match the selected profile while preserving explicit holes overrides', async () => {
  const registry = require('../src/engines/registry');
  const nt = { EngineRegistry: registry, crearCacheLayouts: require('../src/motor/cacheLayouts').create,
    createGeometryMemo: require('../src/motor/geometryMemo').createGeometryMemo,
    nestOnce: async (p, c, options) => ({ fitsCompletely: false, useHoles: options.useHoles }) };
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/motor/nestearUnaVez.js'), 'utf8'), { NestingTextil: nt, performance, NestingOrientation:require('../src/motor/orientacion') });
  const holeMotor = nt.crearMotorNesting({ engine: 'deepnest' });
  const standardMotor = nt.crearMotorNesting({ engine: 'svgnest' });
  const canvas = { ancho: 100, alto: 100 };
  assert.equal((await holeMotor.nestear([], canvas)).useHoles, true);
  assert.equal((await standardMotor.nestear([], canvas)).useHoles, false);
  assert.equal((await holeMotor.nestear([], canvas, { useHoles: false })).useHoles, false);
  const configured = nt.crearMotorNesting({ engine: 'deepnest', configSvgNest: { useHoles: false } });
  assert.equal(configured.configuracion.useHoles, false);
});
