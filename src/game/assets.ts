import heroCleanManifestJson from './heroCleanManifest.json';
import manifestJson from './spriteManifest.json';

export interface SpriteBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LoadedAssets {
  rip1: HTMLImageElement;
  rip2: HTMLImageElement;
  rip3: HTMLImageElement;
  heroClean: HTMLImageElement;
  heroCleanManifest: typeof heroCleanManifestJson;
  enemies: HTMLCanvasElement;
  enemyAnims: {
    drone: HTMLCanvasElement;
    hound: HTMLCanvasElement;
    golem: HTMLCanvasElement;
    boss: HTMLCanvasElement;
  };
  pickups: HTMLCanvasElement;
  worldProps: HTMLCanvasElement;
  attackFx: HTMLImageElement;
  backgrounds: {
    title: HTMLImageElement;
    studio: HTMLImageElement;
    industrial: HTMLImageElement;
    forest: HTMLImageElement;
    graveyard: HTMLImageElement;
    subway: HTMLImageElement;
    bazaar: HTMLImageElement;
    neon: HTMLImageElement;
    skybridge: HTMLImageElement;
    citadel: HTMLImageElement;
  };
  manifest: typeof manifestJson;
  ready: boolean;
}

export const UI_ASSETS = {
  hudPanel: '/assets/ui/hud-panel.png',
  iconSoundOn: '/assets/ui/icon-sound-on.png',
  iconSoundOff: '/assets/ui/icon-sound-off.png',
  iconRestart: '/assets/ui/icon-restart.png',
  iconPause: '/assets/ui/icon-pause.png',
  btnPrimary: '/assets/ui/btn-primary.png',
  btnSecondary: '/assets/ui/btn-secondary.png',
  btnActive: '/assets/ui/btn-active.png',
  toggleOn: '/assets/ui/toggle-on.png',
  toggleOff: '/assets/ui/toggle-off.png',
  sliderTrack: '/assets/ui/slider-track.png',
  sliderKnob: '/assets/ui/slider-knob.png',
  meterFrame: '/assets/ui/meter-frame.png',
  badgeRadio: '/assets/ui/badge-radio.png',
  badgeBolt: '/assets/ui/badge-bolt.png',
  badgeTrophy: '/assets/ui/badge-trophy.png',
  badgeLock: '/assets/ui/badge-lock.png',
  fillHp: '/assets/ui/fill-hp.png',
  fillEnergy: '/assets/ui/fill-energy.png',
  fillOnAir: '/assets/ui/fill-onair.png',
  menuPlay: '/assets/ui/menu-play.png',
  menuGear: '/assets/ui/menu-gear.png',
  menuBook: '/assets/ui/menu-book.png',
  menuHome: '/assets/ui/menu-home.png',
  menuExit: '/assets/ui/menu-exit.png',
} as const;

