import dotenv from 'dotenv';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/** Monorepo 仓库根目录（apps/server/dist -> 向上三级） */
export const repoRoot = resolve(__dirname, '../../..');

/** 仅对明确启用穿透的非开发实例开放应用单次登录。 */
export function isApplicationOnlyTunnel(): boolean {
  return process.env.UPLOADER_TUNNEL_ENABLED === '1' &&
    process.env.UPLOADER_TUNNEL_AUTH === 'app' &&
    !process.argv.includes('--dev', 2);
}

/**
 * 优先从当前工作目录加载 .env，再回退加载仓库根目录 .env，
 * 避免 pnpm --filter @uploader/server dev 将 cwd 切到 apps/server 时漏读根目录配置。
 */
function loadEnvFiles(): void {
  const cwdEnv = resolve(process.cwd(), '.env');
  const rootEnv = resolve(repoRoot, '.env');

  if (existsSync(cwdEnv)) {
    dotenv.config({ path: cwdEnv, override: false });
  }
  if (rootEnv !== cwdEnv && existsSync(rootEnv)) {
    dotenv.config({ path: rootEnv, override: false });
  }
}

loadEnvFiles();
