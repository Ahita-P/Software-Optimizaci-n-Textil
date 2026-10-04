"""Render documentation from a read-only SQLite schema snapshot; no database writes."""
from pathlib import Path
import html
import json
import re
from PIL import Image, ImageDraw, ImageFont

ROOT = Path('D:/Proyecto Practicas-Pre')
DATA = json.loads((ROOT / '.codex-artifacts/mer-schema-audit.json').read_text(encoding='utf-8'))
OUT = ROOT / 'docs/base-de-datos'
OUT.mkdir(parents=True, exist_ok=True)
TECHNICAL = {'_sqlx_migrations'}
ORDER = ['Producto', 'Talla', 'ProductoTalla', 'Molde', 'Material', 'Rollo',
         'Ejecucion', 'SolEjec', 'Lienzo', 'DetalleCorte', 'Registro',
         'ArchivoEjecucion', 'Configuracion', 'MigracionDatos']
POSITIONS = {
    'Producto': (60, 220), 'Talla': (60, 565), 'ProductoTalla': (60, 910),
    'Molde': (60, 1265), 'Configuracion': (60, 1730),
    'Ejecucion': (660, 220), 'SolEjec': (660, 910), 'DetalleCorte': (660, 1265),
    'ArchivoEjecucion': (660, 1730), 'MigracionDatos': (660, 2080),
    'Material': (1260, 220), 'Rollo': (1260, 565), 'Lienzo': (1260, 945),
    'Registro': (1260, 1400),
}
PREFERRED = {
    'Producto': ['idProducto', 'nomProd', 'sku', 'categoria', 'tela_descripcion'],
    'Talla': ['idTalla', 'numTalla'],
    'ProductoTalla': ['idProdTalla', 'idProducto', 'idTalla', 'activo'],
    'Molde': ['idMolde', 'idProductoTalla', 'Cantidad', 'Ancho', 'Alto',
              'fabric_id', 'svg_contenido', 'rotaciones_json'],
    'Material': ['idMaterial', 'nombre', 'nomMaterial', 'gramaje', 'Costo_M', 'costo_m2'],
    'Rollo': ['idRollo', 'idMaterial', 'lote', 'anchoRollo', 'restante', 'ubicacion', 'longRollo'],
    'Ejecucion': ['idEjecucion', 'plan_uid', 'motor', 'estado', 'estado_registro',
                  'plan_json', 'registro_json'],
    'SolEjec': ['idSolEjec', 'idProductoTalla', 'idEjecucion', 'prioridad', 'cantidadSol'],
    'Lienzo': ['idLienzo', 'idEjecucion', 'idRollo', 'fabric_id', 'tipo_plantilla',
               'repeticiones_capas', 'unidades_por_lienzo', 'plano_svg_resultado'],
    'DetalleCorte': ['idCorte', 'idLienzo', 'idMolde', 'etapa', 'cantidad'],
    'Registro': ['idRegistro', 'idEjecucion', 'idLienzo', 'fabric_id',
                 'prendas_producidas', 'unidades_relleno', 'reporte_completo_json'],
    'ArchivoEjecucion': ['idArchivo', 'idEjecucion', 'tipo', 'plantilla', 'ruta'],
    'Configuracion': ['clave', 'valor_json', 'actualizado_en'],
    'MigracionDatos': ['clave', 'origen_json', 'resumen_json', 'creado_en'],
}
LABELS = {'initial': ('MER INICIAL', 'Propuesta SQL archivada · 18 de septiembre de 2026'),
          'v2': ('MER V2', 'Segunda propuesta SQL archivada · 20 de septiembre de 2026'),
          'current': ('MER ACTUAL', 'Base instalada · lectura del 3 de octubre de 2026')}
INK, MUTED, LINE, NEW = '#172321', '#64716b', '#94a39d', '#0d7665'
WIDTH = 1760


