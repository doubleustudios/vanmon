import { text } from '../kit/parts.ts';
import type { Screen } from '../kit/screens.ts';
import type { SpeciesDef } from '../logic/creatures.ts';
import type { MapDef } from '../logic/map.ts';
import { creaturePicture } from './pictures.ts';
import { words } from './words.ts';

/** Who just peeked out of the grass. */
export function wildCard(creature: SpeciesDef, readAloud: (words: () => string) => HTMLElement): HTMLElement {
  const says = words.wildPeeks(creature.name);
  const card = document.createElement('div');
  card.className = 'place-card';
  card.setAttribute('role', 'status');
  card.append(creaturePicture(creature), text('p', says), readAloud(() => says));
  return card;
}

export interface WalkScreen extends Screen {
  /** Shows a card at the bottom. Whoever tells it takes it away again. */
  tell(news: HTMLElement): void;
}

/** What is over the world while walking: who is with you, and where you are. */
export function walkScreen(options: {
  buddy: SpeciesDef;
  place: MapDef;
  /** Says that the game is not being kept, when that is so. */
  note: HTMLElement;
  readAloud: (words: () => string) => HTMLElement;
  onShown?: () => void;
}): WalkScreen {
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
  const bottom = document.createElement('div');
  bottom.className = 'walk-bottom';
  bottom.append(options.note);
  element.append(card, bottom);
  return { element, onShown: options.onShown, tell: (news) => bottom.prepend(news) };
}
