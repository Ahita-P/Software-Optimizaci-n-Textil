"""Check generated PDFs without modifying the application or its database."""
import json
import re
import sys
from pathlib import Path

import pdfplumber
from pypdf import PdfReader

root = Path(sys.argv[1] if len(sys.argv) > 1 else 'tmp/pdfs/result-report')
manifest = json.loads((root / 'checks.json').read_text(encoding='utf-8'))
inspection = []
for case in manifest['cases']:
    file = Path(case['file'])
    reader = PdfReader(file)
    texts = [page.extract_text() or '' for page in reader.pages]
    content = '\n'.join(texts)
    assert not re.search(r'iteraciones|registro t[eé]cnico|SVGnest|Deepnest|WASM|NO_DEBE_EXPORTARSE|USD|\bpp\b|puntos porcentuales', content, re.I), file
    assert 'REPORTE DE CORTE' in content
    drawings = [(i + 1, re.search(r'PLANO (P\d+) /', text)) for i, text in enumerate(texts)]
    drawings = [(i, match[1]) for i, match in drawings if match]
    assert len(drawings) == case['templates'], (file, drawings, case['templates'])
    assert len({name for _, name in drawings}) == len(drawings), file
    for text in texts:
        if 'Qué aporta el rescate' in text:
            assert all(label in text for label in ['Sin rescate', 'Con rescate', 'Peso de merma', 'Valor en merma']), file
        if 'Guía de planos y capas' in text:
            assert 'P01' in text, (file, 'Guía separada de su tabla')
    pages = []
    with pdfplumber.open(file) as pdf:
        for i, page in enumerate(pdf.pages):
            a4 = sorted((page.width, page.height))
            assert abs(a4[0] - 595.28) < .2 and abs(a4[1] - 841.89) < .2, file
            outside = [char for char in page.chars if char['text'].strip() and
                       (char['x0'] < -1 or char['x1'] > page.width + 1 or char['top'] < -1 or char['bottom'] > page.height + 1)]
            assert not outside, (file.name, i + 1, outside[:3])
            assert len(texts[i]) > 100, (file.name, 'Página vacía', i + 1)
            words = page.extract_words()
            for destination, identifier in drawings:
                for cell in [w for w in words if w['text'] == identifier]:
                    line = [w for w in words if abs(w['top'] - cell['top']) < 2]
                    if cell['x0'] < 70 and len(line) > 4:
                        last = max(line, key=lambda w: w['x1'])
                        assert last['text'] == str(destination), (file.name, identifier, destination, last)
            pages.append({'number': i + 1, 'width': page.width, 'height': page.height, 'text': texts[i]})
    if case['label'] == 'horizontal':
        assert reader.pages[-1].mediabox.width > reader.pages[-1].mediabox.height
    if case['label'] in ['historico', 'dos-telas']:
        assert 'Comparación no verificable' in content
    if case['label'] == 'incompleto':
        assert len(reader.pages) == 1 and 'no contiene un resultado final' in content
    if case['label'] == 'sin-svg':
        assert 'no conserva el SVG' in content
    if case['label'] == 'rescate-sin-prendas':
        assert 'No se colocaron prendas de rescate completas' in content
    if case['label'] == 'muchas-repeticiones':
        assert '1,000 CAPAS EN TOTAL' in content
    assert not re.search(r'REALIZAR \S+ CORTES? EN TOTAL|P[12] / corte|Prendas por corte|Repeticiones de corte', content), file
    if case['label'] == 'anterior-sin-plan':
        assert 'Rescate desactivado' not in content
    inspection.append({'case': case['label'], 'pages': pages, 'drawings': drawings})
(root / 'inspection.json').write_text(json.dumps(inspection, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps({'cases': len(inspection), 'pages': sum(len(c['pages']) for c in inspection),
                  'a4': True, 'textInBounds': True, 'pageReferences': True, 'noTechnicalSections': True}))
