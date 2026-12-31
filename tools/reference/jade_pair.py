from catalog import OUT, json
from verify_models import payloads
out = OUT.parent/'jade-pair'
out.mkdir(exist_ok=True)
models = {'male':'60级青云门男', 'female':'60级青云门女', 'guard':'40级鬼王宗男npc', 'healer':'50级天音寺女npc'}
folders = tuple(f'models\\npcs\\npcs\\{name}\\' for name in models.values())
rows = [r for r in json.loads((OUT/'models.pkx.json').read_text('utf8')) if r[0].startswith(folders)]
files = [{'file':str(i)+'.'+r[0].split('.')[-1], 'path':r[0]} for i,r in enumerate(sorted(rows,key=lambda r:r[1]))]
for f,(p,data) in zip(files,payloads(rows)):
    assert f['path']==p
    (out/f['file']).write_bytes(data)
(out/'files.json').write_text(json.dumps(files), encoding='utf8')
print(len(files))
import sample_glb as gl
import subprocess
from pathlib import PureWindowsPath
gl.STUDY = out
for label, name in models.items():
    model = gl.load(name)
    model['clips'] = [c for c in model['clips'] if c['name'] != '挂点']
    images = {}
    for kind, f in model['used']:
        if kind != 'DDS':
            continue
        data = subprocess.check_output(['node','--input-type=module','-e',"""
import sharp from 'sharp';
import {readFileSync} from 'node:fs';
import {parse, rgba} from './tools/reference/dds.mjs';
const {format,levels:[level]}=parse(readFileSync(process.argv[1]));
const {width,height}=level;
process.stdout.write(await sharp(rgba(level,format),{raw:{width,height,channels:4}}).png().toBuffer());
""", str(out/f['file'])])
        images[PureWindowsPath(f['path']).name.casefold()] = data
    loose = gl.export(model, out/(label+'.glb'), {p: images[p.casefold()] for p in model['pics']})
    if loose:
        raise ValueError((name, loose))
