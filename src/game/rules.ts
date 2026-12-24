import {
  WORLD_CONSTANTS,
  type AttackKind,
  type EnemyEntity,
  type EnemyKind,
  type InputSnapshot,
  type Platform,
  type PlayerState,
  type Rect,
  type SaveData,
} from './types';

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function isPlatformActive(p: Platform, onAirActive: boolean): boolean {
  if (p.kind === 'onair_secret') return onAirActive;
  return true;
}

export function createInitialPlayer(x: number, y: number): PlayerState {
  return {
    x,
    y,
    w: WORLD_CONSTANTS.PLAYER_W,
    h: WORLD_CONSTANTS.PLAYER_H,
    vx: 0,
    vy: 0,
    facing: 1,
    grounded: false,
    onWall: 0,
    hp: 100,
    maxHp: 100,
    energy: 100,
    maxEnergy: 100,
    onAirActive: false,
    onAirCharge: 100,
    onAirCooldown: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    dashBufferTimer: 0,
    attackBufferTimer: 0,
    doubleJumpAvailable: true,
    dashTimer: 0,
    dashCooldown: 0,
    invulnTimer: 0,
    hurtTimer: 0,
    attackTimer: 0,
    attackDuration: 0,
    attackCooldown: 0,
    attackKind: 'light',
    comboStep: 0,
    comboWindowTimer: 0,
    swingId: 0,
    landSquashTimer: 0,
    anim: 'idle',
    animTime: 0,
    scaleX: 1,
    scaleY: 1,
    hitFlash: 0,
    walkDist: 0,
    victoryTimer: 0,
    deadTimer: 0,
    checkpointX: x,
    checkpointY: y,
    activeDialogue: null,
    dialogueIndex: 0,
  };
}

export function createEnemy(
  id: string,
  kind: EnemyKind,
  x: number,
  y: number,
  patrolMinX: number,
  patrolMaxX: number,
  opts?: { isMiniBoss?: boolean; displayNameFa?: string; hpOverride?: number },
): EnemyEntity {
  const isMiniBoss = Boolean(opts?.isMiniBoss);
  const stats = isMiniBoss
    ? { w: 122, h: 132, hp: opts?.hpOverride ?? 330 }
    : kind === 'drone'
      ? { w: 58, h: 66, hp: opts?.hpOverride ?? 50 }
      : kind === 'hound'
        ? { w: 96, h: 62, hp: opts?.hpOverride ?? 70 }
        : kind === 'golem'
          ? { w: 92, h: 98, hp: opts?.hpOverride ?? 135 }
          : { w: 146, h: 178, hp: opts?.hpOverride ?? 520 };
  return {
    id,
    kind,
    x,
    y: y - stats.h,
    w: stats.w,
    h: stats.h,
    vx: 0,
    vy: 0,
    facing: -1,
    hp: stats.hp,
    maxHp: stats.hp,
    patrolMinX,
    patrolMaxX,
    state: 'patrol',
    stateTimer: 0,
    attackCooldown: 0.7 + (kind === 'boss' || isMiniBoss ? 0.3 : 0.4),
    hitFlash: 0,
    koTimer: 0,
    grounded: false,
    bossPhase: 1,
    bossPatternIndex: 0,
    telegraphType: 'none',
    hasAttackToken: false,
    animTime: 0,
    lastDamagedBySwingId: -1,
    isMiniBoss,
    displayNameFa: opts?.displayNameFa,
  };
}

export function computeAttackDamage(kind: AttackKind, comboStep: number, onAirActive: boolean): number {
  let base = 18;
  if (kind === 'heavy') base = 32;
  else if (kind === 'combo') base = 24 + comboStep * 6;
  else if (kind === 'air') base = 22;
  else if (kind === 'special') base = 48;
  return Math.round(onAirActive ? base * 1.45 : base);
}

export function computeHitstop(kind: AttackKind, isKill: boolean): number {
  if (isKill) return 0.068;
  if (kind === 'special' || kind === 'heavy') return 0.052;
  if (kind === 'combo') return 0.036;
  return 0.024;
}

