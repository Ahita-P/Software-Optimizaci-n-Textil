from pypdf import PdfReader
from pathlib import Path
import json

cases=[('output/pdf/DoliOp-Reporte-Ejecucion-11-v0.3.2.pdf',1),('tmp/pdfs/a4-multiple-qa.pdf',4)]
results=[]
for file,expected in cases:
    reader=PdfReader(file)
    drawings=[]
    for i,page in enumerate(reader.pages):
        dims=[float(page.mediabox.width)*25.4/72,float(page.mediabox.height)*25.4/72]
        assert all(abs(a-b)<.1 for a,b in zip(sorted(dims),[210,297])), (file,i,dims)
        text=page.extract_text()
        assert f'{i+1} / {len(reader.pages)}' in text, (file,i,'footer')
        assert 'REGISTRO TÉCNICO DEL PROCESO' not in text.upper()
        if '05 / LIENZO' in text:
            assert text.count('05 / LIENZO')==1
            assert '01 / Lo que obtuviste' not in text and '04 / Cómo se aprovecha' not in text
            drawings.append({'page':i+1,'size_mm':[round(n,2) for n in dims]})
    assert len(drawings)==expected, (file,drawings)
    assert all(drawings[i]['page']+1==drawings[i+1]['page'] for i in range(len(drawings)-1))
    if expected==4:
        assert 'Repetir 8 veces' in reader.pages[drawings[0]['page']-1].extract_text()
        assert drawings[0]['size_mm']==[210,297] and drawings[1]['size_mm']==[297,210]
        assert 'Este registro no conserva el SVG del lienzo.' in reader.pages[-1].extract_text()
    results.append({'pdf':file,'pages':len(reader.pages),'dedicated_A4_sheets':drawings,'passed':True})
Path('.codex-artifacts/pdf-a4-verification.json').write_text(json.dumps(results,indent=2),encoding='utf-8')
print(json.dumps(results))
