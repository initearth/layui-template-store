import fs from 'node:fs/promises';
import path from 'node:path';
import {
  SRC,
  ensureDir,
  fileExists,
  readJson,
  writeJson,
  generateSiteData,
} from './build.mjs';

const [type, target, name] = process.argv.slice(2);

function usage() {
  console.log(`用法：
  npm run new site <site>
  npm run new template <site> <template>
  npm run new module <site>/<template> <name>
  npm run new component <site>/<template> <name>`);
}

async function writeIfMissing(file, content) {
  if (await fileExists(file)) return false;
  await ensureDir(path.dirname(file));
  await fs.writeFile(file, content);
  return true;
}

async function updateTemplateList(templateDir, key, id) {
  const file = path.join(templateDir, 'template.json');
  const data = (await fileExists(file)) ? await readJson(file) : {};
  if (!Array.isArray(data[key])) data[key] = [];
  if (!data[key].some((item) => item.id === id)) {
    data[key].push({ id, name: id });
  }
  await writeJson(file, data);
}

async function createSite(site) {
  const dir = path.join(SRC, 'store', site);
  await writeIfMissing(
    path.join(dir, 'site.json'),
    `${JSON.stringify(
      {
        id: site,
        name: site,
        icon: 'layui-icon layui-icon-app',
        order: 99,
      },
      null,
      2,
    )}\n`,
  );
  return dir;
}

async function createTemplate(site, template) {
  const siteDir = await createSite(site);
  const dir = path.join(siteDir, template);
  const root = `/store/${site}/${template}`;
  const updatedAt = new Date().toISOString().slice(0, 10);

  await writeIfMissing(
    path.join(dir, 'template.json'),
    `${JSON.stringify(
      {
        id: template,
        name: template,
        description: '',
        tags: [],
        updatedAt,
        modules: [],
        components: [],
      },
      null,
      2,
    )}\n`,
  );

  await writeIfMissing(
    path.join(dir, 'index.html'),
    `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${template}</title>
  <link rel="stylesheet" href="/component/layui/css/layui.css">
  <link rel="stylesheet" href="./theme/css/index.css">
</head>
<body>
  <div class="store-page">
    <div class="layui-card">
      <div class="layui-card-header">${template}</div>
      <div class="layui-card-body">
        <p>这是模板 ${template} 的入口页。</p>
        <button class="layui-btn" id="store-demo-btn">演示按钮</button>
      </div>
    </div>
  </div>
  <script src="/component/layui/layui.js"></script>
  <script src="./theme/js/index.js"></script>
</body>
</html>
`,
  );

  await writeIfMissing(
    path.join(dir, 'theme', 'css', 'index.css'),
    `@import './base.css';
@import './layout.css';
`,
  );
  await writeIfMissing(
    path.join(dir, 'theme', 'css', 'base.css'),
    `.store-page { min-height: 100vh; padding: 24px; background: #f5f7fa; }
`,
  );
  await writeIfMissing(
    path.join(dir, 'theme', 'css', 'layout.css'),
    `.store-page .layui-card { max-width: 960px; margin: 0 auto; }
`,
  );
  await writeIfMissing(
    path.join(dir, 'theme', 'js', 'index.js'),
    `layui.config({
  base: '${root}/theme/addons/modules/'
});

layui.use(['layer'], function () {
  var layer = layui.layer;
  var button = document.getElementById('store-demo-btn');
  if (button) {
    button.addEventListener('click', function () {
      layer.msg('${template} 模板已加载');
    });
  }
});
`,
  );
  await writeIfMissing(path.join(dir, 'theme', 'js', 'utils.js'), 'export {};\n');
  await writeIfMissing(
    path.join(dir, 'showcase', 'index.html'),
    `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <title>${template} 组件展示</title>
  <link rel="stylesheet" href="/component/layui/css/layui.css">
</head>
<body>
  <div style="padding:24px;">
    <h2>${template} 展示页</h2>
    <p>模块与组件的演示页会生成在 showcase/modules 与 showcase/components 下。</p>
  </div>
</body>
</html>
`,
  );

  return dir;
}

async function createModule(parent, name) {
  const [site, template] = parent.split('/');
  if (!site || !template) throw new Error('target 格式应为 site/template');
  const templateDir = path.join(SRC, 'store', site, template);
  const dir = path.join(templateDir, 'theme', 'addons', 'modules', name);

  await writeIfMissing(
    path.join(dir, 'index.js'),
    `layui.define([], function (exports) {
  var api = {
    id: '${name}',
    init: function () {
      return '${name} initialized';
    }
  };

  exports('${name}', api);
});
`,
  );
  await writeIfMissing(
    path.join(templateDir, 'showcase', 'modules', `${name}.html`),
    `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <title>${name} 模块演示</title>
  <link rel="stylesheet" href="/component/layui/css/layui.css">
</head>
<body>
  <div style="padding:24px;">
    <h2>${name}</h2>
    <p>模块文件：theme/addons/modules/${name}/index.js</p>
  </div>
  <script src="/component/layui/layui.js"></script>
  <script>
    layui.config({ base: '/store/${site}/${template}/theme/addons/modules/' }).extend({
      ${name}: '${name}/index'
    });
    layui.use(['${name}'], function () {
      console.log(layui.${name}.init());
    });
  </script>
</body>
</html>
`,
  );
  await updateTemplateList(templateDir, 'modules', name);
  return dir;
}

async function createComponent(parent, name) {
  const [site, template] = parent.split('/');
  if (!site || !template) throw new Error('target 格式应为 site/template');
  const templateDir = path.join(SRC, 'store', site, template);
  const dir = path.join(templateDir, 'theme', 'addons', 'components', name);

  await writeIfMissing(
    path.join(dir, `${name}.html`),
    `<div class="store-component-${name}">${name} component</div>\n`,
  );
  await writeIfMissing(
    path.join(dir, `${name}.css`),
    `.store-component-${name} { padding: 12px; border: 1px solid #eee; border-radius: 4px; }\n`,
  );
  await writeIfMissing(
    path.join(dir, `${name}.js`),
    `layui.define([], function (exports) {
  var api = { id: 'component-${name}' };
  exports('component-${name}', api);
});
`,
  );
  await writeIfMissing(
    path.join(templateDir, 'showcase', 'components', `${name}.html`),
    `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <title>${name} 组件演示</title>
  <link rel="stylesheet" href="/component/layui/css/layui.css">
  <link rel="stylesheet" href="/store/${site}/${template}/theme/addons/components/${name}/${name}.css">
</head>
<body>
  <div style="padding:24px;">
    <h2>${name}</h2>
    <div class="store-component-${name}">${name} component</div>
  </div>
</body>
</html>
`,
  );
  await updateTemplateList(templateDir, 'components', name);
  return dir;
}

try {
  if (!type) throw new Error('缺少 type');

  if (type === 'site') {
    if (!name) throw new Error('缺少 site 名称');
    console.log(await createSite(name));
  } else if (type === 'template') {
    if (!target || !name) throw new Error('缺少 site 或 template');
    console.log(await createTemplate(target, name));
  } else if (type === 'module') {
    if (!target || !name) throw new Error('缺少 target 或 module 名称');
    console.log(await createModule(target, name));
  } else if (type === 'component') {
    if (!target || !name) throw new Error('缺少 target 或 component 名称');
    console.log(await createComponent(target, name));
  } else {
    throw new Error(`未知类型：${type}`);
  }

  await generateSiteData();
  console.log('menu.json 与 manifest.json 已更新');
} catch (error) {
  usage();
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
