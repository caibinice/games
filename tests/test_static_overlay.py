import base64,gzip,hashlib,json,sys,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from static_overlay import prepare_overlay,apply_overlay
from config import work_root

class StaticOverlayTests(unittest.TestCase):
 def test_guard_and_preservation(self):
  tmp=work_root()/'tmp';tmp.mkdir(exist_ok=True,parents=True)
  with tempfile.TemporaryDirectory(dir=tmp) as d:
   root=Path(d);source=root/'games/zombie/public';source.mkdir(parents=True);(source/'audio.mjs').write_bytes(b'new')
   target=root/'www';game=target/'games/zombie';game.mkdir(parents=True);(target/'release-manifest.json').write_text('{"files":[]}');(game/'audio.mjs').write_bytes(b'old');(game/'save.json').write_bytes(b'keep')
   untouched=dict(path='./keep.mjs',bytes=4,sha256=hashlib.sha256(b'keep').hexdigest());(game/'entry-resources.json').write_text(json.dumps([untouched,dict(path='./audio.mjs',bytes=3,sha256=hashlib.sha256(b'old').hexdigest())]))
   path='games/zombie/audio.mjs';spec=root/'spec.json';spec.write_text(json.dumps({path:hashlib.sha256(b'old').hexdigest()}));patch=prepare_overlay(spec,root,['tank'],['tank','zombie'])
   with self.assertRaises(ValueError):prepare_overlay(spec,root,['zombie'],['zombie'])
   outside=root/'outside.mjs';outside.write_bytes(b'old')
   with self.assertRaisesRegex(ValueError,'Unexpected staged overlay path'):
    apply_overlay(target,[dict(patch[0],path='../outside.mjs')])
   self.assertEqual(outside.read_bytes(),b'old')
   (game/'audio.mjs').write_bytes(b'other')
   with self.assertRaises(ValueError):apply_overlay(target,patch)
   self.assertEqual((game/'audio.mjs').read_bytes(),b'other');(game/'audio.mjs').write_bytes(b'old');apply_overlay(target,patch)
   self.assertEqual((game/'save.json').read_bytes(),b'keep');self.assertEqual(gzip.decompress((game/'audio.mjs.gz').read_bytes()),b'new')
   self.assertEqual(json.loads((target/'release-manifest.json').read_text())['files'][0]['path'],path)


   rows={r['path']:r for r in json.loads((game/'entry-resources.json').read_bytes())};self.assertEqual(rows['./keep.mjs'],untouched);self.assertEqual(rows['./audio.mjs']['sha256'],hashlib.sha256(b'new').hexdigest())