export function getPlayerAttackHitbox(player: PlayerState): Rect | null {
  if (player.attackTimer <= 0) return null;
  const progress = 1 - player.attackTimer / Math.max(0.01, player.attackDuration);
  // Active frames between 18% and 78% of swing
  if (progress < 0.16 || progress > 0.8) return null;
  if (player.attackKind === 'special') return null; // Special spawns projectile
  const reach = player.attackKind === 'heavy' ? 88 : player.attackKind === 'combo' ? 82 : 68;
  const height = player.attackKind === 'air' ? 82 : 68;
  const hx = player.facing === 1 ? player.x + player.w - 6 : player.x - reach + 6;
  const hy = player.y + (player.h - height) * 0.45;
  return { x: hx, y: hy, w: reach, h: height };
}

export function getBossPhase(hp: number, maxHp: number): 1 | 2 | 3 {
  const ratio = hp / Math.max(1, maxHp);
  if (ratio <= 0.34) return 3;
  if (ratio <= 0.68) return 2;
  return 1;
}

export function countActiveAttackTokens(enemies: EnemyEntity[]): number {
  let c = 0;
  for (let i = 0; i < enemies.length; i++) {
    if (enemies[i].hasAttackToken && enemies[i].state !== 'ko') c++;
  }
  return c;
}

export function tryAcquireAttackToken(enemy: EnemyEntity, enemies: EnemyEntity[]): boolean {
  if (enemy.hasAttackToken) return true;
  if (countActiveAttackTokens(enemies) < WORLD_CONSTANTS.MAX_ATTACK_TOKENS) {
    enemy.hasAttackToken = true;
    return true;
  }
  return false;
}

export function releaseAttackToken(enemy: EnemyEntity): void {
  enemy.hasAttackToken = false;
}

export interface PlayerStepEvents {
  jumped: boolean;
  doubleJumped: boolean;
  wallJumped: boolean;
  landed: boolean;
  dashed: boolean;
  attackStarted: AttackKind | null;
  specialFired: boolean;
  onAirToggled: boolean | null;
  hazardHit: boolean;
}

