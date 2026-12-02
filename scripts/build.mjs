import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import postcss from 'postcss';
import postcssImport from 'postcss-import';
import autoprefixer from 'autoprefixer';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SRC = path.join(ROOT, 'src');
export const DIST = path.join(ROOT, 'dist');
export const STORE = path.join(SRC, 'store');

export function toPosix(value) {
  return String(value).split(path.sep).join('/');
}

export async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

export async function fileExists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

export async function readJson(file) {
  return JSON.parse(await fs.readFile(file, 'utf8'));
}

export async function writeJson(file, data) {
  await ensureDir(path.dirname(file));
  await fs.writeFile(file, `${JSON.stringify(data, null, 2)}\n`);
}

export async function emptyDir(dir) {
  await fs.rm(dir, { recursive: true, force: true });
  await ensureDir(dir);
}

export async function walk(dir, base = dir) {
  const output = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return output;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      output.push(...(await walk(full, base)));
    } else if (entry.isFile()) {
      output.push(toPosix(path.relative(base, full)));
    }
  }
  return output;
}

export async function copyDir(from, to, options = {}) {
  await ensureDir(to);
  const entries = await fs.readdir(from, { withFileTypes: true });
  for (const entry of entries) {
    const rel = options.relPrefix ? `${options.relPrefix}/${entry.name}` : entry.name;
    const normalized = toPosix(rel);
    if (options.filter && !options.filter(normalized, entry.isDirectory())) continue;

    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) {
      await copyDir(src, dest, { ...options, relPrefix: rel });
    } else {
      await ensureDir(path.dirname(dest));
      await fs.copyFile(src, dest);
    }
  }
}

export async function listTemplates() {
  const templates = [];
  if (!(await fileExists(STORE))) return templates;

  const siteEntries = await fs.readdir(STORE, { withFileTypes: true });
  for (const siteEntry of siteEntries) {
    if (!siteEntry.isDirectory()) continue;
    const siteDir = path.join(STORE, siteEntry.name);
    const siteJson = path.join(siteDir, 'site.json');
    const siteData = (await fileExists(siteJson)) ? await readJson(siteJson) : {};

    const templateEntries = await fs.readdir(siteDir, { withFileTypes: true });
    for (const templateEntry of templateEntries) {
      if (!templateEntry.isDirectory()) continue;
      const templateDir = path.join(siteDir, templateEntry.name);
      const templateJson = path.join(templateDir, 'template.json');
      const data = (await fileExists(templateJson)) ? await readJson(templateJson) : {};

      templates.push({
        sitePathId: siteEntry.name,
        siteId: siteData.id || siteEntry.name,
        siteName: siteData.name || siteData.id || siteEntry.name,
        siteIcon: siteData.icon || 'layui-icon layui-icon-app',
        siteOrder: Number(siteData.order ?? 99),
        templatePathId: templateEntry.name,
        templateId: data.id || templateEntry.name,
        templateDir,
        data,
      });
    }
  }
  return templates;
}

export async function generateSiteData() {
  const templates = await listTemplates();
  const siteMap = new Map();

  for (const item of templates) {
    if (!siteMap.has(item.sitePathId)) {
      siteMap.set(item.sitePathId, {
        id: item.sitePathId,
        name: item.siteName,
        icon: item.siteIcon,
        order: item.siteOrder,
        templates: [],
      });
    }
    siteMap.get(item.sitePathId).templates.push(item);
  }

  const menu = [...siteMap.values()]
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((site) => ({
      id: site.id,
      title: site.name,
      icon: site.icon,
      type: 0,
      children: [
        {
          id: `${site.id}-gallery`,
          title: '分类预览',
          icon: 'layui-icon layui-icon-picture',
          type: 1,
          openType: '_iframe',
          href: `iframe/gallery.html?site=${encodeURIComponent(site.id)}`,
        },
        ...site.templates
          .sort((a, b) => a.templatePathId.localeCompare(b.templatePathId))
          .map((item) => ({
            id: `${site.id}-${item.templatePathId}`,
            title: item.data.name || item.templateId,
            icon: 'layui-icon layui-icon-template-1',
            type: 1,
            openType: '_blank',
            href: `store/${item.sitePathId}/${item.templatePathId}/index.html`,
          })),
      ],
    }));

  const manifest = templates
    .sort((a, b) =>
      a.sitePathId.localeCompare(b.sitePathId) ||
      a.templatePathId.localeCompare(b.templatePathId),
    )
    .map((item) => {
      const base = `store/${item.sitePathId}/${item.templatePathId}`;
      return {
        id: item.templateId,
        name: item.data.name || item.templateId,
        description: item.data.description || '',
        site: item.sitePathId,
        siteName: item.siteName,
        preview: `${base}/preview.png`,
        entry: `${base}/index.html`,
        showcase: `${base}/showcase/index.html`,
        tags: Array.isArray(item.data.tags) ? item.data.tags : [],
        updatedAt: item.data.updatedAt || '',
        modules: Array.isArray(item.data.modules) ? item.data.modules : [],
        components: Array.isArray(item.data.components) ? item.data.components : [],
      };
    });

  await writeJson(path.join(SRC, 'api', 'menu.json'), menu);
  await writeJson(path.join(SRC, 'api', 'manifest.json'), manifest);

  return { menu, manifest };
}

export async function processTemplateCss(template) {
  const cssDir = path.join(template.templateDir, 'theme', 'css');
  const files = (await walk(cssDir)).filter((file) => file.endsWith('.css'));
  for (const file of files) {
    const from = path.join(cssDir, file);
    const relFromSrc = toPosix(path.relative(SRC, from));
    const to = path.join(DIST, relFromSrc);
    await ensureDir(path.dirname(to));
    const css = await fs.readFile(from, 'utf8');
    const result = await postcss([postcssImport(), autoprefixer()]).process(css, {
      from,
      to,
    });
    await fs.writeFile(to, result.css);
  }
}

export async function build(selected = []) {
  const templates = await listTemplates();
  const validKeys = new Set(
    templates.map((item) => `${item.sitePathId}/${item.templatePathId}`),
  );
  const invalid = selected.filter((key) => !validKeys.has(key));
  if (invalid.length) {
    throw new Error(`未知模板：${invalid.join(', ')}`);
  }

  await generateSiteData();
  await emptyDir(DIST);
  await copyDir(SRC, DIST);

  for (const template of templates) {
    const key = `${template.sitePathId}/${template.templatePathId}`;
    if (selected.length && !selected.includes(key)) continue;
    await processTemplateCss(template);
  }
}

const isMain =
  process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isMain) {
  const args = process.argv.slice(2);
  const all = args.includes('--all');
  const selected = all ? [] : args.filter((arg) => !arg.startsWith('--'));

  try {
    await build(selected);
    console.log(
      selected.length
        ? `构建完成：${selected.join(', ')}`
        : '全量构建完成',
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
