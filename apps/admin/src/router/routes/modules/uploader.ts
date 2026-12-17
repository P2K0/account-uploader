import type { RouteRecordRaw } from 'vue-router';

const enableSupplyHub = import.meta.env.VITE_ENABLE_SUPPLYHUB === 'true';

// 供应商与管理员共有工作台路由（数据范围由后端按会话角色自动隔离）
const routes: RouteRecordRaw[] = [
  {
    component: () => import('#/views/dashboard/index.vue'),
    meta: {
      authority: ['admin', 'vendor'],
      icon: 'lucide:bar-chart-3',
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
      icon: 'lucide:upload-cloud',
      order: 2,
      title: '交付',
    },
    name: 'UploaderWorkbench',
    path: '/uploader',
  },
  {
    component: () => import('#/views/accounts/index.vue'),
    meta: {
      authority: ['admin', 'vendor'],
      icon: 'lucide:users',
      order: 3,
      title: '账号列表',
    },
    name: 'UploaderAccounts',
    path: '/accounts',
  },
  {
    component: () => import('#/views/proxies/index.vue'),
    meta: {
      authority: ['admin', 'vendor'],
      icon: 'lucide:globe',
      order: 4,
      title: '代理管理',
    },
    name: 'UploaderProxies',
    path: '/proxies',
  },
  {
    component: () => import('#/views/usage/index.vue'),
    meta: {
      authority: ['admin', 'vendor'],
      icon: 'lucide:activity',
      order: 5,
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
      icon: 'lucide:network',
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
      icon: 'lucide:circle-help',
      order: 8,
      title: '常见问题 (FAQ)',
    },
    name: 'UploaderFaq',
    path: '/faq',
  },
];

// 管理员专属路由：Supply Hub 仅平台管理员可见，供应商不可访问
if (enableSupplyHub) {
  routes.push({
    meta: {
      authority: ['admin'],
      icon: 'lucide:layers',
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
          icon: 'lucide:database',
          title: '账号供应 (Nevermore)',
        },
        name: 'SupplyHubNevermore',
        path: '/supplyhub/nevermore',
      },
      {
        component: () => import('#/views/supplyhub/newapi.vue'),
        meta: {
          authority: ['admin'],
          icon: 'lucide:key-round',
          title: 'API Key 渠道 (NewAPI)',
        },
        name: 'SupplyHubNewApi',
        path: '/supplyhub/newapi',
      },
    ],
  });
}

export default routes;
