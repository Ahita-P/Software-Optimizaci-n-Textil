import sqlite3, json, re, hashlib
from pathlib import Path

ROOT=Path('D:/Proyecto Practicas-Pre')
def identifier(value): return '"'+value.replace('"','""')+'"'
def schema(connection):
    result={'tables':{},'views':{},'indexes':{}}
    for name,kind,sql in connection.execute("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND type IN ('table','view','index') ORDER BY name"):
        if kind=='table':
            columns=[{'name':r[1],'type':r[2],'notnull':bool(r[3]),'default':r[4],'pk':r[5]} for r in connection.execute('PRAGMA table_info('+identifier(name)+')')]
            fks=[{'id':r[0],'seq':r[1],'table':r[2],'from':r[3],'to':r[4],'on_update':r[5],'on_delete':r[6]} for r in connection.execute('PRAGMA foreign_key_list('+identifier(name)+')')]
            indexes=[{'name':r[1],'unique':bool(r[2]),'origin':r[3],'partial':bool(r[4]),'columns':[c[2] for c in connection.execute('PRAGMA index_info('+identifier(r[1])+')')]} for r in connection.execute('PRAGMA index_list('+identifier(name)+')')]
            result['tables'][name]={'sql':sql,'columns':columns,'foreign_keys':fks,'indexes':indexes}
        else:result[kind+'es' if kind=='index' else 'views'][name]=sql
    return result
def archived(file):
    connection=sqlite3.connect(':memory:');buffer=''
    for line in (ROOT/file).read_text(encoding='utf-8-sig').splitlines(True):
        buffer+=line
        if sqlite3.complete_statement(buffer):
            clean=re.sub(r'--[^\n]*','',buffer).strip()
            if re.match(r'CREATE\s+(?:UNIQUE\s+)?(?:TABLE|INDEX|VIEW)\b',clean,re.I):connection.execute(buffer)
            buffer=''
    return schema(connection)
live=sqlite3.connect('file:C:/Users/tomin/AppData/Roaming/com.doliop.studio/doliop.db?mode=ro',uri=True)
live.execute('PRAGMA query_only=ON')
live.execute('BEGIN')
current=schema(live)
current['row_counts']={n:live.execute('SELECT COUNT(*) FROM '+identifier(n)).fetchone()[0] for n in current['tables']}
current['foreign_key_violations']=[list(r) for r in live.execute('PRAGMA foreign_key_check')]
current['migrations']=[list(r) for r in live.execute('SELECT version,description,success FROM _sqlx_migrations ORDER BY version')]
live.rollback()
versions={'initial':archived('docs/archive/DoliOp_BD.sql'),'v2':archived('docs/archive/DoliOp_BD_v2.sql'),'current':current}
def diff(before,after):
    changes={}
    for name,new in after['tables'].items():
        old=before['tables'].get(name)
        if not old:changes[name]={'new_table':True,'columns':[c['name'] for c in new['columns']]};continue
        a={c['name']:c for c in old['columns']};b={c['name']:c for c in new['columns']}
        changes[name]={'added':[c for c in b if c not in a],'removed':[c for c in a if c not in b],'changed':[c for c in b if c in a and a[c]!=b[c]],'foreign_keys_changed':old['foreign_keys']!=new['foreign_keys'],'indexes_changed':old['indexes']!=new['indexes']}
    return changes
result={'sources':{'initial':'docs/archive/DoliOp_BD.sql','v2':'docs/archive/DoliOp_BD_v2.sql','current':'C:/Users/tomin/AppData/Roaming/com.doliop.studio/doliop.db'},'versions':versions,'initial_to_current':diff(versions['initial'],current),'v2_to_current':diff(versions['v2'],current)}
(ROOT/'.codex-artifacts/mer-schema-audit.json').write_text(json.dumps(result,indent=2,ensure_ascii=False),encoding='utf-8')
boundaries={str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for prefix in ['src','src-tauri/src','src-tauri/migrations','scripts'] for p in (ROOT/prefix).rglob('*') if p.is_file()}
for p in ROOT.glob('doliop-*.html'):boundaries[p.name]=hashlib.sha256(p.read_bytes()).hexdigest()
(ROOT/'.codex-artifacts/rules-audit-boundary.json').write_text(json.dumps(boundaries,indent=2),encoding='utf-8')
print(json.dumps({'versions':{k:{'tables':len(v['tables']),'columns':sum(len(t['columns']) for t in v['tables'].values()),'foreign_keys':sum(len(t['foreign_keys']) for t in v['tables'].values()),'views':len(v['views'])} for k,v in versions.items()},'live_rows':current['row_counts'],'foreign_key_violations':current['foreign_key_violations'],'v2_to_current':result['v2_to_current']},ensure_ascii=False,indent=2))