export const IMAGE_PATHS = {
  rip1: '/assets/aistudio/Rip_39d8aedc.png',
  rip2: '/assets/aistudio/Rip2_00d92864.png',
  rip3: '/assets/aistudio/Rip3_2b5c11a7.png',
  heroClean: '/assets/hero/hero-clean.png',
  enemies: '/src/assets/images/enemies_sheet_1798031016476.jpg',
  enemyDrone: '/src/assets/images/enemy_drone_anim_1798114543579.jpg',
  enemyHound: '/src/assets/images/enemy_hound_anim_1798114542148.jpg',
  enemyGolem: '/src/assets/images/enemy_golem_anim_1798114544684.jpg',
  enemyBoss: '/src/assets/images/enemy_boss_anim_1798114543818.jpg',
  pickups: '/src/assets/images/game_pickups_sheet_1798113445703.jpg',
  worldProps: '/src/assets/images/world_props_sheet_1798113446464.jpg',
  attackFx: '/src/assets/images/hero_attack_fx_sheet_1798113446442.jpg',
  menuFrame: '/src/assets/images/menu_frame_art_1798113446169.jpg',
  bgTitle: '/src/assets/images/title_key_art_1798031015713.jpg',
  bgStudio: '/src/assets/images/stage_studio_bg_1798031014210.jpg',
  bgIndustrial: '/src/assets/images/stage_industrial_bg_1798031014463.jpg',
  bgForest: '/src/assets/images/stage_forest_bg_1798031016541.jpg',
  bgGraveyard: '/src/assets/images/stage_graveyard_bg_1798031016479.jpg',
  bgSubway: '/src/assets/images/stage_subway_bg_1798117803573.jpg',
  bgBazaar: '/src/assets/images/stage_bazaar_bg_1798117804339.jpg',
  bgNeon: '/src/assets/images/stage_neon_bg_1798113445292.jpg',
  bgSkybridge: '/src/assets/images/stage_skybridge_bg_1798117804634.jpg',
  bgCitadel: '/src/assets/images/stage_citadel_bg_1798113445665.jpg',
} as const;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load asset: ${src}`));
    img.src = src;
  });
}

/**
 * Border-seeded flood-fill transparency remover for white-background JPEG sheets.
 * Clears ONLY white/near-white pixels connected to the outside borders or blank split seams,
 * preserving interior whites (eyes, medkit cross, cream rose wrapping, metallic highlights).
 */
function removeOuterWhiteBackground(
  img: HTMLImageElement,
  seedXs: number[] = [],
  clearEnclosedWhiteMinArea = 0,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.drawImage(img, 0, 0);

  const w = c.width;
  const h = c.height;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const isBgLike = (i: number) => {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return r > 218 && g > 218 && b > 218 && maxC - minC < 30;
  };

  const isPureWhite = (i: number) => {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return r > 234 && g > 234 && b > 234 && maxC - minC < 22;
  };

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const push = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    if (isBgLike(idx * 4)) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
    for (let k = 0; k < seedXs.length; k++) {
      push(Math.floor(w * seedXs[k]), y);
    }
  }

  while (head < tail) {
    const idx = queue[head++];
    d[idx * 4 + 3] = 0;
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }

  // Optional pass to remove enclosed pure-white background gaps (e.g. armpits, legs, dish struts)
  if (clearEnclosedWhiteMinArea > 0) {
    const seen = new Uint8Array(w * h);
    const comp = new Int32Array(w * h);
    for (let start = 0; start < w * h; start++) {
      if (visited[start] || seen[start] || !isPureWhite(start * 4)) continue;
      let cHead = 0;
      let cTail = 0;
      seen[start] = 1;
      comp[cTail++] = start;
      while (cHead < cTail) {
        const idx = comp[cHead++];
        const x = idx % w;
        const y = (idx - x) / w;
        if (x > 0) {
          const n = idx - 1;
          if (!visited[n] && !seen[n] && isPureWhite(n * 4)) {
            seen[n] = 1;
            comp[cTail++] = n;
          }
        }
        if (x < w - 1) {
          const n = idx + 1;
          if (!visited[n] && !seen[n] && isPureWhite(n * 4)) {
            seen[n] = 1;
            comp[cTail++] = n;
          }
        }
        if (y > 0) {
          const n = idx - w;
          if (!visited[n] && !seen[n] && isPureWhite(n * 4)) {
            seen[n] = 1;
            comp[cTail++] = n;
          }
        }
        if (y < h - 1) {
          const n = idx + w;
          if (!visited[n] && !seen[n] && isPureWhite(n * 4)) {
            seen[n] = 1;
            comp[cTail++] = n;
          }
        }
      }
      if (cTail >= clearEnclosedWhiteMinArea) {
        for (let k = 0; k < cTail; k++) {
          const idx = comp[k];
          visited[idx] = 1;
          d[idx * 4 + 3] = 0;
        }
      }
    }
  }

  // Aggressive 2px anti-halo edge feathering to prevent pale outlines on dark twilight skies
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (visited[idx]) continue;
      const i = idx * 4;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (r > 185 && g > 185 && b > 185 && sat < 34) {
        if (visited[idx - 1] || visited[idx + 1] || visited[idx - w] || visited[idx + w]) {
          const lum = (r + g + b) / 3;
          const alphaScale = Math.max(0, Math.min(1, (228 - lum) / 48));
          d[i + 3] = Math.round(d[i + 3] * alphaScale);
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return c;
}

let cachedAssetsPromise: Promise<LoadedAssets> | null = null;

export function loadAllGameAssets(): Promise<LoadedAssets> {
  if (cachedAssetsPromise) return cachedAssetsPromise;
  cachedAssetsPromise = Promise.all([
    loadImage(IMAGE_PATHS.rip1),
    loadImage(IMAGE_PATHS.rip2),
    loadImage(IMAGE_PATHS.rip3),
    loadImage(IMAGE_PATHS.heroClean),
    loadImage(IMAGE_PATHS.enemies),
    loadImage(IMAGE_PATHS.enemyDrone),
    loadImage(IMAGE_PATHS.enemyHound),
    loadImage(IMAGE_PATHS.enemyGolem),
    loadImage(IMAGE_PATHS.enemyBoss),
    loadImage(IMAGE_PATHS.pickups),
    loadImage(IMAGE_PATHS.worldProps),
    loadImage(IMAGE_PATHS.attackFx),
    loadImage(IMAGE_PATHS.bgTitle),
    loadImage(IMAGE_PATHS.bgStudio),
    loadImage(IMAGE_PATHS.bgIndustrial),
    loadImage(IMAGE_PATHS.bgForest),
    loadImage(IMAGE_PATHS.bgGraveyard),
    loadImage(IMAGE_PATHS.bgSubway),
    loadImage(IMAGE_PATHS.bgBazaar),
    loadImage(IMAGE_PATHS.bgNeon),
    loadImage(IMAGE_PATHS.bgSkybridge),
    loadImage(IMAGE_PATHS.bgCitadel),
  ]).then(([
    rip1, rip2, rip3, heroClean, enemiesRaw,
    droneRaw, houndRaw, golemRaw, bossRaw,
    pickupsRaw, worldPropsRaw, attackFx,
    title, studio, industrial, forest, graveyard, subway, bazaar, neon, skybridge, citadel,
  ]) => {
    const enemies = removeOuterWhiteBackground(enemiesRaw, [0.52], 90);
    const enemyAnims = {
      drone: removeOuterWhiteBackground(droneRaw, [0.25, 0.5, 0.75], 60),
      hound: removeOuterWhiteBackground(houndRaw, [0.25, 0.5, 0.75], 120),
      golem: removeOuterWhiteBackground(golemRaw, [0.26, 0.51, 0.74], 70),
      boss: removeOuterWhiteBackground(bossRaw, [0.25, 0.5, 0.73], 60),
    };
    const pickups = removeOuterWhiteBackground(pickupsRaw, [0.25, 0.5, 0.74]);
    const worldProps = removeOuterWhiteBackground(worldPropsRaw, [0.31, 0.65], 40);
    return {
      rip1,
      rip2,
      rip3,
      heroClean,
      heroCleanManifest: heroCleanManifestJson,
      enemies,
      enemyAnims,
      pickups,
      worldProps,
      attackFx,
      backgrounds: { title, studio, industrial, forest, graveyard, subway, bazaar, neon, skybridge, citadel },
      manifest: manifestJson,
      ready: true,
    };
  });
  return cachedAssetsPromise;
}

export { manifestJson };
