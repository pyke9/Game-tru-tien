import * as THREE from 'three';
import type { Heightfield } from '../../../shared/terrain';
import { buildAltar } from './altar';
import { Ambient } from './ambient';
import { buildSanctuary, setNightLights } from './architecture';
import { GrassField } from './grass';
import { GFX, type GfxPreset } from './gfx';
import { mergeStatic } from './mergeStatic';
import { globalUniforms } from './shared';
import { SKY, SUN_DIR, applySkyState, setMountainStorm, createDistantMountains, createSkyDome } from './sky';
import type { SkyState } from './skyState';
import { createTerrain, setTerrainQuality, terrainWeatherUniforms } from './terrain';
import { createWater, type WaterRenderer } from './water';
import { WaterfallRenderer } from './waterfall';
import { createRocks } from './rocks';
import { ROCK_COLLIDE_HEIGHT, decorativeRocks } from '../../../shared/structures';
import { Vegetation } from './vegetation';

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
  readonly sun: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private mountains: THREE.Group;
  private grass: GrassField;
  private flowers: GrassField;
  private vegetation: Vegetation;
  private ambient: Ambient;
  private fill=new THREE.DirectionalLight(0xc2dbff,.2);
  private hemi: THREE.HemisphereLight;
  private scene: THREE.Scene;
  readonly terrain: THREE.Mesh;
  private rocks: ReturnType<typeof createRocks>;
  readonly water: WaterRenderer;
  readonly waterfalls: WaterfallRenderer;
  private sunDir = SUN_DIR.clone();

  constructor(scene: THREE.Scene, hf: Heightfield) {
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
    this.flowers = new GrassField(hf, 6000, 70, 'flower');
    scene.add(this.grass.mesh, this.flowers.mesh);
    this.vegetation = new Vegetation(hf);
    scene.add(this.vegetation.group);
    const sanctuary = buildSanctuary(hf);
    mergeStatic(sanctuary.group);
    scene.add(sanctuary.group);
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
  }

  update(time: number, camPos: THREE.Vector3, playerPos: THREE.Vector3, sky?: SkyState): void {
    globalUniforms.uTime.value = time;
    // Gió đổi hướng / cường độ chậm theo thời gian.
    const a = 0.6 + Math.sin(time * 0.05) * 0.5;
    globalUniforms.uWind.value.set(Math.cos(a), Math.sin(a), 0.8 + Math.sin(time * 0.31) * 0.25 + Math.sin(time * 1.7) * 0.08);
    if (sky) {
      this.sunDir.set(sky.sunDir.x, sky.sunDir.y, sky.sunDir.z);
      this.sun.intensity = sky.sunIntensity * 2.6;
      this.hemi.intensity = sky.ambient * 2.18;
      this.fill.intensity=sky.ambient*.46;
      applySkyState(this.sky, sky);
      setMountainStorm(sky.storm ?? 0);
      this.scene.background = new THREE.Color(sky.fog);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(sky.fog);
        this.scene.fog.density = sky.fogDensity > 0 ? sky.fogDensity : 0.0021;
      }
      setNightLights(sky.nightLights);
      // Mặt nước phản chiếu màu trời / mặt trăng theo SkyState (7.3); mưa làm tăng độ nhám.
      this.water.setSky(sky, terrainWetness());
    }
    this.vegetation.updateVisible(camPos, playerPos);
    this.rocks.update(camPos, playerPos);
    this.waterfalls.update(time);
    this.ambient.update(playerPos, time);
    void camPos;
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
