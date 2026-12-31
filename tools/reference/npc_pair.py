"""Bodies for the townsfolk in V2: python -B tools/reference/npc_pair.py

One file per person, npc-<who>.glb: the body skinned on its own skeleton in the bind pose, no clips. The game keeps running its own
skeleton (work, talk, lantern, meditation) and `npcSkin.ts` copies that pose over, so nobody turns back into the old face.
"""
import re
import sys
from wardrobe_glb import *

# Who → (source, meshes or hand-held bones left out, size against our old model from head bone to head bone).
# A broom or bowl fixed to a hand would swing over the head as soon as the person talks with gestures.
LIFT = dict(ba_to=.5)  # Radians the head looks up from its hunched bind pose.
PEOPLE = dict(
    van_hac=('天音药师', '', 1), han_thiet=('鬼王宗铁匠', '铁锤|火钳|墙', 1), ba_to=('汤茶婆婆', 'Bone02$', .9),
    ly_tuan_son=('卫兵乙', '', 1), thanh_y=('仓库管理员', 'Object', 1), to_lam=('古典美女', '', 1),
    ngoc_thao=('杂货商', '', 1), lao_an_xin=('扫地老头', 'Bone05$', 1), ho_phuc=('小商贩', '小商贩_1', 1), dan_lang=('人类男平民1', '', 1),
)


def person(store, name, drop=''):
    path = rf'models\npcs\npcs\{name}\{name}'
    bon = mox.bon(store.get(path+'.bon'))
    bones = bon['bones']
    s = mox.ski(store.get(path+'.ski'))
    if drop:
        s['meshes'] = [q for q in s['meshes'] if not re.match(drop, q['name'])]
    # Props standing on their own bones (cauldron, leaning staff) would stay behind when the person walks off.
    body = set()
    for b in bones:
        held = drop and re.match(drop, b['name'])
        if b['name'] == 'Bip01' or not held and b['parent'] >= 0 and bones[b['parent']]['name'] in body:
            body.add(b['name'])
    for q in s['meshes']:
        lead = [s['joints'][max(zip(w, j))[1]] in body for w, j in zip(q['weight'], q['joint'])]
        q['tri'] = [k for t in zip(*[iter(q['tri'])]*3) if all(lead[i] for i in t) for k in t]
    s['meshes'] = [q for q in s['meshes'] if q['tri']]
    used = set()
    for q in s['meshes']:
        for w, j in zip(q['weight'], q['joint']):
            used |= {k for x, k in zip(w, j) if x > 1e-3}
    if used and max(used) >= len(s['joints']):
        raise Bad(f'{name}: chỉ số xương vượt bảng')
    # The stored rest is a frame of some clip. The bind is the straight pose the mesh was made in.
    skinned = {s['joints'][k] for k in used}
    want = []
    for b in bones:
        up = want[b['parent']] if b['parent'] >= 0 else ONE
        want.append(invert(b['bind']) if b['name'] in skinned else mox.mul(b['local'], up))
        b['local'] = mox.mul(want[-1], invert(up))
        b['bind'] = invert(want[-1])
    names = {b['name'].casefold() for b in bones}
    lost = [n for n in ('Bip01', 'Bip01 Pelvis', 'Bip01 Spine', 'Bip01 Head', *(f'Bip01 {s} {p}' for s in 'LR' for p in ('UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot'))) if n.casefold() not in names]
    if lost:
        raise Bad(f'{name}: thiếu xương {lost}')
    pics = sorted({q['tex'] for q in s['meshes']})
    for q in s['meshes']:
        q['tex'] = pics.index(q['tex'])
        q['nor'] = [n if sum(x*x for x in n) > 1e-6 else (0.0, 1.0, 0.0) for n in q['nor']]
    s['textures'] = [s['textures'][i] for i in pics]
    s['paths'] = [Win(path).parent/'textures'/t for t in s['textures']]
    return bon, s


def main():
    store, report = Store(), {}
    for who, (name, drop, size) in PEOPLE.items():
        bon, s = person(store, name, drop)
        head = next(w for b, w in zip(bon['bones'], mox.world(bon['bones'])) if b['name'].casefold() == 'bip01 head')
        n = write(store, 'npc-'+who, bon, [s], (), dict(size=size, lift=LIFT.get(who, 0)))
        report[who] = dict(source=name, bytes=n, bones=len(bon['bones']), vertices=sum(len(q['pos']) for q in s['meshes']), head=round(head[13], 2))
        print(who, report[who])
    (OUT/'npc.json').write_text(json.dumps(dict(people=report, sources=sorted(set(store.used))), ensure_ascii=False, indent=1), encoding='utf8')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    main()
