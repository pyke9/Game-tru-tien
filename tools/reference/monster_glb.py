"""Turn monster samples into GLB files the game's own monster class can play: python -B tools/reference/monster_glb.py [key ...]

Output stays in the git-ignored folder monster-v2/glb. Every clip is renamed to the game's name; the hit of Attack is moved to the
middle of the clip, where `gltfMonster.ts` expects it. `--table` prints the clip table of every readable sample instead.
"""
import json
import subprocess
import sys
from pathlib import PureWindowsPath as Win
import numpy as np
import mox
import sample_glb as gl
from monster_v2 import DEST, listed

OUT = DEST / 'glb'
ROOT = 'models\\npcs\\怪物\\'
FALL = 1.8
# Game clip → names in the source, first one present wins.
NAMES = dict(Idle=('站立', '战斗站立'), Walk=('行走',), Run=('奔跑',), Attack=('普通攻击1', '普攻攻击1'), Hit=('受伤',), Death=('死亡', '死亡1'))
# Key → source SMD, height in metres at scale 1, and any clip that should come from another name.
RECIPES = {
    'hac_lang-v2': dict(smd='野兽\\野狼\\野狼', height=1.5, Attack='普通攻击2', Death='死亡2', tint={'野狼.dds': (.22, .28, .44), '鬃毛.dds': (.16, .24, .5)}),
    'hac_lang-soi': dict(smd='野兽\\狼\\狼', height=1.6),
    'thanh_lang-v2': dict(smd='野兽\\藤蔓狼\\藤蔓狼', height=1.35, tint={'藤蔓狼身体.dds': (.55, .8, .6)}),
    'viem_lang-v2': dict(smd='野兽\\狼\\狼', ski='炽焰凶狼', height=1.65),
    'hong_tru-v2': dict(smd='野兽\\山猪2\\山猪2', height=1.25, tint={'山猪.dds': (2.1, .95, .6)}, skip=18),
    'moc_linh-v2': dict(smd='元素\\树妖\\树妖', height=2.6),
    'thach_khoi-v2': dict(smd='元素\\巨石怪\\巨石怪', height=1.6),
    'hac_phong_vuong-v2': dict(smd='boss\\嗜血狼妖\\嗜血狼妖', ski='嗜血狼妖01', height=1.7, Charge='技能攻击3', chargeAt=20),
    'xich_vuong-v2': dict(smd='boss\\boss猪妖头目\\boss猪妖头目', height=1.85, Attack='技能攻击2', hit=14, back=11),
    # New species. `poses`: clip of one attack → (source clip, frame of contact); `loops`: calm clip → (source clip, first, last frame), played to and fro.
    'cu_chuong_hung-v2': dict(smd='兽人\\巨掌熊怪\\巨掌熊怪', height=2, Attack='普通攻击2', skip=8, poses=dict(Sweep=('普通攻击1', 10))),
    'long_nhan_ngac-v2': dict(smd='野兽\\龙眼巨鳄\\龙眼巨鳄', height=1.15, Attack='普通攻击2', Charge='技能攻击1', chargeAt=9, asset=dict(dash='run')),
    'tuyet_ung-v2': dict(smd='野兽\\雪鹰\\雪鹰', height=1.95, sink=.5, dive=1.35, asset=dict(hover=1.1), poses=dict(Slam=('普通攻击2', 5))),
    'tuyet_ho-v2': dict(smd='野兽\\雪狐\\雪狐', height=1.25, Attack='普通攻击2', poses=dict(Slam=('技能攻击2', 8)), loops=dict(Rest=('休闲', 39, 49), Forage=('休闲', 7, 26))),
    'bang_long-v2': dict(smd='boss\\boss冰龙\\boss冰龙', height=2.3, skip=8, poses=dict(Slam=('吐息', 12), Web=('冰牢', 15), Shift=('技能攻击4', 15))),
    'bach_ho-v2': dict(smd='boss\\boss白虎\\boss白虎', height=1.75, Charge='技能攻击2', chargeAt=8, asset=dict(dash='run'), poses=dict(Slam=('技能攻击1', 18), Shift=('技能攻击2', 13))),
    'kinh_yeu-v2': dict(smd='boss\\boss_镜妖\\boss_镜妖', height=2.2, sink=.45, Attack='普通攻击2', skip=5, asset=dict(hover=.15), poses=dict(Slam=('技能4', 9), Web=('技能1', 24), Shift=('技能3', 15))),
}
# Game id → recipe that passed the comparison in the game; only these are served by the dev and LAN servers.
CHOSEN = {i: i+'-v2' for i in ('hac_lang', 'thanh_lang', 'viem_lang', 'hong_tru', 'moc_linh', 'thach_khoi', 'hac_phong_vuong',
                                'cu_chuong_hung', 'long_nhan_ngac', 'tuyet_ung', 'tuyet_ho', 'bang_long', 'bach_ho', 'kinh_yeu')}


