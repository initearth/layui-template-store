import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import {
  ROOT,
  SRC,
  ensureDir,
  fileExists,
  readJson,
  writeJson,
  toPosix,
} from './build.mjs';

const MYTSA_PKG = path.join(
  ROOT,
  'node_modules',
  '@initearth',
  'mytsa-admin-iframe',
);
const MYTSA_DIST = path.join(MYTSA_PKG, 'dist');
const KEEP = new Set(['store', 'iframe/gallery.html']);

function isKept(relPath) {
  return KEEP.has(relPath);
}

function hasKeptDescendant(relPath) {
  return [...KEEP].some((keep) => keep.startsWith(`${relPath}/`));
}

async function pruneDir(dir, rel = '') {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const relPath = rel ? `${rel}/${entry.name}` : entry.name;
    if (isKept(relPath)) continue;

    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (hasKeptDescendant(relPath)) {
        await pruneDir(full, relPath);
        const rest = await fs.readdir(full);
        if (!rest.length) await fs.rmdir(full);
      } else {
        await fs.rm(full, { recursive: true, force: true });
      }
    } else {
      await fs.rm(full, { force: true });
    }
  }
}

async function copyTree(from, to, rel = '') {
  const entries = await fs.readdir(from, { withFileTypes: true });
  for (const entry of entries) {
    const relPath = rel ? `${rel}/${entry.name}` : entry.name;
    const normalized = toPosix(relPath);
    if (isKept(normalized)) continue;

    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) {
      await ensureDir(dest);
      await copyTree(src, dest, relPath);
    } else {
      await ensureDir(path.dirname(dest));
      await fs.copyFile(src, dest);
    }
  }
}

async function readMytsaTag() {
  const pkg = JSON.parse(await fs.readFile(path.join(ROOT, 'package.json'), 'utf8'));
  const spec = pkg.devDependencies?.['@initearth/mytsa-admin-iframe'] || '';
  return spec.includes('#') ? spec.split('#')[1] : 'v1.0.3';
}

function runCommand(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} 执行失败`);
  }
}

async function ensureMytsaDist() {
  const hasSource =
    (await fileExists(path.join(MYTSA_PKG, 'scripts', 'build.mjs'))) &&
    (await fileExists(path.join(MYTSA_PKG, 'src')));

  if (!hasSource) {
    console.log('mytsa 依赖缺少源码，正在拉取 GitHub tag...');
    const tag = await readMytsaTag();
    await fs.rm(MYTSA_PKG, { recursive: true, force: true });
    await ensureDir(path.dirname(MYTSA_PKG));
    runCommand(
      'git',
      [
        'clone',
        '--depth',
        '1',
        '--branch',
        tag,
        'https://github.com/initearth/mytsa-admin-iframe.git',
        MYTSA_PKG,
      ],
      ROOT,
    );
  }

  if (await fileExists(MYTSA_DIST)) return;

  console.log('mytsa dist 不存在，正在从源码构建...');
  runCommand('npm', ['install'], MYTSA_PKG);
  runCommand('npm', ['run', 'build'], MYTSA_PKG);

  if (!(await fileExists(MYTSA_DIST))) {
    throw new Error(`mytsa 构建后仍未找到 dist：${MYTSA_DIST}`);
  }
}

async function patchMytsaConfig() {
  const configPath = path.join(SRC, 'api', 'mytsa.config.json');
  try {
    const config = await readJson(configPath);
    config.site = { ...(config.site || {}), scope: 'layui-template-store' };
    config.logo = { ...(config.logo || {}), title: 'Layui 模板商店' };
    config.menu = { ...(config.menu || {}), data: 'api/menu.json' };
    config.tab = {
      ...(config.tab || {}),
      index: {
        ...(config.tab?.index || {}),
        id: 'store-gallery',
        type: '_iframe',
        href: 'iframe/gallery.html',
        title: '模板展示',
      },
    };
    await writeJson(configPath, config);
  } catch {
    // 如果 mytsa 包未来调整了配置路径，跳过 patch，构建仍可继续。
  }
}

export async function syncMytsa() {
  await ensureMytsaDist();
  await ensureDir(SRC);
  await pruneDir(SRC);
  await copyTree(MYTSA_DIST, SRC);
  await patchMytsaConfig();

  const indexPath = path.join(SRC, 'index.html');
  const panelPath = path.join(SRC, 'panel.html');
  try {
    await fs.access(indexPath);
  } catch {
    try {
      await fs.copyFile(panelPath, indexPath);
    } catch {
      // panel.html 不存在时不强制生成首页。
    }
  }
}

const isMain =
  process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isMain) {
  try {
    await syncMytsa();
    console.log('mytsa dist 已同步到 src/');
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
