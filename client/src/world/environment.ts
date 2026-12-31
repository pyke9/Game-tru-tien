import * as THREE from 'three';
import type { Heightfield } from '../../../shared/terrain';
import { buildAltar } from './altar';
import { Ambient } from './ambient';
import { buildSanctuary, setNightLights } from './architecture';
import { createBuildings } from './buildings';
import { Landmarks } from './landmarks';
import { GrassField } from './grass';
import { GFX, type GfxPreset } from './gfx';
import { mergeStatic } from './mergeStatic';
import { sceneWind } from '../entities/windState';
import { globalUniforms, groundLight, nightLevel, seeHeight, seeThroughCopy } from './shared';
import { SKY, SUN_DIR, applySkyState, setMountainStorm, createDistantMountains, createSkyDome } from './sky';
import type { SkyState } from './skyState';
import { ViewCull } from './viewCull';
import { createTerrain, setTerrainQuality, thinTerrain, terrainWeatherUniforms } from './terrain';
import { createWater, type WaterRenderer } from './water';
import { WaterfallRenderer } from './waterfall';
import { createRocks } from './rocks';
import { SerpentDen } from './serpentDen';
import { KoiPond } from './koiPond';
import { ROCK_COLLIDE_HEIGHT, decorativeRocks } from '../../../shared/structures';
import { Vegetation } from './vegetation';

/** Phần ánh sáng nền tăng thêm lúc nửa đêm. */
const NIGHT_LIFT = 0.8;
const DAY_SKY = new THREE.Color(0xbfd6ee);

export type GfxQuality = 'high' | 'low';

/** Độ ướt hiện tại của thời tiết (uniform dùng chung với terrain/weather). */
function terrainWetness(): number {
  return terrainWeatherUniforms.uWetness.value;
}

/**
 * Môi trường 3D: trời + mây, núi xa, ánh sáng, địa hình, nước, cỏ, cây, sơn môn, đảo bay, hạt bay.
 * Toàn bộ dựng bằng code (không asset ngoài).
 */
export class Environment {
  /** Đèn đang thắp (từ chạng vạng tới rạng sáng). */
  night = false;
  readonly sun: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private mountains: THREE.Group;
  private grass: GrassField;
  private flowers: GrassField;
  private vegetation: Vegetation;
  private ambient: Ambient;
  private landmarks: Landmarks;
  private den: SerpentDen;
  private pond: KoiPond;
  private fill=new THREE.DirectionalLight(0xc2dbff,.2);
  private hemi: THREE.HemisphereLight;
  private scene: THREE.Scene;
  readonly terrain: THREE.Mesh;
  private rocks: ReturnType<typeof createRocks>;
  readonly water: WaterRenderer;
  readonly waterfalls: WaterfallRenderer;
  private sunDir = SUN_DIR.clone();
  private windTime = 0;
  private windPower = 0;

  constructor(scene: THREE.Scene, private hf: Heightfield) {
    this.scene = scene;
    scene.background = SKY.fog.clone();
    scene.fog = new THREE.FogExp2(SKY.fog.getHex(), 0.0021);

    this.sky = createSkyDome();
    this.mountains = createDistantMountains();
    scene.add(this.sky, this.mountains);

    this.hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5a5238, 0.9);
    this.fill.position.set(-3,2,-4);
    scene.add(this.hemi,this.fill);
    this.sun = new THREE.DirectionalLight(0xffe6c4, 3.0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -60;
    sc.right = sc.top = 60;
    sc.near = 1;
    sc.far = 500;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.5;
    scene.add(this.sun, this.sun.target);

    this.terrain = createTerrain(hf);
    scene.add(this.terrain, buildAltar(hf));
    this.water = createWater(hf);
    scene.add(this.water.mesh);
    this.waterfalls = new WaterfallRenderer();
    scene.add(this.waterfalls.group);
    this.rocks = createRocks(hf, decorativeRocks(hf), ROCK_COLLIDE_HEIGHT);
    scene.add(this.rocks.group);
    this.grass = new GrassField(hf, 90000, 70, 'grass');
    this.flowers = new GrassField(hf, 9000, 78, 'plant');
    scene.add(this.grass.mesh, this.flowers.mesh);
    this.vegetation = new Vegetation(hf);
    scene.add(this.vegetation.group);
    const sanctuary = buildSanctuary(hf);
    mergeStatic(sanctuary.group);
    scene.add(sanctuary.group);
    for (const b of createBuildings(hf)) {
      mergeStatic(b);
      seeThroughCopy(b);
      scene.add(b);
    }
    this.landmarks = new Landmarks(hf);
    scene.add(this.landmarks.group);
    this.den = new SerpentDen(hf);
    scene.add(this.den.group);
    this.pond = new KoiPond(hf);
    scene.add(this.pond.group);
    this.ambient = new Ambient(sanctuary.incense);
    scene.add(this.ambient.group);
  }

  /** Bóng đổ chỉ tính quanh người chơi: dời nguồn sáng theo vị trí nhân vật (bám lưới texel để bóng không rung). */
  follow(pos: THREE.Vector3): void {
    const texel = 120 / this.sun.shadow.mapSize.x;
    const sx = Math.round(pos.x / texel) * texel;
    const sz = Math.round(pos.z / texel) * texel;
    this.sun.position.set(sx + this.sunDir.x * 250, pos.y + this.sunDir.y * 250, sz + this.sunDir.z * 250);
    this.sun.target.position.set(sx, pos.y, sz);
    this.sky.position.copy(pos);
    this.mountains.position.set(pos.x * 0.6, 0, pos.z * 0.6);
    this.grass.setCenter(pos);
    this.flowers.setCenter(pos);
    globalUniforms.uPlayer.value.copy(pos);
    seeHeight.value = this.hf.heightAt(pos.x, pos.z);
  }

