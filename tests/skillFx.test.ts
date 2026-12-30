import fc from 'fast-check';
import { vi } from 'vitest';
import { Scene, Vector3 } from 'three';
import { getHeightfield } from '../shared/terrain';
import { impactKind, levelTier } from '../client/src/fx/skillFx/variants';
import { fxScale } from '../client/src/fx/fxBudget';
import { predictable } from '../client/src/fx/skillFx/prediction';
import { describe, expect, it } from 'vitest';
import { SKILLS, getSkill } from '../shared/data/skills';
import { MAX_VOICES, pickVoiceToSteal, skillVolume } from '../client/src/audio/voices';
import { FX_BUDGET, allocateFx, fxAlpha } from '../client/src/fx/fxBudget';
import { decalColor, decalFill, decalVertices } from '../client/src/fx/groundDecal';
import { SKILL_FX } from '../client/src/fx/skillFx/defs';
import { PREDICTION_TIMEOUT, predictionOutcome } from '../client/src/fx/skillFx/prediction';
import { planTimeline } from '../client/src/fx/skillFx/timeline';
import { PHASE_LIMITS } from '../client/src/fx/skillFx/types';

vi.mock('../client/src/audio/audio', () => ({ audio: { cue: vi.fn() } }));

describe('phased skill FX', () => {
  it('khai báo đủ kỹ năng hiện có và chiêu quái', () => {
    expect(SKILLS).toHaveLength(90);
    expect(SKILLS.filter((skill) => !SKILL_FX.has(skill.id))).toEqual([]);
    for (const id of ['mon_melee', 'mon_ranged', 'mon_special', 'mon:hac_phong_vuong:special']) {
      expect(SKILL_FX.has(id)).toBe(true);
    }
    for (const skill of SKILLS) {
      const def = SKILL_FX.get(skill.id)!;
      expect(def.phases.release?.layers.length).toBeGreaterThan(0);
      expect(def.phases.impact?.layers.length).toBeGreaterThan(0);
      expect(def.phases.release?.body).toContain(skill.id);
    }
  });

  it('nén release và travel để impact không trễ hit quá 150 ms', () => {
    const def = SKILL_FX.get('lt_phi_kiem')!;
    const line = planTimeline({
      def,
      castTime: 0,
      cast: false,
      castAt: null,
      predictedAt: 10,
      useAt: 10.04,
      hitAt: 10.08,
      distance: 18,
    });
    expect(line.windup?.[1]! - line.windup?.[0]!).toBeGreaterThanOrEqual(PHASE_LIMITS.windupInstant[0]);
    expect(line.impact).toBeLessThanOrEqual(10.08 + PHASE_LIMITS.travelMaxLate + 1e-9);
    expect(line.lingerEnd).toBeGreaterThan(line.impact);
  });

  it('prediction xác nhận, bị từ chối hoặc timeout đúng 300 ms', () => {
    expect(predictionOutcome(1, 1.2, null, 1.2)).toBe('confirmed');
    expect(predictionOutcome(1, null, 1.1, 1.1)).toBe('cancel');
    expect(predictionOutcome(1, null, null, 1 + PREDICTION_TIMEOUT - 0.001)).toBe('pending');
    expect(predictionOutcome(1, null, null, 1 + PREDICTION_TIMEOUT)).toBe('cancel');
  });

  it('budget giữ giới hạn tổng, mỗi lần dùng và dynamic light', () => {
    const reqs = Array.from({ length: 30 }, (_, id) => ({
      id,
      rel: id < 4 ? ('self' as const) : ('other' as const),
      dist: id,
      particles: 500,
      wantsLight: true,
    }));
    const high = allocateFx(reqs, 'high');
    expect([...high.values()].reduce((sum, x) => sum + x.particles, 0)).toBeLessThanOrEqual(FX_BUDGET.high.total);
    expect([...high.values()].every((x) => x.particles <= FX_BUDGET.high.perUse)).toBe(true);
    expect([...high.values()].filter((x) => x.light)).toHaveLength(FX_BUDGET.high.lights);
    expect([...allocateFx(reqs, 'low').values()].some((x) => x.light)).toBe(false);
    expect(fxAlpha('other', 'minimal', false)).toBe(0.15);
    expect(fxAlpha('other', 'minimal', true)).toBe(1);
  });

  it('decal bám Heightfield, fill clamp và màu cảnh báo đúng', () => {
    const data = decalVertices({ kind: 'circle', r: 5 }, 2, 3, 0, (x, z) => x * 0.1 + z * 0.2, 0.5);
    expect(data.pos.length).toBeGreaterThan(0);
    for (let i = 0; i < data.pos.length; i += 3) {
      expect(data.pos[i + 1]).toBeCloseTo(data.pos[i] * 0.1 + data.pos[i + 2] * 0.2 + 0.04, 5);
    }
    expect(decalFill(0, 10, 20)).toBe(0);
    expect(decalFill(15, 10, 20)).toBe(0.5);
    expect(decalFill(30, 10, 20)).toBe(1);
    expect(decalColor(true, 0x123456)).toBe(0xff5a2a);
  });

  it('VoicePool cắt voice ưu tiên thấp/cũ và tắt ngoài 60 m', () => {
    expect(MAX_VOICES).toBe(24);
    expect(pickVoiceToSteal([
      { priority: 1, startedAt: 5 },
      { priority: 0, startedAt: 4 },
      { priority: 0, startedAt: 2 },
    ], 1)).toBe(2);
    expect(pickVoiceToSteal([{ priority: 3, startedAt: 1 }], 2)).toBeNull();
    expect(skillVolume(60, 'self')).toBe(0);
    expect(skillVolume(30, 'other')).toBeCloseTo(0.125);
  });
});

