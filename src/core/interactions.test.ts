/** @vitest-environment node */
import { describe, expect, it } from 'vitest';
import type { InteractionEvent, PoseId, ReactionId, SceneState } from '../contracts';
import { GESTURE_IDS, REACTION_IDS, ZONE_IDS } from '../contracts';
import { FIXED_LINES, REACTION_LINES } from '../content';
import { decideInteraction, reactionFor } from './interactions';
import { rngFor } from './rng';
import { resolveScene } from './schedule';

const SEED = '0123456789abcdef0123456789abcdef';
const on = (day: number, hours: number, minutes: number): Date =>
  new Date(2026, 11, day, hours, minutes);

/** One state per scene; with this seed 2026-12-08 is a kitchen lunch and 2026-12-04 a café lunch. */
const STATES: Record<string, SceneState> = {
  sleep: resolveScene(on(4, 3, 0), SEED),
  'wake-up': resolveScene(on(4, 8, 10), SEED),
  morning: resolveScene(on(4, 9, 30), SEED),
  lunch: resolveScene(on(4, 12, 0), SEED),
  'lunch-kitchen': resolveScene(on(8, 12, 0), SEED),
  afternoon: resolveScene(on(4, 15, 0), SEED),
  evening: resolveScene(on(4, 19, 30), SEED),
  'night-chill': resolveScene(on(4, 22, 30), SEED),
};
const EVENTS: InteractionEvent[] = [null, ...ZONE_IDS].flatMap((zone) =>
  GESTURE_IDS.map((gesture) => ({ zone, gesture })),
);
/** A synthetic state of `pose` without a fixed line, to test the pose rules on their own. */
const posed = (pose: PoseId): SceneState => ({ ...STATES.morning!, pose });
const always = (value: number) => () => value;

/** Reactions chosen for every touch, `rounds` times with a seeded generator. */
function reactionsIn(state: SceneState, rounds = 40): ReactionId[] {
  const rand = rngFor('interaction-test', state.scene, state.pose);
  return Array.from({ length: rounds }, () =>
    EVENTS.map((e) => decideInteraction(state, e, rand).reaction),
  ).flat();
}

describe('reactionFor: zone × gesture table (AC4.1, AC4.2)', () => {
  it('maps every zone and gesture to a known reaction', () => {
    for (const e of EVENTS) expect(REACTION_IDS).toContain(reactionFor(e));
  });

  it('follows the examples of PROJECT AC4.2', () => {
    const asked = (zone: InteractionEvent['zone'], gesture: InteractionEvent['gesture']) =>
      reactionFor({ zone, gesture });
    expect(asked('head', 'tap')).toBe('happy-squint');
    expect(asked('face', 'tap')).toBe('blush');
    expect(asked('face', 'double-tap')).toBe('puff-cheeks');
    expect(asked('body', 'tap')).toBe('giggle');
    expect(asked('feet', 'tap')).toBe('hop');
    expect(asked('body', 'long-press')).toBe('hug');
    expect(asked('body', 'swipe-left')).toBe('spin-dizzy');
    expect(asked('hand-right', 'double-tap')).toBe('wave');
    expect(asked('hand-left', 'tap')).toBe('high-five');
    expect(asked('head', 'double-tap')).toBe('surprised');
    for (const zone of ZONE_IDS) expect(asked(zone, 'triple-tap')).toBe('laugh');
    for (const zone of [null, ...ZONE_IDS]) expect(asked(zone, 'shake')).toBe('dizzy-stars');
  });

  it('reaches at least the 12 base reactions while standing', () => {
    const reached = new Set(reactionsIn(STATES.morning!, 1));
    expect(reached.size).toBeGreaterThanOrEqual(12);
    for (const reaction of [
      'happy-squint',
      'blush',
      'puff-cheeks',
      'giggle',
      'hop',
      'hug',
      'spin-dizzy',
      'laugh',
      'wave',
      'high-five',
      'dizzy-stars',
      'surprised',
    ] as const) {
      expect(reached).toContain(reaction);
    }
  });
});

