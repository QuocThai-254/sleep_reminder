/**
 * Chrome strings of the wardrobe sheet (session 02): its title, the Auto card and the note shown while a
 * special pose keeps its own outfit (ADR-018). The outfit labels live with the character
 * (`src/character/strings.ts`).
 */
import { defineStrings } from '../../i18n';

export const t = defineStrings({
  en: {
    title: 'Wardrobe',
    auto: 'Auto',
    autoCaption: '(follow time)',
    noteSleepy: 'He is still in his pajamas while he wakes up.',
    noteCook: 'He keeps his chef outfit on while he cooks.',
    noteSitLaptop: 'He is in his pajamas for his evening chill.',
    noteLieSleep: 'He is in his pajamas while he sleeps.',
    noteOther: 'He keeps his outfit in this scene.',
    noteLater: 'You can dress him up again when he is standing.',
  },
  vi: {
    title: 'Tủ đồ',
    auto: 'Tự động',
    autoCaption: '(theo giờ)',
    noteSleepy: 'Anh ấy mới ngủ dậy nên vẫn mặc đồ ngủ.',
    noteCook: 'Anh ấy đang nấu ăn nên mặc đồ đầu bếp.',
    noteSitLaptop: 'Anh ấy đang thư giãn buổi tối nên mặc đồ ngủ.',
    noteLieSleep: 'Anh ấy đang ngủ nên vẫn mặc đồ ngủ.',
    noteOther: 'Anh ấy giữ nguyên trang phục trong cảnh này.',
    noteLater: 'Đợi anh ấy đứng lên rồi thay đồ nhé.',
  },
});
