import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { place } from '../client/src/audio/spatial';
import { pickVoiceToSteal, skillVolume, THREAT_PRIORITY } from '../client/src/audio/voices';
import { TelegraphRenderer } from '../client/src/fx/telegraphRenderer';
import { screenAngle } from '../client/src/ui/dangerCue';
import { getHeightfield } from '../shared/terrain';

const { threat } = vi.hoisted(() => ({ threat: vi.fn() }));
vi.mock('../client/src/audio/audio', () => ({ audio: { threat } }));

/** Camera ở góc `yaw` nhìn về nhân vật ở gốc: cùng công thức với `OrbitCamera`. */
function onScreen(x: number, z: number, yaw: number) {
  const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  cam.position.set(Math.sin(yaw) * 8, 4, Math.cos(yaw) * 8);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  return new THREE.Vector3(x, 0, z).applyMatrix4(cam.matrixWorldInverse);
}

describe('E6 · Hướng và khoảng cách của tiếng', () => {
  it('bên phải màn hình là tai phải ở mọi góc camera; sau lưng thì đục', () => {
    for (let k = 0; k < 16; k++) for (let j = 0; j < 12; j++) {
      const yaw = (k / 16) * Math.PI * 2;
      const a = (j / 12) * Math.PI * 2 + 0.1;
      const [x, z] = [Math.sin(a) * 7, Math.cos(a) * 7];
      const p = place({ x, z }, { x: 0, z: 0, yaw });
      expect(p.pan).toBeCloseTo((onScreen(x, z, yaw).x / 7) * 0.9, 5);
      const ahead = -(x * Math.sin(yaw) + z * Math.cos(yaw)) / 7;
      expect(p.behind).toBeCloseTo(Math.max(0, -ahead), 5);
      expect(Math.sin(screenAngle({ x, z }, { x: 0, z: 0 }, yaw))).toBeCloseTo(p.pan / 0.9, 5);
      expect(Math.cos(screenAngle({ x, z }, { x: 0, z: 0 }, yaw))).toBeCloseTo(ahead, 5);
    }
  });

  it('địch đi xuyên qua mình không làm tiếng nhảy tai', () => {
    let last = place({ x: -4, z: 0 }, { x: 0, z: 0, yaw: 0 }).pan;
    for (let x = -4; x <= 4; x += 0.1) {
      const { pan } = place({ x, z: 0 }, { x: 0, z: 0, yaw: 0 });
      expect(Math.abs(pan - last)).toBeLessThan(0.05);
      last = pan;
    }
  });

  it('càng xa càng nhỏ, hết ở 60 m; tiếng báo đòn không bị chiêu nào giành chỗ', () => {
    for (let d = 1; d <= 60; d++) expect(skillVolume(d, 'targetsSelf')).toBeLessThan(skillVolume(d - 1, 'targetsSelf'));
    expect(skillVolume(60, 'targetsSelf')).toBe(0);
    const busy = [{ priority: THREAT_PRIORITY, startedAt: 0 }, { priority: 3, startedAt: 1 }];
    expect(pickVoiceToSteal(busy, 3)).toBe(1);
    expect(pickVoiceToSteal([busy[0]], 3)).toBeNull();
  });
});

describe('E6, E7 · Báo đòn bằng tiếng và bằng hình', () => {
  let now = 0;
  const stop = vi.fn();
  const make = () => new TelegraphRenderer(new THREE.Scene(), getHeightfield(), () => now, () => undefined);
  const tg = { k: 'tg', s: 7, sk: 'mon_special', sh: 'circle', x: 0, z: 0, yaw: 0, r: 4, at: 1200 } as const;
  beforeEach(() => {
    now = 0;
    stop.mockReset();
    threat.mockReset().mockReturnValue({ stop });
  });

  it('có tiếng ngay lúc quái bắt đầu gồng, dài đúng tới lúc đòn ra', () => {
    make().show(tg);
    expect(threat).toHaveBeenCalledTimes(1);
    expect(threat.mock.calls[0][0]).toBe('zone');
    expect(threat.mock.calls[0][2]).toBeCloseTo(1.2);
  });

  it('bị ngắt thì tắt tiếng; đòn đã ra thì để tiếng tự hết', () => {
    const r = make();
    r.show(tg);
    now = 500;
    r.cancel(7);
    expect(stop).toHaveBeenCalledTimes(1);
    r.show({ ...tg, at: 1000 });
    now = 1000;
    r.release(7, 0);
    now = 1400;
    r.update();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('không cần tiếng: vòng báo cạn đều và hết đúng lúc đòn ra, chỉ hiện khi đứng trong vùng', () => {
    threat.mockReturnValue(null);
    const r = make();
    r.show(tg);
    const inside = { x: 1, z: 1 };
    for (now = 0; now < 1200; now += 100) {
      expect(r.threat(inside)!.left).toBeCloseTo(1 - now / 1200);
      expect(r.threat({ x: 9, z: 0 })).toBeNull();
    }
    now = 1200;
    expect(r.threat(inside)).toBeNull();
    now = 300;
    r.show({ ...tg, s: 8, x: 2, at: 700 });
    expect(r.threat(inside)!.x).toBe(2);
  });
});
