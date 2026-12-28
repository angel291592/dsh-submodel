# dsh-submodel Docker 测试环境

用于在不重启、不触碰开发用 DSH Desktop 的情况下，在独立容器里测试 `dsh-submodel` 插件。
容器里运行真实的 `@deepseek-ai/dsh` Web 应用，插件从当前仓库目录挂载进去；每个 DSH 版本有
自己的镜像、容器和持久化数据卷。

## 快速开始

在仓库根目录（PowerShell 7）：

```powershell
pwsh scripts/dsh-docker.ps1 up
```

命令会：

1. 构建 `dsh-submodel-test:<DSH版本>` 镜像（首次构建需要下载 DSH 全部依赖，可能较慢；之后命中缓存）；
2. 用当前仓库作为插件来源启动容器，创建或复用测试数据卷；
3. 等 DSH Web 启动后打印只供本机登录的浏览器链接（链接含临时 token，不要外传）。

打开命令打印出的本机登录链接（仅绑定本机回环地址，链接里的临时 token 不要外传）：

- 首次使用先在 **Settings → Models** 配置模型渠道与模型；
- 在 **Plugins → submodel自动选模型派活** 配置分组和模型；
- 之后测试数据（profile 配置、模型设置、凭据、会话记录）都保存在 Docker 卷里，重启容器不丢失。

## 迭代流程

改完插件代码后：

```powershell
pwsh scripts/dsh-docker.ps1 refresh
```

`refresh` 会重新创建测试容器并重新安装当前仓库的最新代码；测试数据卷保留，所以模型配置和凭据不用重配。
只需要重启测试容器，开发用的 DSH Desktop 不受影响。

其他命令：

| 命令 | 作用 |
|---|---|
| `pwsh scripts/dsh-docker.ps1 logs` | 跟踪查看容器日志 |
| `pwsh scripts/dsh-docker.ps1 down` | 停止并删除测试容器（保留数据卷） |
| `pwsh scripts/dsh-docker.ps1 reset` | 删除测试容器和该版本的数据卷（清空测试状态） |
| `pwsh scripts/dsh-docker.ps1 shell` | 进入运行中的容器 |
| `pwsh scripts/dsh-docker.ps1 status` | 查看镜像、容器、数据卷和当前登录链接 |
| `pwsh scripts/dsh-docker.ps1 verify` | 离线自检：全新临时 `DSH_HOME` 中安装插件、启动 DSH Web 并确认插件模块与配置已加载 |

镜像构建好之后，`verify` 不调用 LLM、不需要访问 npm（插件来自本地目录），适合每次改动后的快速冒烟；首次构建镜像需要下载 DSH 依赖并可能较慢。

## 常用参数

- `-DshVersion 0.4.0-rc.1`：切换容器内 DSH 版本（默认 `0.4.0-rc.1`）。不同版本使用不同镜像、容器名和数据卷，可同时启动多套环境（用 `-Port` 区分端口）。
- `-Port 51880`：宿主机端口（默认 `51880`，仅绑定 `127.0.0.1`）。
- `-PluginSource <目录或规格>`：默认当前仓库目录；也可传 `dsh-submodel@1.3.0` 之类 npm 规格，验证已发布版本。
- `-SeedPatch <文件>`：首次创建测试 profile 时复制到 `profiles/web/cordis.patch.yml` 的补丁文件（例如预置 `dsh-submodel` 配置和模型渠道）。
- `-SeedCredentials <文件>`：首次创建测试 `DSH_HOME` 时复制到 `.credentials.yaml` 的凭据文件（例如从现有环境复制一份供测试使用）。
- `-Open`：启动后自动打开浏览器。
- `-NodeImage <镜像>` / 环境变量 `DSH_TEST_NODE_IMAGE`：指定 Node 24.22.3+ 基础镜像。默认使用本机已有镜像，或依次尝试 `node:24.22.3-bookworm-slim` 与 `docker.m.daocloud.io/library/node:24.22.3-bookworm-slim`。
- `-SkipBuild`：跳过镜像构建（镜像必须已存在）。

## 隔离与数据

- 插件来源以只读方式挂到容器 `/plugin`；测试 profile 里的 `node_modules/dsh-submodel` 链接到它。
- 持久化卷 `dsh-submodel-test-home-<版本slug>` 挂到容器 `/data/dsh`（即 `DSH_HOME`），包含：
  - `profiles/web/`：Web profile 的 `cordis.patch.yml`、`package.json`、依赖；
  - `.credentials.yaml`：在测试 UI 里保存的凭据；
  - `sessions/`、`storages/`：测试会话与存储。
- 不会读写本机 DSH 用户目录（`DSH_HOME`）和开发用的 DSH Desktop profile。
- `reset` 只删除这个测试容器的数据卷，镜像缓存保留。

## 已知边界

- 容器运行的是 Web 应用（`dsh --profile web`），不是 Electron Desktop 外壳；`dsh-submodel` 的核心逻辑、设置页和对话都走同一套 Web/Host 代码，但 Desktop 专属宿主行不会在容器里。
- 容器内默认没有额外插件（例如 Desktop 里的桥接插件），行为更接近干净的 Web profile。
- 真实对话会调用模型并消耗你配置的额度和 token；不想产生调用时只用 `verify` 和离线单测。
- 首次构建镜像需要从 npm 下载 `@deepseek-ai/dsh` 的全部依赖，网络较慢时可能花费较长时间；构建结果会被 Docker 缓存。
