/** The address of a file in public/, wherever the game is put online. */
const publicUrl = (path: string): string => `${import.meta.env.BASE_URL}${path}`;

export const creatureUrl = ({ image }: { image: string }): string => publicUrl(`creatures/${image}`);
export const trainerUrl = ({ image }: { image: string }): string => publicUrl(`trainers/${image}`);

/** A drawing of someone whose name is always beside it, so it needs no words of its own. */
function drawing(url: string, className: string): HTMLImageElement {
  const picture = document.createElement('img');
  picture.className = className;
  picture.src = url;
  picture.alt = '';
  picture.draggable = false;
  return picture;
}

export const creaturePicture = (creature: { image: string }) => drawing(creatureUrl(creature), 'creature-picture');
export const trainerPicture = (trainer: { image: string }) => drawing(trainerUrl(trainer), 'trainer-picture');
