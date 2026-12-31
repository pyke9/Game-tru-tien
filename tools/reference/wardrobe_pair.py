"""Build the V2 parts of the six sects for both sexes: python -B tools/reference/wardrobe_pair.py [sect …]

Parts: <sex>-<sect>-base (bones, clips, measured gaits and contact times), <sex>-<sect>-<head|body|feet|weapon>-<look> and
<body>-<face|hair>-<n>. A look is t0 (nothing worn), t1..t7 (item tiers) or u (named items). Writes <sect>.json with the source
of every part, what was replaced by a stand-in and why.
"""
import re
import sys
from concurrent.futures import ProcessPoolExecutor
from wardrobe_glb import *

# Look → source level. Source levels only name a model; they say nothing about our item levels.
LOOKS = dict(t0=10, t1=20, t2=40, t3=60, t4=80, t5=90, t6=100, t7=160)
SLOTS = dict(head='帽盔', body='袍甲', feet='鞋靴')
# Game clip → source names by preference; {w} is the weapon word. The sect's own body is searched first, then the standard one;
# a build before @ names another body on purpose. The source's own meditation stands or floats, so the seated loop is used.
MOVES = dict(Idle='站立_通用', Fidget='闲置动作_通用', Walk='行走_通用', Run='奔跑_通用', Nod='点头_通用', Greet='行礼 传功_通用',
             Jump='起跳_空 起跳_通用', Fall='跳跃空中循环_空 跳跃空中循环_通用', Land='跳跃落地_空 跳跃落地_通用', Death='地面死亡_通用',
             Revive='复活_通用', Sit='坐下循环_通用', Meditate='小体型男@坐下循环_通用', Ride='站立_骑乘_通用', RideRun='奔跑_骑乘_通用',
             CombatIdle='战斗站立_{w}', CombatRun='战斗奔跑_{w} 战斗奔跑_仗 战斗奔跑_剑', Attack1='普通攻击1_{w}', Attack2='普通攻击2_{w}',
             Attack3='普通攻击3_{w}', Hurt='受伤_{w} 受伤_空 受伤_剑', Hover='飞剑悬停_{w} 战斗飞剑悬停_{w} 飞剑悬停_剑',
             Fly='飞剑飞行_{w} 战斗飞剑飞行_{w} 飞剑飞行_剑', Glide='轻功循环_{w} 战斗轻功循环_{w} 轻功循环_通用 轻功循环_剑')
STANDARD = dict(male='男', female='女')
MASTER = dict(male='大师体型男', female='大师体型女')
SMALL = dict(male='小体型男', female='小体型女')
CODE = {'男': 'nam', '女': 'nu', '大师体型男': 'nam-lon', '大师体型女': 'nu-lon', '小体型男': 'nam-nho', '小体型女': 'nu-nho'}


def right(back):
    return dict(grip='HH_weapon', back=back)


SECTS = dict(
    lang_tieu=dict(style='青云门', body=STANDARD, word='剑', hooks=right('HH_背_剑'), weapon=lambda k, g: rf'剑\{k}级青云门剑\{k}级青云门剑',
                   cast='青云门_归元剑气'),
    huyen_nham=dict(style='天音寺', body=STANDARD, word='杖', hooks=right('HH_背_杖'), weapon=lambda k, g: rf'法杖\{k}级天音寺法杖\{k}级天音寺法杖',
                    cast='天音寺_观音经'),
    thien_co=dict(style='画影', body=STANDARD, word='卷轴', hooks=dict(grip='HH_righthandweapon', back='HH_back'), cast='画影_初级卷轴攻击 画影_妙致毫巅',
                  treasure=dict(t0=r'天书\天书', t1=r'天书\天书1', t2=r'天书\天书2', t3='朱雀印', t4='南明印', t5='翻天神印', t6='七星印', t7=r'天书\天书4')),
    bich_thuy=dict(style='元素大师', body=MASTER, word='扇', hooks=dict(grip='HH_righthandweapon', back='HH_腰_铩'), weapon=lambda k, g: rf'扇\{k}级元素大师{g}扇\{k}级元素大师{g}扇01',
                   cast='元素大师_微风拂面'),
    u_minh=dict(style='鬼道', body=STANDARD, word='杖', hooks=right('HH_背_杖'), cast='鬼道_怨鬼心魔',
                flag=dict(t0='四灵幡', t1='四灵幡', t2='蟠龙幡', t3='蟠龙幡', t4='怒兽幡', t5='怒兽幡', t6='万骨招魂幡', t7='万骨招魂幡')),
    huyet_anh=dict(style='怀光', body=SMALL, word='镰', hooks=dict(grip='HH_righthandweapon', offhand='HH_lefthandweapon', back='HH_背_镰刀_右', back2='HH_背_镰刀_左'),
                   moves=dict(Sneak='战斗站立潜行_镰', SneakWalk='战斗行走潜行_镰'),
                   weapon=lambda k, g: rf'镰\{k}级怀光{g}镰\{k}级怀光{g}镰', cast='怀光_高等影分身技能 怀光_生命吸取'),
)
FACES, HAIRS = 8, 14