describe('skill FX properties', () => {
  const relation = fc.constantFrom('self' as const,'targetsSelf' as const,'party' as const,'other' as const);
  it('74 keeps the timeline ordered and impact on time', () => {
    fc.assert(fc.property(fc.constantFrom(...SKILLS), fc.nat(100), fc.nat(500), (sk,distance,delay) => {
      const hitAt = 2 + delay / 1000;
      const t = planTimeline({def: SKILL_FX.get(sk.id)!, castTime: sk.castTime,
        cast: sk.castTime > 0, castAt: sk.castTime ? 2 - sk.castTime : null, predictedAt:null, useAt:2, hitAt, distance});
      const times = [...(t.windup ?? []), ...t.release, ...(t.travel ?? []), t.impact, t.lingerEnd];
      expect(times).toEqual([...times].sort((a,b)=>a-b));
      expect(t.impact).toBeLessThanOrEqual(hitAt + 0.150001);
    }));
  });

  it('75 confirms or cancels predictions and checks the resource before starting', () => {
    fc.assert(fc.property(fc.nat(500), ms => {
      const t = ms / 1000;
      expect(predictionOutcome(0,t,null,t)).toBe(ms <= 300 ? 'confirmed' : 'cancel');
      expect(predictionOutcome(0,null,t,t)).toBe('cancel');
      expect(predictionOutcome(0,null,null,t)).toBe(ms < 300 ? 'pending' : 'cancel');
    }));
    const skill = SKILLS.find(s => s.id === 'lt_van_kiem')!;
    expect(predictable(skill, {mp:100, cds:{}, gcd:0, st:[], resource:{name:'Kiếm Ý',max:5,value:2}})).toBe(false);
  });

  it('76 distinguishes damage and non-damage variants', () => {
    const kind = fc.constantFrom('dmg' as const,'heal' as const,'miss' as const,'absorb' as const,'immune' as const);
    fc.assert(fc.property(kind, fc.boolean(), (h,c) => {
      expect(impactKind(h,c)).toBe(h === 'dmg' ? c ? 'crit' : 'normal' : h);
    }));
  });

  it('77 changes tiers at levels 4, 7 and 10', () => {
    fc.assert(fc.property(fc.integer({min:1,max:15}), level => {
      expect(levelTier(level)).toBe([4,7,10].filter(n=>n<=level).length);
    }));
  });

  it('80 fills decals monotonically until detonation', () => {
    fc.assert(fc.property(fc.nat(500), fc.integer({min:1,max:300}), (t,dur) => {
      expect(decalFill(t,0,dur)).toBeCloseTo(Math.min(1,t/dur));
    }));
  });

  it('82 keeps hostile warnings visible', () => {
    fc.assert(fc.property(relation,fc.constantFrom('minimal' as const,'reduced' as const,'full' as const), (rel,q) => {
      expect(fxAlpha(rel,q,true)).toBe(1);
      const expected = q === 'full' || rel === 'self' || rel === 'targetsSelf' ? 1 :
        rel === 'party' ? 0.6 : q === 'minimal' ? 0.15 : 0.35;
      expect(fxAlpha(rel,q,false)).toBe(expected);
    }));
  });

  it('83 prioritizes self within particle and light budgets', () => {
    fc.assert(fc.property(fc.nat(60), fc.boolean(), (count,low) => {
      const q = low ? 'low' : 'high', b = FX_BUDGET[q];
      const reqs = Array.from({length:count+1}, (_,id)=>({id,rel:id===count?'self' as const:'other' as const,
        particles:500,dist:id,wantsLight:true}));
      const grants = allocateFx(reqs,q);
      expect(grants.get(count)?.particles).toBe(b.perUse);
      expect([...grants.values()].reduce((s,a)=>s+a.particles,0)).toBeLessThanOrEqual(b.total);
      expect([...grants.values()].filter(a=>a.light).length).toBeLessThanOrEqual(b.lights);
    }));
  });

  it('84 keeps core layers at low detail without lights or distortion', () => {
    fc.assert(fc.property(fc.nat(10), n => {
      const low = fxScale(levelTier(n),'low',1);
      expect(low.particles).toBeGreaterThan(0);
      expect(low.particles).toBeCloseTo(fxScale(levelTier(n),'high',1).particles * 0.45);
      expect(low.light || low.distort).toBe(false);
    }));
  });

  it('85 steals the oldest lowest priority voice and silences far sounds', () => {
    fc.assert(fc.property(relation, fc.array(fc.nat(3),{minLength:1}), fc.nat(100), (rel, priorities, extra) => {
      expect(skillVolume(60+extra,rel)).toBe(0);
      const voices = priorities.map((priority,startedAt)=>({priority,startedAt}));
      expect(pickVoiceToSteal(voices,3)).toBe(priorities.indexOf(Math.min(...priorities)));
    }));
  });
});

