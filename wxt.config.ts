import { defineConfig } from 'wxt';
export default defineConfig({
  manifest: ({ browser }) => ({
    name: 'FocusFlow – Pomodoro & Site Blocker',
    description:
      'Pomodoro таймер, който блокира разсейващите сайтове по време на фокус сесия и води статистика.',
    permissions: ['storage', 'alarms', 'notifications', 'activeTab'],
    action: {
      default_title: 'FocusFlow',
    },
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'focusflow@students.local',
          strict_min_version: '142.0',
          data_collection_permissions: { required: ['none'] },
        },
      },
    }),
  }),
});