export function stepPlayerPhysics(
  p: PlayerState,
  input: InputSnapshot,
  platforms: Platform[],
  dt: number,
  worldWidth: number,
  worldHeight: number,
  sensitivity = 1.0,
): PlayerStepEvents {
  const events: PlayerStepEvents = {
    jumped: false,
    doubleJumped: false,
    wallJumped: false,
    landed: false,
    dashed: false,
    attackStarted: null,
    specialFired: false,
    onAirToggled: null,
    hazardHit: false,
  };

  p.animTime += dt;
  if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  if (p.hurtTimer > 0) p.hurtTimer = Math.max(0, p.hurtTimer - dt);
  if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
  if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  if (p.comboWindowTimer > 0) {
    p.comboWindowTimer = Math.max(0, p.comboWindowTimer - dt);
    if (p.comboWindowTimer === 0) p.comboStep = 0;
  }
  if (p.onAirCooldown > 0) p.onAirCooldown = Math.max(0, p.onAirCooldown - dt);
  if (p.landSquashTimer > 0) p.landSquashTimer = Math.max(0, p.landSquashTimer - dt);

  // ON AIR Broadcast Mode drain/recharge
  if (input.onAirPressed && p.onAirCooldown <= 0) {
    if (p.onAirActive) {
      p.onAirActive = false;
      p.onAirCooldown = 0.25;
      events.onAirToggled = false;
    } else if (p.onAirCharge >= 22) {
      p.onAirActive = true;
      p.onAirCooldown = 0.3;
      events.onAirToggled = true;
    }
  }
  if (p.onAirActive) {
    p.onAirCharge = Math.max(0, p.onAirCharge - 9.5 * dt);
    if (p.onAirCharge <= 0) {
      p.onAirActive = false;
      events.onAirToggled = false;
    }
  } else {
    p.onAirCharge = Math.min(100, p.onAirCharge + 7.2 * dt);
  }

  // Passive energy regeneration
  p.energy = Math.min(p.maxEnergy, p.energy + (p.onAirActive ? 14 : 9) * dt);

  // Buffers
  if (input.jumpPressed) p.jumpBufferTimer = WORLD_CONSTANTS.JUMP_BUFFER;
  else p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);

  if (input.dashPressed) p.dashBufferTimer = WORLD_CONSTANTS.DASH_BUFFER;
  else p.dashBufferTimer = Math.max(0, p.dashBufferTimer - dt);

  if (input.lightPressed || input.heavyPressed || input.specialPressed) {
    p.attackBufferTimer = WORLD_CONSTANTS.ATTACK_BUFFER;
  } else {
    p.attackBufferTimer = Math.max(0, p.attackBufferTimer - dt);
  }

  // Handle dead/defeated state
  if (p.hp <= 0) {
    p.deadTimer += dt;
    p.vx *= Math.pow(0.08, dt);
    p.vy = Math.min(WORLD_CONSTANTS.MAX_FALL_SPEED, p.vy + WORLD_CONSTANTS.GRAVITY * dt);
    resolvePlayerCollisions(p, platforms, dt, worldWidth, worldHeight, events);
    p.anim = 'die';
    return events;
  }

  // Horizontal movement input
  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const canControl = p.hurtTimer <= 0.1;

  if (p.dashTimer > 0) {
    p.dashTimer -= dt;
    p.vy = 0;
  } else if (canControl) {
    if (moveDir !== 0 && p.attackTimer <= 0.05) {
      p.facing = moveDir > 0 ? 1 : -1;
    }
    const maxSpeed = (p.onAirActive ? WORLD_CONSTANTS.SPRINT_SPEED : WORLD_CONSTANTS.MOVE_SPEED) * sensitivity;
    const accel = p.grounded ? WORLD_CONSTANTS.GROUND_ACCEL : WORLD_CONSTANTS.AIR_ACCEL;
    const drag = p.grounded ? WORLD_CONSTANTS.GROUND_FRICTION : WORLD_CONSTANTS.AIR_DRAG;

    if (moveDir !== 0) {
      const targetVx = moveDir * maxSpeed * (p.attackTimer > 0 && p.grounded ? 0.38 : 1);
      if (p.vx < targetVx) p.vx = Math.min(targetVx, p.vx + accel * dt);
      else if (p.vx > targetVx) p.vx = Math.max(targetVx, p.vx - accel * dt);
    } else {
      if (p.vx > 0) p.vx = Math.max(0, p.vx - drag * dt);
      else if (p.vx < 0) p.vx = Math.min(0, p.vx + drag * dt);
    }
  }

  // Dash initiation
  if (p.dashBufferTimer > 0 && p.dashCooldown <= 0 && p.hurtTimer <= 0) {
    p.dashBufferTimer = 0;
    p.dashTimer = WORLD_CONSTANTS.DASH_DURATION;
    p.dashCooldown = p.onAirActive ? WORLD_CONSTANTS.DASH_COOLDOWN * 0.72 : WORLD_CONSTANTS.DASH_COOLDOWN;
    p.invulnTimer = Math.max(p.invulnTimer, 0.22);
    if (moveDir !== 0) p.facing = moveDir > 0 ? 1 : -1;
    p.vx = p.facing * WORLD_CONSTANTS.DASH_SPEED;
    p.vy = 0;
    p.scaleX = 1.24;
    p.scaleY = 0.8;
    events.dashed = true;
  }

  // Attack initiation
  if (p.attackCooldown <= 0 && p.hurtTimer <= 0 && p.dashTimer <= 0.05) {
    if (input.specialPressed && p.energy >= WORLD_CONSTANTS.SPECIAL_ENERGY_COST) {
      p.energy -= WORLD_CONSTANTS.SPECIAL_ENERGY_COST;
      p.attackKind = 'special';
      p.attackDuration = 0.36;
      p.attackTimer = 0.36;
      p.attackCooldown = 0.42;
      p.swingId += 1;
      p.vx = p.facing * -90;
      p.scaleX = 1.16;
      p.scaleY = 0.88;
      events.attackStarted = 'special';
      events.specialFired = true;
    } else if (input.heavyPressed) {
      p.attackKind = 'heavy';
      p.attackDuration = 0.34;
      p.attackTimer = 0.34;
      p.attackCooldown = 0.38;
      p.swingId += 1;
      p.vx = p.facing * (p.grounded ? 190 : 120);
      events.attackStarted = 'heavy';
    } else if (input.lightPressed) {
      const nextStep = p.comboWindowTimer > 0 ? (p.comboStep + 1) % 3 : 0;
      p.comboStep = nextStep;
      p.comboWindowTimer = 0.55;
      p.attackKind = !p.grounded ? 'air' : nextStep === 2 ? 'combo' : 'light';
      p.attackDuration = p.attackKind === 'combo' ? 0.3 : 0.22;
      p.attackTimer = p.attackDuration;
      p.attackCooldown = p.attackKind === 'combo' ? 0.32 : 0.2;
      p.swingId += 1;
      if (p.grounded) p.vx = p.facing * (nextStep === 2 ? 220 : 120);
      events.attackStarted = p.attackKind;
    }
  }
  if (p.attackTimer > 0) p.attackTimer = Math.max(0, p.attackTimer - dt);

  // Coyote time
  if (p.grounded) {
    p.coyoteTimer = WORLD_CONSTANTS.COYOTE_TIME;
    p.doubleJumpAvailable = true;
  } else {
    p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
  }

  // Jump execution (ground/coyote -> wall jump -> double jump)
  if (p.jumpBufferTimer > 0 && p.hurtTimer <= 0.08) {
    if (p.coyoteTimer > 0) {
      p.vy = WORLD_CONSTANTS.JUMP_VELOCITY;
      p.grounded = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.dashTimer = 0;
      p.scaleX = 0.84;
      p.scaleY = 1.18;
      events.jumped = true;
    } else if (p.onWall !== 0) {
      p.vx = -p.onWall * WORLD_CONSTANTS.WALL_JUMP_X;
      p.vy = WORLD_CONSTANTS.WALL_JUMP_Y;
      p.facing = (-p.onWall) as -1 | 1;
      p.onWall = 0;
      p.jumpBufferTimer = 0;
      p.doubleJumpAvailable = true;
      p.scaleX = 0.84;
      p.scaleY = 1.18;
      events.wallJumped = true;
    } else if (p.doubleJumpAvailable) {
      p.vy = WORLD_CONSTANTS.DOUBLE_JUMP_VELOCITY;
      p.doubleJumpAvailable = false;
      p.jumpBufferTimer = 0;
      p.scaleX = 0.86;
      p.scaleY = 1.16;
      events.doubleJumped = true;
    }
  }

  // Variable jump height cut
  if (!input.jumpHeld && p.vy < -180 && p.dashTimer <= 0) {
    p.vy *= Math.pow(0.03, dt * 3.5);
  }

  // Gravity & wall slide
  if (p.dashTimer <= 0) {
    p.vy = Math.min(WORLD_CONSTANTS.MAX_FALL_SPEED, p.vy + WORLD_CONSTANTS.GRAVITY * dt);
    if (p.onWall !== 0 && p.vy > WORLD_CONSTANTS.WALL_SLIDE_SPEED && !p.grounded) {
      p.vy = WORLD_CONSTANTS.WALL_SLIDE_SPEED;
    }
  }

  // Collisions
  const wasGrounded = p.grounded;
  resolvePlayerCollisions(p, platforms, dt, worldWidth, worldHeight, events);
  if (!wasGrounded && p.grounded) {
    p.landSquashTimer = 0.14;
    p.scaleX = 1.2;
    p.scaleY = 0.8;
    events.landed = true;
  }

  // Gait-synced distance for walk/run bob
  if (p.grounded && Math.abs(p.vx) > 20) {
    p.walkDist += Math.abs(p.vx) * dt;
  }

  // Exponentially relax squash & stretch back to 1
  const relax = 1 - Math.exp(-14 * dt);
  p.scaleX += (1 - p.scaleX) * relax;
  p.scaleY += (1 - p.scaleY) * relax;

  // Determine animation state and reset timer on state change so one-shot animations play from frame 0
  const nextAnim = resolvePlayerAnimState(p);
  if (nextAnim !== p.anim) {
    p.anim = nextAnim;
    p.animTime = 0;
  }
  return events;
}

