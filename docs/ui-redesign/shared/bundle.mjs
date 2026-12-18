#!/usr/bin/env node
/**
 * 星枢 B 仪表台 · 预览打包脚本（00 号会话产出，不依赖第三方包）
 *
 * 把页面里引用的本地 CSS / JS（以及 <img> 的本地图片）内联进去，输出自包含的预览文件，
 * 可以在 Claude 预览面板里打开，也可以直接双击打开。
 *
 * 用法（在仓库根目录执行）：
 *   node docs/ui-redesign/shared/bundle.mjs docs/ui-redesign/pages/accounts.html
 *   node docs/ui-redesign/shared/bundle.mjs docs/ui-redesign/components.html docs/ui-redesign/shared/shell.html
 *   node docs/ui-redesign/shared/bundle.mjs --all      # components.html + shared/shell.html + pages/*.html
 *
 * 输出：docs/ui-redesign/preview/<同名>.html
 * 检查：内联后若仍引用外部资源（http(s)://、//cdn、@import url、远程字体），会打印警告并以退出码 2 结束。
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { dirname, resolve, basename, extname, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));      // docs/ui-redesign/shared
const BASE = resolve(HERE, '..');                            // docs/ui-redesign
const OUT_DIR = join(BASE, 'preview');

const isRemote = (u) => /^(?:[a-z]+:)?\/\//i.test(u) || /^data:/i.test(u);
const MIME = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };

function bundle(file) {
  const src = resolve(file);
  const dir = dirname(src);
  let html = readFileSync(src, 'utf8');
  const inlined = [];

  // <link rel="stylesheet" href="...">
  html = html.replace(/<link\b[^>]*\brel=["']?stylesheet["']?[^>]*>/gi, (tag) => {
    const m = tag.match(/\bhref=["']([^"']+)["']/i);
    if (!m || isRemote(m[1])) return tag;
    const p = resolve(dir, m[1].split(/[?#]/)[0]);
    if (!existsSync(p)) throw new Error(`找不到样式文件：${m[1]}（相对 ${relative(process.cwd(), src)}）`);
    inlined.push(relative(BASE, p));
    const css = readFileSync(p, 'utf8').replace(/<\/style/gi, '<\\/style');
    return `<style data-inlined="${relative(BASE, p).replace(/\\/g, '/')}">\n${css}\n</style>`;
  });

  // <script src="..."></script>
  html = html.replace(/<script\b([^>]*)\bsrc=["']([^"']+)["']([^>]*)>\s*<\/script>/gi, (tag, a, url, b) => {
    if (isRemote(url)) return tag;
    const p = resolve(dir, url.split(/[?#]/)[0]);
    if (!existsSync(p)) throw new Error(`找不到脚本文件：${url}（相对 ${relative(process.cwd(), src)}）`);
    inlined.push(relative(BASE, p));
    const js = readFileSync(p, 'utf8').replace(/<\/script/gi, '<\\/script');
    const attrs = `${a} ${b}`.replace(/\s+/g, ' ').trim();
    return `<script${attrs ? ' ' + attrs : ''} data-inlined="${relative(BASE, p).replace(/\\/g, '/')}">\n${js}\n</script>`;
  });

  // <img src="本地图片"> → data URI
  html = html.replace(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi, (tag, url) => {
    if (isRemote(url)) return tag;
    const p = resolve(dir, url.split(/[?#]/)[0]);
    const mime = MIME[extname(p).toLowerCase()];
    if (!mime || !existsSync(p)) return tag;
    inlined.push(relative(BASE, p));
    return tag.replace(url, `data:${mime};base64,${readFileSync(p).toString('base64')}`);
  });

  // 外部资源检查（预览文件必须完全自包含）
  const problems = [];
  const checks = [
    [/<(?:link|script|img|iframe|source|video|audio)\b[^>]*\b(?:href|src)=["'](?:https?:)?\/\/[^"']+["']/gi, '外链标签'],
    [/@import\s+(?:url\()?["']?(?:https?:)?\/\//gi, 'CSS @import 远程地址'],
    [/url\(\s*["']?(?:https?:)?\/\//gi, 'CSS url() 远程地址'],
    [/@font-face/gi, '@font-face（禁止加载字体文件）'],
  ];
  for (const [re, label] of checks) {
    const hits = html.match(re);
    if (hits) problems.push(`${label}：${hits.slice(0, 3).join(' | ')}`);
  }

  mkdirSync(OUT_DIR, { recursive: true });
  const out = join(OUT_DIR, basename(src));
  const banner = `<!-- 自包含预览：由 shared/bundle.mjs 从 ${relative(BASE, src).replace(/\\/g, '/')} 生成，请勿手改；源文件改动后重新运行 bundle。 -->\n`;
  writeFileSync(out, html.replace(/^(<!doctype html>\s*)/i, `$1${banner}`), 'utf8');
  const kb = (Buffer.byteLength(html) / 1024).toFixed(0);
  console.log(`✓ ${relative(process.cwd(), out)}  (${kb} KB，内联 ${inlined.length} 个文件：${[...new Set(inlined)].map((s) => s.replace(/\\/g, '/')).join(', ') || '无'})`);
  if (problems.length) {
    console.warn(`  ⚠ 仍引用外部资源：\n    - ${problems.join('\n    - ')}`);
    return false;
  }
  return true;
}

const args = process.argv.slice(2);
if (!args.length || args.includes('-h') || args.includes('--help')) {
  console.log('用法：node docs/ui-redesign/shared/bundle.mjs <页面.html> [更多页面…] | --all');
  process.exit(args.length ? 0 : 1);
}
let files = args.filter((a) => !a.startsWith('--'));
if (args.includes('--all')) {
  const pagesDir = join(BASE, 'pages');
  const pages = existsSync(pagesDir) ? readdirSync(pagesDir).filter((f) => f.endsWith('.html')).map((f) => join(pagesDir, f)) : [];
  files = [join(BASE, 'components.html'), join(HERE, 'shell.html'), ...pages, ...files].filter((f) => existsSync(f));
}
let ok = true;
for (const f of files) {
  try { ok = bundle(f) && ok; } catch (e) { ok = false; console.error(`✗ ${f}：${e.message}`); }
}
process.exit(ok ? 0 : 2);
