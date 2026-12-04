/** Hit zones on the character (PROJECT AC4.1). `hand-left` is the character's own left hand. */
export const ZONE_IDS = ['head', 'face', 'body', 'hand-left', 'hand-right', 'feet'] as const;
export type ZoneId = (typeof ZONE_IDS)[number];

/** Recognised gestures (PROJECT AC4.1). */
export const GESTURE_IDS = [
  'tap',
  'double-tap',
  'triple-tap',
  'long-press',
  'swipe-left',
  'swipe-right',
  'swipe-up',
  'swipe-down',
  'shake',
] as const;
export type GestureId = (typeof GESTURE_IDS)[number];

/** Short animations the character can play (PROJECT AC4.2, AC4.3, AC11.1). */
export const REACTION_IDS = [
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
  'yawn',
  'stretch',
  'turn-over',
  'sleep-mumble',
  'type-faster',
  'stir-pot',
  'sip-tea',
  'pillow-toss',
] as const;
export type ReactionId = (typeof REACTION_IDS)[number];

/** A recognised touch on the character. */
export interface InteractionEvent {
  /** Touched zone; `null` for gestures without a zone (shake). */
  zone: ZoneId | null;
  gesture: GestureId;
}

/** What the character does in response to an interaction. */
export interface InteractionDecision {
  reaction: ReactionId;
  /** Speech-bubble line (Vietnamese content), or `null` for no bubble. */
  line: string | null;
}
