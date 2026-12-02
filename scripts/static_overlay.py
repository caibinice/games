"""Apply tiny static-module updates without replacing a game's independently deployed tree."""
import base64
import gzip
import hashlib
import json
import re
from pathlib import Path

def prepare_overlay(spec, root, selected, known):
    if not spec:
        return []
    rows = json.loads(Path(spec).read_text(encoding='utf-8-sig'))
    if not isinstance(rows, dict) or not 1 <= len(rows) <= 16:
        raise ValueError('Invalid static overlay count')
    patch = []
    for path, before in rows.items():
        m = re.fullmatch(r'games/([a-z][a-z0-9-]*)/([a-z][a-z0-9-]*\.mjs)', path)
        if not m or m[1] not in known or m[1] in selected:
            raise ValueError('Overlay must target a root module in an inherited game')
        if before is not None and not re.fullmatch(r'[0-9a-f]{64}', before):
            raise ValueError('Invalid expected live hash')
        f = root/'games'/m[1]/'public'/m[2]
        if root.resolve() not in f.resolve().parents or f.is_symlink():
            raise ValueError('Unexpected overlay source')
        data=f.read_bytes()
        if len(data)>65536: raise ValueError('Overlay too large')
        patch.append(dict(path=path,before=before,sha256=hashlib.sha256(data).hexdigest(),data=base64.b64encode(data).decode()))
    return patch

def apply_overlay(target, patch):
    # target is a private staging copy of the live release, never the live symlink.
    # This function is copied into the live host's Python 3 script.
    def write_gzip(f, data):
        archive=f.with_suffix(f.suffix+'.gz')
        if archive.is_symlink(): raise ValueError('Unexpected gzip link')
        with archive.open('wb') as raw:
            with gzip.GzipFile(filename='',fileobj=raw,mode='wb',mtime=0) as stream:
                stream.write(data)
    manifest=target/'release-manifest.json'
    info=json.loads(manifest.read_bytes())
    for row in patch:
        f=target/row['path']
        if target.resolve() not in f.resolve().parents or f.is_symlink():
            raise ValueError('Unexpected staged overlay path')
        if not f.parent.is_dir() or (hashlib.sha256(f.read_bytes()).hexdigest() if f.is_file() else None)!=row['before']:
            raise ValueError('Live baseline changed: '+row['path'])
        if hashlib.sha256(base64.b64decode(row['data'])).hexdigest()!=row['sha256']:
            raise ValueError('Invalid overlay data')
    for row in patch:
        f=target/row['path'];data=base64.b64decode(row['data'])
        f.write_bytes(data);write_gzip(f,data)
        info['files'].append(dict(path=row['path'],bytes=len(data),sha256=row['sha256']))
    # Some standalone games verify startup bytes. Edit only the overlay rows of
    # the inherited index; unrelated live modules may be newer than this checkout.
    for folder in { (target/row['path']).parent for row in patch }:
        index=folder/'entry-resources.json'
        if not index.exists(): continue
        if index.is_symlink(): raise ValueError('Unexpected startup index link')
        rows=json.loads(index.read_bytes()); by_path={r['path']:r for r in rows}
        if len(by_path)!=len(rows): raise ValueError('Duplicate startup index entry')
        for row in patch:
            f=target/row['path']
            if f.parent!=folder: continue
            key='./'+f.name
            if key in by_path and by_path[key]['sha256']!=row['before']:
                raise ValueError('Startup index and live file differ: '+key)
            by_path[key]=dict(path=key,bytes=f.stat().st_size,sha256=row['sha256'])
        data=json.dumps([by_path[k] for k in sorted(by_path)],separators=(',',':')).encode()
        index.write_bytes(data);write_gzip(index,data)
        info['files'].append(dict(path=index.relative_to(target).as_posix(),bytes=len(data),sha256=hashlib.sha256(data).hexdigest()))
    manifest.write_text(json.dumps(info,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
