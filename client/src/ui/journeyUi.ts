import * as THREE from 'three';
import { JourneyScene } from '../entities/journeyScene';
import { SIM_HZ } from '../../../shared/constants';
import { atAltar, destination, episodes, interactions, hasRelic, relics, TRIAL_LEVEL, type JourneyView } from '../../../shared/journey';
import { sectSkills } from '../../../shared/data/skills';
import type { Heightfield } from '../../../shared/terrain';
import { createGroundDecal, type GroundDecalHandle } from '../fx/groundDecalView';
import { esc } from './window';

export function chapterText(j: JourneyView, level: number, sect: string) {
  if (j.trial === 'lightning') return j.bolt ? 'Thiên lôi sắp giáng! Rời khỏi vòng sáng.' : 'Khoảng nghỉ · hồi sức, chuẩn bị đợt kế.';
  if (j.trial === 'demon') return 'Tâm ma đã hiện hình. Hạ nó trước khi lôi đài khép lại.';
  if (j.trial === 'flight') return 'Vân Hạc · Nhấn F để bay, W theo kiếm quang, Space để lên cao. Tới cửa động sẽ tự đáp.';
  if (atAltar(j,level)) return 'Đến lôi đài, né ba đợt thiên lôi rồi đánh bại tâm ma.';
  const skill = sectSkills(sect).find(s => s.slot === 1)!;
  if (j.stage === 'chief') return (j.branch === 'gate' ? 'Đội tuần sơn đã giữ được cổng.' : 'Dân làng đã được cứu.') +
    ' Phím 2 · ' + skill.name + '. ' + skill.description + ' ' + episodes.chief[1];

  if (j.stage === 'done' && j.ascended) return 'Đã vượt kiếp Trúc Cơ. Tiếp tục nhiệm vụ chính ở quảng trường.';
  return episodes[j.stage][1];
}

