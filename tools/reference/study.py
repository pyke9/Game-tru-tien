"""P1 to P7: numbers for the studied models. Prints plain text; pictures come from clip-sheet.mjs."""
import json
import math
import struct
import sys
import mox
from sample_glb import Missing, load

ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]


def point(m, p):
    return [sum(p[k]*m[k*4+c] for k in range(3))+m[12+c] for c in range(3)]


def skinned(m, mats, every=1):
    out = []
    for s in m['skins']:
        ids = [[b['name'] for b in m['bon']['bones']].index(j) for j in s['joints']]
        for q in s['meshes']:
            if q['kind'] == 'skin':
                pal = [mox.mul(m['bon']['bones'][i]['bind'], mats[i]) for i in ids]
                for p, w, j in list(zip(q['pos'], q['weight'], q['joint']))[::every]:
                    v = [0, 0, 0]
                    for k in range(4):
                        if w[k] > 1e-6:
                            x = point(pal[j[k]], p)
                            v = [a+b*w[k] for a, b in zip(v, x)]
                    out.append(v)
    return out


def links(m):
    print(f"\n## {m['name']} · SMD v{m['version']}")
    for kind, f in m['used']:
        print(f"  {kind:4} {f['path'].split(chr(92))[-1]:16} offset {f['offset']:>11} nén {f['packed']:>7} gốc {f['size']:>7}")
    for kind in ('BON', 'SKI', 'STCK', 'DDS'):
        gone = next((f for k, f in m['used'] if k == kind), None)
        if gone:
            try:
                load(m['name'], gone['path'])
                print('  SAI: bỏ', kind, 'mà vẫn đọc được')
            except Missing as err:
                print('  bỏ một tệp', kind, '→ báo', str(err).split(chr(92))[-1])


def rest(m):
    bones = m['bon']['bones']
    w = mox.world(bones)
    used = {j for s in m['skins'] for j in s['joints']}
    gap = max(abs(x-y) for b, k in zip(bones, w) if b['name'] in used for x, y in zip(mox.mul(b['bind'], k), ID))
    print(f"  xương {len(bones)}, gốc {[b['name'] for b in bones if b['parent'] < 0]}, sâu nhất {max(b['depth'] for b in bones)}, nghịch đảo tư thế gốc lệch {gap:.1e}")
    print('  khớp lưới không có trong BON:', [j for j in used if j not in {b['name'] for b in bones}], '· xương lưới không dùng:', [b['name'] for b in bones if b['name'] not in used])
    raw = [p for s in m['skins'] for q in s['meshes'] if q['kind'] == 'skin' for p in q['pos']]
    move = max(math.dist(a, b) for a, b in zip(raw, skinned(m, w)))
    for s in m['skins']:
        for q in s['meshes']:
            if q['kind'] != 'skin':
                continue
            area = sum(1 for i in range(0, len(q['tri']), 3) if len(set(q['tri'][i:i+3])) < 3)
            print(f"  lưới {q['name']}: {len(q['pos'])} đỉnh, {len(q['tri'])//3} tam giác ({area} suy biến), UV {min(min(u) for u in q['uv']):.2f}–{max(max(u) for u in q['uv']):.2f}, "
                  f"pháp tuyến dài {min(math.hypot(*n) for n in q['nor']):.3f}–{max(math.hypot(*n) for n in q['nor']):.3f}, trọng số nhỏ nhất {min(min(x) for x in q['weight']):.1e}, khớp ngoài bảng {sum(max(j) >= len(s['joints']) for j in q['joint'])}")
    print(f'  gắn xương ở tư thế gốc lệch lưới gốc tối đa {move:.1e}')


def frames(m, name):
    c = next(c for c in m['clips'] if c['name'] == name)
    step = 1000/c['fps']
    last = c['start']+c['frames']*step
    return c, [mox.pose(m['bon']['bones'], c['tracks'], min(c['start']+i*step, last-.01)) for i in range(int(c['frames'])+1)]


