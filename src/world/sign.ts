import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import type { GameMap, MapSign } from '../logic/map.ts';
import { theme } from '../theme.ts';
import { buildingAt, roofTop, VOXELS } from './build-area.ts';

const HEIGHT = 1.1;
/** Pixels of the painted board for each map tile. */
const SHARPNESS = 128;

/**
 * A painted board on top of a building's roof, so a child can tell the gym from
 * a house. Turn it with the camera and it can be read from every side.
 */
export function buildSign({ x, y, width, icon, word }: MapSign, map: GameMap): Mesh<PlaneGeometry, MeshBasicMaterial> {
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
  const { back, front } = buildingAt(map, { x, y });
  const depth = front - back + 1;
  sign.position.set(x + width / 2, roofTop(depth) / VOXELS + HEIGHT * 0.45, back + depth / 2);
  // Leaning back a little towards the camera above, whichever way it is turned.
  sign.rotation.order = 'YXZ';
  sign.rotation.x = -0.35;
  return sign;
}

export function removeSign(sign: Mesh<PlaneGeometry, MeshBasicMaterial>): void {
  sign.removeFromParent();
  sign.geometry.dispose();
  sign.material.map?.dispose();
  sign.material.dispose();
}
