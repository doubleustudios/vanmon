/** The address of a file in public/, wherever the game is put online. */
export const publicUrl = (path: string): string => `${import.meta.env.BASE_URL}${path}`;

/** A creature's drawing. Its name is always beside it, so it needs no words of its own. */
export function creaturePicture({ image }: { image: string }): HTMLImageElement {
  const picture = document.createElement('img');
  picture.className = 'creature-picture';
  picture.src = publicUrl(`creatures/${image}`);
  picture.alt = '';
  picture.draggable = false;
  return picture;
}
