import type { RouteRecordRaw } from 'vue-router';

import { addIcon } from '@vben/icons';

// 展开、折叠和移动菜单共用本地图标，不依赖外部图标服务。
function menuIcon(name: string, path: string) {
  const id = `starpivot:${name}`;
  addIcon(id, {
    width: 24,
    height: 24,
    body: `<path d="${path}" stroke="currentColor" fill="none" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>`,
  });
  return id;
}

const enableSupplyHub = import.meta.env.VITE_ENABLE_SUPPLYHUB === 'true';

// 供应商与管理员共有工作台路由（数据范围由后端按会话角色自动隔离）
const routes: RouteRecordRaw[] = [
  {
    component: () => import('#/views/dashboard/index.vue'),
    meta: {
      authority: ['admin', 'vendor'],
      icon: menuIcon('dashboard', 'M3 3v18h18M8 16v-5m5 5V5m5 11V8'),
      order: 1,
      title: '数据大屏',
    },
    name: 'UploaderDashboard',
    path: '/dashboard',
  },
  {
    component: () => import('#/views/uploader/index.vue'),
    meta: {
      authority: ['admin', 'vendor'],
      icon: menuIcon(
        'uploader',
        'M6 16a5 5 0 0 1 1-10 6 6 0 0 1 11 2 4 4 0 0 1 0 8M12 21V11m-4 4 4-4 4 4',
      ),
      order: 3,
      title: '交付',
    },
    name: 'UploaderWorkbench',
    path: '/uploader',
  },
  {
    component: () => import('#/views/accounts/index.vue'),
    meta: {
      authority: ['admin', 'vendor'],
      icon: menuIcon(
        'accounts',
        'M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M16 4a3.5 3.5 0 0 1 0 7m1 4q5 1 5 6',
      ),
      order: 4,
      title: '账号池',
    },
    name: 'UploaderAccounts',
    path: '/accounts',
  },
  {
    component: () => import('#/views/proxies/index.vue'),
    meta: {
      authority: ['admin', 'vendor'],
      icon: menuIcon(
        'proxies',
        'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M2 12h20M12 2q-8 10 0 20 8-10 0-20',
      ),
      order: 5,
      title: '代理管理',
    },
    name: 'UploaderProxies',
    path: '/proxies',
  },
  {
    component: () => import('#/views/usage/index.vue'),
    meta: {
      authority: ['admin', 'vendor'],
      icon: menuIcon('usage', 'M2 12h5l3-9 4 18 3-9h5'),
      order: 2,
      title: '供给用量',
    },
    name: 'UploaderUsage',
    path: '/usage',
  },
  // 分级管理路由：仅管理员与总代/管理商可见
  {
    component: () => import('#/views/vendors/index.vue'),
    meta: {
      authority: ['admin', 'vendor:agent', 'vendor:manager'],
      icon: menuIcon('vendors', 'M9 2h6v6H9zM2 16h6v6H2zm14 0h6v6h-6zM5 16v-4h14v4m-7-4V8'),
      order: 6,
      title: '下级供应商',
    },
    name: 'UploaderVendors',
    path: '/vendors',
  },
  {
    component: () => import('#/views/faq/index.vue'),
    meta: {
      authority: ['admin', 'vendor'],
      icon: menuIcon(
        'faq',
        'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3h.01',
      ),
      order: 8,
      title: '常见问题',
    },
    name: 'UploaderFaq',
    path: '/faq',
  },
  {
    component: () => import('#/views/_core/profile/index.vue'),
    meta: { authority: ['admin', 'vendor'], hideInMenu: true, title: '个人中心' },
    name: 'UploaderProfile',
    path: '/profile',
  },
  {
    component: () => import('#/views/_core/fallback/forbidden.vue'),
    meta: { authority: ['admin', 'vendor'], hideInMenu: true, title: '无访问权限' },
    name: 'UploaderForbidden',
    path: '/403',
  },
  {
    component: () => import('#/views/_core/fallback/internal-error.vue'),
    meta: { authority: ['admin', 'vendor'], hideInMenu: true, title: '服务异常' },
    name: 'UploaderInternalError',
    path: '/500',
  },
  {
    component: () => import('#/views/_core/fallback/offline.vue'),
    meta: {
      authority: ['admin', 'vendor'],
      hideInMenu: true,
      noBasicLayout: true,
      title: '网络离线',
    },
    name: 'UploaderOffline',
    path: '/offline',
  },
];

// 管理员专属路由：Supply Hub 仅平台管理员可见，供应商不可访问
if (enableSupplyHub) {
  routes.push({
    meta: {
      authority: ['admin'],
      icon: menuIcon('supplyhub', 'm2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5'),
      order: 7,
      title: 'Supply Hub',
    },
    name: 'SupplyHubRoot',
    path: '/supplyhub',
    redirect: '/supplyhub/nevermore',
    children: [
      {
        component: () => import('#/views/supplyhub/nevermore.vue'),
        meta: {
          authority: ['admin'],
          icon: menuIcon(
            'database',
            'M3 5a9 3 0 1 0 18 0 9 3 0 1 0-18 0v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0',
          ),
          title: '账号供应',
        },
        name: 'SupplyHubNevermore',
        path: '/supplyhub/nevermore',
      },
      {
        component: () => import('#/views/supplyhub/newapi.vue'),
        meta: {
          authority: ['admin'],
          icon: menuIcon('key', 'M11 13a6 6 0 1 1 3 2l-2 2H9v3H6v2H2v-4zM17 7h.01'),
          title: 'API Key 渠道',
        },
        name: 'SupplyHubNewApi',
        path: '/supplyhub/newapi',
      },
    ],
  });
}

export default routes;
