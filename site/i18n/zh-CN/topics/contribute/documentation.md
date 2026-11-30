# 维护文档站

在仓库中修改页面源文件，然后构建站点并在浏览器中打开受影响的链接。文档站提供英文和简体中文指南，也根据 OpenAPI、Chart 和 Kubernetes 资源 Schema 生成参考页。需要输入凭据或修改安装环境的操作，应通过实际安装的 Console 或 API 完成。

## 内容和导航

在 [guide-sources.mjs](../site/scripts/guide-sources.mjs) 中查找页面的源文件。每条记录对应一个 Markdown 文件和一个发布页面。把一级标题放在文件开头，使用相对 Markdown 路径链接到其他源文件。更改标题时检查指向该标题的链接，常见问题的搜索捷径也可能指向这里。发布前在两个语言版本中打开这些链接。

写操作指南时，先给出所需输入和权限，再给出命令及成功时应看到的结果。教程应把一个示例从开始写到结果和清理。概念页解释产品为什么会有某种行为，参考页提供字段取值、默认值和错误。用执行规则的解析器、处理函数或 Chart 核准说明。依赖运行中服务的操作应在隔离安装中验证。

英文入口位于所选站点根路径，简体中文入口在其下的 `/zh-cn/`。各语言的 `/docs/` 入口会跳转到对应首页。Cloudflare 和 GitHub 文档工作流把仓库文件链接指向构建所用的提交。本地构建默认指向 `dev`，也可指定源码提交 SHA。页面上的编辑入口始终打开 `dev` 上的源文件。

## 本地检查

使用 [site/package.json](../site/package.json) 支持的 Node.js 版本，当前要求为 `>=22.23.4`。从仓库根目录运行：

```bash
npm --prefix site ci
make openapi-check
npm --prefix site run build
npm --prefix site exec -- playwright install chromium
npm --prefix site run test:browser
```

构建会核对翻译审查记录，生成参考页和搜索索引，并检查 `site/dist/` 中的产物。浏览器测试覆盖导航、复制代码、搜索和 API 浏览器。修改了安装或 API 示例时，要另外在示例所述的环境中执行。

用以下命令预览构建产物：

```bash
npm --prefix site run preview -- --port 18432 --ignore-lock
```

打开 `http://127.0.0.1:18432/orbitjob/`。浏览器测试使用 18433 端口。验证其他站点根路径时，构建和测试须使用相同的 `SITE_BASE`：

```bash
SITE_BASE=/preview npm --prefix site run build
SITE_BASE=/preview npm --prefix site run test:browser
```

修改提供页面内容的 Markdown、Schema 或生成器后，重新构建。检查现有产物只会读取磁盘上已有的文件。构建会重新生成页面内容、目录索引、OpenAPI JSON、搜索索引和 `site/dist/`。

## HTTP 参考与工作负载指南下载包

在定义路由和模型的位置更新 HTTP 说明和示例。核对处理函数中的认证、权限、参数校验和实际响应。Helm 配置参考来自 Chart 默认值，Kubernetes 资源参考来自 CRD Schema。字段表无法表达的规则放在相应的任务页或参考页中。修改 HTTP 源定义后运行：

```bash
make openapi-gen
make openapi-check
npm --prefix web run generate
npm --prefix site run build
```

读者可以搜索接口参考页，也可以打开 API 浏览器查询契约。实际请求应通过本地客户端发往已安装的 API。API 浏览器只供查阅，没有执行请求或输入凭据的入口。

Console 的工作负载指南下载包包含选定的英文指南、CRD 和 OpenAPI。改动这些输入后，用 `npm --prefix web run generate` 重新生成，再用 `npm --prefix web run types:check` 核对。如果编写工作负载需要一篇新指南，在生成器的源文件列表中加入该页，并检查解包后的相对链接。

## 维护简体中文

先完成和验证英文主题。每篇发布主题在 `site/i18n/zh-CN/topics/` 下有一份完整的中文对应页，页面标识见 `guide-sources.mjs`。逐段核对权限、前置条件、正常与失败结果、数值和适用范围。保留 API 字段、界面标签、命令、示例和链接目标。生成器按英文源文件的位置解析相对链接。已发布主题链接指向中文页面，仓库中的其他文件按原有路径打开。中文标题沿用英文标题的锚点，跨页跳转和语言切换会定位到同一节。

