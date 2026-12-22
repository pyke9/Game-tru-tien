import fc from 'fast-check';
import { pickTransition, transitionProgress, TRANSITION_DUR, flyWeaponBezier } from '../client/src/entities/motion/transitions';
import { describe, it, expect } from 'vitest';
import { nextFidget, SECT_IDLE, NPC_IDLE } from '../client/src/entities/motion/idle';
import { stanceAt, weaponHold } from '../client/src/entities/motion/stance';
import { lookAngles, LOOK, pickLookTarget, stepAngle } from '../client/src/entities/motion/lookAt';
import { createTorsoState, torsoTwist, TORSO_MAX } from '../client/src/entities/motion/torso';
import { footPosition, MOTION_TIERS, solveFeet } from '../client/src/entities/motion/footIk';

const unit = fc.integer({ min: 0, max: 1000 }).map(n => n / 1000);

describe('Layered motion', () => {
  it('66 schedules deterministic fidgets', () => {
    fc.assert(fc.property(fc.integer(), fc.nat(), fc.integer({ min: 3, max: 20 }), (seed, k, n) => {
      const a = nextFidget(seed, k, n);
      expect(a).toEqual(nextFidget(seed, k, n));
      expect(a.wait >= 8 && a.wait <= 15 && a.index >= 0 && a.index < n).toBe(true);
    }));
  });
  it('covers all sects and NPC poses', () => {
    expect(Object.keys(SECT_IDLE)).toHaveLength(6);
    for (const s of Object.values(SECT_IDLE)) {
      expect(s.base(1)).toBeDefined();
      expect(s.fidgets.length).toBeGreaterThanOrEqual(3);
    }
    expect(Object.keys(NPC_IDLE)).toHaveLength(5);
    for (const idle of Object.values(NPC_IDLE)) expect(idle(1)).toBeDefined();
  });
  it('67 holds stance then sheathes', () => {
    fc.assert(fc.property(unit, fc.boolean(), (u, combat) => {
      const t = u * 10;
      const s = stanceAt(t, 0, combat);
      expect(s.stance).toBe(combat || t <= 6);
      expect(s.sheathing).toBeCloseTo(combat ? 0 : Math.min(1, Math.max(0, (t - 6) / 0.4)));
      expect(weaponHold(s, true)).toBe('fly');
    }));
  });
  it('68 prioritizes target, dialogue and nearby avatar and limits rotation', () => {
    fc.assert(fc.property(unit, unit, fc.boolean(), (u,v,dialog) => {
      const self = { x: 0, y: 0, z: 0 };
      const target = { ...self, x: 20 * u };
      const npcDialog = dialog ? self : null;
      const nearestAvatar = { ...self, z: 8 * v };
      expect(pickLookTarget({ self, forwardYaw: 0, target, npcDialog, nearestAvatar }))
        .toBe(u <= 0.75 ? target : npcDialog ?? (v <= 0.5 ? nearestAvatar : null));
      const a = lookAngles(0, self, { x: u - 0.5, y: v - 0.5, z: 0.1 });
      for (const k of ['headYaw','headPitch','eyeYaw','eyePitch'] as const) expect(Math.abs(a[k])).toBeLessThanOrEqual(LOOK[k]);
      const step = stepAngle(0, a.headYaw, 1 / 60);
      expect(Math.abs(step)).toBeLessThanOrEqual(LOOK.maxSpeed / 60);
      expect(Math.abs(step - a.headYaw)).toBeLessThanOrEqual(Math.abs(a.headYaw));
    }));
  });
  it('71 bounds torso twist without mutating input', () => {
    fc.assert(fc.property(unit, unit, (a,b) => {
      const state = createTorsoState();
      expect(Math.abs(torsoTwist(a * 6, b * 6, state, 0.016).chest)).toBeLessThanOrEqual(TORSO_MAX);
      expect(state.hipOffset).toBe(0);
    }));
  });
  it('72 plants only supporting feet and skips large steps', () => {
    fc.assert(fc.property(unit, unit, unit, fc.boolean(), (u,v,phase,standing) => {
      const groundL = u * 1.2 - 0.6, groundR = 0;
      const thigh = 0.38 + v * 0.14, shin = thigh;
      const pelvis = {x: 0, y: 2 * thigh + Math.min(groundL, groundR), z: 0};
      const res = solveFeet({ pelvis, leftFoot: pelvis, rightFoot: pelvis, groundL, groundR, thigh, shin, forwardYaw: 0, phase, standing });
      expect(res.pelvisDrop).toBeLessThanOrEqual(0.35);
      for (const [leg, height, contact] of [[res.left, groundL, phase < 0.5], [res.right, groundR, phase >= 0.5]] as const) {
        expect(!!leg).toBe(Math.abs(groundL) <= 0.5 && (standing || contact));
        if (leg) {
          const foot = footPosition({...pelvis, y: pelvis.y - res.pelvisDrop}, leg, thigh, shin);
          expect(Math.abs(foot.y - height)).toBeLessThanOrEqual(0.03);
        }
      }
    }));
  });
  it('keeps only essential layers at reduced detail', () => {
    for (const k of ['basePose','stance','transitions','expression','fidget','footIk','lookAt'] as const) {
      expect(MOTION_TIERS.full[k]).toBe(true);
      expect(MOTION_TIERS.reduced[k]).toBe(['basePose','stance','transitions'].includes(k));
    }
  });
  it('73 selects clips and progresses monotonically', () => {
    const ride = fc.constantFrom('walk' as const, 'mount' as const, 'fly' as const);
    fc.assert(fc.property(ride, ride, fc.boolean(), unit, (a,b,forced,u) => {
      const tr = pickTransition(a,b,forced);
      const expected: Record<string,string> = {walkmount:'mountOn', mountwalk:forced?'mountOffFast':'mountOff', walkfly:'flyOn', flywalk:'flyOff'};
      expect(tr).toBe(expected[a+b] ?? null);
      if (!tr) return;
      const d = TRANSITION_DUR[tr];
      expect(transitionProgress(tr, 0)).toBe(0);
      expect(transitionProgress(tr, d)).toBe(1);
      expect(transitionProgress(tr, d*u)).toBeLessThanOrEqual(transitionProgress(tr, d*u + 0.01));
      expect(flyWeaponBezier([0,1,0],[1,2,0],[0,0,0],u)[0]).toBeCloseTo(2*u*(1-u));
    }));
  });
});
