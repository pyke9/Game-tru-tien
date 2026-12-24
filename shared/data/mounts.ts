export const MOUNT_MIN_LEVEL = 10;
export const MOUNT_CAST_SEC = 1.5;
export const MOUNT_REMOUNT_CD_SEC = 3;
export const MOUNT_OUT_OF_COMBAT_SEC = 6;
export const MOUNT_SPEED = { common: 0.4, rare: 0.6, legendary: 0.8 } as const;
export interface MountDef {
  id: string; name: string; rarity: keyof typeof MOUNT_SPEED;
  speedBonusPct: number; model: string; color: number;
}
export const MOUNTS: MountDef[] = [
  {id:'van_ma', name:'Vân Mã', rarity:'common', speedBonusPct:MOUNT_SPEED.common*100, model:'horse', color:0xd6c1a2},
  {id:'ngoc_loc', name:'Ngọc Lộc', rarity:'rare', speedBonusPct:MOUNT_SPEED.rare*100, model:'deer', color:0x5fb7a8},
  {id:'tu_lan', name:'Tử Lân', rarity:'legendary', speedBonusPct:MOUNT_SPEED.legendary*100, model:'qilin', color:0x9976ce},
];
export const getMount = (id?: string | null) => MOUNTS.find(m => m.id === id);
export const mountSpeed = (id?: string | null) => 1+(getMount(id)?.speedBonusPct ?? 0)/100;
