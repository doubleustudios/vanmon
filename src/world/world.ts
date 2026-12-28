import {
  Color,
  DirectionalLight,
  GreaterDepth,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type Object3D,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Stage } from '../kit/stage.ts';
import type { GameMap, Point } from '../logic/map.ts';
import { blockColors } from '../theme.ts';
import { buildArea, GROUND, VOXELS } from './build-area.ts';
import { buildKid } from './kid.ts';
import { blockMaterial, toGeometry, toModel } from './models.ts';

/** How tall the player stands, in map tiles. Everything below is in map tiles too. */
const KID_SIZE = 1.1;
/** How far back the camera sits: far enough to see most of Home Town. */
const CAMERA_AWAY = 19;
const CAMERA_TILT = MathUtils.degToRad(46);
/** From the middle of an area to the sun: up, to the left and towards you. */
const SUN = new Vector3(-7, 13, 13);
/** Sharper than this costs an iPad a lot and cannot be seen. */
const SHARPEST = 2;

/** The block world on the screen. It draws, and leaves the rules to src/logic. */
export interface World {
  /** Builds an area and puts it in place of the one before. */
  showArea(map: GameMap): void;
  /** Stands the player on a tile, with the camera on them at once. */
  placePlayer(at: Point): void;
  /** Stops moving and drawing. The last picture stays on the screen. */
  pause(): void;
  resume(): void;
}

const standOn = (object: Object3D, { x, y }: Point) => object.position.set(x + 0.5, 0, y + 0.5);

export function createWorld(stage: Stage): World {
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  stage.canvasHost.append(renderer.domElement);

  const scene = new Scene();
  scene.background = new Color(blockColors.sky);
  scene.add(new HemisphereLight(blockColors.skylight, blockColors.groundlight, 2));
  const sun = new DirectionalLight(blockColors.sunlight, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  const ground = new Mesh(undefined, blockMaterial);
  ground.castShadow = true;
  ground.receiveShadow = true;
  scene.add(ground);

  const player = createPlayer();
  scene.add(player);

  const camera = new PerspectiveCamera(35, 1, 0.1, 100);
  const lookAt = new Vector3();
  const placeCamera = () => {
    camera.position.set(
      lookAt.x,
      lookAt.y + Math.sin(CAMERA_TILT) * CAMERA_AWAY,
      lookAt.z + Math.cos(CAMERA_TILT) * CAMERA_AWAY,
    );
    camera.lookAt(lookAt);
  };

  const draw = () => renderer.render(scene, camera);
  let running = false;
  const setRunning = (run: boolean) => {
    running = run;
    renderer.setAnimationLoop(run ? draw : null);
  };

  stage.onFit(({ cssWidth, cssHeight, pixelRatio }) => {
    renderer.setPixelRatio(Math.min(pixelRatio, SHARPEST));
    // CSS keeps the canvas the size of the window.
    renderer.setSize(cssWidth, cssHeight, false);
    camera.aspect = cssWidth / cssHeight;
    camera.updateProjectionMatrix();
    // A new size empties the canvas, and a paused world has nothing else to fill it.
    if (!running) draw();
  });
  setRunning(true);

  return {
    showArea(map) {
      ground.geometry.dispose();
      ground.geometry = toGeometry(buildArea(map));
      ground.geometry.translate(0, -GROUND, 0);
      ground.geometry.scale(1 / VOXELS, 1 / VOXELS, 1 / VOXELS);
      lightArea(sun, map);
    },
    placePlayer(at) {
      standOn(player, at);
      lookAt.set(player.position.x, 0.4, player.position.z);
      placeCamera();
    },
    pause: () => setRunning(false),
    resume: () => setRunning(true),
  };
}

/** Puts the sun over an area, with shadows reaching every corner of it. */
function lightArea(sun: DirectionalLight, { width, height }: GameMap): void {
  sun.target.position.set(width / 2, 0, height / 2);
  sun.position.copy(sun.target.position).add(SUN);
  // Half the way across from corner to corner, and a little for trees and roofs.
  const reach = Math.hypot(width, height) / 2 + 2;
  Object.assign(sun.shadow.camera, {
    left: -reach,
    right: reach,
    top: reach,
    bottom: -reach,
    near: SUN.length() - reach,
    far: SUN.length() + reach,
  });
  sun.shadow.camera.updateProjectionMatrix();
}

/** The player, who shows through as a pale shape when behind a house or a tree. */
function createPlayer(): Mesh {
  // The shape is drawn after the world and the player after the shape, which
  // only see-through materials let us ask for.
  const player = toModel(buildKid(), KID_SIZE, new MeshLambertMaterial({ vertexColors: true, transparent: true }));
  player.renderOrder = 2;
  const ghost = new Mesh(
    player.geometry,
    new MeshBasicMaterial({
      color: blockColors.ghost,
      transparent: true,
      opacity: 0.45,
      depthFunc: GreaterDepth,
      depthWrite: false,
    }),
  );
  ghost.renderOrder = 1;
  player.add(ghost);
  return player;
}