function resolvePlayerCollisions(
  p: PlayerState,
  platforms: Platform[],
  dt: number,
  worldWidth: number,
  worldHeight: number,
  events: PlayerStepEvents,
): void {
  // X axis
  p.x += p.vx * dt;
  p.onWall = 0;

  if (p.x < 16) {
    p.x = 16;
    p.vx = 0;
  }
  if (p.x + p.w > worldWidth - 16) {
    p.x = worldWidth - 16 - p.w;
    p.vx = 0;
  }

  for (let i = 0; i < platforms.length; i++) {
    const plat = platforms[i];
    if (!isPlatformActive(plat, p.onAirActive)) continue;
    if (plat.kind === 'oneway' || plat.kind === 'hazard') continue;
    if (rectsOverlap(p, plat)) {
      if (p.vx > 0) {
        p.x = plat.x - p.w;
        p.vx = 0;
        if (!p.grounded) p.onWall = 1;
      } else if (p.vx < 0) {
        p.x = plat.x + plat.w;
        p.vx = 0;
        if (!p.grounded) p.onWall = -1;
      }
    }
  }

  // Y axis
  const prevBottom = p.y + p.h;
  p.y += p.vy * dt;
  p.grounded = false;

  for (let i = 0; i < platforms.length; i++) {
    const plat = platforms[i];
    if (!isPlatformActive(plat, p.onAirActive)) continue;
    if (plat.kind === 'hazard') {
      if (rectsOverlap(p, plat)) events.hazardHit = true;
      continue;
    }
    if (!rectsOverlap(p, plat)) continue;
    if (plat.kind === 'oneway') {
      if (p.vy >= 0 && prevBottom <= plat.y + 18) {
        p.y = plat.y - p.h;
        p.vy = 0;
        p.grounded = true;
      }
      continue;
    }
    if (p.vy >= 0) {
      p.y = plat.y - p.h;
      p.vy = 0;
      p.grounded = true;
    } else if (p.vy < 0) {
      p.y = plat.y + plat.h;
      p.vy = 0;
    }
  }

  // Pit fall hazard
  if (p.y > worldHeight + 180) {
    events.hazardHit = true;
  }
}

