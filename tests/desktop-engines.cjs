const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require(process.env.DOLIOP_PLAYWRIGHT_MODULE || 'playwright');
const version = require('../package.json').version;
const output = path.resolve(process.env.DOLIOP_QA_OUTPUT || 'output/verification/v' + version);

(async () => {
  const browser = await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT || 'http://127.0.0.1:9224');
  try {
    const page = browser.contexts()[0].pages().find(p => !p.url().includes('engine-host'));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const job = await page.evaluate(() => __TAURI__.core.invoke('nesting_job_state'));
    assert.ok(!job || !['running', 'saving', 'save_error'].includes(job.state), 'Espera a que termine la ejecución antes de verificar.');
    await page.goto(new URL('/doliop-nesting.html', page.url()).href);
    await page.waitForFunction(() => window.__DOLIOP_CATALOG_READY__ && window.NestingTextil?.crearMotorNesting);
    await page.evaluate(() => __DOLIOP_CATALOG_READY__);
    assert.equal(await page.evaluate(() => __TAURI__.app.getVersion()), version);
    // Read real catalog geometry. These calculations never start a job or persist an execution.
    const result = await page.evaluate(async () => {
      const counts = async () => (await (await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT COUNT(*) FROM v_reportes) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock'))[0];
      const before = await counts(), products = await DoliOpDB.getProducts();
      const molds = products.flatMap(p => Object.entries(p.moldesPorTalla || {}).flatMap(([size, patterns]) => patterns.map(m => ({ ...m, product: p.name, size }))));
      const original = molds.filter(m => m.svgPath && m.ancho_mm > 0 && m.alto_mm > 0).sort((a, b) => a.ancho_mm * a.alto_mm - b.ancho_mm * b.alto_mm)[0];
      if (!original) throw Error('Se necesita al menos un molde real en SQLite para esta comprobación.');
      const mold = { ...original, rotaciones_permitidas: [(original.rotaciones_permitidas || [0])[0]] };
      const warnings = DoliopPreflight.product({ moldes: [mold] });
      const side = Math.ceil(Math.max(mold.ancho_mm, mold.alto_mm) * 4 + 20), canvas = { ancho: side, alto: side };
      const modes = [];
      for (const engine of ['svgnest', 'deepnest']) {
        const motor = NestingTextil.crearMotorNesting({ engine, iteracionesMax: 1 });
        const first = await motor.nestear([{ ...mold, cantidad_total: 2 }], canvas), firstStats = motor.estadisticas().geometria;
        const second = await motor.nestear([{ ...mold, cantidad_total: 3 }], canvas), secondStats = motor.estadisticas().geometria;
        NestingTextil.validarPlano(first, canvas); NestingTextil.validarPlano(second, canvas);
        modes.push({ engine, info: NestingTextil.EngineRegistry.describeExecution(engine, motor.configuracion),
          first: { fits: first.fitsCompletely, pieces: first.piezas_colocadas, area: first.area_piezas_mm2, stats: firstStats },
          second: { fits: second.fitsCompletely, pieces: second.piezas_colocadas, area: second.area_piezas_mm2, stats: secondStats,
            svgCount: second.svg_resultados?.length, width: second.svg_element.getAttribute('width'), extent: second.largo_ocupado_mm } });
      }
      return { before, after: await counts(), source: { id: original.id, product: original.product, size: original.size, width: mold.ancho_mm, height: mold.alto_mm, warnings }, canvas, modes };
    });
    assert.deepEqual(result.before, result.after);
    for (const mode of result.modes) {
      assert.equal(mode.info.backend, 'svgnest-js'); assert.equal(mode.info.native, false);
      assert.equal(mode.info.use_holes, mode.engine === 'deepnest');
      assert.ok(mode.first.fits && mode.second.fits); assert.equal(mode.first.pieces, 2); assert.equal(mode.second.pieces, 3);
      assert.ok(Math.abs(mode.second.area / mode.first.area - 1.5) < 0.000001);
      assert.ok(mode.first.stats.computed > 0); assert.equal(mode.second.stats.computed, mode.first.stats.computed);
      assert.ok(mode.second.stats.hits > mode.first.stats.hits);
      assert.equal(mode.second.svgCount, 1); assert.equal(mode.second.width, result.canvas.ancho + 'mm'); assert.ok(mode.second.extent > 0);
    }
    const initial = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, mode: document.getElementById('selMotor').value }));
    await page.evaluate(() => {
      if (!_productoActivoKey) seleccionarProductoPrincipal(String(DoliOpDB.getProductsSync()[0].id));
      irAFase(4);
    });
    for (const mode of result.modes) {
      await page.selectOption('#selMotor', mode.engine);
      assert.equal(await page.locator('#badgeHoles').textContent(), mode.info.use_holes ? 'Huecos activados' : 'Huecos desactivados');
      assert.equal(await page.locator('#selMotor option:checked').textContent(), mode.info.display_name);
    }
    await page.selectOption('#selMotor', initial.mode);
    fs.mkdirSync(output, { recursive: true });
    for (const theme of ['light', 'dark', 'warm', 'cold']) {
      await page.evaluate(theme => DoliopPreferences.applyTheme(theme), theme);
      await page.locator('.rule-engine').scrollIntoViewIfNeeded();
      await page.locator('.rule-engine').screenshot({ path: path.join(output, 'engine-mode-' + theme + '.png') });
    }
    await page.evaluate(theme => DoliopPreferences.applyTheme(theme), initial.theme);
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(output, 'desktop-engines.json'), JSON.stringify({ version, ...result, errors }, null, 2));
    console.log('Tauri ' + version + ': ambos modos ejecutaron un molde real de SQLite, conservaron mm y reutilizaron NFP; catálogo, historial e inventario intactos.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
