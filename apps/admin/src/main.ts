import { initPreferences, updatePreferences } from '@vben/preferences';
import { unmountGlobalLoading } from '@vben/utils';

import { APP_LOGO, DEFAULT_AVATAR, overridesPreferences } from './preferences';

/**
 * 应用初始化完成之后再进行页面加载渲染
 */
async function initApplication() {
  // name用于指定项目唯一标识
  // 用于区分不同项目的偏好设置以及存储数据的key前缀以及其他一些需要隔离的数据
  const env = import.meta.env.PROD ? 'prod' : 'dev';
  const appVersion = import.meta.env.VITE_APP_VERSION;
  const namespace = `${import.meta.env.VITE_APP_NAMESPACE}-${appVersion}-${env}`;

  // app偏好设置初始化
  await initPreferences({
    namespace,
    overrides: overridesPreferences,
  });

  // 强制清理浏览器 localStorage 中残留的版权、旧 Vben Logo、默认头像与全屏遮罩缓存
  updatePreferences({
    app: {
      defaultAvatar: DEFAULT_AVATAR,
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
    logo: {
      enable: true,
      fit: 'contain',
      source: APP_LOGO,
      sourceDark: APP_LOGO,
    },
    transition: {
      loading: false,
    },
  });

  // 启动应用并挂载
  // vue应用主要逻辑及视图
  const { bootstrap } = await import('./bootstrap');
  await bootstrap(namespace);

  // 移除并销毁loading
  unmountGlobalLoading();
}

void initApplication();
