import fs from 'node:fs/promises';
import path from 'node:path';
import { SRC, fileExists, readJson, listTemplates } from './build.mjs';

const errors = [];
const checks = [];

function pass(message) {
  checks.push(message);
}

function fail(message) {
  errors.push(message);
}

function relPath(value) {
  return String(value).replace(/^\/+/, '');
}

async function assertFile(rel, message) {
  const full = path.resolve(SRC, relPath(rel));
  if (!(await fileExists(full))) fail(message);
}

function items(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => (typeof item === 'string' ? { id: item } : item))
    .filter((item) => item && item.id);
}

const templates = await listTemplates();
if (!templates.length) fail('未发现任何模板');

for (const template of templates) {
  const base = `store/${template.sitePathId}/${template.templatePathId}`;
  const label = `${template.sitePathId}/${template.templatePathId}`;

  await assertFile(`${template.sitePathId === undefined ? '' : `store/${template.sitePathId}`}/site.json`, `${label}: 缺少 site.json`);
  await assertFile(`${base}/template.json`, `${label}: 缺少 template.json`);
  await assertFile(`${base}/index.html`, `${label}: 缺少 index.html`);
  await assertFile(`${base}/preview.png`, `${label}: 缺少 preview.png`);
  await assertFile(`${base}/showcase/index.html`, `${label}: 缺少 showcase/index.html`);

  const index = await fs.readFile(path.resolve(SRC, `${base}/index.html`), 'utf8');
  const layuiCssIndex = index.indexOf('/component/layui/css/layui.css');
  const templateCssIndex = index.indexOf('theme/css/index.css');
  if (layuiCssIndex < 0) fail(`${label}: 未引用 /component/layui/css/layui.css`);
  if (templateCssIndex >= 0 && layuiCssIndex > templateCssIndex) {
    fail(`${label}: layui.css 必须在模板 CSS 之前加载`);
  }
  if (!index.includes('/component/layui/layui.js')) {
    fail(`${label}: 未引用 /component/layui/layui.js`);
  }

  const themeJs = path.resolve(SRC, `${base}/theme/js/index.js`);
  if (await fileExists(themeJs)) {
    const content = await fs.readFile(themeJs, 'utf8');
    if (!content.includes('addons/modules/')) {
      fail(`${label}: theme/js/index.js 未配置 addons/modules/ 模块 base`);
    }
  } else {
    fail(`${label}: 缺少 theme/js/index.js`);
  }

  for (const module of items(template.data.modules)) {
    await assertFile(
      `${base}/theme/addons/modules/${module.id}/index.js`,
      `${label}: 缺少模块 ${module.id} 的 index.js`,
    );
    await assertFile(
      `${base}/showcase/modules/${module.id}.html`,
      `${label}: 缺少模块 ${module.id} 的演示页`,
    );
  }

  for (const component of items(template.data.components)) {
    const componentBase = `${base}/theme/addons/components/${component.id}`;
    await assertFile(
      `${componentBase}/${component.id}.html`,
      `${label}: 缺少组件 ${component.id} 的 HTML`,
    );
    await assertFile(
      `${componentBase}/${component.id}.css`,
      `${label}: 缺少组件 ${component.id} 的 CSS`,
    );
    await assertFile(
      `${componentBase}/${component.id}.js`,
      `${label}: 缺少组件 ${component.id} 的 JS`,
    );
    await assertFile(
      `${base}/showcase/components/${component.id}.html`,
      `${label}: 缺少组件 ${component.id} 的演示页`,
    );
  }

  pass(`${label}: 结构与引用检查完成`);
}

const manifestPath = path.join(SRC, 'api', 'manifest.json');
const menuPath = path.join(SRC, 'api', 'menu.json');

if (!(await fileExists(manifestPath))) {
  fail('缺少 src/api/manifest.json，请先执行 npm run build');
} else {
  const manifest = await readJson(manifestPath);
  if (manifest.length !== templates.length) {
    fail(`manifest 条目数 ${manifest.length} 与模板数 ${templates.length} 不一致`);
  }
  for (const item of manifest) {
    for (const key of ['preview', 'entry', 'showcase']) {
      if (!item[key]) fail(`${item.id}: manifest 缺少 ${key}`);
      else await assertFile(item[key], `${item.id}: manifest 的 ${key} 文件不存在`);
    }
  }
  pass('manifest 检查完成');
}

if (!(await fileExists(menuPath))) {
  fail('缺少 src/api/menu.json，请先执行 npm run build');
} else {
  const menu = await readJson(menuPath);
  for (const group of menu) {
    for (const child of group.children || []) {
      if (!child.href) {
        fail(`${group.id}/${child.id}: 菜单缺少 href`);
        continue;
      }
      await assertFile(
        child.href.split('?')[0],
        `${group.id}/${child.id}: 菜单 href 指向的文件不存在`,
      );
    }
  }
  pass('menu 检查完成');
}

for (const message of checks) console.log(`✓ ${message}`);
if (errors.length) {
  for (const message of errors) console.error(`✗ ${message}`);
  process.exitCode = 1;
} else {
  console.log(`校验通过：${checks.length} 项`);
}
