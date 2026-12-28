import { button, iconButton, row, text } from '../kit/parts.ts';
import { onPress } from '../kit/press.ts';
import type { Screen } from '../kit/screens.ts';
import { TYPE_ICON } from '../logic/battleText.ts';
import type { SpeciesDef } from '../logic/creatures.ts';
import { creaturePicture } from './pictures.ts';
import { words } from './words.ts';

/** Tap a creature, then say yes to it. */
export function starterScreen(options: {
  starters: readonly SpeciesDef[];
  readAloud: (words: () => string) => HTMLElement;
  /** Says a creature's name when it is tapped, for someone who cannot read it yet. */
  say: (words: string) => void;
  onBack: () => void;
  onPick: (species: SpeciesDef) => void;
}): Screen {
  let chosen: SpeciesDef | null = null;

  const cards = options.starters.map((species) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'button button-plain starter-card';
    card.style.setProperty('--card', `var(--type-${species.type})`);
    card.append(creaturePicture(species), text('p', species.name), text('p', TYPE_ICON[species.type]));
    card.setAttribute('aria-label', species.name);
    onPress(card, () => {
      choose(species);
      options.say(words.isThisYourBuddy(species.name));
    });
    return card;
  });
  const list = document.createElement('div');
  list.className = 'starter-cards';
  list.append(...cards);

  const yes = button({ label: words.yes, kind: 'go', icon: 'check', onPress: () => chosen && options.onPick(chosen) });
  const no = button({ label: words.no, kind: 'plain', icon: 'close', onPress: () => choose(null) });
  const answers = row(yes, no);
  answers.classList.add('starter-answers');

  const choose = (species: SpeciesDef | null) => {
    chosen = species;
    cards.forEach((card, index) => {
      card.setAttribute('aria-pressed', String(options.starters[index] === species));
    });
    answers.classList.toggle('is-asking', species !== null);
    yes.disabled = species === null;
    no.disabled = species === null;
  };
  choose(null);

  const top = document.createElement('header');
  top.className = 'starter-top';
  top.append(
    iconButton({ icon: 'back', label: words.back, onPress: options.onBack }),
    text('h2', words.pickBuddy),
    options.readAloud(() => `${words.pickBuddy} ${options.starters.map(({ name }) => name).join(', ')}.`),
  );
  const element = document.createElement('section');
  element.className = 'starter-screen';
  element.append(top, list, answers);
  return { element, focus: cards[0] };
}
