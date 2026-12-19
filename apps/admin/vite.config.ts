import { cwd } from 'node:process';

import { defineConfig, viteCssLayerPlugin } from '@vben/vite-config';

import ElementPlus from 'unplugin-element-plus/vite';
import { loadEnv } from 'vite';

export default defineConfig(async (config) => {
  const mode = config?.mode || 'development';
  const env = loadEnv(mode, cwd(), '');
  const apiProxyTarget =
    env.VITE_API_PROXY_TARGET?.trim() || 'http://127.0.0.1:3001';

  return {
    application: {},
    vite: {
      define: {
        'import.meta.env.VITE_APP_TITLE': JSON.stringify(
          env.VITE_APP_TITLE || '星枢',
        ),
      },
      plugins: [
        // element-plus 的 css 包进 @layer el，使 Tailwind 工具类可覆盖组件样式
        viteCssLayerPlugin({ layerName: 'el', packageName: 'element-plus' }),
        ElementPlus({ format: 'esm' }),
      ],
      server: {
        host: '0.0.0.0',
        proxy: {
          '/api': {
            changeOrigin: true,
            target: apiProxyTarget,
            ws: true,
          },
        },
      },
    },
  };
});
