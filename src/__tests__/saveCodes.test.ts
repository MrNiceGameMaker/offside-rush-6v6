import { describe, expect, it, vi } from 'vitest';
import { buildFull28ClubCup, createNewCareer, migrateCareerSave } from '../career/careerEngine';
import { decodeCareerSave, encodeCareerSave } from '../career/saveCodes';
import type { CareerState } from '../career/types';

describe('career save codes', () => {
  it('round-trips a Unicode player, progress and a pending tournament without browser storage', async () => {
    const career = createNewCareer('חלוץ ⚽');
    career.cupMatch = buildFull28ClubCup(career, 17);
    career.coins = 846_000;
    career.academy.medals = ['burst', 'roulette'];
    career.ownedItemIds.push('boot_neon_cyan');
    career.profile.bootColor = '#22d3ee';
    const code = await encodeCareerSave(career);
    expect(code).toMatch(/^OR6V6-1\.g\.[A-Za-z0-9_-]+$/);
    expect(code.length).toBeLessThan(JSON.stringify(career).length);
    expect(await decodeCareerSave(` \n${code.slice(0, 25)}\n${code.slice(25)}  `)).toEqual(career);
  });

  it('rejects damaged, incompatible and incomplete codes', async () => {
    const career = createNewCareer();
    const code = await encodeCareerSave(career);
    await expect(decodeCareerSave(code.slice(0, -16))).rejects.toThrow('incomplete or damaged');
    await expect(decodeCareerSave(code.replace('OR6V6-1.', 'OR6V6-9.'))).rejects.toThrow('different version');
    await expect(decodeCareerSave(await encodeCareerSave({ ...career, saveVersion: 0 }))).rejects.toThrow('different version');
    const incomplete = { ...career, leagues: { div1: {} } } as unknown as CareerState;
    await expect(decodeCareerSave(await encodeCareerSave(incomplete))).rejects.toThrow('complete career');
  });

  it('accepts the plain format and migrates earlier saves from the same career version', async () => {
    const old = createNewCareer();
    Reflect.deleteProperty(old, 'academy');
    Reflect.deleteProperty(old, 'championsLeague');
    vi.stubGlobal('CompressionStream', undefined);
    try {
      const code = await encodeCareerSave(old);
      expect(code).toMatch(/^OR6V6-1\.j\./);
      expect(await decodeCareerSave(code)).toEqual(migrateCareerSave(structuredClone(old)));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('preserves the recorded salary and balance from late-career saves with very large earnings', async () => {
    const career = createNewCareer();
    career.wage = 52_308_737_860_918_984;
    career.coins = 2 ** 61;
    expect(await decodeCareerSave(await encodeCareerSave(career))).toEqual(career);
  });
});