核对 `site/i18n/zh-CN/api/current.json` 时，使用完整的英文原句作键。翻译只改变显示文字。接口路径、字段、Schema、示例、枚举和认证条件按原契约显示。中文 API 浏览器加载本地化副本，下载链接提供原始 OpenAPI。Helm 配置值与 CRD 字段在两种语言中使用相同的字面值。

逐项核对译文含义后，记录本次审查的输入：

```bash
node site/scripts/translation.mjs --record-reviewed
npm --prefix site run build
npm --prefix site run test:browser
```

审查记录保存英中文件的哈希。有输入变化时，先复核再更新记录。哈希一致和代码块匹配只能核对文件状态和示例，含义仍需人工核对。构建和浏览器检查覆盖两种语言的导航、页面标识、搜索与语言切换。`site/i18n/zh-CN/legacy/` 保存早期译稿，构建时不会发布该目录。

## CI 与发布

手动部署 GitHub Pages 或正式发版时，GitHub Actions 会运行公共文档检查。工作流先核对提交，再检查 OpenAPI、构建站点并运行浏览器测试。正式发版要等文档检查通过，才会安装验收和发布镜像。Cloudflare 会为已配置的部署分支独立构建站点。

### GitHub Pages

此部署路径要求启用 GitHub Pages，并在 **Settings → Pages → Build and deployment → Source**
选择 **GitHub Actions**。当前无法访问此仓库的 GitHub Pages 站点。启用后，在
GitHub Actions 中打开 **Documentation**，选择 **Run workflow**，分支选 `main`。
工作流以 `/orbitjob` 为根路径验证所选提交，再部署已验证的产物。打开成功运行记录中的部署 URL，检查修改的页面。

### Cloudflare Pages

通过 [Cloudflare Pages Git 集成](https://developers.cloudflare.com/pages/configuration/git-integration/)连接 `s3loy/orbitjob`。在 **Settings → Builds & deployments** 设置正式分支和预览分支。具体选项见 [Cloudflare Pages 分支部署配置](https://developers.cloudflare.com/pages/configuration/branch-build-controls/)。

| 设置 | 值 |
|---|---|
| Production branch | `main` |
| Enable automatic production branch deployments | 启用 |
| Preview deployments | 选 **Custom branches**，只加入 `dev` |
| Root directory | `site` |
| Build command | `npm ci --no-audit --no-fund && npm run build:cloudflare` |
| Build output directory | `dist` |
| 环境变量 `NODE_VERSION` | `26.13.1` |
| 环境变量 `SKIP_DEPENDENCY_INSTALL` | `1` |
| 正式环境变量 `SITE_ORIGIN` | 正式站点或自定义域名的源地址，包含 `https://`，不带路径 |

在 Production 和 Preview 两种环境中都设置 `NODE_VERSION` 和 `SKIP_DEPENDENCY_INSTALL`。由构建命令中的 `npm ci` 按锁文件安装依赖。只为 Production 设置 `SITE_ORIGIN`；预览构建则使用 Cloudflare 提供的 `CF_PAGES_URL` 生成规范链接。脚本设置 `SITE_BASE=/`，页面从域名根路径访问。

按上述配置，正式分支构建成功后，Cloudflare 会部署正式站点。当前公开的
[开发文档预览](https://dev.orbitjob.pages.dev/)从 `dev` 构建。预览部署成功后，
在合并到 `main` 之前访问该站点并检查修改的文档。Cloudflare 独立执行构建和产物检查。对外公布地址前，在对应平台确认部署状态，再打开已发布页面。

### Benchmark 历史

面向任一平台的构建都会从 `gh-pages` 读取已有的 `dev/bench/` 归档。要让 GitHub Pages 包含最新结果，等 Benchmark 运行成功后再手动部署。若 Cloudflare 先取得了旧归档，可以在 Benchmark 完成后重试正式部署，或等下次构建。

本地构建要带上归档时，将 `BENCHMARK_ARCHIVE` 设为包含 `index.html` 和 `data.js` 的目录。站点使用已保存的结果。复测某个数据点时，切到产生该结果的源码版本，按[基准测试指南](../CONTRIBUTING.md#benchmarks)操作。
