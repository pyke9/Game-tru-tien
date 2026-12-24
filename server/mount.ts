import { getMount, MOUNT_MIN_LEVEL, MOUNT_CAST_SEC, MOUNT_OUT_OF_COMBAT_SEC, MOUNT_REMOUNT_CD_SEC } from '../shared/data/mounts';
import { isInWater } from '../shared/movement';
import type { Heightfield } from '../shared/terrain';
import type { PlayerSession } from './player';
import { secToTicks } from './units';

export const mountControl = (type:string) => ['stun','confuse','root','bind','silence'].includes(type);
export class MountSystem {
  constructor(private world:{tick:number}, private hf: Heightfield) {}

  unlock(p:PlayerSession,id:string) {
    if (!getMount(id)) return 'Thú cưỡi không tồn tại.';
    const list = p.record.mounts ??= [];
    if (list.includes(id)) return 'Đã sở hữu thú cưỡi này.';
    list.push(id);
  }

  private blocked(p:PlayerSession,id:string) {
    if (!getMount(id) || !p.record.mounts?.includes(id)) return 'Chưa sở hữu thú cưỡi này.';
    if (p.level < MOUNT_MIN_LEVEL) return 'Cần cấp 10 để cưỡi.';
    if (!p.alive) return 'Đang trọng thương.';
    if (p.state.flying) return 'Hãy hạ kiếm trước.';
    if (isInWater(this.hf,p.state)) return 'Không thể cưỡi dưới nước.';
    if (p.statuses.some(s => mountControl(s.type))) return 'Đang bị khống chế.';
    if (this.world.tick < p.remountAt) return 'Chờ 3 giây sau khi bị ép xuống.';
    if (this.world.tick-p.lastCombatTick < secToTicks(MOUNT_OUT_OF_COMBAT_SEC)) return 'Cần rời giao tranh 6 giây.';
    if (p.cast) return 'Đang vận công kỹ năng.';
  }

  requestMount(p:PlayerSession,id:string) {
    if (p.mount || p.mounting) return 'Hãy xuống thú cưỡi trước.';
    const reason = this.blocked(p,id);
    if (reason) return reason;
    p.mounting = {id,end:this.world.tick+secToTicks(MOUNT_CAST_SEC)};
  }

  dismount(p:PlayerSession) {
    p.mount = null;
    p.mounting = null;
  }

  forceDismount(p:PlayerSession,reason:'damage'|'control'|'skill'|'flight'|'water'|'death') {
    if (!p.mount && !p.mounting) return;
    if (reason==='damage' || reason==='control') p.remountAt = this.world.tick+secToTicks(MOUNT_REMOUNT_CD_SEC);
    this.dismount(p);
  }

  update(p:PlayerSession) {
    if (!p.mount && !p.mounting) return;
    if (!p.alive) return this.forceDismount(p,'death');
    if (p.state.flying) return this.forceDismount(p,'flight');
    if (isInWater(this.hf,p.state)) return this.forceDismount(p,'water');
    if (p.statuses.some(s => mountControl(s.type))) return this.forceDismount(p,'control');
    if (!p.mounting) return;
    if (this.blocked(p,p.mounting.id)) return this.dismount(p);
    if (this.world.tick >= p.mounting.end) {
      p.mount = p.mounting.id;
      p.mounting = null;
    }
  }
}
