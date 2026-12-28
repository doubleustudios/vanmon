import { button, row, text } from '../kit/parts.ts';
import type { Screen } from '../kit/screens.ts';
import type { SpeciesDef } from '../logic/creatures.ts';
import { holdButton } from './hold-button.ts';
import { creaturePicture } from './pictures.ts';
import { words } from './words.ts';

export function titleScreen(options: {
  title: string;
  /** The creatures that bounce under the title. */
  creatures: readonly SpeciesDef[];
  /** Whether there is a game to carry on with. */
  hasGame: boolean;
  /** Says that the game is not being kept, when that is so. */
  note: HTMLElement;
  holdMs: number;
  readAloud: (words: () => string) => HTMLElement;
  /** Carries on with the game there is, or starts the first one. */
  onPlay: () => void;
  /** Starts over. */
  onNew: () => void;
}): Screen {
  const spoken = `${options.title}. ${words.titleHelp}`;
  const play = button({ label: words.play, kind: 'go', icon: 'play', onPress: options.onPlay });
  play.classList.add('play');

  const creatures = document.createElement('div');
  creatures.className = 'title-creatures';
  creatures.append(...options.creatures.map(creaturePicture));

  const element = document.createElement('section');
  element.className = 'title-screen';
  element.append(text('h1', options.title), creatures, row(options.readAloud(() => spoken), play));
  if (options.hasGame) {
    element.append(
      holdButton({ label: words.holdForNew, kind: 'plain', icon: 'again', holdMs: options.holdMs, onPress: options.onNew }),
    );
  }
  element.append(options.note);
  return { element, focus: play };
}