def loop(m, name):
    c, f = frames(m, name)
    a, z, mid = (skinned(m, f[i], 7) for i in (0, -1, len(f)//2))
    ms = {s[1] for t in c['tracks'] for s in t['rot'][1]} if len(c['tracks'][0]['rot'][1]) == 1 else {'nhiều đoạn'}
    print(f"  {name}: {c['frames']:g} khung, mốc cuối trong khóa {ms} ms, {c['frames']/c['fps']:.2f} giây, nối vòng lệch {max(map(math.dist, a, z)):.4f}, giữa vòng lệch {max(map(math.dist, a, mid)):.3f}")


def strike(m, name, tip):
    bones = [b['name'] for b in m['bon']['bones']]
    c, f = frames(m, name)
    p = [k[bones.index(tip)][12:15] for k in f]
    speed = [math.dist(a, b)*c['fps'] for a, b in zip(p, p[1:])]
    far = max(range(len(p)), key=lambda i: p[i][2])
    back = min(range(far+1), key=lambda i: p[i][2])
    d = [p[far][k]-p[back][k] for k in range(3)]
    end = next((i for i in range(far, len(p)) if math.dist(p[i], p[-1]) < .1*max(.01, math.dist(p[far], p[-1]))), len(p)-1)
    print(f"  {name} ({tip}): rụt sâu nhất khung {back}, nhanh nhất khung {speed.index(max(speed))+1}, vươn xa nhất khung {far} = {far/max(1, c['frames'])*100:.0f}%, về thế khung {end}/{c['frames']:g}, hướng (ngang {d[0]:+.2f}, cao {d[1]:+.2f}, trước {d[2]:+.2f})")



def feet(m, name):
    """Leg tips are the far ends of the mesh around the body at rest; a foot is down while its tip is within 8% of body height."""
    _, stand = frames(m, '站立')
    base = skinned(m, stand[0])
    low, size = min(p[1] for p in base), max(p[1] for p in base)-min(p[1] for p in base)
    tips = []
    for i in sorted(range(len(base)), key=lambda i: base[i][1]):
        if base[i][1] > low+size*.25:
            break
        if all(math.dist(base[i], base[j]) > size*.35 for j in tips):
            tips.append(i)
    _, f = frames(m, name)
    path = [skinned(m, k) for k in f]
    down = [[p[i][1] < low+size*.08 for i in tips] for p in path]
    print(f"  {m['name']} {name}: {len(tips)} điểm chân chạm đất lúc đứng, số chân chạm mỗi khung {[sum(d) for d in down]}")
    order = sorted(range(len(tips)), key=lambda k: (base[tips[k]][0] > 0, -base[tips[k]][2]))
    for k in order:
        print('   ', f"({base[tips[k]][0]:+.2f}, {base[tips[k]][2]:+.2f})", ''.join('▁' if d[k] else '▔' for d in down))


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    snake, worm, spider, black, dragon = (load(n) for n in ('风沙蛇', '沙虫', '绿蜘蛛', '黑蜘蛛', 'boss冰龙'))
    for m in (snake, worm, spider, black, dragon):
        links(m) if m is snake or m is spider else print(f"\n## {m['name']} · SMD v{m['version']}")
        rest(m)
        loop(m, '行走')
        loop(m, '奔跑')
    print('\nrắn cát'); [strike(snake, n, 'Bone28') for n in ('普通攻击1', '普通攻击2', '技能攻击1', '技能攻击2')]
    t = worm['bon']['tracks']
    print('\nsâu cát: dải', worm['bon']['start'], worm['bon']['end'], 'đoạn khóa', len(t[1]['rot'][1]), [(round(a*.015), round(z*.015), k0, k1) for a, z, k0, k1 in t[1]['rot'][1]])
    a, b = ({x['name'] for x in s['bon']['bones']} for s in (spider, black))
    print('\nnhện xanh', len(a), 'nhện đen', len(b), 'trùng tên', len(a & b), sorted(a)[:50])
    print('nhện đen', [x['name'] for x in black['bon']['bones']])
    print()
    for s in (spider, black):
        feet(s, '行走')
        feet(s, '奔跑')
    for n in ('普通攻击2', '技能攻击1', '技能攻击2'):
        strike(snake, n, 'Bone02')
    print('rồng', [x['name'] for x in dragon['bon']['bones']])
