/**
 * Chrome strings of the scenes (session 03): the alt text of each painting, keyed by its background id
 * (`t(id)`, so a background without a description does not compile).
 */
import { defineStrings } from '../i18n';

export const t = defineStrings({
  en: {
    'bedroom-morning': 'Bedroom in the morning sun',
    'bedroom-night-lamp': 'Bedroom at night with the lamp on',
    'bedroom-dark': 'Dark bedroom in the moonlight',
    'street-morning': 'Quiet street in the morning',
    office: 'Office',
    cafe: 'Café',
    kitchen: 'Home kitchen',
    'night-food-street': 'Night street-food stall',
  },
  vi: {
    'bedroom-morning': 'Phòng ngủ buổi sáng đầy nắng',
    'bedroom-night-lamp': 'Phòng ngủ ban đêm, đèn ngủ đang bật',
    'bedroom-dark': 'Phòng ngủ tối, ánh trăng qua cửa sổ',
    'street-morning': 'Con phố yên tĩnh buổi sáng',
    office: 'Văn phòng',
    cafe: 'Quán cà phê',
    kitchen: 'Gian bếp ở nhà',
    'night-food-street': 'Quán ăn đêm vỉa hè',
  },
});
