import * as THREE from 'three';
import type { WeatherState } from '../../../shared/gameClock';
import { mulberry32 } from '../../../shared/rng';
import { audio } from '../audio/audio';
import type { GfxQuality } from './environment';
import { terrainWeatherUniforms } from './terrain';
import { particleBudget, weatherBlend } from './weatherState';

const MAX_RAIN = 1200;
const MAX_SNOW = 800;

/** Renderer mưa/tuyết camera-relative, trộn Weather State trong 30 giây. */
export class WeatherRenderer {
  private rain: THREE.LineSegments;
  private snow: THREE.Points;
  private rainPos = new Float32Array(MAX_RAIN * 6);
  private snowPos = new Float32Array(MAX_SNOW * 3);
  private target: WeatherState;
  private previous: WeatherState;
  private blendAge = 30;
  private rainCount = 0;
  private snowCount = 0;
  private rng = mulberry32(0x715ea7);

  constructor(private scene: THREE.Scene, initial: WeatherState) {
    this.target = initial;
    this.previous = initial;

    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    rainGeo.setDrawRange(0, 0);
    this.rain = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: 0x9fc8e8, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 5;

    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3));
    snowGeo.setDrawRange(0, 0);
    this.snow = new THREE.Points(
      snowGeo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    this.snow.frustumCulled = false;
    this.snow.renderOrder = 5;
    scene.add(this.rain, this.snow);
    this.seedParticles();
  }

  setTarget(weather: WeatherState): void {
    if (weather.kind === this.target.kind && weather.startMs === this.target.startMs && weather.intensity === this.target.intensity) return;
    this.previous = this.target;
    this.target = weather;
    this.blendAge = 0;
  }

  get particleCount(): number {
    return this.rainCount + this.snowCount;
  }

  get state(): WeatherState {
    return this.target;
  }

  update(dt: number, camera: THREE.Vector3, sheltered: boolean, quality: GfxQuality): void {
    this.blendAge += Math.max(0, dt);
    const blend = weatherBlend(this.blendAge);
    const oldRain = this.previous.kind === 'rain' ? this.previous.intensity * (1 - blend) : 0;
    const newRain = this.target.kind === 'rain' ? this.target.intensity * blend : 0;
    const oldSnow = this.previous.kind === 'snow' ? this.previous.intensity * (1 - blend) : 0;
    const newSnow = this.target.kind === 'snow' ? this.target.intensity * blend : 0;
    const rainIntensity = sheltered ? 0 : Math.max(oldRain, newRain);
    const snowIntensity = sheltered ? 0 : Math.max(oldSnow, newSnow);
    this.rainCount = particleBudget('rain', rainIntensity, quality);
    this.snowCount = particleBudget('snow', snowIntensity, quality);
    this.rain.geometry.setDrawRange(0, this.rainCount * 2);
    this.snow.geometry.setDrawRange(0, this.snowCount);
    this.rain.position.set(camera.x, camera.y, camera.z);
    this.snow.position.set(camera.x, camera.y, camera.z);
    this.stepRain(dt);
    this.stepSnow(dt);

    const wet = quality === 'high' ? rainIntensity : 0;
    terrainWeatherUniforms.uWetness.value = wet;
    terrainWeatherUniforms.uRainRipples.value = quality === 'high' ? rainIntensity : 0;
    terrainWeatherUniforms.uSnowCover.value = snowIntensity;
    audio.setRain(rainIntensity, sheltered);
  }

  dispose(): void {
    audio.setRain(0);
    this.scene.remove(this.rain, this.snow);
    this.rain.geometry.dispose();
    (this.rain.material as THREE.Material).dispose();
    this.snow.geometry.dispose();
    (this.snow.material as THREE.Material).dispose();
  }

  private seedParticles(): void {
    for (let i = 0; i < MAX_RAIN; i++) this.resetRain(i, true);
    for (let i = 0; i < MAX_SNOW; i++) this.resetSnow(i, true);
    (this.rain.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.snow.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private resetRain(i: number, randomY: boolean): void {
    const x = (this.rng() - 0.5) * 40;
    const y = randomY ? this.rng() * 24 - 5 : 18 + this.rng() * 6;
    const z = (this.rng() - 0.5) * 40;
    const k = i * 6;
    this.rainPos.set([x, y, z, x + 0.12, y - 1.2, z + 0.05], k);
  }

  private resetSnow(i: number, randomY: boolean): void {
    const k = i * 3;
    this.snowPos[k] = (this.rng() - 0.5) * 40;
    this.snowPos[k + 1] = randomY ? this.rng() * 22 - 4 : 18 + this.rng() * 4;
    this.snowPos[k + 2] = (this.rng() - 0.5) * 40;
  }

  private stepRain(dt: number): void {
    for (let i = 0; i < this.rainCount; i++) {
      const k = i * 6;
      const drop = dt * 24;
      this.rainPos[k + 1] -= drop;
      this.rainPos[k + 4] -= drop;
      if (this.rainPos[k + 1] < -5) this.resetRain(i, false);
    }
    (this.rain.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private stepSnow(dt: number): void {
    for (let i = 0; i < this.snowCount; i++) {
      const k = i * 3;
      this.snowPos[k] += Math.sin(this.snowPos[k + 1] * 0.7) * dt * 0.3;
      this.snowPos[k + 1] -= dt * 1.6;
      if (this.snowPos[k + 1] < -4) this.resetSnow(i, false);
    }
    (this.snow.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}
