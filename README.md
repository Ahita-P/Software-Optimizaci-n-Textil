# DoliOp Studio

Aplicación de escritorio para preparar el corte textil, acomodar moldes SVG y revisar consumo, aprovechamiento y merma. Utiliza Tauri, JavaScript y una base SQLite local.

## Organización

- Las cinco páginas `doliop-*.html` son las interfaces de Inicio, Productos, Rollos, Nesting e Historial.
- `src/` contiene la interfaz, los servicios y la lógica de cálculo.
- `src-tauri/` contiene la integración de escritorio y las migraciones de SQLite.
- `SVGnest-master/` conserva la librería de acomodo y su licencia. La interfaz de demostración del proveedor se retiró.
- `tests/` contiene las comprobaciones del programa. Sus datos de prueba no forman parte del catálogo del usuario.
- `docs/` reúne la documentación técnica y académica.
- `Moldes/` conserva los archivos originales del catálogo local. `demo-resources/` se genera a partir de esos originales para distribuir SVG sin metadatos del editor.
- `output/demo/` contiene los portables e instaladores, y `output/verification/` conserva los resultados de comprobación. Ambos están excluidos de Git.

El identificador histórico `deepnest` corresponde al modo de SVGnest con huecos. Se mantiene para las configuraciones guardadas; el motor original de Deepnest no está integrado.

## Desarrollo y comprobación

Con Node.js y Rust preparados para Tauri en Windows:

```powershell
npm ci
npm test
cargo test --manifest-path src-tauri/Cargo.toml --locked
npm run build
```

`npm run dev` sirve las interfaces para desarrollar y ejecutar pruebas de navegador. Para utilizar SQLite hay que abrir Tauri. `npm run tauri:desktop` inicia la aplicación en desarrollo y `npm run tauri:open` abre la compilación release existente.

Las pruebas de navegador y escritorio usan Playwright. `DOLIOP_PLAYWRIGHT_MODULE` permite indicar su instalación cuando se utiliza un runtime compartido.

## Distribución y datos

```powershell
npm run tauri -- build --bundles nsis
npm run package:demo
```

El empaquetado crea una carpeta nueva por versión y conserva las distribuciones anteriores. No incluye la base personal del desarrollador.

Actualmente, instalador y portable usan `%APPDATA%\com.doliop.studio\doliop.db` para el mismo usuario de Windows. El portable permite ejecutar sin instalación, pero todavía no lleva sus datos dentro de su carpeta. El ejecutable actual del proyecto está en `src-tauri/target/release/app.exe`.

## Limpieza de archivos generados

```powershell
npm run clean
npm run clean:apply
```

El primer comando muestra los destinos; el segundo los elimina. La limpieza retira temporales y cachés de compilación. Conserva el ejecutable release, sus recursos, los instaladores y portables, los moldes, los documentos y los respaldos. Las siguientes compilaciones pueden tardar más al regenerar las cachés.

Las copias históricas usadas en comparaciones de rendimiento se conservan en `output/verification/historical/baselines/`, fuera de la carpeta temporal. Pueden seleccionarse con `DOLIOP_R15_BASELINE_ROOT` o `DOLIOP_SOLVER_BASELINE_ROOT`.
