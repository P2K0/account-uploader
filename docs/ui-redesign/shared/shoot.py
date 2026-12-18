#!/usr/bin/env python3
"""
星枢 B 仪表台 · 截图脚本（00 号会话产出，基于 playwright + chromium）

用法（在仓库根目录执行）：
  # 首次在新沙箱里：安装 playwright、chromium 和缺失的系统库（约 1~2 分钟）
  python3 docs/ui-redesign/shared/shoot.py --setup

  # 截图：页面路径 + 若干个 hash（不带 #）；可用 "hash=文件名" 指定输出名
  python3 docs/ui-redesign/shared/shoot.py docs/ui-redesign/pages/accounts.html \
      light/admin/default dark/admin/default light/admin/empty "light/agent/default=accounts-agent-light"

  # 默认输出名：<页面>-<状态>-<主题>.png；角色不是 admin 时为 <页面>-<状态>-<角色>-<主题>.png
  # 输出目录：docs/ui-redesign/shots/

选项：
  --width 1440        视口宽度（默认 1440；传 1280 / 1920 时 hash 自动带上 /1280、/1920）
                      自适应画布：hash 末尾写 /fluid，再用 --width 指定窗口宽（如 2560）
  --height 900        视口高度（默认 900；浮层状态会按一屏高度截图）
  --viewport          只截视口，不截整页
  --out-dir DIR       输出目录（默认 docs/ui-redesign/shots）
  --no-check          不做横向溢出检查

每张截图都会做横向溢出检查：页面级横向滚动、以及超出 .sp-app 右边界的元素，结果打印在终端。
截完一定要逐张打开看（DESIGN.md 第 7 节）。
"""
import argparse
import glob
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent            # docs/ui-redesign/shared
BASE = HERE.parent                                # docs/ui-redesign
LIBROOT = Path.home() / '.cache' / 'sp-shoot' / 'libroot' / 'usr' / 'lib' / 'x86_64-linux-gnu'
MISSING_DEBS = ['libatk1.0-0', 'libatk-bridge2.0-0', 'libxdamage1', 'libatspi2.0-0']


def run(cmd, **kw):
    print('$ ' + (cmd if isinstance(cmd, str) else ' '.join(cmd)))
    return subprocess.run(cmd, shell=isinstance(cmd, str), check=False, **kw)


def setup():
    """按 DESIGN.md 第 7 节安装截图环境；缺的系统库用用户级 apt 下载后 dpkg -x 到 ~/.cache/sp-shoot/libroot"""
    run([sys.executable, '-m', 'pip', 'install', 'playwright', '--break-system-packages', '-q'])
    run([sys.executable, '-m', 'playwright', 'install', 'chromium'])
    root = Path.home() / '.cache' / 'sp-shoot'
    for sub in ['apt/lists/partial', 'apt/cache/archives/partial', 'debs', 'libroot']:
        (root / sub).mkdir(parents=True, exist_ok=True)
    opts = f'-o Dir::State::Lists={root}/apt/lists -o Dir::Cache={root}/apt/cache -o Debug::NoLocking=1'
    run(f'apt-get {opts} update -qq', cwd=root / 'debs')
    run(f'apt-get {opts} download ' + ' '.join(MISSING_DEBS), cwd=root / 'debs')
    for deb in glob.glob(str(root / 'debs' / '*.deb')):
        run(['dpkg', '-x', deb, str(root / 'libroot')])
    print('\n截图环境已就绪。缺失库目录：' + str(LIBROOT))


def ensure_libs():
    if LIBROOT.exists():
        cur = os.environ.get('LD_LIBRARY_PATH', '')
        if str(LIBROOT) not in cur:
            os.environ['LD_LIBRARY_PATH'] = str(LIBROOT) + (':' + cur if cur else '')


CHECK_JS = r"""
() => {
  const de = document.documentElement;
  const app = document.querySelector('.sp-app');
  const res = { pageScroll: de.scrollWidth - de.clientWidth, appWidth: 0, offenders: [] };
  if (!app) return res;
  const ar = app.getBoundingClientRect();
  const k = app.offsetWidth ? ar.width / app.offsetWidth : 1;
  res.appWidth = Math.round(app.offsetWidth);
  const right = ar.right + 0.5;
  const isClipped = (el) => {
    for (let p = el.parentElement; p && p !== app; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) {
        const pr = p.getBoundingClientRect();
        if (pr.right <= right) return true;
      }
    }
    return false;
  };
  for (const el of app.querySelectorAll('*')) {
    if (el.closest('[hidden]') || el.closest('.sp-pop:not(.is-static)') && !el.closest('.sp-dropdown.is-open')) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (r.right > right && !isClipped(el)) {
      const name = el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
      res.offenders.push(name + ' 超出 ' + Math.round((r.right - right) / k) + 'px');
      if (res.offenders.length >= 8) break;
    }
  }
  return res;
}
"""


