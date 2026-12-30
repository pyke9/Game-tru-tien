export const sites = {
  chest: [-168,180], herb: [-160,169], gate: [-175,179],
  village: [-55,7], tower: [-98,-25], home: [-14,7],
} as const;
export type Point = readonly [number,number];
export const modes = {
  village:'Giữ thôn', dungeon:'Trận Tam Tài', tower:'Tháp Vân', guild:'Giữ linh mạch',
  pair:'Sư đồ', mist:'Bí cảnh sương',
};
export type Mode = keyof typeof modes;
export const awards = {...modes,chest:'Ấn Lang Vương',trade:'Ngọc thảo',escort:'Hộ tống dược xa'};
export type Award = keyof typeof awards;
export interface Travel {
  won: Award[];
  floor: number;
  herb?: boolean;
  layout: number;
}
export function readTravel(t?: Travel): Travel {
  return {
    won: (Object.keys(awards) as Award[]).filter(k=>Array.isArray(t?.won)&&t.won.includes(k)),
    floor: [1,2,3].includes(t?.floor ?? 0) ? t!.floor : 0,
    layout: [1,2].includes(t?.layout ?? 0) ? t!.layout : 0,
    herb: t?.herb === true,
  };
}
export interface Hall { name:string; layout:number; displays:string[] }
export interface TravelView extends Travel {
  wet:boolean; seconds:number; merchant:Point; clue:boolean;
  hall?:Hall; guests?:Hall[]; escort?:boolean;
  run?:{mode:Mode; floor:number; seconds:number; tasks:string[]; points:number; ward:number; enemy:number};
}
export const roles = {
  break:'Phá trận', guard:'Bảo vệ', stop:'Ngắt niệm', dodge:'Ra ngoài vòng đỏ',
};
export type Role = keyof typeof roles;
export function center(k: Mode):Point {
  return k==='mist'?sites.gate:k==='village'||k==='guild'?sites.village:sites.tower;
}
export function seal(k:Mode,role:Role):Point {
  const [x,z]=center(k);
  return [x+(role==='break'?-5:role==='guard'?5:0),z+(role==='stop'?5:0)];
}