def relations(tables):
    result = []
    for child in ORDER:
        if child not in tables:
            continue
        info = tables[child]
        columns = {c['name']: c for c in info['columns']}
        for fk in sorted(info['foreign_keys'], key=lambda f: (f['table'], f['from'])):
            unique = any(i['unique'] and not i['partial'] and i['columns'] == [fk['from']]
                         for i in info['indexes'])
            result.append(dict(fk, child=child, nullable=not columns[fk['from']]['notnull'],
                               many=not unique, code=f'R{len(result)+1:02}'))
    return result


def rows_for(name, info):
    cols = {c['name']: c for c in info['columns']}
    mandatory = [c['name'] for c in info['columns'] if c['pk']]
    mandatory += [f['from'] for f in info['foreign_keys']]
    choices = list(dict.fromkeys(mandatory + PREFERRED[name]))
    choices = [n for n in choices if n in cols][:8]
    if len(choices) <= 3:
        for c in info['columns']:
            if len(choices) >= min(8, len(cols)):
                break
            if c['name'] not in choices:
                choices.append(c['name'])
    return [cols[n] for n in choices]


def card_rect(name, info):
    x, y = POSITIONS[name]
    return (x, y, 440, 110 + len(rows_for(name, info)) * 25)


def route(parent, child, cards):
    px, py, pw, ph = cards[parent]
    cx, cy, cw, ch = cards[child]
    if (parent, child) == ('Producto', 'ProductoTalla'):
        return [(px+pw, py+ph/2), (530, py+ph/2), (530, cy+100), (cx+cw, cy+100)]
    if (parent, child) in [('Talla', 'ProductoTalla'), ('ProductoTalla', 'Molde'),
                           ('Material', 'Rollo'), ('Rollo', 'Lienzo'),
                           ('Lienzo', 'Registro'), ('Ejecucion', 'SolEjec')]:
        return [(px+pw/2, py+ph), (cx+cw/2, cy)]
    if (parent, child) == ('Ejecucion', 'Lienzo'):
        return [(px+pw, py+125), (1180, py+125), (1180, cy+95), (cx, cy+95)]
    if (parent, child) == ('Ejecucion', 'Registro'):
        return [(px+pw, py+205), (1140, py+205), (1140, cy+105), (cx, cy+105)]
    if (parent, child) == ('Ejecucion', 'ArchivoEjecucion'):
        return [(px, py+135), (590, py+135), (590, cy+105), (cx, cy+105)]
    if (parent, child) == ('Lienzo', 'DetalleCorte'):
        return [(px, py+175), (1220, py+175), (1220, cy+95), (cx+cw, cy+95)]
    if (parent, child) in [('ProductoTalla', 'SolEjec'), ('Molde', 'DetalleCorte')]:
        return [(px+pw, py+155), (cx, cy+155)]
    raise ValueError(f'Unmapped actual relationship: {parent} -> {child}')


class Scene:
    def __init__(self, height):
        self.svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH}" height="{height}" '
                    f'viewBox="0 0 {WIDTH} {height}">',
                    '<title>Modelo entidad relación de DoliOp Studio</title>',
                    '<desc>Relaciones verificadas en SQLite. El diccionario adjunto contiene todos los atributos.</desc>']
        self.image = Image.new('RGB', (WIDTH, height), '#f6f8f7')
        self.draw = ImageDraw.Draw(self.image)

    def box(self, x, y, w, h, fill, stroke=None, radius=0):
        self.svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" '
                        f'fill="{fill}" stroke="{stroke or "none"}"/>')
        self.draw.rounded_rectangle((x, y, x+w, y+h), radius, fill=fill, outline=stroke)

    def line(self, points, color=LINE, width=2):
        self.svg.append(f'<polyline points="{" ".join(f"{x},{y}" for x,y in points)}" '
                        f'fill="none" stroke="{color}" stroke-width="{width}"/>')
        self.draw.line(points, fill=color, width=width, joint='curve')

    def text(self, x, y, value, size=18, color=INK, bold=False, mono=False):
        face = 'consola.ttf' if mono else ('segoeuib.ttf' if bold else 'segoeui.ttf')
        font = ImageFont.truetype('C:/Windows/Fonts/' + face, size)
        measured = self.draw.textbbox((0, 0), value, font=font)
        self.svg.append(f'<text x="{x}" y="{y+size}" font-family="{ "Consolas" if mono else "Segoe UI,Arial,sans-serif"}" '
                        f'font-size="{size}" font-weight="{700 if bold else 400}" '
                        f'fill="{color}">{html.escape(value)}</text>')
        self.draw.text((x, y), value, font=font, fill=color)
        return measured[2] - measured[0]

    def pill(self, x, y, value, color=MUTED):
        size = 16
        font = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', size)
        w = self.draw.textlength(value, font=font) + 12
        self.box(x-w/2, y-13, w, 27, '#f6f8f7', radius=4)
        self.text(x-w/2+6, y-10, value, size, color, bold=True)

    def save(self, path, qa=False):
        path.write_text('\n'.join(self.svg + ['</svg>']), encoding='utf-8')
        if qa:
            self.image.save(ROOT / '.codex-artifacts' / (path.stem + '.png'))


