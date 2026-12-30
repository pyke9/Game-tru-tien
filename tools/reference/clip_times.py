"""Clip rate, duration and clip-set statistics from the O reports. Reads verified.json and index.json only."""
import json,sys,collections as C,statistics as st
from pathlib import PureWindowsPath as P
sys.stdout.reconfigure(encoding='utf8')
B='reference/reports/TruTienJade15/catalog/'; J=lambda n:json.load(open(B+n,encoding='utf8'))
v=J('verified.json'); ix=J('index.json'); low={k.lower():k for k in v}
s=[(k,m['fields']) for k,m in v.items() if k.lower().endswith('.stck') and 'fields' in m]
print('STCK',len(s)); 
for i in range(10): print(' trường',i,C.Counter(f[i] for _,f in s).most_common(6))
b=[m['fields'] for k,m in v.items() if k.lower().endswith('.bon') and 'fields' in m]
print('BON',len(b)); 
for i in (0,1,2,3,6): print(' trường',i,C.Counter(f[i] for f in b).most_common(6))
print('BON f1==f2',sum(f[1]==f[2] for f in b))
# đối chiếu SMD với STCK, xương với BON và SKI
rng=C.Counter(); fps=C.Counter(); bone=C.Counter(); skib=C.Counter(); bad=[]
rows=[]
G=dict((e['path'],e) for e in ix)
for k,m in v.items():
    mo=m.get('motion')
    if not mo: continue
    root=P(k).parent; bon=low.get(str(root/mo['rig']).lower()); nb=v[bon].get('fields',[0,0])[1] if bon else None
    for sk in mo['skins']:
        q=low.get(str(root/sk).lower())
        if q and nb and v[q].get('table'): skib[(v[q]['fields'][9]==nb)]+=1
    for name,a,z,r,clip in mo['actions']:
        if not clip: rows.append((k,m['fields'][0],name,a,z,None)); continue
        q=low.get(str(root/mo['folder']/clip).lower())
        if not q: rng['thiếu']+=1; continue
        f=v[q]['fields']; ok=(f[2]==a and f[3]==z); rng[ok]+=1
        if not ok and len(bad)<6: bad.append((k,name,a,z,f[:6]))
        if r is not None: fps[(r==f[4],r,f[4])]+=1
        if nb: bone[f[1]==nb]+=1
        rows.append((k,m['fields'][0],name,a,z,f[4]))
print('khoảng khung SMD = STCK',rng,bad); print('fps v9 vs STCK',fps.most_common(8)); print('số rãnh STCK = số xương BON',bone,'SKI trường 9 = số xương',skib)
A={'普通攻击':'đánh thường','普攻':'đánh thường','技能':'kỹ năng','受伤':'trúng đòn','死亡':'chết','休闲':'nghỉ','战斗站立':'đứng thủ','站立':'đứng','奔跑':'chạy','行走':'đi','交谈':'trò chuyện'}
def kind(n,p):
    n=n.removeprefix(P(p).stem+'_')
    return next((x for a,x in A.items() if n.startswith(a)),None)
T=C.defaultdict(list)
for p,ver,n,a,z,r in rows:
    e=G[p]; g=e['group']; k=kind(n,p)
    if r and k and z>a: T[(g,k)].append((z-a)/r)
q=lambda x,f:sorted(x)[min(len(x)-1,int(len(x)*f))]
print('\nGiây: nhóm | động tác | n | p10 p50 p90')
for g in ['Boss','Dã thú','Bò sát và côn trùng','Hình người','Thú nhân','Nguyên tố','Thú nuôi','NPC']:
    for k in ['đánh thường','kỹ năng','trúng đòn','chết','nghỉ','đứng thủ','đứng','chạy','đi','trò chuyện']:
        x=T[(g,k)]
        if len(x)>4: print(f'{g:20}|{k:12}|{len(x):5}| {q(x,.1):.2f} {q(x,.5):.2f} {q(x,.9):.2f}')
print('\nMẫu')
for w in ['风沙蛇','雷蛇','青蜘蛛','蜘蛛','冰龙','九尾蛇','沙虫']:
    for e in ix:
        if w in e['name'] and '宠物' not in e['path'] and e['match']:
            rr=[(n,z-a,r) for p,_,n,a,z,r in rows if p==e['path']]; bo=low.get(str(P(e['path']).parent/e['bones'][0]).lower())
            print(e['name'],e['group'],'v',e['version'],'xương',v[bo]['fields'][1],[f'{n}:{d/r:.2f}s' if r else f'{n}:{d:g}k' for n,d,r in rr][:18])
print('\nTỷ lệ quái có từng loại clip (SMD đọc được, có ít nhất đánh thường)')
by=C.defaultdict(C.Counter)
for p,ver,n,a,z,r in rows: by[p][kind(n,p)]+=1
for g in ['Boss','Dã thú','Bò sát và côn trùng','Hình người','Thú nhân','Nguyên tố']:
    e=[c for p,c in by.items() if G[p]['group']==g and c['đánh thường']]
    f=lambda t:f'{100*sum(map(t,e))/len(e):.0f}%'
    print(g,len(e),'đủ2đòn',f(lambda c:c['đánh thường']>=2),'trúng đòn',f(lambda c:c['trúng đòn']>0),'đứng thủ',f(lambda c:c['đứng thủ']>0),'nghỉ riêng',f(lambda c:c['nghỉ']>0),'≥2 chết',f(lambda c:c['chết']>=2),'≥2 kỹ năng',f(lambda c:c['kỹ năng']>=2))
