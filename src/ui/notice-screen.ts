import { panel, text } from '../kit/parts.ts';
import type { Screen } from '../kit/screens.ts';

/** A screen that only says something. */
export function noticeScreen(words: string, readAloud: (words: () => string) => HTMLElement): Screen {
  const element = document.createElement('section');
  element.className = 'notice-screen';
  element.append(panel(text('p', words), readAloud(() => words)));
  return { element };
}