export class JourneyUi {
  private el = document.createElement('section');
  private marker = new THREE.Group();
  private props: JourneyScene;
  private beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.42,5,12),
    new THREE.MeshBasicMaterial({color:0xffdc79,transparent:true,opacity:0.5,depthWrite:false}));
  private ring = new THREE.Mesh(new THREE.TorusGeometry(1.4,0.055,6,48),
    new THREE.MeshBasicMaterial({color:0xffdf83}));
  private bolt?: GroundDecalHandle;
  private boltAt = -1;
  private collapsed = false;
  private preview = false;
  private key = '';
  private arrow = document.createElement('span');
  private label = document.createElement('span');
  private body = document.createElement('div');

  constructor(private scene: THREE.Scene, private hf: Heightfield, root: HTMLElement,
      private send: (action:string)=>void) {
    this.props = new JourneyScene(scene,hf);
    this.el.className = 'journey panel';
    this.el.hidden = true;
    this.arrow.className = 'qt-arrow';
    const head = document.createElement('button');
    head.dataset.action = 'toggle';
    head.append(this.arrow, this.label);
    this.el.append(head,this.body);
    root.appendChild(this.el);
    this.el.onclick = event => {
      const a = (event.target as HTMLElement).closest('button')?.dataset.action;
      if (!a) return;
      if (a === 'toggle') this.collapsed = !this.collapsed;
      else if (a === 'preview') this.preview = !this.preview;
      else this.send(a);
      this.key = '';
    };
    this.beam.position.y = 2.5;
    this.ring.rotation.x = Math.PI/2;
    this.marker.add(this.ring,this.beam);
    this.marker.visible = false;
    scene.add(this.marker);
  }

  update(j: JourneyView | undefined, pos: {x:number;z:number}, yaw:number, tick:number, level:number, sect:string) {
    if (!j) return;
    this.el.hidden = false;
    const dest = destination(j,level);
    const dx = dest.x-pos.x, dz = dest.z-pos.z;
    const distance = Math.hypot(dx,dz);
    const trial = j.trial;
    const hidden = j.paused || this.collapsed;
    this.marker.visible = !hidden && (j.stage !== 'done' || !!trial || (level >= TRIAL_LEVEL && !j.ascended));
    const guide = trial === 'flight' ? Math.min(1,9/Math.max(1,distance)) : 1;
    const x = pos.x + dx*guide, z = pos.z + dz*guide;
    this.props.update(j,pos,tick,x,z);
    this.marker.position.set(x,this.hf.heightAt(x,z)+0.25,z);
    this.beam.material.color.setHex(trial === 'flight' ? 0x74ffff : 0xffdc79);
    this.ring.position.y = 0.4 + 0.22*Math.sin(tick*0.09);
    if (j.bolt?.at !== this.boltAt && (this.bolt || j.bolt)) {
      this.bolt?.dispose();
      this.bolt = undefined;
      this.boltAt = j.bolt?.at ?? -1;
      if (j.bolt) this.bolt = createGroundDecal(this.scene,this.hf,{kind:'circle',r:3},j.bolt,0,
        0x9c7aff, 1000*(j.bolt.at/SIM_HZ-1.8),1000*j.bolt.at/SIM_HZ);
    }
    this.bolt?.update(1000*tick/SIM_HZ);
    this.arrow.textContent = hidden ? '◇ ' : '↑ ';
    this.arrow.style.transform = hidden ? '' : 'rotate('+Math.atan2(dx*Math.cos(yaw)-dz*Math.sin(yaw),-dx*Math.sin(yaw)-dz*Math.cos(yaw))+'rad)';
    const title = trial === 'flight' ? 'Kiếm dẫn đường' :
      atAltar(j,level) ? 'Kiếp Trúc Cơ' : episodes[j.stage][0];
    const seconds = j.until ? Math.max(0,Math.ceil((j.until-tick)/SIM_HZ)) : 0;
    const heading = ' '+title+(hidden ? '' : ' · '+Math.ceil(distance)+' m')+(trial ? ' · '+seconds+'s' : '');
    if (this.label.textContent !== heading) this.label.textContent = heading;
    const key = JSON.stringify([j,level,sect,this.collapsed,this.preview,distance<=4]);
    if (this.key === key) return;
    this.key = key;
    const button = (a:string,label:string) => '<button data-action="'+a+'">'+esc(label)+'</button>';
    let html = '';
    if (j.paused) html = button('resume','Tiếp tục ngoại truyện');
    else if (!this.collapsed) {
      html += '<p>'+esc(chapterText(j,level,sect))+'</p>';
      if (j.stage === 'seal') html += '<small>Ấn đã mở · '+(j.seal ?? 0)+'/3</small>';
      if (trial) {
        if (j.ward) html += '<p>Đợt '+j.wave+'/2 · Kết giới '+j.ward+'/5</p>';
        if (trial === 'lightning') html += '<p>Thiên lôi '+j.wave+'/3</p>';
        if (j.enemy && trial !== 'boar') html += button('target','Chọn đối thủ');
        html += button('cancel','Thử lại sau');
      } else {
        if (atAltar(j,level)) {
          if (distance <= 4) html += button('ascend','Độ kiếp');
          if (j.stage !== 'done') html += button('story','Về tuyến đang làm');
        } else {
          if (distance <= 4) {
            for (const [action,name] of Object.entries(interactions[j.stage] ?? {})) html += button(action,name);
          }
          if (level >= TRIAL_LEVEL && !j.ascended) html += button('altar','Tìm lôi đài');
        }
        if (j.stage !== 'done') html += button('pause','Bỏ qua hướng dẫn');
      }
      if (hasRelic(j)) {
        html += button('preview',j.relic ? relics[j.relic][0]+' · Đổi' : 'Xem pháp bảo');
        if (this.preview) {
          html += '<p>Hiệu ứng chiêu 2 khi đánh quái ngoài boss thế giới</p>';
          for (const [id,[name,effect]] of Object.entries(relics)) {
            if (id === 'storm' && j.stage !== 'done') continue;
            html += '<div>'+button(id,name)+' '+esc(effect)+'</div>';
          }
          html += button('off','Tháo pháp bảo');
        }
      }
    }
    this.body.innerHTML = html;
  }

  dispose() {
    this.props.dispose();
    this.el.remove();
    this.marker.removeFromParent();
    this.bolt?.dispose();
    for (const mesh of [this.ring,this.beam]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
