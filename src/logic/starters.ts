// The buddies offered at the start: the first creature of each type that has one.
// Prize-only creatures ("wild": false) and rare ones ("rare": true, the shinies) are
// never offered, so a type that has only such creatures has no buddy yet.

import { CREATURE_TYPES, type CreatureData, type SpeciesDef } from './creatures.ts';

export function pickStarters(data: CreatureData): SpeciesDef[] {
  return CREATURE_TYPES.flatMap((type) => data.species.find((s) => s.type === type && s.wild !== false && s.rare !== true) ?? []);
}
