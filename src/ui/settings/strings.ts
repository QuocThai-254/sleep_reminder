/**
 * Chrome strings of the Settings sheet (session 05). Not here: the language section's heading and the
 * language names, which read the same in both languages. Android settings paths use the system's labels.
 */
import { defineStrings } from '../../i18n';

export const t = defineStrings({
  en: {
    title: 'Settings',
    reminders: 'Reminders',
    morning: 'Morning',
    morningDetail: '08:00 · good morning',
    lunch: 'Lunch',
    lunchDetail: '11:00 · time to order lunch',
    afternoon: 'Afternoon',
    afternoonDetail: 'Two little check-ins, 13:00–18:00',
    notificationsOn: 'Notifications are on.',
    notificationsPrompt: 'Notifications are off. Allow them to get the reminders.',
    notificationsDenied:
      'Notifications are blocked. Turn them on in Android Settings › Apps › Sleep Reminder › Notifications.',
    browserOn: 'Browser notifications are on; reminders also show inside the app.',
    browserPrompt:
      'Reminders show inside the app. Allow browser notifications to get them from the system too.',
    browserDenied: 'Browser notifications are blocked; reminders still show inside the app.',
    exactOff:
      'Exact alarms are off, so reminders can come a few minutes late. Turn on Android Settings › Apps › Special app access › Alarms & reminders › Sleep Reminder.',
    allow: 'Allow notifications',
    test: 'Send a test notification',
    testSent: 'Sent. Check the notification bar.',
    testFailed: 'Could not send: notifications are blocked.',
    sleepDiary: 'Sleep diary',
    usageAccess: 'Usage access',
    usageOpen: 'Open',
    usageOn: 'On',
    usageOff: 'Off · tap Open and allow Sleep Reminder',
    usageUnsupported: 'Needs Android 9 or newer; only screen-offs inside the app are noted',
    usagePreview: 'Not needed in the preview',
    usageNote:
      'Usage access lets the app read only when the screen turned on or off and when the phone was unlocked, to note the time of falling asleep. Nothing leaves the phone.',
    usageNotePreview:
      'Web preview: the diary reads the synthetic screen events added in the debug panel.',
    openDiary: 'Open sleep diary',
    outfit: 'Outfit',
    resetOutfit: 'Reset outfit',
    resetOutfitDetail: 'He dresses for the time of day again',
    outfitReset: 'He follows the time again.',
    about: 'About',
    aboutDetail: 'Everything stays on this phone: no account, no internet.',
  },
  vi: {
    title: 'Cài đặt',
    reminders: 'Lời nhắc',
    morning: 'Buổi sáng',
    morningDetail: '08:00 · chào buổi sáng',
    lunch: 'Buổi trưa',
    lunchDetail: '11:00 · đến giờ đặt cơm trưa',
    afternoon: 'Buổi chiều',
    afternoonDetail: 'Hai lần hỏi thăm nho nhỏ, 13:00–18:00',
    notificationsOn: 'Thông báo đang bật.',
    notificationsPrompt: 'Thông báo đang tắt. Cho phép để nhận lời nhắc nhé.',
    notificationsDenied:
      'Thông báo đang bị chặn. Bật lại trong Cài đặt Android › Ứng dụng › Sleep Reminder › Thông báo.',
    browserOn: 'Thông báo của trình duyệt đang bật; lời nhắc cũng hiện ngay trong app.',
    browserPrompt:
      'Lời nhắc hiện ngay trong app. Cho phép thông báo của trình duyệt để nhận cả từ hệ thống.',
    browserDenied: 'Thông báo của trình duyệt đang bị chặn; lời nhắc vẫn hiện trong app.',
    exactOff:
      'Báo thức chính xác đang tắt nên lời nhắc có thể trễ vài phút. Bật trong Cài đặt Android › Ứng dụng › Quyền truy cập đặc biệt › Chuông báo và lời nhắc › Sleep Reminder.',
    allow: 'Cho phép thông báo',
    test: 'Gửi thử một thông báo',
    testSent: 'Đã gửi. Xem thanh thông báo nhé.',
    testFailed: 'Không gửi được: thông báo đang bị chặn.',
    sleepDiary: 'Nhật ký ngủ',
    usageAccess: 'Truy cập dữ liệu sử dụng',
    usageOpen: 'Mở',
    usageOn: 'Bật',
    usageOff: 'Tắt · chạm Mở rồi cho phép Sleep Reminder',
    usageUnsupported: 'Cần Android 9 trở lên; chỉ ghi được lúc tắt màn hình khi đang mở app',
    usagePreview: 'Không cần trong bản xem trước',
    usageNote:
      'Quyền này chỉ cho app biết lúc màn hình bật, tắt và lúc mở khóa, để ghi lại giờ ngủ. Không có gì rời khỏi điện thoại.',
    usageNotePreview:
      'Bản xem trước trên web: nhật ký đọc các sự kiện màn hình giả lập thêm từ bảng debug.',
    openDiary: 'Mở nhật ký ngủ',
    outfit: 'Trang phục',
    resetOutfit: 'Đặt lại trang phục',
    resetOutfitDetail: 'Anh ấy lại mặc đồ theo giờ trong ngày',
    outfitReset: 'Anh ấy lại mặc theo giờ rồi.',
    about: 'Thông tin',
    aboutDetail: 'Mọi thứ chỉ ở trên điện thoại này: không tài khoản, không internet.',
  },
});