def render(version):
    tables = {n: t for n, t in DATA['versions'][version]['tables'].items() if n not in TECHNICAL}
    cards = {n: card_rect(n, t) for n, t in tables.items()}
    height = int(max(y+h for x, y, w, h in cards.values()) + 115)
    sc = Scene(height)
    sc.box(0, 0, WIDTH, height, '#f6f8f7')
    sc.text(60, 25, LABELS[version][0], 32, bold=True)
    sc.text(60, 72, LABELS[version][1], 20, MUTED)
    rels = relations(tables)
    fields = sum(len(t['columns']) for t in tables.values())
    sc.text(60, 108, f'{len(tables)} tablas de la aplicación · {fields} columnas · {len(rels)} claves foráneas', 19)
    sc.text(60, 143, '1 = vínculo obligatorio · 0..1 = opcional · 0..N = varios · Rxx = relación del diccionario', 17, MUTED)
    if version == 'current':
        sc.text(990, 108, 'Verde: tabla/campo añadido después de V2', 18, NEW, bold=True)
    for x, label in [(60, 'CATÁLOGO'), (660, 'EJECUCIÓN Y PRODUCCIÓN'), (1260, 'MATERIALES Y RESULTADOS')]:
        sc.text(x, 185, label, 17, MUTED, bold=True)
    for rel in rels:
        points = route(rel['table'], rel['child'], cards)
        sc.line(points)
        for endpoint, other, label in [(points[0], points[1], '0..1' if rel['nullable'] else '1'),
                                       (points[-1], points[-2], '0..N' if rel['many'] else '0..1')]:
            x, y = endpoint
            dx, dy = other[0]-x, other[1]-y
            if abs(dx) > abs(dy):
                sc.pill(x+(30 if dx > 0 else -35), y-20, label)
            else:
                sc.pill(x+34, y+(26 if dy > 0 else -26), label)
        if len(points) == 2:
            a, b = points
            sc.pill((a[0]+b[0])/2, (a[1]+b[1])/2, rel['code'])
        else:
            a, b = points[1:3]
            sc.pill(a[0], (a[1]+b[1])/2, rel['code'])
    previous = DATA['versions']['v2']['tables']
    for name in ORDER:
        if name not in tables:
            continue
        info = tables[name]
        x, y, w, h = cards[name]
        new_table = version == 'current' and name not in previous
        old_fields = {c['name'] for c in previous.get(name, {}).get('columns', [])}
        sc.box(x, y, w, h, '#ffffff', '#cbd4cf', 8)
        sc.box(x, y, 5, h, NEW if new_table else '#596c62')
        sc.text(x+22, y+16, name, 24, bold=True)
        fk_fields = {f['from'] for f in info['foreign_keys']}
        sc.text(x+22, y+51, 'Añadida después de V2' if new_table else 'Atributos principales', 15, NEW if new_table else MUTED)
        sc.line([(x+22, y+78), (x+w-22, y+78)], '#e4e9e6', 1)
        rows = rows_for(name, info)
        for idx, col in enumerate(rows):
            tag = 'PK' if col['pk'] else ('FK' if col['name'] in fk_fields else '·')
            color = NEW if version == 'current' and col['name'] not in old_fields else INK
            sc.text(x+22, y+88+idx*25, tag, 15, MUTED, mono=True)
            sc.text(x+65, y+87+idx*25, col['name'], 18, color, mono=True)
        extra = len(info['columns']) - len(rows)
        footer = f'+ {extra} atributos en el diccionario completo' if extra else 'Todos los atributos mostrados'
        sc.text(x+22, y+h-25, footer, 14, MUTED)
    if version == 'current':
        sc.text(60, height-67, '_sqlx_migrations: tabla técnica adicional; no representa una entidad de negocio.', 18, MUTED)
    sc.text(60, height-37, 'Configuración y migraciones de datos no tienen FK. Las vistas SQL no son tablas adicionales.', 17, MUTED)
    file = OUT / ('MER-' + {'initial': 'INICIAL', 'v2': 'V2', 'current': 'ACTUAL'}[version] + '.svg')
    sc.save(file, qa=version == 'current')
    return rels


