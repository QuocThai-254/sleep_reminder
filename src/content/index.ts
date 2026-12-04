/**
 * STUB written by session 01; owner: session 04 (T12 wires the reviewed 3 × 50 messages, the titles and
 * the reaction lines). Holds only the owner's sentences, copied verbatim from PROJECT AC2.2 and AC4.3.
 * Character lines and notification texts are Vietnamese content (ADR-009).
 */
import type { FixedLines, Messages, NotificationTitles, ReactionLines } from '../contracts';
import { REACTION_IDS } from '../contracts';

export const MESSAGES: Messages = {
  morning: ['Chào vợ iu buổi sáng, dậy thui nè, anh hun cái hehe'],
  lunch: ['Bé bi cưng iu của anh ơi đặt đồ ăn nè'],
  afternoon: ['Vợ bi xinh iu nhớ lâu lâu nghỉ tay xíu nha, anh nhớ vợ lausmmm iu em nhứt chên đời'],
};

/** Placeholder titles until T12. */
export const NOTIFICATION_TITLES: NotificationTitles = {
  morning: 'Sleep Reminder',
  lunch: 'Sleep Reminder',
  afternoon: 'Sleep Reminder',
};

/** Empty pools until T12: reactions show no bubble outside the fixed-line scenes. */
export const REACTION_LINES = Object.fromEntries(
  REACTION_IDS.map((id) => [id, [] as readonly string[]]),
) as ReactionLines;

export const FIXED_LINES: FixedLines = {
  evening: 'có người thật kế bên ròi còn tìm tui chi pè',
  nightChill: 'Đang giờ tự chill, cần gì kím người thiệc đi, nó gảnh tui thì hong',
  sleep: 'zzzzzz',
};