def armour(store, style, slot, level, g):
    """Every SKI that could be this piece, best first: the plain set, then other sets of the level, then other levels."""
    kind = f'[{SLOTS[slot]}]'
    names = {}
    for p in store.index:
        if p.startswith('models\\players\\装备\\') and p.endswith(f'{g}.ski'):
            names.setdefault(Win(p).stem, []).append(p)
    # The folder named after the piece wins over a copy left in another folder.
    path = lambda n: sorted(names[n], key=lambda p: (Win(p).parent.name != n, p))[0]
    found = []
    if level == 'u':
        # A named low-tier item: one of the special sets of a modest level, so it looks its own without outshining the top tier.
        found = sorted((n for n in names if re.fullmatch(f'(40|60)级(战场|真仙|仙魔){style}{kind}{g}', n)), key=lambda n: (n[2:5], n))
        level = 40
    # Then lower levels, nearest first, and higher ones as the last resort.
    order = sorted(LOOKS.values(), key=lambda k: (k > level, abs(k-level)))
    for k in order:
        found += sorted((n for n in names if re.fullmatch(f'{k}级(仙魔|真仙|战场)?{style}(仙魔|真仙|战场)?{kind}{g}', n)), key=lambda n: (len(n), n))
    return [path(n) for n in found]


def moves(store, spec, sex, bones):
    """All clips of one body, with where each came from."""
    body = spec['body'][sex]
    out, source = [], {}
    for name, names in [*MOVES.items(), *spec.get('moves', {}).items(), ('Cast1', spec['cast'])]:
        for n in names.format(w=spec['word']).split():
            build, _, n = n.rpartition('@')
            for own in [build] if build else dict.fromkeys([body, STANDARD[sex]]):
                if c := clip(store, own, n):
                    break
            if c:
                source[name] = n if own == body else f'{n} (chuyển từ {own})'
                if own != body:
                    c = retarget(rig(store, own)['bones'], c, bones)
                if re.match('Attack|Cast|Hurt', name):
                    c = settle(bones, c)
                out.append(dict(c, name=name))
                break
        else:
            source[name] = None
    return out, source


def held(store, spec, look, g):
    """Weapon node tree of one look, plus what the game must know about it."""
    root = 'models\\weapons\\'
    if 'weapon' in spec:
        path = root+spec['weapon'](LOOKS[look], g)+'.ski'
        bon, s = weapon(store, path)
        parts, extra = [('open', ONE, bon, s)], {}
        if spec['word'] == '扇':
            # 01 is the open fan, 02 the folded one that hangs at the waist.
            path = path.replace('01.ski', '02.ski')
            parts.append(('folded', ONE, *weapon(store, path)))
        if spec['word'] == '镰':
            extra['twin'] = True
        return *join(parts), extra
    if 'treasure' in spec:
        name = spec['treasure'][look]
        bon, s = solid(store, rf'{root}法宝\{name if "\\" in name else name+chr(92)+name}.ski')
        return *join([('open', fit(s, .36), bon, s)]), dict(float=True)
    # A banner: the treasure is only the cloth, so it hangs from the head of a plain staff.
    pole, ps = weapon(store, root+r'前期武器\1级新手法杖\1级新手法杖.ski')
    at = {b['name']: np.array(w).reshape(4, 4)[3, :3] for b, w in zip(pole['bones'], mox.world(pole['bones']))}
    name = spec['flag'][look]
    bon, s = solid(store, rf'{root}法宝\{name}\{name}.ski')
    return *join([('open', ONE, pole, ps), ('flag', hang(s, at['tip'], at['base']), bon, s)]), {}


def bounds(s):
    p = np.array([v for q in s['meshes'] for v in q['pos']])
    return p.min(0), p.max(0)


def fit(s, size):
    """Centre a treasure and give it a hand-held size."""
    lo, hi = resize(s, size, None)
    return [1.0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, *(-(lo+hi)/2), 1]


def resize(s, size, axis):
    """Scale the vertices, since a bone carries no scale. `axis` None means the longest side."""
    lo, hi = bounds(s)
    k = float(size/((hi-lo).max() if axis is None else (hi-lo)[axis]))
    for q in s['meshes']:
        q['pos'] = [[x*k for x in v] for v in q['pos']]
    return lo*k, hi*k


