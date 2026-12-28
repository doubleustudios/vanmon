import { describe, expect, it } from 'vitest';
import { pickStarters } from './starters.ts';
import { validateCreatureData } from './creatures.ts';
import shipped from '../../public/data/creatures.json';

describe('pickStarters', () => {
  it('offers the first fire, water and leaf creature, in that order', () => {
    const data = validateCreatureData(shipped);
    const sp = (id: string, type: string) => ({ ...data.species[0]!, id, type: type as 'fire' });
    const mixed = { ...data, species: [sp('w1', 'water'), sp('l1', 'leaf'), sp('f1', 'fire'), sp('f2', 'fire'), sp('w2', 'water')] };
    expect(pickStarters(mixed).map((s) => s.id)).toEqual(['f1', 'w1', 'l1']);
  });

  it('offers the first creature of a newer type after the first three, electric before rock and wind', () => {
    const data = validateCreatureData(shipped);
    const sp = (id: string, type: string) => ({ ...data.species[0]!, id, type: type as 'fire' });
    const mixed = { ...data, species: [sp('w1', 'wind'), sp('r1', 'rock'), sp('e1', 'electric'), sp('e2', 'electric'), sp('f1', 'fire'), sp('l1', 'leaf'), sp('a1', 'water')] };
    expect(pickStarters(mixed).map((s) => s.id)).toEqual(['f1', 'a1', 'l1', 'e1', 'r1', 'w1']);
  });

  // Starters are the first of each type in creatures.json that is not prize-only or rare, so new
  // creatures must go at the end. Every type has its starter now, one each.
  it('keeps the shipped starters as Emberpup, Puddlefin, Sproutle, Zappit, Rock Man and Blastwing', () => {
    expect(pickStarters(validateCreatureData(shipped)).map((s) => s.id)).toEqual(['emberpup', 'puddlefin', 'sproutle', 'zappit', 'rock-man', 'blastwing']);
  });

  it('never offers a prize-only (wild: false) creature', () => {
    const data = validateCreatureData(shipped);
    const sp = (id: string, wild?: boolean) => ({ ...data.species[0]!, id, type: 'fire' as const, wild });
    const prizeFirst = { ...data, species: [sp('prize', false), sp('f1'), sp('f2', true)] };
    expect(pickStarters(prizeFirst).map((s) => s.id)).toEqual(['f1']);
  });

  // A rare creature (a shiny) is a lucky find in the grass, never a buddy to start with.
  it('never offers a rare creature: the next one of its type that is not rare is offered instead', () => {
    const data = validateCreatureData(shipped);
    const sp = (id: string, type: string, rare?: boolean) => ({ ...data.species[0]!, id, type: type as 'fire', rare });
    const rareFirst = { ...data, species: [sp('shiny-f', 'fire', true), sp('f1', 'fire'), sp('w1', 'water', false), sp('shiny-w', 'water', true)] };
    expect(pickStarters(rareFirst).map((s) => s.id)).toEqual(['f1', 'w1']);
  });

  it('leaves out a type whose only creatures are rare', () => {
    const data = validateCreatureData(shipped);
    const sp = (id: string, type: string, rare?: boolean) => ({ ...data.species[0]!, id, type: type as 'fire', rare });
    const onlyRareRock = { ...data, species: [sp('f1', 'fire'), sp('shiny-r1', 'rock', true), sp('shiny-r2', 'rock', true)] };
    expect(pickStarters(onlyRareRock).map((s) => s.id)).toEqual(['f1']);
  });

  it('skips a type with no creatures', () => {
    const data = validateCreatureData(shipped);
    const noWater = { ...data, species: data.species.filter((s) => s.type !== 'water') };
    // No water creature: that type is left out, and the others keep their order.
    expect(pickStarters(noWater).map((s) => s.type)).toEqual(['fire', 'leaf', 'electric', 'rock', 'wind']);
  });
});