def shoot(page_path, items, width=1440, height=900, full=True, out_dir=None, check=True):
    from playwright.sync_api import sync_playwright
    page_file = Path(page_path)
    if not page_file.exists():
        alt = BASE / page_path
        page_file = alt if alt.exists() else page_file
    page_file = page_file.resolve()
    if not page_file.exists():
        sys.exit(f'找不到页面：{page_path}')
    out_dir = Path(out_dir) if out_dir else BASE / 'shots'
    out_dir.mkdir(parents=True, exist_ok=True)
    stem = page_file.stem
    results = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={'width': width, 'height': height}, device_scale_factor=1, locale='zh-CN')
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        for item in items:
            h, _, name = item.partition('=')
            h = h.lstrip('#')
            seg = [s for s in h.split('/') if s]
            if width != 1440 and not any(s.isdigit() or s == 'fluid' for s in seg):
                seg.append(str(width))
            fluid = 'fluid' in seg
            h = '/'.join(seg)
            if not name:
                theme = 'dark' if 'dark' in seg else 'light'
                rest = [s for s in seg if s not in ('light', 'dark', 'fluid') and not s.isdigit()]
                role = rest[0] if len(rest) >= 2 else 'admin'
                state = rest[1] if len(rest) >= 2 else (rest[0] if rest else 'default')
                name = f'{stem}-{state}' + (f'-{role}' if role != 'admin' else '') + (f'-fluid{width}' if fluid else f'-{width}' if width != 1440 else '') + f'-{theme}'
            if not name.endswith('.png'):
                name += '.png'
            page.goto('about:blank')
            page.goto(page_file.as_uri() + '#' + h)
            page.wait_for_load_state('load')
            page.evaluate('document.fonts ? document.fonts.ready.then(() => true) : true')
            page.wait_for_timeout(350)
            # 浮层状态：画布已截成一屏，整页截图即一屏
            dest = out_dir / name
            page.screenshot(path=str(dest), full_page=full)
            info = page.evaluate(CHECK_JS) if check else None
            line = f'✓ {dest.relative_to(BASE.parent.parent) if str(dest).startswith(str(BASE.parent.parent)) else dest}  #{h}'
            if info is not None:
                if info['pageScroll'] > 0 or info['offenders']:
                    line += f"\n    ⚠ 横向溢出：页面滚动 {info['pageScroll']}px；" + ('；'.join(info['offenders']) or '无元素越界')
                else:
                    line += f"  （宽 {width}：无横向溢出）"
            print(line)
            results.append(dest)
        if errors:
            print('  ⚠ 页面脚本报错：\n    - ' + '\n    - '.join(dict.fromkeys(errors)))
        browser.close()
    return results


def main():
    ap = argparse.ArgumentParser(description='星枢设计稿截图（1440 宽整页）')
    ap.add_argument('page', nargs='?', help='页面路径，例如 docs/ui-redesign/pages/accounts.html')
    ap.add_argument('hashes', nargs='*', help='hash（不带 #），可写成 hash=输出名')
    ap.add_argument('--setup', action='store_true', help='安装 playwright、chromium 与缺失系统库')
    ap.add_argument('--width', type=int, default=1440)
    ap.add_argument('--height', type=int, default=900)
    ap.add_argument('--viewport', action='store_true', help='只截视口')
    ap.add_argument('--out-dir', default=None)
    ap.add_argument('--no-check', action='store_true')
    a = ap.parse_args()
    if a.setup:
        setup()
        if not a.page:
            return
    if not a.page:
        ap.print_help()
        sys.exit(1)
    ensure_libs()
    try:
        import playwright  # noqa: F401
    except ImportError:
        sys.exit('未安装 playwright，请先运行：python3 docs/ui-redesign/shared/shoot.py --setup')
    shoot(a.page, a.hashes or ['light/admin/default'], a.width, a.height, not a.viewport, a.out_dir, not a.no_check)


if __name__ == '__main__':
    main()
