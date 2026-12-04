/**
 * Interaction rules (PROJECT F4): touched zone × gesture → reaction, adapted to the pose, and the speech
 * line. Evening, night-chill and sleep always answer with the owner's fixed line (AC4.3).
 */
import type {
  GestureId,
  InteractionDecision,
  InteractionEvent,
  PoseId,
  ReactionId,
  SceneId,
  SceneState,
  ZoneId,
} from '../contracts';
import { REACTION_LINES } from '../content';
import { pick } from './rng';

type TouchGesture = Exclude<GestureId, 'shake'>;

const HAND: Record<TouchGesture, ReactionId> = {
  tap: 'high-five',
  'double-tap': 'wave',
  'triple-tap': 'laugh',
  'long-press': 'hug',
  'swipe-left': 'wave',
  'swipe-right': 'wave',
  'swipe-up': 'high-five',
  'swipe-down': 'wave',
};

/** What each touch asks for in the `stand` pose (AC4.2: pat, poke, tickle, hug, spin, high-five…). */
const TOUCH_REACTIONS: Record<ZoneId, Record<TouchGesture, ReactionId>> = {
  head: {
    tap: 'happy-squint',
    'double-tap': 'surprised',
    'triple-tap': 'laugh',
    'long-press': 'happy-squint',
    'swipe-left': 'happy-squint',
    'swipe-right': 'happy-squint',
    'swipe-up': 'surprised',
    'swipe-down': 'happy-squint',
  },
  face: {
    tap: 'blush',
    'double-tap': 'puff-cheeks',
    'triple-tap': 'laugh',
    'long-press': 'blush',
    'swipe-left': 'puff-cheeks',
    'swipe-right': 'puff-cheeks',
    'swipe-up': 'surprised',
    'swipe-down': 'blush',
  },
  body: {
    tap: 'giggle',
    'double-tap': 'giggle',
    'triple-tap': 'laugh',
    'long-press': 'hug',
    'swipe-left': 'spin-dizzy',
    'swipe-right': 'spin-dizzy',
    'swipe-up': 'hop',
    'swipe-down': 'surprised',
  },
  'hand-left': HAND,
  'hand-right': HAND,
  feet: {
    tap: 'hop',
    'double-tap': 'hop',
    'triple-tap': 'laugh',
    'long-press': 'giggle',
    'swipe-left': 'spin-dizzy',
    'swipe-right': 'spin-dizzy',
    'swipe-up': 'hop',
    'swipe-down': 'surprised',
  },
};

/** The reaction a touch asks for, before scene and pose rules: shaking always makes him dizzy. */
export function reactionFor(e: InteractionEvent): ReactionId {
  if (e.gesture === 'shake') return 'dizzy-stars';
  if (e.zone === null) return 'surprised';
  return TOUCH_REACTIONS[e.zone][e.gesture];
}

interface PoseRule {
  /** Reactions the pose leans towards. */
  favourites: readonly ReactionId[];
  /** Chance that a fitting reaction is still replaced by a favourite. */
  bias: number;
  /** Reactions that do not fit the pose; they become a favourite. */
  unfit: readonly ReactionId[];
}

const POSE_RULES: Record<PoseId, PoseRule> = {
  stand: { favourites: [], bias: 0, unfit: [] },
  sleepy: { favourites: ['yawn', 'stretch'], bias: 0.6, unfit: ['hop', 'spin-dizzy'] },
  cook: { favourites: ['stir-pot'], bias: 0.5, unfit: ['hop', 'spin-dizzy', 'hug'] },
  'sit-laptop': { favourites: ['type-faster'], bias: 0.5, unfit: ['hop', 'spin-dizzy', 'hug'] },
  'lie-sleep': { favourites: ['turn-over', 'sleep-mumble'], bias: 1, unfit: [] },
};

/** Reactions that suit the mood of the owner's fixed line in each fixed-line scene. */
const FIXED_LINE_REACTIONS: Partial<Record<SceneId, readonly ReactionId[]>> = {
  evening: ['puff-cheeks', 'surprised'],
  'night-chill': ['type-faster'],
  sleep: ['turn-over', 'sleep-mumble'],
};

function favouriteOf(pose: PoseId, e: InteractionEvent, rand: () => number): ReactionId {
  if (pose === 'sleepy') {
    // Still half asleep: pulling at him makes him stretch, touching his face makes him yawn.
    if (e.gesture === 'long-press' || e.gesture === 'swipe-up') return 'stretch';
    if (e.zone === 'head' || e.zone === 'face') return 'yawn';
  }
  return pick(POSE_RULES[pose].favourites, rand);
}

/** The asked reaction adapted to `pose`: unfit reactions become a favourite, fitting ones sometimes. */
function fitToPose(
  pose: PoseId,
  asked: ReactionId,
  e: InteractionEvent,
  rand: () => number,
): ReactionId {
  const rule = POSE_RULES[pose];
  if (rule.favourites.length === 0) return asked;
  if (rule.unfit.includes(asked) || rand() < rule.bias) return favouriteOf(pose, e, rand);
  return asked;
}

/**
 * Reaction and speech line for a touch. Scenes with a fixed line (evening, night-chill, sleep) always
 * say it with a reaction that suits it; elsewhere the reaction follows the touch and the pose, and the
 * line is a random one of that reaction.
 */
export function decideInteraction(
  state: SceneState,
  e: InteractionEvent,
  rand: () => number,
): InteractionDecision {
  const asked = reactionFor(e);
  if (state.fixedLine !== null) {
    const fitting = FIXED_LINE_REACTIONS[state.scene];
    const reaction = !fitting
      ? fitToPose(state.pose, asked, e, rand)
      : fitting.includes(asked)
        ? asked
        : pick(fitting, rand);
    return { reaction, line: state.fixedLine };
  }
  const reaction = fitToPose(state.pose, asked, e, rand);
  const lines = REACTION_LINES[reaction];
  return { reaction, line: lines.length > 0 ? pick(lines, rand) : null };
}
