"""Verify the player branch and cross-reference the existing NPC survey."""
from catalog import OUT, json, Counter
from verify_models import payloads, skin_textures, motion_table
from pathlib import PureWindowsPath as Path

def scan():
    records=json.loads((OUT/'models.pkx.json').read_text('utf8'))
    rows=[r for r in records if r[0].startswith('models\\players\\') and Path(r[0]).suffix.lower() in ('.ski','.smd','.dds','.bon','.stck')]
    report={}
    for path,block in payloads(rows):
        entry={'header':block[:8].hex()}
        if path.endswith('.ski'):
            entry['textures']=skin_textures(block)
        if path.endswith('.smd'):
            entry['motion']=motion_table(block)
        report[path]=entry
    (OUT/'players.json').write_text(json.dumps(report,ensure_ascii=False),encoding='utf8')
    print(len(report),Counter(Path(k).suffix for k in report))

if __name__=='__main__':
    scan()