def hang(s, tip, base, height=.95):
    """Cloth top at the staff head, hanging along the shaft; the wide side is found from the mesh."""
    lo, hi = resize(s, height, 1)
    size = hi-lo
    up = (tip-base)/np.linalg.norm(tip-base)
    wide = np.cross(up, [1, 0, 0] if abs(up[0]) < .9 else [0, 0, 1])
    wide /= np.linalg.norm(wide)
    flat = np.cross(wide, up)
    rows = [wide, up, flat] if size[0] >= size[2] else [flat, up, wide]
    if np.linalg.det(np.array(rows)) < 0:
        rows = [-r if (i == 0) == (size[0] < size[2]) and i != 1 else r for i, r in enumerate(rows)]
    m = np.eye(4)
    m[:3, :3] = np.array(rows)
    top = np.array([(lo+hi)[0]/2, hi[1], (lo+hi)[2]/2])
    m[3, :3] = tip+up*.06-top @ m[:3, :3]
    return list(m.flatten())


def build(sect):
    store, spec = Store(), SECTS[sect]
    report = dict(looks=LOOKS)
    for sex, body in spec['body'].items():
        g, code = SEX[sex], CODE[body]
        bon = rig(store, body, dict(spec['hooks'], wingAt='HH_chibang', rideAt='HH_feijian'))
        bones = bon['bones']
        if bind_error(bones) > .002:
            raise Bad(f'tư thế gốc lệch {bind_error(bones):.3f}: {body}')
        pre, parts, size = f'{sex}-{sect}-', {}, 0
        clips, source = moves(store, spec, sex, bones)
        by = {c['name']: c for c in clips}
        rest = dict(zip([b['name'] for b in bones], np.array(mox.world(bones)).reshape(-1, 4, 4)))
        seat = frames(bones, by['Ride'])[0][[b['name'] for b in bones].index('Bip01 Pelvis')][3]
        extras = dict(look=code, gait={n: gait(bones, by[n]) for n in ('Walk', 'Run', 'CombatRun')},
                      contact={n: contact(bones, by[n], 'grip') for n in ('Attack1', 'Attack2', 'Attack3')},
                      eye=round(float(rest['Bone_eye'][3, 1]), 3), ride=[round(float(seat[1]), 3), round(float(seat[2]), 3)])
        size += write(store, pre+'base', bon, [], clips, extras)
        for slot in SLOTS:
            for look, level in [*LOOKS.items(), ('u', 'u')]:
                if slot == 'head' and look == 't0':
                    continue
                want = armour(store, spec['style'], slot, level, g)
                for path in want:
                    try:
                        s = skin(store, path, bones, sex)
                        break
                    except (Bad, ValueError) as e:
                        parts.setdefault('bỏ qua', {})[path] = str(e)
                else:
                    raise Bad(f"{pre}{slot}-{look}: không có mẫu nào dùng được {parts.get('bỏ qua')}")
                parts[f'{slot}-{look}'] = path
                size += write(store, f'{pre}{slot}-{look}', bon, [s])
        for look in LOOKS:
            before = len(store.used)
            b, s, extra = held(store, spec, look, g)
            parts[f'weapon-{look}'] = sorted({p for p in store.used[before:] if p.endswith('.ski')})
            size += write(store, f'{pre}weapon-{look}', b, s, (), extra)
        report[sex] = dict(body=body, bones=len(bones), clips=source, measured=extras, parts=parts, bytes=size)
    report['sources'] = sorted(set(store.used))
    (OUT/f'{sect}.json').write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding='utf8')
    return sect, {k: (v['bytes'], [n for n, c in v['clips'].items() if not c], v['measured'], v['parts'].get('bỏ qua')) for k, v in report.items() if k in SEX}, len(report['sources'])


def heads(body):
    """Faces and hair of one body type, shared by every sect that uses it."""
    store, g, code, size = Store(), body, CODE[body], {}
    bon = rig(store, body)
    for kind, word, count in (('face', '头', FACES), ('hair', '头发', HAIRS)):
        for i in range(1, count+1):
            path = rf'models\players\形象\{body}\{word}\{g}{word}{i:02}.ski'
            if path.casefold() in store.names:
                size[f'{code}-{kind}-{i}'] = write(store, f'{code}-{kind}-{i}', bon, [skin(store, path, bon['bones'], next(k for k, v in SEX.items() if v in body))])
    return body, size


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    todo = sys.argv[1:] or [*SECTS]
    with ProcessPoolExecutor(4) as pool:
        jobs = [pool.submit(build, s) for s in todo]+[pool.submit(heads, b) for b in sorted({b for s in todo for b in SECTS[s]['body'].values()})]
        for j in jobs:
            print(*j.result(), flush=True)