def frames(bones, c):
    """World matrices of every source frame, as an array [frame][bone]."""
    out = []
    for k in range(int(c['frames'])+1):
        local = [b['local'] for b in bones]
        ms = at(c, k)
        for t in c['tracks']:
            local[t['bone']] = mox.matrix(mox.sample(t['pos'], ms), mox.sample(t['rot'], ms))
        out.append(mox.world(bones, local))
    return np.array(out).reshape(len(out), len(bones), 4, 4)


def at(c, k):
    return min(c['start']+k*1000/c['fps'], c['start']+c['frames']*1000/c['fps']-.01)


def strike(bones, c):
    """Where the blow lands: (frame of deepest wind-up, frame of contact, bone). The contact is the furthest reach right after the fastest
    forward move of any limb or jaw; tails and hair do not hit."""
    w = frames(bones, c)
    z = w[:, :, 3, 2]
    use = [i for i, b in enumerate(bones) if not any(x in b['name'] for x in ('Tail', 'Pelvis')) and i > 1]
    speed = np.diff(z, axis=0)[:, use]
    lo, hi = len(speed)//10, max(len(speed)*9//10, 1)
    k, j = np.unravel_index(speed[lo:hi].argmax(), speed[lo:hi].shape)
    k, i = k+lo, use[j]
    hit = int(k+1+z[k+1:k+4, i].argmax())
    back = int(z[max(0, k-9):k+1, i].argmin())+max(0, k-9)
    return back, hit, bones[i]['name']


def hold(bones, c, reach=.35):
    """Keep the hips near the place where the clip starts: the game moves the body, a leap in the clip would leave its real place."""
    i = next((i for i, b in enumerate(bones) if b['name'].strip() == 'Bip01'), 1)
    tracks = []
    for t in c['tracks']:
        if t['bone'] == i:
            n = int(c['frames'])+1
            p = np.array([mox.sample(t['pos'], at(c, k)) for k in range(n)])
            up = np.array(mox.world(bones)[bones[i]['parent']]).reshape(4, 4)[:3, :3] if bones[i]['parent'] >= 0 else np.eye(3)
            flat = ((p-p[0]) @ up)*[1, 0, 1]
            far = np.linalg.norm(flat, axis=1).max()
            if far > reach:
                p = p-(flat*(1-reach/far)) @ up.T
                t = dict(t, pos=([tuple(v) for v in p.tolist()], [(c['start'], c['start']+(n-1)*1000/c['fps']+1, 0, n-1)], c['fps']))
        tracks.append(t)
    return dict(c, tracks=tracks)


def level(bones, c, sink=1, land=False):
    """Clips of a flying beast: the game itself holds the body in the air. `sink` scales the climbs and dives of the clip to that height;
    `land` takes out the way down to the ground, because the game lowers a dead body by itself."""
    i = next(i for i, b in enumerate(bones) if b['name'].strip() == 'Bip01')
    n = int(c['frames'])+1
    y = frames(bones, c)[:, 1:, 3, 1].min(axis=1)
    fall = np.linspace(0, 1, n)*(y[-1]-y[0]) if land else np.zeros(n)
    up = np.array(mox.world(bones)[bones[i]['parent']]).reshape(4, 4)[:3, :3] if bones[i]['parent'] >= 0 else np.eye(3)
    tracks = []
    for t in c['tracks']:
        if t['bone'] == i:
            p = np.array([mox.sample(t['pos'], at(c, k)) for k in range(n)])
            high = (p @ up)[:, 1]
            want = high[0]+(high-high[0]-fall)*sink
            p = p+np.outer(want-high, up[:, 1])
            t = dict(t, pos=([tuple(v) for v in p.tolist()], [(c['start'], c['start']+(n-1)*1000/c['fps']+1, 0, n-1)], c['fps']))
        tracks.append(t)
    return dict(c, tracks=tracks)


def cut(c, first, mid, last, half=.5):
    """Clip of one second whose source frame `mid` sits at `half`."""
    marks = [((k-first)/max(1, mid-first)*half if k <= mid else half+(k-mid)/max(1, last-mid)*(1-half), at(c, k)) for k in range(first, last+1)]
    return dict(c, marks=marks)


