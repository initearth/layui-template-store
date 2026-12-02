# layui-template-store

基于 layui 与 `mytsa-admin-iframe` 的网页模板集合。

本项目不保存 mytsa 源码，也不单独维护 layui。由于 `@initearth/mytsa-admin-iframe` 尚未发布到 npm registry，项目通过 npm 的 GitHub tag 依赖锁定 mytsa 版本；安装后会自动构建并同步其 `dist` 到 `src/`，作为完整站点源码基底。模板源码位于 `src/store/`。

## 环境要求

- Node.js >= 20

## 快速开始

```bash
npm install
npm run dev
```

`npm install` 会安装 mytsa 的 GitHub tag 依赖；若其 `dist` 不存在，同步脚本会自动安装 mytsa 依赖并构建，再同步到 `src/`。`npm run dev` 会以 `src/` 为根目录启动静态服务，默认地址为 `http://localhost:5173`。

## 常用命令

```bash
npm run dev                                  # 实时预览完整项目
npm run build -- site-1/template-1            # 构建指定模板
npm run build -- --all                        # 全量构建
npm run new site site-3                       # 新建站点
npm run new template site-1 template-4        # 新建模板
npm run new module site-1/template-1 admin    # 新建模块
npm run new component site-1/template-1 header # 新建组件
npm run check                                # 静态校验
npm run lint                                 # ESLint 检查
```

`dev` 运行时会监听 `src/store/` 与 `src/iframe/gallery.html`，变更后自动刷新浏览器。

## 目录说明

```text
src/
├─ api/                 # mytsa 同步 + 本项目生成，gitignore
├─ component/layui/     # mytsa GitHub tag 依赖提供，唯一 layui 来源
├─ iframe/gallery.html  # 本项目图片墙
└─ store/               # 模板仓库，本项目唯一源码区
```

模板两级组织：`src/store/site-N/template-N/`。每个模板包含 `template.json`、`preview.png`、`theme/`、`showcase/`。

模板扩展统一放在：

```text
theme/addons/modules/<name>/index.js
theme/addons/components/<name>/{<name>.html,<name>.css,<name>.js}
showcase/modules/<name>.html
showcase/components/<name>.html
```

## 部署

```bash
npm run build
```

构建会生成完整站点到 `dist/`。将 `dist/` 整个目录部署到静态服务器根路径即可。

## mytsa 同步策略

`scripts/sync-mytsa.mjs` 会检查 `node_modules/@initearth/mytsa-admin-iframe/dist`。若不存在，会在依赖目录内执行 `npm install` 与 `npm run build` 生成 dist，然后同步到 `src/`，并自动保留：

- `src/store/`
- `src/iframe/gallery.html`

同步后自动 patch `src/api/mytsa.config.json`，生成菜单、标题与默认首页相关配置。

升级 mytsa 时只需更新 `package.json` 中 GitHub tag（如 `#v1.0.4`），重新执行 `npm install` 与 `npm run build`，并回归验证模板。

## 许可

本项目模板代码按项目 LICENSE 使用。mytsa 与 layui 的许可信息见其 npm 包与官方仓库。
