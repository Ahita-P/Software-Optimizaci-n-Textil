const test = require('node:test');
const assert = require('node:assert/strict');

test('un cálculo lento continúa aunque reciba el antiguo timeBudgetMs', async (t) => {
  const oldEngine = global.SvgNest;
  const adapterPath = require.resolve('../src/engines/svgnest/adapter.js');

  t.after(() => {
    global.SvgNest = oldEngine;
    delete require.cache[adapterPath];
  });

  global.SvgNest = {
    stop() {},
    config() {},
    parsesvg() {
      return { querySelector() { return {}; } };
    },
    setbin() {},
    start(_onProgress, onPlacement) {
      setTimeout(() => {for(let i=0;i<6;i++)onPlacement([], 0, 0, 1, null);}, 20);
      return true;
    }
  };

  delete require.cache[adapterPath];
  const adapter = require(adapterPath);
  const result = await adapter.nestOnce(
    [{ id: 'pieza-lenta', quantity: 1, svgPath: 'M0 0H10V10H0Z' }],
    { ancho: 100, alto: 100 },
    { iteracionesMax: 1, timeBudgetMs: 1 }
  );

  assert.equal(result.total_piezas, 1);
  assert.equal(result.piezas_colocadas, 0);
  assert.equal(result.fitsCompletely, false);
});