def gait(bones, c):
    """Ground speed in m/s that keeps the planted feet still, and the share of it that still slides."""
    w, step = frames(bones, c), []
    feet = [i for i, b in enumerate(bones) if b['name'].endswith(('L Toe0', 'R Toe0', 'L Finger0', 'R Finger0'))]
    if not feet:
        return 0, 1
    low = min(w[:, i, 3, 1].min() for i in feet)
    feet = [i for i in feet if w[:, i, 3, 1].min() < low+.12]
    for i in feet:
        y, z = w[:, i, 3, 1], w[:, i, 3, 2]
        near = y < y.min()+(y.max()-y.min())*.2
        v = -(np.diff(z)*c['fps'])[near[1:] & near[:-1]]
        # A foot passing forward close to the ground is in the air, not planted.
        step += list(v[v > 0])
    if not step:
        return 0, 1
    v = float(np.median(step))
    return round(v, 2), round(float(np.mean(np.abs(np.array(step)-v)))/max(abs(v), 1e-3), 2)


def pictures(names, files):
    """PNG bytes by texture name, decoded once from the original DDS."""
    tex = OUT/'tex'
    tex.mkdir(parents=True, exist_ok=True)
    out, todo = {}, []
    for n, f in names.items():
        dds = tex/f
        out[n] = dds.with_suffix('.png')
        if not out[n].exists():
            dds.write_bytes((DEST/f).read_bytes())
            todo.append(str(dds))
    if todo:
        subprocess.run(['node', '--no-warnings', 'tools/reference/dds_png.mjs', *todo], check=True)
    return {n: p.read_bytes() for n, p in out.items()}


def pick(clips, role, want=None):
    names = (want,) if isinstance(want, str) else want or NAMES[role]
    return next((clips[n] for n in names if n in clips), None)


