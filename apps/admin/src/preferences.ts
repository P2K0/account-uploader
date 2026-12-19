import { defineOverridesPreferences, preferences, updatePreferences } from '@vben/preferences';

export const DEFAULT_AVATAR = `${import.meta.env.BASE_URL}avatar.png`;
export const APP_LOGO = `${import.meta.env.BASE_URL}logo.svg`;

export function normalizeAvatarUrl(avatar?: null | string): string {
  const value = typeof avatar === 'string' ? avatar.trim() : '';
  if (
    !value ||
    value === '/avatar.png' ||
    value === '/avatar.svg' ||
    value.startsWith('svg:') ||
    /^https?:\/\//i.test(value)
  ) {
    return DEFAULT_AVATAR;
  }
  return value;
}

// bootstrap.ts 的旧版一次性初始化强制写入深色。由此处接管，保留 Vben 已缓存的主题。
try {
  if (localStorage.getItem('sp:ui-workbench-version') !== 'agy-v2') {
    localStorage.setItem('sp:ui-workbench-version', 'agy-v2');
  }
} catch {
  // 存储禁用时使用内存中的默认偏好。
}

const layoutDefaults = {
  app: {
    contentPaddingBottom: 40,
    contentPaddingLeft: 28,
    contentPaddingRight: 28,
    contentPaddingTop: 24,
    preferencesButtonPosition: 'user-dropdown',
  },
  breadcrumb: { enable: false },
  header: { height: 52 },
  sidebar: { collapseWidth: 56, width: 224 },
  widget: {
    fullscreenButtonPosition: 'user-dropdown',
    globalSearchButtonPosition: 'user-dropdown',
    lockScreenButtonPosition: 'user-dropdown',
    logoutButtonPosition: 'user-dropdown',
    refreshButtonPosition: 'user-dropdown',
    sidebarToggle: false,
    themeToggle: true,
    themeToggleButtonPosition: 'header',
  },
} as const;

export function migrateWorkbenchLayout() {
  // 仅迁移前一版的布局基线，已保存的浅色、深色、系统跟随均不变。
  if (preferences.header.height === 48 && preferences.sidebar.width === 236) {
    updatePreferences(layoutDefaults);
  }
}

export const overridesPreferences = defineOverridesPreferences({
  app: {
    ...layoutDefaults.app,
    defaultAvatar: DEFAULT_AVATAR,
    defaultHomePath: '/dashboard',
    // 用户菜单保留偏好设置抽屉入口，便于按需微调布局
    enablePreferences: true,
    locale: 'zh-CN',
    name: import.meta.env.VITE_APP_TITLE || '星枢',
    watermark: true,
  },
  breadcrumb: {
    ...layoutDefaults.breadcrumb,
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
  header: layoutDefaults.header,
  logo: {
    enable: true,
    fit: 'contain',
    source: APP_LOGO,
    sourceDark: APP_LOGO,
  },
  navigation: {
    styleType: 'rounded',
  },
  sidebar: layoutDefaults.sidebar,
  tabbar: {
    enable: false,
    height: 34,
    showMaximize: false,
    styleType: 'card',
  },
  theme: {
    builtinType: 'default',
    colorPrimary: 'hsl(225 76.5% 53.3%)',
    mode: 'light',
    radius: '0.25',
  },
  transition: {
    loading: false,
    progress: true,
  },
  widget: {
    ...layoutDefaults.widget,
    fullscreen: true,
    globalSearch: true,
    languageToggle: false,
    lockScreen: true,
    notification: false,
    timezone: false,
  },
});
