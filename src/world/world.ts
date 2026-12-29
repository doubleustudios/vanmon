import {
  Color,
  DirectionalLight,
  GreaterDepth,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  NotEqualStencilFunc,
  type Object3D,
  PerspectiveCamera,
  Plane,
  Raycaster,
  ReplaceStencilOp,
  RingGeometry,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { prefersReducedMotion } from '../kit/motion.ts';
import type { Stage } from '../kit/stage.ts';
import type { GameMap, Point } from '../logic/map.ts';
import { placeOf, turnTowards, type Walk } from '../logic/walk.ts';
import { blockColors } from '../theme.ts';
import { buildArea, GROUND, VOXELS } from './build-area.ts';
import { watchFinger } from './finger.ts';
import { hasGraphicsCard } from './graphics-card.ts';
import { buildKid } from './kid.ts';
import { blockMaterial, toGeometry, toModel, toShadowGeometry } from './models.ts';
import { createPeek } from './peek.ts';
import { createPeople, type Person } from './people.ts';
import { watchShadows } from './shadows.ts';
import { createSharpness } from './sharpness.ts';
import { buildSign, removeSign } from './sign.ts';

/** How tall the player stands, in map tiles. Everything below is in map tiles too. */
const KID_SIZE = 1.1;
/** How far back the camera sits: far enough to see most of Home Town. */
const CAMERA_AWAY = 19;
const CAMERA_TILT = MathUtils.degToRad(46);
/** From the middle of an area to the sun: up, to the left and towards you. */
const SUN = new Vector3(-7, 13, 13);
/** The camera looks no nearer to an area's edge than this, so the view is not half sky. */
const EDGE = 4;
/** How far the camera goes round for each CSS pixel a finger is dragged. */
const TURN = 0.006;
/** How high a walking player bobs. */
const BOB = 0.1;
const MARKER_MS = 500;
/** A pause, such as another app in front, must not make anyone jump ahead. */
const LONGEST_FRAME_MS = 100;
/** What is on this layer is not seen itself, but its shadow is. */
const SHADOW_LAYER = 1;

/** The block world on the screen. It draws, and leaves the rules to src/logic. */
export interface World {
  /** Pixels drawn for each CSS pixel. It goes down on a device that cannot keep up. */
  readonly sharpness: number;
  /** Builds an area and puts it in place of the one before, with the camera back where it began. */
  showArea(map: GameMap, people: readonly Person[]): void;
  /** Draws the player where they are on their walk. */
  showWalk(walk: Walk): void;
  /** Puts the camera on the player at once, and turns the player, with no gliding. */
  lookAtPlayer(): void;
  /** A wild creature peeks out on a tile, and hops away from `from`. Resolves when it has gone. */
  peek(tile: Point, from: Point, picture: string): Promise<void>;
  /** Shows where a tap is leading. */
  mark(tile: Point): void;
}

/** What draws the world. */
export interface Drawing {
  renderer: WebGLRenderer;
  /** Without one, everything is drawn less finely so that it stays playable. */
  graphicsCard: boolean;
}

export interface WorldEvents {
  /**
   * A tile was tapped. It may be one nobody can walk to, or off the map.
   * `ground` is the tile at the same place if nothing were standing in front.
   */
  onTap: (tile: Point, ground: Point) => void;
  /**
   * Runs before each picture is drawn, with the time since the last one.
   * Answers whether time is passing: wild creatures wait while it is not.
   */
  onFrame: (ms: number) => boolean;
}

/** Null when this browser cannot draw in 3D. */
export function openRenderer(): Drawing | null {
  try {
    const graphicsCard = hasGraphicsCard();
    return { renderer: new WebGLRenderer({ antialias: graphicsCard, stencil: true }), graphicsCard };
  } catch (error) {
    console.error(error);
    return null;
  }
}

const standOn = (object: Object3D, { x, y }: Point, height = 0) => object.position.set(x + 0.5, height, y + 0.5);

export function createWorld({ renderer, graphicsCard }: Drawing, stage: Stage, { onTap, onFrame }: WorldEvents): World {
  renderer.shadowMap.enabled = true;
  // Only when something moves, see below, or when the browser has thrown the shadows away.
  renderer.shadowMap.autoUpdate = false;
  renderer.domElement.addEventListener('webglcontextrestored', () => (renderer.shadowMap.needsUpdate = true));
  stage.canvasHost.append(renderer.domElement);

  const scene = new Scene();
  scene.background = new Color(blockColors.sky);
  scene.add(new HemisphereLight(blockColors.skylight, blockColors.groundlight, 2));
  const sun = new DirectionalLight(blockColors.sunlight, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(graphicsCard ? 2048 : 1024);
  sun.shadow.normalBias = 0.03;
  sun.shadow.camera.layers.enable(SHADOW_LAYER);
  scene.add(sun, sun.target);

  const land = new Mesh(undefined, blockMaterial);
  land.receiveShadow = true;
  /** Casts the land's shadow. The land itself takes at least twice as many triangles. */
  const landShadow = new Mesh(undefined, blockMaterial);
  landShadow.castShadow = true;
  landShadow.layers.set(SHADOW_LAYER);
  scene.add(land, landShadow);

  const people = createPeople(scene);
  const wild = createPeek(scene);
  let signs: ReturnType<typeof buildSign>[] = [];

  const player = createPlayer();
  scene.add(player);

  const marker = new Mesh(
    new RingGeometry(0.22, 0.34, 24).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: blockColors.marker, transparent: true }),
  );
  let markerMs = MARKER_MS;
  const moveMarker = (ms: number) => {
    markerMs += ms;
    const part = markerMs / MARKER_MS;
    marker.visible = part < 1;
    marker.scale.setScalar(prefersReducedMotion() ? 1 : 1 + part);
    marker.material.opacity = 1 - part;
  };
  scene.add(marker);

  /** The size of the area shown, in tiles. */
  let area = { width: 0, height: 0 };
  const camera = new PerspectiveCamera(35, 1, 0.1, 100);
  const lookAt = new Vector3();
  /** How far round the camera has been dragged, in radians. */
  let around = 0;
  /** `part` is how much of the way to the player to go: 1 is all of it. */
  const placeCamera = (part: number) => {
    const inside = (at: number, size: number) => MathUtils.clamp(at, Math.min(EDGE, size / 2), Math.max(size - EDGE, size / 2));
    lookAt.lerp(new Vector3(inside(player.position.x, area.width), 0.4, inside(player.position.z, area.height)), part);
    const away = Math.cos(CAMERA_TILT) * CAMERA_AWAY;
    camera.position.set(
      lookAt.x + Math.sin(around) * away,
      lookAt.y + Math.sin(CAMERA_TILT) * CAMERA_AWAY,
      lookAt.z + Math.cos(around) * away,
    );
    camera.lookAt(lookAt);
  };

  let facing = 0;
  const turnPlayer = (ms: number) => {
    player.rotation.y = turnTowards(player.rotation.y, facing, ms);
  };

  const raycaster = new Raycaster();
  watchFinger(renderer.domElement, {
    onTurn: (across) => {
      around -= across * TURN;
    },
    onTap: (x, y) => {
      const { cssWidth, cssHeight } = stage.fit;
      raycaster.setFromCamera(new Vector2((x / cssWidth) * 2 - 1, 1 - (y / cssHeight) * 2), camera);
      const [hit] = raycaster.intersectObjects([land, ...people.groups]);
      const tileAt = ({ x, z }: Vector3) => ({ x: Math.floor(x), y: Math.floor(z) });
      // The camera always looks down, so only a tap high up in the sky misses the ground.
      const flat = raycaster.ray.intersectPlane(new Plane(new Vector3(0, 1, 0)), new Vector3());
      if (!flat) return;
      const ground = tileAt(flat);
      if (!hit) return onTap(ground, ground);
      // Just inside the block that was touched, so the side of a block counts as its own tile.
      const touched = tileAt(hit.point.addScaledVector(raycaster.ray.direction, 0.01));
      onTap(people.tileOf(hit.object) ?? touched, ground);
    },
  });

  const sharpness = createSharpness(graphicsCard);
  const setSharpness = () => {
    const ratio = Math.min(stage.fit.pixelRatio, sharpness.now);
    // Setting it makes a new canvas, even when it is the same.
    if (ratio !== renderer.getPixelRatio()) renderer.setPixelRatio(ratio);
  };

  const shadowsMoved = watchShadows(scene);
  let moved = false;
  let last = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    // Pictures with moving shadows cost the most, so only those say whether walking is smooth.
    if (moved) sharpness.drew(now - last);
    setSharpness();
    const ms = Math.min(LONGEST_FRAME_MS, now - last);
    last = now;
    const passing = onFrame(ms);
    turnPlayer(ms);
    placeCamera(1 - Math.exp(-ms / 120));
    moveMarker(ms);
    people.move(ms, around);
    wild.move(passing ? ms : 0, around);
    for (const sign of signs) sign.rotation.y = around;
    moved = shadowsMoved();
    if (moved) renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  });

  stage.onFit(({ cssWidth, cssHeight }) => {
    setSharpness();
    // CSS keeps the canvas the size of the window.
    renderer.setSize(cssWidth, cssHeight, false);
    camera.aspect = cssWidth / cssHeight;
    camera.updateProjectionMatrix();
  });

  return {
    get sharpness() {
      return renderer.getPixelRatio();
    },
    showArea(map, inIt) {
      const blocks = buildArea(map);
      land.geometry.dispose();
      land.geometry = toGeometry(blocks, { fromAbove: true, coarse: !graphicsCard });
      landShadow.geometry.dispose();
      landShadow.geometry = toShadowGeometry(blocks);
      for (const { geometry } of [land, landShadow]) {
        geometry.translate(0, -GROUND, 0);
        geometry.scale(1 / VOXELS, 1 / VOXELS, 1 / VOXELS);
      }
      signs.forEach(removeSign);
      signs = (map.def.signs ?? []).map((sign) => buildSign(sign, map));
      for (const sign of signs) scene.add(sign);
      people.show(inIt);
      wild.clear();
      lightArea(sun, map);
      area = { width: map.width, height: map.height };
      around = 0;
      markerMs = MARKER_MS;
    },
    showWalk(walk) {
      const { lift, ...place } = placeOf(walk);
      standOn(player, place, prefersReducedMotion() ? 0 : lift * BOB);
      facing = Math.atan2(walk.facing.x, walk.facing.y);
    },
    lookAtPlayer: () => {
      player.rotation.y = facing;
      placeCamera(1);
    },
    peek: wild.show,
    mark(tile) {
      standOn(marker, tile, 0.03);
      markerMs = 0;
    },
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
      // Marks what it has painted, so an arm in front of the body is not painted twice.
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: NotEqualStencilFunc,
      stencilZPass: ReplaceStencilOp,
    }),
  );
  ghost.renderOrder = 1;
  player.add(ghost);
  return player;
}