def mermaid(tables, rels):
    lines = ['erDiagram']
    for rel in rels:
        left = '|o' if rel['nullable'] else '||'
        right = 'o{' if rel['many'] else 'o|'
        lines.append(f'    {rel["table"]} {left}--{right} {rel["child"]} : "{rel["from"]}"')
    for name in ORDER:
        if name not in tables:
            continue
        info = tables[name]
        fks = {f['from'] for f in info['foreign_keys']}
        lines.append(f'    {name} {{')
        for c in info['columns']:
            tags = ' PK' if c['pk'] else (' FK' if c['name'] in fks else '')
            comment = 'clave primaria' if c['pk'] else ('obligatorio' if c['notnull'] else 'opcional')
            sql_type = re.sub(r'[^A-Za-z0-9_]', '_', c['type'] or 'ANY')
            lines.append(f'        {sql_type} {c["name"]}{tags} "{comment}"')
        lines.append('    }')
    return '\n'.join(lines) + '\n'


def dictionary(tables, rels):
    lines = ['# Diccionario de la base instalada', '',
             'Extraído el 3 de octubre de 2026 en modo de solo lectura. Tipos y valores predeterminados son los de SQLite.', '',
             'PK = clave primaria; FK = clave foránea. Las FK no crean filas automáticamente. Los campos JSON son columnas TEXT.', '',
             'La nulabilidad refleja el DDL. SQLite asigna un ID al insertar NULL en una PK INTEGER; una PK TEXT sin NOT NULL puede admitir NULL en una tabla rowid.', '',
             '## Relaciones verificadas', '',
             '| Código | Clave foránea real | Referencia | Padre por fila hija | Hijas por padre | Borrado del padre |',
             '|---|---|---|---|---|---|']
    for r in rels:
        lines.append(f'| {r["code"]} | `{r["child"]}.{r["from"]}` | `{r["table"]}.{r["to"]}` | '
                     f'{"0..1" if r["nullable"] else "1"} | {"0..N" if r["many"] else "0..1"} | `{r["on_delete"]}` |')
    for name in ORDER + ['_sqlx_migrations']:
        if name not in tables:
            continue
        info = tables[name]
        lines += ['', f'## {name}', '', '| Campo | Tipo SQL | Nulo | Clave | Predeterminado |', '|---|---|---|---|---|']
        fks = {f['from']: f for f in info['foreign_keys']}
        for c in info['columns']:
            key = 'PK' if c['pk'] else ('FK → ' + fks[c['name']]['table'] if c['name'] in fks else '—')
            nullable = 'No' if c['notnull'] or (c['pk'] and c['type'].upper() == 'INTEGER') else 'Sí'
            default = '—' if c['default'] is None else '`' + str(c['default']).replace('|', '\\|') + '`'
            lines.append(f'| `{c["name"]}` | `{c["type"]}` | {nullable} | {key} | {default} |')
        unique = [i for i in info['indexes'] if i['unique']]
        if unique:
            lines += ['', 'Índices únicos: ' + '; '.join('`' + i['name'] + '` (' + ', '.join(i['columns']) +
                       ('; parcial, ver condición en el SQL' if i['partial'] else '') + ')' for i in unique) + '.']
    lines += ['', '## Vistas SQL', '']
    lines += ['- `' + name + '`.' for name in DATA['versions']['current']['views']]
    lines += ['', 'Las restricciones CHECK y las condiciones exactas de índices/vistas están en [ESQUEMA-ACTUAL.sql](ESQUEMA-ACTUAL.sql).', '']
    return '\n'.join(lines)