  private readonly cull = new ViewCull();

  update(time: number, camPos: THREE.Vector3, playerPos: THREE.Vector3, sky?: SkyState): void {
    globalUniforms.uTime.value = time;
    // Cây cỏ dùng chung hướng và sức gió với áo choàng, tóc: trời quang gió nhẹ, mưa gió mạnh.
    const dt = Math.min(0.1, Math.max(0, time - this.windTime));
    this.windTime = time;
    const wind = globalUniforms.uWind.value;
    const ease = 1 - Math.exp(-dt * 0.8);
    this.windPower += (sceneWind.strength - this.windPower) * ease;
    wind.set(sceneWind.dirX, sceneWind.dirZ, (0.3 + this.windPower * 1.8) * (1 + Math.sin(time * 0.31) * 0.2 + Math.sin(time * 1.7) * 0.06));
    globalUniforms.uGust.value.x += sceneWind.dirX * dt * (1.2 + this.windPower * 9);
    globalUniforms.uGust.value.y += sceneWind.dirZ * dt * (1.2 + this.windPower * 9);
    if (sky) {
      this.sunDir.set(sky.sunDir.x, sky.sunDir.y, sky.sunDir.z);
      this.sun.intensity = sky.sunIntensity * 2.6;
      const day = Math.min(1, sky.sunIntensity / 1.15);
      nightLevel.value = 1 - day;
      // Đêm nâng ánh sáng nền để người và quái áo tối vẫn tách khỏi cỏ.
      const lift = 1 + (1 - day) * NIGHT_LIFT;
      this.hemi.intensity = sky.ambient * 2.18 * lift;
      this.fill.intensity = sky.ambient * 0.46 * lift;
      applySkyState(this.sky, sky);
      // Cỏ tối theo giờ cùng mặt đất. Hai số chia là mức giữa trưa trong `skyState`.
      groundLight.sunDir.value.copy(this.sunDir);
      groundLight.sunColor.value.copy(SKY.sunColor).multiplyScalar(sky.sunIntensity / 1.15);
      this.ambient.setDaylight(day);
      groundLight.skyColor.value.setHex(0x86a0dc).lerp(DAY_SKY, day).multiplyScalar((sky.ambient / 0.35) * (0.88 + 0.12 * day));
      setMountainStorm(sky.storm ?? 0);
      this.scene.background = new THREE.Color(sky.fog);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(sky.fog);
        this.scene.fog.density = sky.fogDensity > 0 ? sky.fogDensity : 0.0021;
      }
      this.night = sky.nightLights;
      setNightLights(sky.nightLights);
      this.landmarks.setNight(sky.nightLights);
      this.den.setNight(sky.nightLights);
      // Mặt nước phản chiếu màu trời / mặt trăng theo SkyState (7.3); mưa làm tăng độ nhám.
      this.water.setSky(sky, terrainWetness());
    }
    this.waterfalls.update(time);
    this.den.update(playerPos);
    this.pond.update(playerPos, time);
    this.ambient.update(playerPos, time);
    void camPos;
  }

  /** Gọi ngay trước khi vẽ, sau khi camera đã yên vị: chọn cây, đá và độ dày lưới đất cho khung nhìn này. */
  frame(camera: THREE.PerspectiveCamera, playerPos: THREE.Vector3): void {
    const moved = this.cull.follow(camera);
    this.vegetation.updateVisible(this.cull, moved, playerPos);
    this.rocks.update(this.cull, moved, playerPos);
    if (moved) thinTerrain(this.terrain, camera.position);
  }

  /** Cỏ rạp quanh chân những con quái gần người chơi nhất; ra xa thì vùng rạp co dần rồi hết. */
  treadGrass(beasts: Iterable<{ x: number; z: number; r: number }>, near: THREE.Vector3): void {
    const by = [...beasts].map((b) => ({ ...b, d: Math.hypot(b.x - near.x, b.z - near.z) })).sort((a, b) => a.d - b.d);
    globalUniforms.uBeasts.value.forEach((v, i) => {
      const b = by[i];
      if (b) v.set(b.x, b.z, b.r * (1 - THREE.MathUtils.smoothstep(b.d, 24, 32)));
      else v.z = 0;
    });
  }

  setQuality(preset: GfxPreset): void {
    const g = GFX[preset];
    const q = g.base;
    const high = q === 'high';
    this.grass.setDensity(g.grass);
    this.flowers.setDensity(g.grass);
    this.vegetation.setRange(g.trees, g.treeShadows);
    this.ambient.setParticles(high);
    setTerrainQuality(this.terrain, q);
    this.water.setQuality(q);
    this.waterfalls.setQuality(q);
    // Đá lớn chỉ đổ bóng ở mức Cao (mỗi kiểu đá là một InstancedMesh riêng).
    this.rocks.group.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) o.castShadow = high && o.userData.tallRock === true;
    });
    const size = g.shadowSize;
    if (size && this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }
}
