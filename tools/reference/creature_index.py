"""Build an offline, searchable directory of verified model references."""
from collections import Counter
import json
from pathlib import PureWindowsPath as Path, Path as Local
from catalog import OUT, chunks, members
import re
import zlib

GROUPS={'boss':'Boss','人形':'Hình người','兽人':'Thú nhân','元素':'Nguyên tố',
        '爬虫':'Bò sát và côn trùng','植物':'Thực vật','野兽':'Dã thú','亡灵':'Vong linh',
        '宠物':'Thú nuôi','npcs':'NPC','场景宝箱':'Rương','飞骑':'Thú cưỡi bay'}
TAGS={'风沙蛇':'Rắn cát','雷蛇':'Lôi Xà','六臂蛇妖':'Xà yêu sáu tay','九尾蛇':'Rắn chín đuôi',
      '蛇':'Rắn','沙虫':'Sâu cát','九尾天狐':'Cửu Vĩ Thiên Hồ','狐':'Hồ ly','阿狸':'A Ly',
      '蜘蛛':'Nhện','蝎':'Bọ cạp','冰龙':'Rồng băng','龙':'Rồng','树妖':'Yêu cây','花':'Hoa',
      '虎':'Hổ','熊':'Gấu','狼':'Sói','蝠':'Dơi','蚁':'Kiến','甲虫':'Bọ cánh cứng',
      '朱雀':'Chu Tước','蜂':'Ong','虫后':'Nữ hoàng côn trùng','蝴蝶':'Bướm','猴':'Khỉ',
      '鱼':'Cá','牛':'Ngưu','兔':'Thỏ','蛙':'Ếch','鸟':'Chim','蟹':'Cua','麒麟':'Kỳ lân',
      '凤凰':'Phượng hoàng','不灭战神':'Chiến thần','妖':'Yêu quái','骷髅':'Bộ xương'}
ACTIONS={'冰牢':'Ngục băng','反弹':'Phản đòn','吐息':'Hơi thở','挂点':'Điểm gắn','受伤':'Trúng đòn','休闲':'Nghỉ','行走':'Đi','站立':'Đứng',
         '奔跑':'Chạy','战斗站立':'Đứng thủ','普通攻击':'Đánh thường','技能攻击':'Kỹ năng','死亡':'Chết'}


def read(name):
    return json.loads((OUT/(name+'.json')).read_text('utf8'))


def configs():
    name,size=next((n,s) for n,s in members() if n.endswith('\\configs.pck'))
    buf=b''.join(chunks(name,size))
    texts={}
    for path,start,size,length in read('configs.pck'):
        key=Path(path).stem
        if key not in ('npcmonsterpos','monster_desc','actions_npc','actions_player','skillacts',
                       'female_body_joints','female_eye_joints','male_body_joints','male_eye_joints'):
            continue
        data=buf[start:start+length]
        if length!=size:
            data=zlib.decompressobj().decompress(data,size+1)
        if len(data)!=size:
            raise ValueError(path)
        text=data.decode('utf-16' if data.startswith(b'\xff\xfe') else 'gb18030')
        texts[key]=[s.strip() for s in text.splitlines() if s.strip() and not s.strip().startswith(('#','//','--'))]
    zones={}
    for line in texts.pop('npcmonsterpos'):
        label,x,y,z,zone=line.rsplit(None,4)
        zones.setdefault(int(zone),[]).append([label,float(x),float(y),float(z)])
    desc=[]
    for line in texts.pop('monster_desc'):
        if re.match(r'^\d+\s+"',line):
            num,content=line.split(None,1)
            desc.append([num,re.sub(r'\^[a-fA-F0-9]{6}','',content.strip('"')).replace('\\r','\n')])
    print('points',sum(map(len,zones.values())),len(zones),'maps',len(desc),'descriptions')
    return dict(zones=zones,desc=desc,lists=texts)


def build():
    files=read('verified')
    images=read('previews')
    byname={k.casefold():k for k in files}
    if len(byname)!=len(files):
        raise ValueError('Ambiguous file paths')
    entries=[]
    for path,meta in files.items():
        p=Path(path)
        if p.suffix.lower()!='.smd':
            continue
        group=p.parts[3] if p.parts[2]=='怪物' else p.parts[2]
        root=p.parent
        def find(key):
            return byname.get(str(key).casefold())
        keys={'bon':[], 'ski':[], 'stck':[]}
        missing=[]
        motion=meta.get('motion')
        refs=meta['refs']
        if motion:
            refs=[motion['rig'],*motion['skins'],*[x[4] for x in motion['actions'] if x[4]]]
        for ref in refs:
            ext=ref.split('.')[-1].lower()
            if ext not in keys:
                continue
            directory=root/(motion['folder'] if motion else 'tcks_'+p.stem) if ext=='stck' else root
            target=find(directory/ref)
            if target:
                keys[ext].append(target)
            else:
                missing.append(ref)
        pics=[]
        for ski in keys['ski']:
            for ref in files[ski]['refs']:
                target=find(root/'textures'/ref)
                if target:
                    pics.append([ref,images.get(target)])
                else:
                    missing.append(ref)
        flags=(bool(motion) and all(keys.values()) and bool(pics) and not missing and
               len(keys['stck'])==meta['fields'][2] and len(keys['ski'])==meta['fields'][1] and
               all(files[k]['table'] for k in keys['ski']))
        names=([x[0].removeprefix(p.stem+'_') for x in motion['actions']] if motion
               else [Path(k).stem for k in keys['stck']])
        for i,n in enumerate(names):
            for k,v in ACTIONS.items():
                if n.startswith(k):
                    names[i]=(v+' '+n[len(k):]).strip()
                    break
            if motion:
                _,start,end,_,_=motion['actions'][i]
                names[i]+=f' [{start:g}–{end:g}]'
        tags=list(dict.fromkeys(v for k,v in TAGS.items() if k in p.stem))
        entries.append(dict(path=path,name=p.stem,group=GROUPS.get(group,group),tags=tags,version=meta['fields'][0],
                            clips=names,tracks=len(keys['stck']),pics=pics,missing=missing,match=flags,
                            bones=[Path(x).name for x in keys['bon']],skins=[Path(x).name for x in keys['ski']]))
    entries.sort(key=lambda x:(not x['match'],not bool(x['tags']),x['group']!='Boss',x['name']))
    config=configs()
    locations={}
    for zone,points in config['zones'].items():
        for name,x,y,z in points:
            locations.setdefault(name,[]).append([zone,x,y,z])
    repeat=Counter(r['name'] for r in entries)
    for entry in entries:
        entry['locations']=locations.get(entry['name'],[])
        entry['duplicates']=repeat[entry['name']]
    (OUT/'index.json').write_text(json.dumps(entries,ensure_ascii=False),encoding='utf8')
    html=Local(__file__).with_name('catalog.html').read_text('utf8')
    data=dict(entries=entries,**config)
    (OUT/'index.html').write_text(html.replace('/*DATA*/',json.dumps(data,ensure_ascii=False).replace('<',r'\u003c')),encoding='utf8')
    print(Counter(x['group'] for x in entries if x['match']))


if __name__=='__main__':
    build()
