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
    watermark: true,
  },
  breadcrumb: {
    enable: true,
    hideOnlyOne: false,
    showHome: false,
    showIcon: false,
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
    styleType: 'rounded',
  },
  sidebar: {
    collapseWidth: 56,
    width: 236,
  },
  tabbar: {
    enable: false,
    height: 34,
    showMaximize: false,
    styleType: 'card',
  },
  theme: {
    builtinType: 'default',
    colorPrimary: 'hsl(199 89% 48%)',
    mode: 'dark',
    radius: '0.625',
  },
  transition: {
    loading: false,
    progress: true,
  },
  widget: {
    fullscreen: true,
    globalSearch: true,
    languageToggle: false,
    lockScreen: true,
    notification: false,
    timezone: false,
  },
});
