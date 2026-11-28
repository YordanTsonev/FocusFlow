import { defineConfig } from 'wxt';

// Документация: https://wxt.dev/api/config.html
export default defineConfig({
  // Функция вместо обект – така добавяме Firefox-специфичен ключ само за Firefox build-а.
  manifest: ({ browser }) => ({
    name: 'FocusFlow – Pomodoro & Site Blocker',
    description:
      'Pomodoro таймер, който блокира разсейващите сайтове по време на фокус сесия и води статистика.',
    // Само необходимите разрешения:
    //  storage       – запазване на настройки, състояние на таймера и статистика
    //  alarms        – надеждно отброяване, дори когато service worker-ът е „заспал“
    //  notifications – известие при край на фокус/почивка
    //  activeTab     – бутонът „Блокирай този сайт“ чете адреса на текущия таб само при клик
    permissions: ['storage', 'alarms', 'notifications', 'activeTab'],
    action: {
      default_title: 'FocusFlow',
    },
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'focusflow@students.local',
          strict_min_version: '142.0',
          // Разширението не събира и не изпраща никакви данни.
          data_collection_permissions: { required: ['none'] },
        },
      },
    }),
  }),
});
