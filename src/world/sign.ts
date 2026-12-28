import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import type { MapSign } from '../logic/map.ts';
import { theme } from '../theme.ts';

const HEIGHT = 1.1;
/** Pixels of the painted board for each map tile. */
const SHARPNESS = 128;

/** A painted board standing on a building's roof, so a child can tell the gym from a house. */
export function buildSign({ x, y, width, icon, word }: MapSign): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const across = Math.min(width, 3);
  const board = document.createElement('canvas');
  board.width = across * SHARPNESS;
  board.height = HEIGHT * SHARPNESS;
  const paint = board.getContext('2d')!;
  const edge = SHARPNESS / 12;
  paint.fillStyle = theme.colors.panel;
  paint.strokeStyle = theme.colors.ink;
  paint.lineWidth = edge;
  paint.beginPath();
  paint.roundRect(edge, edge, board.width - edge * 2, board.height - edge * 2, edge * 2);
  paint.fill();
  paint.stroke();
  paint.fillStyle = theme.colors.ink;
  paint.font = `700 ${board.height * 0.55}px ${theme.font.family}`;
  paint.textAlign = 'center';
  paint.textBaseline = 'middle';
  paint.fillText(`${icon} ${word}`, board.width / 2, board.height * 0.54, board.width - edge * 5);

  const texture = new CanvasTexture(board);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const sign = new Mesh(new PlaneGeometry(across, HEIGHT), new MeshBasicMaterial({ map: texture, transparent: true }));
  // On the front edge of the roof, leaning back a little towards the camera above.
  sign.position.set(x + width / 2, 2.1, y + 3.15);
  sign.rotation.x = -0.35;
  return sign;
}

export function removeSign(sign: Mesh<PlaneGeometry, MeshBasicMaterial>): void {
  sign.removeFromParent();
  sign.geometry.dispose();
  sign.material.map?.dispose();
  sign.material.dispose();
}
