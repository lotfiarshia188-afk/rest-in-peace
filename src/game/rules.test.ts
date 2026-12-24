import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAttackDamage,
  computeHitstop,
  countActiveAttackTokens,
  createEnemy,
  createInitialPlayer,
  getBossPhase,
  getPlayerAttackHitbox,
  isPlatformActive,
  rectsOverlap,
  releaseAttackToken,
  stepPlayerPhysics,
  tryAcquireAttackToken,
  updateStageUnlock,
} from './rules';
import { ACHIEVEMENTS } from './achievements';
import { DEFAULT_SAVE } from './storage';
import { STREAM_CHAT_USERS, StreamChatGenerator, getTotalUniqueChatMessages } from './streamChat';
import type { InputSnapshot, Platform } from './types';

function emptyInput(): InputSnapshot {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    jumpHeld: false,
    jumpPressed: false,
    dashPressed: false,
    lightPressed: false,
    heavyPressed: false,
    specialPressed: false,
    onAirPressed: false,
    interactPressed: false,
  };
}

const ground: Platform = { x: 0, y: 500, w: 2000, h: 120, kind: 'solid' };
const secretPlat: Platform = { x: 300, y: 380, w: 180, h: 28, kind: 'onair_secret' };

test('player lands on solid ground and triggers jump + double jump', () => {
  const p = createInitialPlayer(100, 400);
  // Fall to ground
  for (let i = 0; i < 30; i++) {
    stepPlayerPhysics(p, emptyInput(), [ground], 0.016, 2000, 800);
  }
  assert.equal(p.grounded, true);
  assert.equal(Math.round(p.y + p.h), 500);

  // Jump
  const jumpIn = { ...emptyInput(), jumpPressed: true, jumpHeld: true };
  const ev1 = stepPlayerPhysics(p, jumpIn, [ground], 0.016, 2000, 800);
  assert.equal(ev1.jumped, true);
  assert.ok(p.vy < -500);

  // Double jump mid-air
  const ev2 = stepPlayerPhysics(p, jumpIn, [ground], 0.016, 2000, 800);
  assert.equal(ev2.doubleJumped, true);
  assert.equal(p.doubleJumpAvailable, false);
});

test('coyote time allows jump shortly after walking off ledge', () => {
  const ledge: Platform = { x: 0, y: 500, w: 120, h: 60, kind: 'solid' };
  const p = createInitialPlayer(60, 412);
  stepPlayerPhysics(p, emptyInput(), [ledge], 0.016, 2000, 800);
  assert.equal(p.grounded, true);

  // Move past edge
  p.x = 128;
  stepPlayerPhysics(p, emptyInput(), [ledge], 0.04, 2000, 800);
  assert.equal(p.grounded, false);
  assert.ok(p.coyoteTimer > 0);

  const ev = stepPlayerPhysics(p, { ...emptyInput(), jumpPressed: true, jumpHeld: true }, [ledge], 0.016, 2000, 800);
  assert.equal(ev.jumped, true);
});

test('ON AIR mode activates secret platforms and boosts attack damage', () => {
  assert.equal(isPlatformActive(secretPlat, false), false);
  assert.equal(isPlatformActive(secretPlat, true), true);

  const p = createInitialPlayer(100, 412);
  const ev = stepPlayerPhysics(p, { ...emptyInput(), onAirPressed: true }, [ground, secretPlat], 0.016, 2000, 800);
  assert.equal(ev.onAirToggled, true);
  assert.equal(p.onAirActive, true);

  const normalDmg = computeAttackDamage('heavy', 0, false);
  const onAirDmg = computeAttackDamage('heavy', 0, true);
  assert.ok(onAirDmg > normalDmg);
});

test('dash moves quickly and grants temporary invulnerability', () => {
  const p = createInitialPlayer(100, 412);
  stepPlayerPhysics(p, emptyInput(), [ground], 0.016, 2000, 800);
  const ev = stepPlayerPhysics(p, { ...emptyInput(), right: true, dashPressed: true }, [ground], 0.016, 2000, 800);
  assert.equal(ev.dashed, true);
  assert.ok(p.vx > 700);
  assert.ok(p.invulnTimer > 0.15);
  assert.equal(p.anim, 'dash');
});

