import { signatureFx, skillFxDef } from './factory';

export const HUYET_ANH_FX = [
  skillFxDef('ha_basic'),
  // Hai cặp nhát chéo, nhịp gấp, lao về trước.
  signatureFx('ha_song_nhan', [
    ['arc', 0, 0xe0124a, { size: 1.7, tilt: 1.05, turn: 1, forward: 0.6, life: 0.3 }],
    ['arc', 0, 0xe0124a, { size: 1.7, tilt: -1.05, turn: -1, forward: 0.9, delay: 0.07, life: 0.3 }],
    ['arc', 0, 0xff2a5e, { size: 2.1, tilt: 1.05, turn: 1, forward: 1.4, delay: 0.28, life: 0.32 }],
    ['arc', 0, 0xff2a5e, { size: 2.1, tilt: -1.05, turn: -1, forward: 1.8, delay: 0.35, life: 0.32 }],
    ['motes', 26, 0xc0103e, { dir: 'forward', radius: 1.1, delay: 0.1, life: 0.4, size: 0.14 }],
  ]),
  skillFxDef('ha_boi_thu'),
  skillFxDef('ha_huyet_anh'),
  skillFxDef('ha_an_than'),
  skillFxDef('ha_phan_than'),
] as const;
