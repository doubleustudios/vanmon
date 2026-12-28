import { text } from '../kit/parts.ts';
import type { Screen } from '../kit/screens.ts';
import type { SpeciesDef } from '../logic/creatures.ts';
import type { MapDef } from '../logic/map.ts';
import { creaturePicture } from './pictures.ts';
import { words } from './words.ts';

/** What is over the world while walking: who is with you, and where you are. */
export function walkScreen(options: {
  buddy: SpeciesDef;
  place: MapDef;
  /** Says that the game is not being kept, when that is so. */
  note: HTMLElement;
  readAloud: (words: () => string) => HTMLElement;
  onShown?: () => void;
}): Screen {
  const { buddy, place, readAloud } = options;
  const card = document.createElement('div');
  card.className = 'place-card';
  card.append(
    creaturePicture(buddy),
    text('p', [place.icon, place.name].filter(Boolean).join(' ')),
    readAloud(() => words.youAreHere(place.name, buddy.name)),
  );
  const element = document.createElement('section');
  element.className = 'walk-screen';
  element.append(card, options.note);
  return { element, onShown: options.onShown };
}