def field_changes():
    lines = ['# Cambios de campos del esquema', '',
             'Comparación obtenida del DDL archivado y de la base instalada el 3 de octubre de 2026.', '',
             '«Añadido» y «retirado» comparan nombres. No presuponen que el campo sea nuevo conceptualmente ni que exista una conversión automática entre campos renombrados.', '']
    for key, title in [('initial_to_current', 'Propuesta inicial → instalada'), ('v2_to_current', 'V2 → instalada')]:
        lines += ['## ' + title, '']
        for name in ORDER:
            diff = DATA[key][name]
            if not diff.get('new_table') and not any(diff.get(k) for k in ['added', 'removed', 'changed', 'foreign_keys_changed', 'indexes_changed']):
                continue
            lines += ['### ' + name, '']
            if diff.get('new_table'):
                lines += ['Tabla nueva. Campos: ' + ', '.join('`' + c + '`' for c in diff['columns']) + '.', '']
                continue
            for k, label in [('added', 'Añadidos'), ('removed', 'Retirados'), ('changed', 'Mismo nombre; tipo, nulabilidad, valor predeterminado o clave modificados')]:
                if diff[k]:
                    lines += ['- **' + label + ':** ' + ', '.join('`' + c + '`' for c in diff[k]) + '.']
            if diff['foreign_keys_changed']:
                lines += ['- Cambia la declaración de FK o su política de actualización/borrado; consultar el diccionario y los SQL.']
            if diff['indexes_changed']:
                lines += ['- Cambian los índices, incluidos algunos únicos/parciales.']
            lines += ['']
    lines += ['La tabla técnica `_sqlx_migrations` se excluye de los cambios de entidades de la aplicación.', '']
    return '\n'.join(lines)


all_rels = {version: render(version) for version in ['initial', 'v2', 'current']}
current = DATA['versions']['current']
for version, rels in all_rels.items():
    tables = {n: t for n, t in DATA['versions'][version]['tables'].items() if n not in TECHNICAL}
    (OUT / ('MER-' + {'initial': 'INICIAL', 'v2': 'V2', 'current': 'ACTUAL'}[version] + '.mmd')).write_text(
        mermaid(tables, rels), encoding='utf-8')
(OUT / 'DICCIONARIO-ACTUAL.md').write_text(dictionary(current['tables'], all_rels['current']), encoding='utf-8')
(OUT / 'CAMBIOS-DE-CAMPOS.md').write_text(field_changes(), encoding='utf-8')
ddl = ['-- DoliOp Studio: esquema instalado, extraído en modo de solo lectura el 2026-10-03.',
       '-- Documento de consulta, no es una migración. No contiene datos ni instrucciones INSERT.',
       '-- Incluye la tabla técnica _sqlx_migrations; sqlite_sequence queda fuera del MER.', '']
for name in ORDER + ['_sqlx_migrations']:
    ddl += [f'-- TABLA: {name}', current['tables'][name]['sql'] + ';', '']
for kind in ['indexes', 'views']:
    ddl.append('-- ' + kind.upper())
    for name, sql in current[kind].items():
        if sql:
            ddl += [f'-- {name}', sql + ';', '']
(OUT / 'ESQUEMA-ACTUAL.sql').write_text('\n'.join(ddl), encoding='utf-8')
print(json.dumps({'documents': [p.name for p in OUT.iterdir()],
                  'relationships': len(all_rels['current']),
                  'application_tables': len(current['tables'])-len(TECHNICAL)}, ensure_ascii=False))
