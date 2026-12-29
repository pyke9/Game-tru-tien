import { describe, it, expect } from 'vitest';
import { Group, Mesh } from 'three';
import { Regalia, realmStage } from '../client/src/entities/regalia';
import { SECTS } from '../shared/data/sects';
import { AssetLease } from '../client/src/entities/assetCache';
import { relief } from '../client/src/entities/ornament';

describe('Cultivation visuals',()=>{
  it('matches the four realm boundaries',()=>{
    expect([0,1,15,16,30,31,45,46,60].map(realmStage)).toEqual([0,1,1,2,2,3,3,4,4]);
  });
  it('replaces decorations, hides them at distance and releases them',()=>{
    for (const sect of SECTS) {
      const root=new Group(), chest=new Group();
      const kit=new Regalia(chest,root,sect);
      for(const level of [1,16,31,46,61,1]){
        kit.update(.1,1,level,true,true,true);
        expect(chest.children).toHaveLength(3);
        for(const mesh of chest.children as Mesh[]){
          expect(mesh.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
        }
        expect(root.children[0].visible).toBe(true);
        kit.update(.1,2,level,false,true,true);
        expect([...root.children,...chest.children].every(o=>!o.visible)).toBe(true);
      }
      kit.dispose();
      expect([...root.children,...chest.children]).toHaveLength(0);
    }
  });
  it('keeps shared material maps until the last owner leaves',()=>{
    const a=new AssetLease(), b=new AssetLease();
    const first=relief(a,'silk',.3),second=relief(b,'silk',.4);
    expect(first.normalMap).toBe(second.normalMap);
    let disposed=0;
    first.normalMap.addEventListener('dispose',()=>disposed++);
    a.releaseAll();
    expect(disposed).toBe(0);
    b.releaseAll();
    expect(disposed).toBe(1);
  });
});
