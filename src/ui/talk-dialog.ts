import type { Dialogs } from '../kit/dialogs.ts';
import { button, row, text } from '../kit/parts.ts';
import { words } from './words.ts';

/** Someone says something. It is read out at once, and can be heard again. */
export function openTalk(options: {
  dialogs: Dialogs;
  /** Who is talking, or what it is about. */
  title: string;
  says: string;
  picture?: HTMLElement;
  readAloud: (words: () => string) => HTMLElement;
  say: (words: string) => void;
}): void {
  const { dialogs, title, says, picture, readAloud, say } = options;
  const dialog = dialogs.open({
    title,
    content: [
      picture ?? null,
      text('p', says),
      row(
        readAloud(() => says),
        button({ label: words.okay, kind: 'go', icon: 'check', onPress: () => dialog.close() }),
      ),
    ],
  });
  say(says);
}
