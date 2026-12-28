import { validateCreatureData } from '../logic/creatures.ts';
import creatures from './creatures.json';

/** Every creature and move. A mistake in creatures.json stops the tests. */
export const CREATURES = validateCreatureData(creatures);
