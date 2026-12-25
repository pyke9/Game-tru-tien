import * as THREE from 'three';
import { SIM_HZ } from '../../../shared/constants';
import { getSect } from '../../../shared/data/sects';
import { episodes, type JourneyView } from '../../../shared/journey';
import type { Heightfield } from '../../../shared/terrain';
import { proceduralFactory, type CharacterView } from './modelApi';
import { createNameTag } from './nameTag';
import { PetView } from './petView';

// Personal story props are drawn only for the player taking the chapter.
export class JourneyScene {
  private root = new THREE.Group();
  private actor = new THREE.Group();
  private character?: CharacterView;
  private role = '';
  private fox?: PetView;
  private portal = new THREE.Group();
  private seals: THREE.Mesh<THREE.OctahedronGeometry,THREE.MeshStandardMaterial>[] = [];
  private flash = new THREE.Line(new THREE.BufferGeometry().setFromPoints(
    Array.from({length:19},(_,i)=>new THREE.Vector3(Math.sin(i*17)*0.55,i*0.85,Math.sin(i*23)*0.32))),
    new THREE.LineBasicMaterial({color:0xe7deff,transparent:true}));
  private impact?: JourneyView['bolt'];
  private last = 0;

  constructor(scene: THREE.Scene, private hf:Heightfield) {
    const cave = episodes.seal[2];
    this.portal.position.set(cave.x-2,hf.heightAt(cave.x-2,cave.z),cave.z);
    this.portal.rotation.y = Math.PI/2;
    for (let i=0;i<13;i++) {
      const a = Math.PI*i/12;
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05),
        new THREE.MeshStandardMaterial({ color:i%2 ? 0x495058 : 0x384450,flatShading:true }));
      stone.position.set(3*Math.cos(a),0.35+3*Math.sin(a),-0.35);
      stone.rotation.z = a;
      this.portal.add(stone);
    }
    const veil = new THREE.Mesh(new THREE.CircleGeometry(2.9,40),
      new THREE.MeshBasicMaterial({color:0x135369,side:THREE.DoubleSide,opacity:0.68,transparent:true,depthWrite:false}));
    this.portal.add(veil);
    for (let i=0;i<3;i++) {
      const seal = new THREE.Mesh(new THREE.OctahedronGeometry(0.3),new THREE.MeshStandardMaterial({color:0xffdf93}));
      seal.position.set((i-1)*1.2,1.5,0.45);
      this.seals.push(seal);
      this.portal.add(seal);
    }
    this.root.add(this.actor,this.portal,this.flash);
    this.root.visible=false;
    scene.add(this.root);
  }

  private setRole(role:string) {
    if (role === this.role) return;
    this.role = role;
    this.character?.dispose();
    this.character = undefined;
    this.fox?.dispose();
    this.fox = undefined;
    for (const child of this.actor.children) if (child instanceof THREE.Sprite) {
      child.material.map?.dispose();
      child.material.dispose();
    }
    this.actor.clear();
    if (!role) return;
    if (role === 'fox') {
      this.fox = new PetView('linh_ho','Yêu hồ');
      this.actor.add(this.fox.root);
      return;
    }
    const guide = role === 'guide';
    this.character = proceduralFactory.character(getSect('lang_tieu')!,undefined,guide?'elder':'healer');
    const label = createNameTag(guide?'Vân Hạc':'Dân làng',guide?'Theo kiếm quang':'Đang bị thương','#f4df9c');
    label.position.y=2.7;
    this.actor.add(this.character.root,label);
  }

  update(j: JourneyView,pos:{x:number;y?:number;z:number},tick:number,x:number,z:number) {
    const dt=Math.min(0.1,Math.max(0,(tick-this.last)/SIM_HZ));
    this.last=tick;
    const time=tick/SIM_HZ;
    this.root.visible=!j.paused;
    const guide=j.trial==='flight';
    const role= j.paused || j.altar ? '' : guide?'guide': j.trial?'': j.stage==='rescue'?'villager':
      j.stage==='fox'||j.stage==='friend'?'fox':'';
    this.setRole(role);
    if (role) {
      const ground=this.hf.heightAt(x,z);
      this.actor.position.set(x,guide?Math.max(ground+2,(pos.y??ground)+0.7):ground,z);
      this.actor.rotation.y=guide?Math.atan2(x-pos.x,z-pos.z):Math.atan2(pos.x-x,pos.z-z);
      this.character?.update(dt,{speed:guide?10:0,flying:guide,grounded:!guide,vy:0,meditation:!guide},time);
      if (this.fox) this.fox.root.position.y=0.45+Math.sin(time*3)*0.08;
    }
    this.portal.visible=guide || ['seal','defend','fox','scroll'].includes(j.stage);
    for (const [i,gem] of this.seals.entries()) {
      gem.rotation.y=time*1.4;
      gem.material.emissive.setHex(!guide && (j.stage!=='seal'||i<(j.seal??0))?0x22c89a:0x533726);
    }
    if (j.bolt) this.impact=j.bolt;
    const age=this.impact ? tick-this.impact.at : -1;
    this.flash.visible=age>=0 && age<10;
    if (this.impact && this.flash.visible) {
      const b=this.impact;
      this.flash.position.set(b.x,this.hf.heightAt(b.x,b.z),b.z);
      this.flash.material.opacity=1-age/10;
    }
  }

  dispose() {
    this.setRole('');
    this.root.removeFromParent();
    this.root.traverse(o=>{
      if (o instanceof THREE.Mesh || o instanceof THREE.Line) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
  }
}