test('attack hitbox is active mid-swing and respects facing direction', () => {
  const p = createInitialPlayer(200, 412);
  p.facing = 1;
  p.attackKind = 'light';
  p.attackDuration = 0.24;
  p.attackTimer = 0.12; // 50% progress -> active
  const rightBox = getPlayerAttackHitbox(p);
  assert.ok(rightBox !== null);
  assert.ok(rightBox.x > p.x);

  p.facing = -1;
  const leftBox = getPlayerAttackHitbox(p);
  assert.ok(leftBox !== null);
  assert.ok(leftBox.x < p.x);
});

test('hitstop scales heavier on heavy attacks and kills', () => {
  assert.ok(computeHitstop('heavy', false) > computeHitstop('light', false));
  assert.ok(computeHitstop('light', true) > computeHitstop('heavy', false));
});

test('boss phase transitions accurately at 68% and 34% thresholds', () => {
  assert.equal(getBossPhase(500, 520), 1);
  assert.equal(getBossPhase(300, 520), 2);
  assert.equal(getBossPhase(150, 520), 3);
});

test('attack token pool caps concurrent attackers at 3', () => {
  const enemies = [
    createEnemy('e1', 'drone', 100, 400, 0, 500),
    createEnemy('e2', 'hound', 200, 400, 0, 500),
    createEnemy('e3', 'golem', 300, 400, 0, 500),
    createEnemy('e4', 'drone', 400, 400, 0, 500),
  ];
  assert.equal(tryAcquireAttackToken(enemies[0], enemies), true);
  assert.equal(tryAcquireAttackToken(enemies[1], enemies), true);
  assert.equal(tryAcquireAttackToken(enemies[2], enemies), true);
  assert.equal(tryAcquireAttackToken(enemies[3], enemies), false);
  assert.equal(countActiveAttackTokens(enemies), 3);

  releaseAttackToken(enemies[1]);
  assert.equal(tryAcquireAttackToken(enemies[3], enemies), true);
});

test('save unlock progression advances highestUnlockedStage and tracks records', () => {
  const next = updateStageUnlock(DEFAULT_SAVE, 0, 1450, 72.4, 5, 5);
  assert.equal(next.highestUnlockedStage, 1);
  assert.equal(next.stageRecords[0].cleared, true);
  assert.equal(next.stageRecords[0].bestScore, 1450);
  assert.equal(next.stageRecords[0].bestTimeSec, 72);
  assert.ok(next.achievements.includes('first_broadcast'));
  assert.ok(next.achievements.includes('shards_s1'));
});

test('AABB overlap handles separated and touching boxes correctly', () => {
  assert.equal(rectsOverlap({ x: 0, y: 0, w: 50, h: 50 }, { x: 40, y: 40, w: 50, h: 50 }), true);
  assert.equal(rectsOverlap({ x: 0, y: 0, w: 50, h: 50 }, { x: 50, y: 0, w: 50, h: 50 }), false);
});

test('live stream chat has at least 400 unique colloquial messages and 50+ users without immediate repeats', () => {
  assert.ok(getTotalUniqueChatMessages() >= 400, `expected >=400 unique messages, got ${getTotalUniqueChatMessages()}`);
  assert.ok(STREAM_CHAT_USERS.length >= 50);
  const gen = new StreamChatGenerator();
  const seen = new Set<string>();
  for (let i = 0; i < 15; i++) {
    const msg = gen.pick('hurt');
    assert.ok(!seen.has(msg.text), `duplicate text picked too quickly: ${msg.text}`);
    seen.add(msg.text);
  }
});

test('mini-boss enemy spawns with scaled dimensions, HP, and display name', () => {
  const mini = createEnemy('mb1', 'golem', 500, 600, 200, 900, {
    isMiniBoss: true,
    displayNameFa: 'غول بازار نئون',
  });
  assert.equal(mini.isMiniBoss, true);
  assert.equal(mini.hp, 330);
  assert.equal(mini.maxHp, 330);
  assert.equal(mini.displayNameFa, 'غول بازار نئون');
  assert.ok(mini.h > 100 && mini.w > 100);
});

test('clearing final stage unlocks Boss Rush and awards shard_hunter and signal_restored achievements', () => {
  const cleared = updateStageUnlock(DEFAULT_SAVE, 8, 5200, 95, 3, 3);
  assert.equal(cleared.campaignCleared, true);
  assert.ok(cleared.achievements.includes('signal_restored'));
  assert.ok(cleared.achievements.includes('shard_hunter'));
});

test('achievements definitions have 12 unique ids', () => {
  const ids = new Set(ACHIEVEMENTS.map((a) => a.id));
  assert.equal(ACHIEVEMENTS.length, 12);
  assert.equal(ids.size, 12);
});

