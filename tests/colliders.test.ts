import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PLAZA_RADIUS, WATER_LEVEL, WORLD_SIZE } from '../shared/constants';
import { Heightfield, getHeightfield } from '../shared/terrain';
import { computeVegetationSpots, type VegetationSpecies } from '../shared/world/vegetationLayout';
import { PBT_PARAMS } from './arbitraries';

const SPECIES: VegetationSpecies[] = ['pine', 'broad', 'blossom', 'maple', 'bamboo', 'rock', 'bush'];

describe('vị trí cây', () => {
  // Feature: gameplay-polish-pre-deploy, Property 56: Client và server tính vị trí cây giống hệt nhau
  it('deterministic across repeated calls and independent heightfields', () => {
    // Compare the full production layout once, then sample smaller layouts on varied terrain.
    const hf = getHeightfield();
    expect(computeVegetationSpots(hf)).toEqual(computeVegetationSpots(hf));
    fc.assert(fc.property(fc.integer({ min: 0, max: 1000 }), phase => {
      const terrain = () => new Heightfield(32, WORLD_SIZE, (x, z) =>
        35 + 32 * Math.sin(x * 0.025 + phase) + 15 * Math.cos(z * 0.04));
      const client = computeVegetationSpots(terrain(), 512);
      const server = computeVegetationSpots(terrain(), 512);
      expect(server).toEqual(client);
    }), PBT_PARAMS);
  });

  it('stability with fixed seed 777', () => {
    const spots = computeVegetationSpots(getHeightfield());
    expect(spots.pine.slice(0, 2)).toEqual([
      { x: 111.58698966912925, y: 12.037313466169273, z: -265.1385502964258, s: 0.9354139242321253, rot: 4.351781389848242 },
      { x: 336.84362785331905, y: 11.087756433905579, z: 366.4891008641571, s: 0.8051821913570165, rot: 4.030255275440716 },
    ]);
    // 72: một cây hoa mọc xuyên công trình đã được bỏ.
    expect(spots.blossom.length).toBe(72);
    expect(spots.bamboo.length).toBe(260);
  });

  it('keeps vegetation off the center plaza and above sunken terrain', () => {
    const hf = getHeightfield();
    const spots = computeVegetationSpots(hf);
    for (const species of SPECIES) {
      for (const p of spots[species]) {
        expect(Math.hypot(p.x, p.z)).toBeGreaterThanOrEqual(PLAZA_RADIUS + 4);
        expect(p.y).toBeGreaterThanOrEqual(WATER_LEVEL + 1.2);
      }
    }
  });
});
