import { defineOverridesPreferences } from '@vben/preferences';

export const DEFAULT_AVATAR = '/avatar.png';
export const APP_LOGO = '/logo.svg';

export function normalizeAvatarUrl(avatar?: null | string): string {
  const value = typeof avatar === 'string' ? avatar.trim() : '';
  if (
    !value ||
    value === '/avatar.svg' ||
    value.startsWith('svg:') ||
    /^https?:\/\//i.test(value)
  ) {
    return DEFAULT_AVATAR;
  }
  return value;
}

export const overridesPreferences = defineOverridesPreferences({
  app: {
    defaultAvatar: DEFAULT_AVATAR,
    defaultHomePath: '/dashboard',
    // 保留右上角偏好设置抽屉入口，便于按需微调布局
    enablePreferences: true,
    locale: 'zh-CN',
    name: import.meta.env.VITE_APP_TITLE || '星枢',
  },
  breadcrumb: {
    enable: true,
    hideOnlyOne: true,
    showHome: false,
    showIcon: true,
    styleType: 'normal',
  },
  copyright: {
    companyName: '',
    companySiteLink: '',
    date: '',
    enable: false,
    icp: '',
    icpLink: '',
    settingShow: false,
  },
  header: {
    height: 48,
  },
  logo: {
    enable: true,
    fit: 'contain',
    source: APP_LOGO,
    sourceDark: APP_LOGO,
  },
  navigation: {
    styleType: 'plain',
  },
  sidebar: {
    collapseWidth: 56,
    width: 220,
  },
  tabbar: {
    height: 34,
    showMaximize: false,
    styleType: 'card',
  },
  theme: {
    builtinType: 'sky-blue',
    colorPrimary: 'hsl(199 89% 48%)',
    mode: 'dark',
    radius: '0.5',
  },
  transition: {
    loading: false,
    progress: true,
  },
  widget: {
    fullscreen: false,
    globalSearch: false,
    languageToggle: false,
    lockScreen: false,
    notification: false,
    timezone: false,
  },
});