def convert(key, r):
    files = {f['path'].casefold(): f['file'] for f in json.loads((DEST/'files.json').read_text('utf8'))}
    m = gl.load(ROOT+r['smd']+'.smd', study=DEST)
    if r.get('ski'):
        # Another coat for the same skeleton lies beside the model's own skin file.
        m['skins'] = [mox.ski((DEST/files[str(m['root']/(r['ski']+'.ski')).casefold()]).read_bytes())]
    bones, clips = m['bon']['bones'], {c['name']: c for c in m['clips'] if c['name'] != '挂点'}
    report = dict(source=ROOT+r['smd']+'.smd', clips={})
    moves = []

    def add(role, c, note):
        moves.append(dict(c, name=role))
        report['clips'][role] = note
    speeds = {}

    def tame(c, land=False):
        return level(bones, hold(bones, c), r['sink'], land) if 'sink' in r else hold(bones, c)
    for role in ('Idle', 'Walk', 'Run', 'Hit', 'Death'):
        c = pick(clips, role, r.get(role))
        if not c:
            continue
        c, n = tame(c, role == 'Death' and r['asset']['hover'] > .5 if 'sink' in r else False), int(c['frames'])
        note = f"{c['name']} {n} khung {c['fps']} FPS"
        # The body stays in view only a moment: a long fall is played faster so that it reaches the ground in time.
        if role == 'Death' and n/c['fps'] > FALL:
            # `skip`: frames of staggering before the fall itself.
            s = r.get('skip', 0)
            c = dict(c, marks=[((k-s)*FALL/(n-s), at(c, k)) for k in range(s, n+1)])
            note += f' từ khung {s}, rút còn {FALL} s'
        add(role, c, note)
        if role in ('Walk', 'Run'):
            speeds[role], slip = gait(bones, c)
            report[role] = dict(speed=speeds[role], slip=slip)
    blow = pick(clips, 'Attack', r.get('Attack'))
    if blow:
        back, hit, who = strike(bones, blow)
        back, hit = r.get('back', back), r.get('hit', hit)
        blow, n, fps = tame(blow), int(blow['frames']), blow['fps']
        first, last = max(0, min(back, hit-round(.5*fps))), min(n, hit+round(.9*fps))
        add('Attack', cut(blow, first, hit, last), f"{blow['name']} khung {first}–{last}, trúng ở {hit}, theo {who}")
        wind = pick(clips, 'Attack', r.get('Charge')) or blow
        if r.get('Charge'):
            back = r.get('chargeAt') or strike(bones, wind)[0]
            wind = tame(wind)
        end = max(back, 2)
        add('Charge', dict(wind, marks=[(k/end, at(wind, k)) for k in range(end+1)]), f"{wind['name']} khung 0–{end}")
    for role, (name, hit) in r.get('poses', {}).items():
        c = level(bones, hold(bones, clips[name]), r['dive']) if 'dive' in r else tame(clips[name])
        n = int(c['frames'])
        add(role, cut(c, 0, hit, n), f'{name} khung 0–{n}, trúng ở {hit}')
    for role, (name, first, last) in r.get('loops', {}).items():
        c, n = hold(bones, clips[name]), last-first
        add(role, dict(c, marks=[(k*.1, at(c, first+(k if k <= n else 2*n-k))) for k in range(2*n+1)]), f'{name} khung {first}–{last}, đi rồi về')
    lost = [n for n in ('Idle', 'Attack') if n not in report['clips']]
    if lost:
        raise ValueError(f'thiếu {lost}')
    # The stored rest is a frame of some clip; the game measures height and ground from the rest, so take the first standing frame.
    idle = next(c for c in moves if c['name'] == 'Idle')
    for t in idle['tracks']:
        bones[t['bone']]['local'] = mox.matrix(mox.sample(t['pos'], at(idle, 0)), mox.sample(t['rot'], at(idle, 0)))
    names = {}
    for s in m['skins']:
        s['meshes'] = [q for q in s['meshes'] if q['name'] not in r.get('drop', ())]
        used = sorted({max(0, q['tex']) for q in s['meshes']})
        for q in s['meshes']:
            q['tex'] = used.index(max(0, q['tex']))
            q['nor'] = [n if sum(x*x for x in n) > 1e-6 else (0.0, 1.0, 0.0) for n in q['nor']]
        s['textures'] = [s['textures'][i] for i in used]
        names |= {p: files[str(m['root']/'textures'/p).casefold()] for p in s['textures']}
    m.update(clips=moves, lean=True, tint=[r.get('tint', {}).get(p) for s in m['skins'] for p in s['textures']])
    OUT.mkdir(parents=True, exist_ok=True)
    tmp = OUT/(key+'.tmp')
    try:
        loose = gl.export(m, tmp, pictures(names, files))
        if loose:
            raise ValueError(f'lưới chưa gắn {loose}')
        tmp.replace(OUT/(key+'.glb'))
    finally:
        tmp.unlink(missing_ok=True)
    report.update(bytes=(OUT/(key+'.glb')).stat().st_size, bones=len(bones), triangles=sum(len(q['tri'])//3 for s in m['skins'] for q in s['meshes']), textures=list(names))
    asset = dict(height=r['height'], **({'gait': speeds} if len(speeds) == 2 and min(speeds.values()) > .3 else {}), **r.get('asset', {}))
    return asset, report


def table():
    """Clip table of every readable sample, for the report."""
    out = {}
    for smd in listed():
        try:
            m = gl.load(smd, study=DEST)
        except ValueError as e:
            out[smd] = dict(error=str(e))
            continue
        bones, clips = m['bon']['bones'], {c['name']: c for c in m['clips'] if c['name'] != '挂点'}
        row = {}
        for role in NAMES:
            c = pick(clips, role)
            row[role] = c and dict(name=c['name'], frames=int(c['frames']), fps=c['fps'])
            if c and role == 'Attack':
                row[role]['hit'] = strike(bones, c)[1]
            if c and role in ('Walk', 'Run'):
                row[role]['speed'], row[role]['slip'] = gait(bones, c)
        row['more'] = [n for n in clips if n not in {v['name'] for v in row.values() if v}]
        out[smd] = row
    return out


def main():
    if '--table' in sys.argv:
        t = table()
        (DEST/'clips.json').write_text(json.dumps(t, ensure_ascii=False, indent=1), encoding='utf8')
        for smd, r in t.items():
            print(Win(smd).stem, r.get('error') or ' | '.join(f"{k} " + ('THIẾU' if not v else f"{v['name']} {v['frames']}/{v['fps']}" + (f" trúng {v['hit']}" if 'hit' in v else '') + (f" {v['speed']} m/s trượt {v['slip']:.0%}" if 'speed' in v else '')) for k, v in r.items() if k != 'more'))
        return
    path = OUT/'assets.json'
    assets = json.loads(path.read_text('utf8')) if path.exists() else {}
    book = OUT/'report.json'
    notes = json.loads(book.read_text('utf8')) if book.exists() else {}
    for key in [a for a in sys.argv[1:] if not a.startswith('-')] or RECIPES:
        try:
            assets[key], notes[key] = convert(key, RECIPES[key])
            print(key, json.dumps(assets[key]), json.dumps(notes[key], ensure_ascii=False))
        except ValueError as e:
            print('LỖI', key, e)
    path.write_text(json.dumps(assets, indent=1), encoding='utf8')
    chosen = {i: dict(file=k, asset=assets[k]) for i, k in CHOSEN.items() if k in assets}
    (OUT/'chosen.json').write_text(json.dumps(chosen, indent=1), encoding='utf8')
    book.write_text(json.dumps(notes, ensure_ascii=False, indent=1), encoding='utf8')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    main()
