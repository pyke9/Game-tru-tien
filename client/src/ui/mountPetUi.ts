import { SIM_HZ } from '../../../shared/constants';
import { getMount } from '../../../shared/data/mounts';
import { getPet, petBonus, petExpToNext } from '../../../shared/data/spiritPets';
import { BONUS_NAMES, type BonusStat } from '../../../shared/data/items';
import type { SelfCombat, ClientMessage } from '../../../shared/protocol';
import { GameWindow } from './window';

export class MountPetUi extends GameWindow {
  private me?: SelfCombat;
  private mount?: string;
  private key = '';
  private wait = 0;
  private cooldown = 0;

  constructor(root:HTMLElement, private send:(m:ClientMessage)=>void) {
    super(root,'Thú cưỡi và linh thú (M)','mount-window');
  }

  update(me:SelfCombat,mount:string|undefined,tick:number,now:number) {
    this.me = me;
    this.mount = mount;
    this.wait = Math.max(0,Math.ceil(((me.mounting?.end ?? me.remountAt ?? 0)-tick)/SIM_HZ*10)/10);
    this.cooldown = Math.max(0,Math.ceil(((me.petReadyAt ?? 0)-now)/1000));
    if (!this.isOpen) return;
    const key = JSON.stringify([me.mounts,me.pets,me.activePet,me.mounting,mount,this.wait,this.cooldown]);
    if (key !== this.key) this.render();
    this.key = key;
  }

  render() {
    const me = this.me;
    if (!me) return;
    const y = this.body.scrollTop;
    this.body.replaceChildren();
    const row = (label:string,action?:string,fn?:()=>void) => {
      const section = document.createElement('section');
      if (action && fn) {
        const button = document.createElement('button');
        button.textContent = action;
        button.onclick = fn;
        section.append(button);
      }
      section.append(document.createTextNode(label));
      this.body.append(section);
    };
    row('Thú cưỡi · Cấp 10'+(this.wait ? (me.mounting?' · Vận công ':' · Chờ ')+this.wait+'s':''));
    for (const id of me.mounts ?? []) {
      const m = getMount(id);
      if (!m) continue;
      const current = (this.mount ?? me.mounting?.id) === id;
      row(m.name+' · Tốc chạy +'+m.speedBonusPct+'%',current ? (this.mount?'Xuống':'Hủy') : 'Cưỡi',
        ()=>this.send(current ? {t:'dismount'} : {t:'mount',id}));
    }
    row('Linh thú · Cấp 15 · '+(me.pets?.length ?? 0)+'/10'+(this.cooldown?' · Hồi '+this.cooldown+'s':''));
    for (const pet of me.pets ?? []) {
      const def = getPet(pet.id);
      if (!def) continue;
      const active = me.activePet === pet.id;
      const stats = Object.entries(petBonus(pet)).map(([k,v])=>BONUS_NAMES[k as BonusStat]+' +'+v).join(', ');
      const skill = def.support;
      row(def.name+' · Cấp '+pet.level+' · '+Number(pet.exp.toFixed(1))+'/'+petExpToNext(pet.level)+' EXP\n'+stats+
        '\nHP dưới '+skill.value+'% · Hồi '+skill.healPct+'% HP mỗi '+skill.cooldownSec+'s',
        active?'Cất':'Gọi',()=>this.send({t:'pet',id:active?null:pet.id}));
    }
    row('Dùng yên hoặc trứng trong túi. Nhận từ nhiệm vụ Lang Vương, chế tạo hoặc boss thế giới.');
    this.body.scrollTop = y;
  }
}