describe('decideInteraction', () => {
  it('answers every touch in every scene with a valid reaction and line', () => {
    for (const state of Object.values(STATES)) {
      const rand = rngFor('valid', state.scene);
      for (const e of EVENTS) {
        for (let round = 0; round < 5; round++) {
          const { reaction, line } = decideInteraction(state, e, rand);
          expect(REACTION_IDS).toContain(reaction);
          if (state.fixedLine !== null) expect(line).toBe(state.fixedLine);
          else expect(REACTION_LINES[reaction]).toContain(line);
        }
      }
    }
  });

  it('stays valid for the extreme generator values 0 and 0.999…', () => {
    for (const state of Object.values(STATES)) {
      for (const value of [0, 0.999_999_999]) {
        for (const e of EVENTS) {
          const { reaction, line } = decideInteraction(state, e, always(value));
          expect(REACTION_IDS).toContain(reaction);
          expect(line).not.toBeNull();
        }
      }
    }
  });

  it('says the fixed evening line, sulking or surprised (AC4.3)', () => {
    for (const e of EVENTS) {
      const decision = decideInteraction(STATES.evening!, e, rngFor('evening'));
      expect(decision.line).toBe(FIXED_LINES.evening);
      expect(['puff-cheeks', 'surprised']).toContain(decision.reaction);
    }
    expect(new Set(reactionsIn(STATES.evening!))).toEqual(new Set(['puff-cheeks', 'surprised']));
  });

  it('says the fixed night-chill line and keeps typing (AC4.3)', () => {
    for (const e of EVENTS) {
      expect(decideInteraction(STATES['night-chill']!, e, rngFor('night'))).toEqual({
        reaction: 'type-faster',
        line: FIXED_LINES.nightChill,
      });
    }
  });

  it('says zzzzzz and stays asleep, turning over or mumbling (AC4.3)', () => {
    for (const e of EVENTS) {
      const decision = decideInteraction(STATES.sleep!, e, rngFor('sleep'));
      expect(decision.line).toBe(FIXED_LINES.sleep);
      expect(['turn-over', 'sleep-mumble']).toContain(decision.reaction);
    }
    expect(new Set(reactionsIn(STATES.sleep!))).toEqual(new Set(['turn-over', 'sleep-mumble']));
  });

  it('uses the reaction lines in the scenes without a fixed line', () => {
    const decision = decideInteraction(
      STATES.afternoon!,
      { zone: 'head', gesture: 'tap' },
      always(0),
    );
    expect(decision).toEqual({ reaction: 'happy-squint', line: REACTION_LINES['happy-squint'][0] });
    const last = decideInteraction(STATES.morning!, { zone: 'body', gesture: 'tap' }, always(0.99));
    expect(last.line).toBe(REACTION_LINES.giggle.at(-1));
  });

  it('is deterministic for the same generator sequence', () => {
    const run = (): unknown[] => {
      const rand = rngFor('same');
      return EVENTS.map((e) => decideInteraction(STATES['wake-up']!, e, rand));
    };
    expect(run()).toEqual(run());
  });
});

describe('decideInteraction: pose-aware reactions', () => {
  const share = (reactions: ReactionId[], wanted: readonly ReactionId[]): number =>
    reactions.filter((r) => wanted.includes(r)).length / reactions.length;

  it('is mostly yawning and stretching while still sleepy', () => {
    const reactions = reactionsIn(STATES['wake-up']!);
    expect(share(reactions, ['yawn', 'stretch'])).toBeGreaterThan(0.6);
    expect(reactions).not.toContain('hop');
    expect(reactions).not.toContain('spin-dizzy');
    expect(new Set(reactions).size).toBeGreaterThan(4);
    // When the pose takes over: a long press makes him stretch, a head pat makes him yawn.
    const sleepy = STATES['wake-up']!;
    expect(
      decideInteraction(sleepy, { zone: 'body', gesture: 'long-press' }, always(0)).reaction,
    ).toBe('stretch');
    expect(decideInteraction(sleepy, { zone: 'head', gesture: 'tap' }, always(0)).reaction).toBe(
      'yawn',
    );
    expect(decideInteraction(sleepy, { zone: 'head', gesture: 'tap' }, always(0.9)).reaction).toBe(
      'happy-squint',
    );
  });

  it('keeps stirring the pot while cooking', () => {
    const reactions = reactionsIn(STATES['lunch-kitchen']!);
    expect(STATES['lunch-kitchen']!.pose).toBe('cook');
    expect(share(reactions, ['stir-pot'])).toBeGreaterThan(0.45);
    for (const unfit of ['hop', 'spin-dizzy', 'hug'] as const)
      expect(reactions).not.toContain(unfit);
  });

  it('keeps typing at the laptop and only turns over or mumbles in bed', () => {
    const typing = reactionsIn(posed('sit-laptop'));
    expect(share(typing, ['type-faster'])).toBeGreaterThan(0.45);
    for (const unfit of ['hop', 'spin-dizzy', 'hug'] as const) expect(typing).not.toContain(unfit);
    expect(new Set(reactionsIn(posed('lie-sleep')))).toEqual(
      new Set(['turn-over', 'sleep-mumble']),
    );
  });

  it('leaves the standing reactions untouched', () => {
    for (const e of EVENTS) {
      expect(decideInteraction(STATES.afternoon!, e, always(0)).reaction).toBe(reactionFor(e));
    }
  });
});
