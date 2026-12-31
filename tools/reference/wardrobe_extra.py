"""Costumes, face pieces, wings and flying swords for a trial on the V2 figures: python -B tools/reference/wardrobe_extra.py

They are looks only and never items: the dev page shows them with ?mac=, ?matna=, ?canh= and ?kiem=. Writes extra.json.
Parts: <body>-mac-<set>-<head|body|feet>, <body>-matna-<n>, canh-<n> (own bones and clips) and phikiem-<n>.
"""
import json
import sys
from wardrobe_glb import *
from wardrobe_pair import CODE

OUTFITS = dict(dao='桃花装', han='汉服装', to='樊素装')
FACE = {'男': '银龙面饰', '女': '金丝面纱'}
WINGS = {1: '凤凰翅膀', 2: '蝴蝶翅膀'}
SWORDS = {1: r'飞剑青霜\御剑初级01', 2: r'莲花\莲花'}
WING_CLIPS = dict(Rest='闲置', Open='起飞', Hover='悬停', Fly='飞行')
ROOT = 'models\\players\\'


def plug(bon, name):
    """Inverse of the piece's own connection point: under the body's matching point it lands where the source puts it."""
    h = next((h for h in bon['hooks'] if h['name'] == name), None)
    if not h:
        raise Bad(f'không có điểm nối {name}')
    m = np.array(h['local']).reshape(4, 4) @ np.array(mox.world(bon['bones'])[h['bone']]).reshape(4, 4)
    return list(np.linalg.inv(m).flatten())


def wing(store, name):
    path = rf'{ROOT}通用装备\翅膀\{name}\{name}'
    bon = mox.bon(store.get(path+'.bon'))
    at = plug(bon, 'CC_chibang')
    skins = [skin(store, path+'.ski', bon['bones'])]
    # The wing bends with its own bones, so only a parent is put above them; names stay clear of the body's.
    root, shift = bone('wing', -1, at), 1
    root['kids'] = [i+shift for i, b in enumerate(bon['bones']) if b['parent'] < 0]
    tree = dict(bones=[root]+[dict(b, name='w_'+b['name'], parent=b['parent']+shift, kids=[k+shift for k in b['kids']]) for b in bon['bones']], hooks=[])
    skins = [dict(s, joints=['w_'+j if isinstance(j, str) else j+shift for j in s['joints']],
                  meshes=[dict(q, bone=q['bone'] if q['bone'] is None else q['bone']+shift) for q in s['meshes']]) for s in skins]
    clips = []
    for to, source in WING_CLIPS.items():
        p = rf'{ROOT}通用装备\翅膀\{name}\tcks_{name}\{source}.stck'
        if p.casefold() in store.names:
            c = mox.stck(store.get(p))
            clips.append(dict(name=to, start=0, frames=c['end']-c['start'], fps=c['fps'], tracks=[dict(t, bone=t['bone']+shift) for t in c['tracks']]))
    return tree, skins, clips


def main():
    store, report = Store(), dict(parts={}, missing={})

    def add(name, sources, make):
        before = len(store.used)
        try:
            bon, skins, *clips = make()
            size = write(store, name, bon, skins, *clips)
        except (Bad, ValueError, KeyError) as e:
            report['missing'][name] = dict(source=sources, why=str(e))
            return
        report['parts'][name] = dict(source=sorted({p for p in store.used[before:] if p.endswith('.ski')}), bytes=size)

    for g, code in CODE.items():
        bon, sex = rig(store, g), 'male' if g.endswith('男') else 'female'
        one = lambda path: (bon, [skin(store, path, bon['bones'], sex)])
        for key, word in OUTFITS.items():
            for slot, path in dict(body=rf'上衣\{word}\{word}{g}.ski', feet=rf'鞋子\{word}\{word}{g}鞋.ski', head=rf'头饰\{word}{g}帽.ski').items():
                path = rf'{ROOT}时装\{path}'
                add(f'{code}-mac-{key}-{slot}', path, lambda: one(path))
        path = rf'{ROOT}时装\眼饰\{FACE[g[-1]]}\{FACE[g[-1]]}{g}.ski'
        add(f'{code}-matna-1', path, lambda: one(path))
    for n, name in WINGS.items():
        add(f'canh-{n}', name, lambda: wing(store, name))
    for n, name in SWORDS.items():
        path = rf'{ROOT}通用装备\飞剑\{name}'

        def sword():
            b, s = solid(store, path+'.ski')
            return join([('sword', plug(mox.bon(store.get(path+'.bon')), 'CC_feijian'), b, s)])
        add(f'phikiem-{n}', path, sword)
    (OUT/'extra.json').write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding='utf8')
    return report


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    r = main()
    print(len(r['parts']), 'mảnh;', sum(p['bytes'] for p in r['parts'].values()), 'byte')
    for k, v in r['missing'].items():
        print('thiếu', k, v['why'][:150])
