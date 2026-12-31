import { expect, it, vi } from 'vitest';
import type { Mesh, Vector2, Vector4 } from 'three';
import { MANNERS, speechTime, type Manner } from '../client/src/entities/motion/manner';
import type { HumanLook, HumanModelId } from '../client/src/entities/humanModels';
import { realPerson } from './helpers/person';

it.each([30,60])('biểu cảm hội thoại và gió trên NPC ở %i FPS',async fps=>{
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
  try {
    for(const id of ['thanh_y','ly_tuan_son','van_hac'] as const){
      const actor=await realPerson(id);
      const head=actor.root.getObjectByName('Head_1') as Mesh;
      const weight=(name:string)=>head.morphTargetInfluences![head.morphTargetDictionary![name]];
      const wind=(actor as unknown as {wind:{offset:Vector4}}).wind.offset;
      actor.setWind({dirX:1,dirZ:0,strength:1});
      const input={speed:0,grounded:true,flying:false,vy:0,talking:true};
      let peak=0;
      for(let i=0;i<fps*2;i++){
        actor.update(1/fps,input,i/fps);
        peak=Math.max(peak,weight('mouthOpen'));
      }
      expect(peak).toBeGreaterThan(.15);
      expect(wind.x).toBeGreaterThan(.02);
      expect(wind.x).toBeLessThan(.05);
      if(id==='thanh_y')expect(weight('smile')).toBeGreaterThan(.34);
      if(id==='ly_tuan_son')expect(weight('smile')).toBeLessThan(.1);
      for(let i=0;i<fps;i++)actor.update(1/fps,{...input,dead:true},2+i/fps);
      expect(weight('mouthOpen')).toBeLessThan(.001);
      expect(weight('smile')).toBeLessThan(.001);
      expect(wind.x).toBe(0);
      actor.dispose();
    }
  } finally {vi.unstubAllGlobals()}
});

// R5: nghe, nói, kết thúc khác nhau ở mắt, đầu và nhịp thở; ngắt giữa câu thì về nghỉ.
type Inside = { manner: Manner; gaze: Vector2; clock: number };
const rest = { speed: 0, grounded: true, flying: false, vy: 0 };
async function twins(id: HumanModelId, look: HumanLook) {
  const [a, plain] = [await realPerson(id, {}, look), await realPerson(id, {}, look)];
  const s = a as unknown as Inside;
  (plain as unknown as Inside).manner.apply = () => {};
  for (const c of [a, plain]) c.setBlinkSeed(7);
  const face = a.root.getObjectByName('Head_1') as Mesh;
  let t = 0;
  const bone = (c: typeof a, n: string) => c.root.getObjectByName(n)!.quaternion;
  return {
    s, dispose: () => { a.dispose(); plain.dispose(); },
    weight: (n: string) => face.morphTargetInfluences![face.morphTargetDictionary![n]],
    /** Đầu và ngực lệch bao nhiêu so với cùng người không có nết riêng (rad). */
    lean: () => Math.max(...['Head', 'Spine2'].map((n) => bone(a, n).angleTo(bone(plain, n)))),
    run(sec: number, input: object, each = () => {}) {
      for (let i = 0; i < Math.round(sec * 60); i++) { t += 1 / 60; for (const c of [a, plain]) c.update(1 / 60, { ...rest, ...input }, t); each(); }
    },
  };
}
const PEOPLE = [['van_hac', 'van_hac'], ['ngoc_thao', 'to_lam']] as const;

it.each(PEOPLE)('%s (%s): nghe, nói, kết thúc rõ khác nhau; ngắt giữa câu thì ngậm miệng và về nghỉ', async (id, look) => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) }) });
  try {
    const p = await twins(id, look), st = MANNERS[look];
    p.run(5, { talking: true, speech: 'speak' });
    expect(p.s.manner.mood).toBe('speak');
    let mouth = 0;
    p.run(2, { talking: true, speech: 'speak' }, () => (mouth = Math.max(mouth, p.weight('mouthOpen'))));
    expect(mouth).toBeGreaterThan(0.15);
    p.run(1.5, { talking: true, speech: 'listen' });
    expect(p.s.manner.mood).toBe('listen');
    expect(p.weight('mouthOpen')).toBeLessThan(0.01);
    expect(p.s.gaze.x).toBeCloseTo(st.listen.gaze[0], 2);
    expect(p.lean()).toBeGreaterThan(0.05);
    // Nói lại rồi đóng hội thoại giữa câu.
    p.run(1, { talking: true, speech: 'speak' });
    p.run(0.35, {});
    expect(p.weight('mouthOpen'), 'ngậm miệng ngay').toBeLessThan(0.02);
    expect(p.s.manner.mood).toBe('end');
    p.run(st.close + 1.5, {});
    expect([p.s.manner.mood, +p.s.gaze.length().toFixed(3)]).toEqual([null, 0]);
    expect(p.lean(), 'đầu và ngực về dáng nghỉ').toBeLessThan(0.01);
    expect(p.s.manner.lids).toBeLessThan(0.01);
    // Chết giữa câu: không làm cử chỉ kết thúc.
    p.run(3, { talking: true, speech: 'speak' });
    p.run(1, { dead: true });
    expect(p.s.manner.mood).toBe(null);
    p.dispose();
  } finally { vi.unstubAllGlobals(); }
}, 30_000);

it('đầu không giật khi đổi nghe, nói, đóng, mở liên tục; hai người khác nết', async () => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) }) });
  try {
    for (const [id, look] of PEOPLE) {
      const p = await twins(id, look);
      let old = p.lean(), jump = 0;
      const seen = () => { const v = p.lean(); jump = Math.max(jump, Math.abs(v - old)); old = v; };
      p.run(4, { talking: true, speech: 'speak' }, seen);
      for (let i = 0; i < 6; i++) { p.run(0.3, { talking: true, speech: i % 2 ? 'speak' : 'listen' }, seen); p.run(0.2, {}, seen); }
      expect(jump * 60, 'rad/s').toBeLessThan(3);
      p.dispose();
    }
  } finally { vi.unstubAllGlobals(); }
  expect(MANNERS.van_hac.listen).not.toEqual(MANNERS.to_lam.listen);
  expect([speechTime(''), speechTime('Ừ.'), speechTime('a'.repeat(900))]).toEqual([0, 1.2, 9]);
}, 30_000);