export function resolvePlayerAnimState(p: PlayerState): PlayerState['anim'] {
  if (p.hp <= 0) return 'die';
  if (p.victoryTimer > 0) return 'victory';
  if (p.hurtTimer > 0) return 'hurt';
  if (p.attackTimer > 0) {
    if (p.attackKind === 'special') return 'special';
    if (p.attackKind === 'combo' || p.attackKind === 'heavy') return 'combo';
    return 'attack';
  }
  if (p.dashTimer > 0) return 'dash';
  if (!p.grounded) {
    return p.vy < 0 ? 'jump' : 'fall';
  }
  if (p.landSquashTimer > 0 && Math.abs(p.vx) < 90) return 'land';
  const spd = Math.abs(p.vx);
  if (spd > 280) return 'run';
  if (spd > 25) return 'walk';
  return 'idle';
}

export function updateStageUnlock(save: SaveData, clearedStageIndex: number, score: number, timeSec: number, shardsFound: number, shardsTotal: number): SaveData {
  const prev = save.stageRecords[clearedStageIndex];
  const nextHighest = Math.min(8, Math.max(save.highestUnlockedStage, clearedStageIndex + 1));
  const record = {
    cleared: true,
    bestScore: Math.max(prev?.bestScore ?? 0, Math.round(score)),
    bestTimeSec: prev?.bestTimeSec ? Math.min(prev.bestTimeSec, Math.round(timeSec)) : Math.round(timeSec),
    shardsFound: Math.max(prev?.shardsFound ?? 0, shardsFound),
    shardsTotal,
  };
  const achievements = new Set(save.achievements);
  achievements.add('first_broadcast');
  if (clearedStageIndex === 8) achievements.add('signal_restored');
  if (shardsFound >= shardsTotal && shardsTotal > 0) {
    achievements.add('shard_hunter');
    achievements.add(`shards_s${clearedStageIndex + 1}`);
  }
  return {
    ...save,
    highestUnlockedStage: nextHighest,
    currentStageIndex: Math.min(8, clearedStageIndex + 1),
    totalScore: Math.max(save.totalScore, Math.round(score)),
    campaignCleared: save.campaignCleared || clearedStageIndex === 8,
    achievements: Array.from(achievements),
    stageRecords: {
      ...save.stageRecords,
      [clearedStageIndex]: record,
    },
  };
}