it('interrupt fades windup handles and stops the voice once', async () => {
  const { SkillFxPlayer } = await import('../client/src/fx/skillFxPlayer');
  const { audio } = await import('../client/src/audio/audio');
  const stop = vi.fn(), stopVoice = vi.fn();
  const spy = vi.spyOn(audio,'cue').mockReturnValue({id:'test', stopped:false, fade:vi.fn(), stop:stopVoice});
  try {
    const fx = {particles:0, count:0, layer:(_:unknown,build:()=>void)=>(build(),{stop}), chargeGather:vi.fn(), fizzle:vi.fn()};
    const player = new SkillFxPlayer({fx:fx as unknown as import('../client/src/fx/effects').FxManager,
      hf:getHeightfield(),scene:new Scene(),selfId:1,viewOf:()=>undefined,
      quality:()=>'high', othersFx:()=>'full', partyHas:()=>false});
    player.onCast({k:'cast',s:1,sk:'bt_xuan_phong',end:100,x:0,z:0},0);
    player.onInterrupt(1,0.1);
    player.onInterrupt(1,0.2);
    expect(stop).toHaveBeenCalledWith(0.2);
    expect(stopVoice).toHaveBeenCalledTimes(1);
  } finally { spy.mockRestore(); }
});

describe('Dao skill effects', () => {
  it('gives each path a distinct release color and a single rank 10 accent', async () => {
    const { phaseLayers } = await import('../client/src/fx/skillFx/variants');
    const palettes = new Map<string, number>();
    for (const skill of SKILLS.filter(s => s.daoId)) {
      const def = SKILL_FX.get(skill.id)!;
      const release = phaseLayers(def, 'release', 10, skill.daoId!);
      expect(release.filter(l => l.builder === 'tierCrown')).toHaveLength(1);
      expect(phaseLayers(def, 'release', 9, skill.daoId!).some(l => l.builder === 'tierCrown')).toBe(false);
      expect(typeof release[0].color).toBe('number');
      palettes.set(skill.daoId!, Number(release[0].color));
    }
    expect(new Set(palettes.values()).size).toBe(18);
  });

  it.each([
    ['kiem_tran_6', 'swordRing', true],
    ['bat_dong_7', 'bell', true],
    ['thien_dien_7', 'shield', true],
    ['hoi_xuan_7', 'healLotus', false],
    ['van_doc_7', 'soulCircle', true],
    ['lien_hoan_8', 'xSlash', true],
  ] as const)('anchors %s at its gameplay center', async (id, method, targetsOther) => {
    const { FxManager } = await import('../client/src/fx/effects');
    const calls = { [method]: vi.fn(), runeCircle: vi.fn() };
    const source = () => new Vector3(1, 23, 5);
    const target = () => new Vector3(6, 28, 7);
    const sk = getSkill(id)!;
    FxManager.prototype.playSkill.call(calls as unknown as InstanceType<typeof FxManager>,
      id, sk.sectId, sk.fx, 0xffffff, source, targetsOther ? target : null, 0, sk.radius);
    expect(calls[method].mock.calls[0][0]()).toEqual(targetsOther ? target() : source());
    if (id === 'hoi_xuan_7') expect(calls[method].mock.calls[0][1]).toBe(sk.radius);
  });
});
