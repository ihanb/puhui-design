# 铺绘 · DevOps 说明

本文档说明 `puhui-design` 的持续集成与持续部署（CI/CD）体系：环境划分、触发规则、流水线每一步在做什么、背后的部署原理，以及日常操作与故障排查。

## 1. 目标

1. **提交即可验证**：任何改动在合入前自动跑类型检查与测试，不依赖人工记忆。
2. **合并即可上线**：`main` 有新提交就自动构建并发布，不需要手工执行部署脚本。
3. **开发与生产隔离**：新需求先在 `dev` 验证，确认无误再合到 `main`，两个环境互不覆盖。
4. **可回退**：任何一次上线都对应一个明确的 Git 提交，出问题用 `git revert` 再发一次即可退回。

## 2. 环境划分

| 项 | dev 环境 | 生产环境 |
| --- | --- | --- |
| 分支 | `dev` | `main` |
| 访问地址 | `http://SERVER_IP:8082/` | `http://SERVER_IP:8081/` |
| 服务器目录 | `/var/www/puhui-design-dev` | `/var/www/puhui-design` |
| Nginx 配置 | `/etc/nginx/conf.d/puhui-design-dev.conf` | `/etc/nginx/conf.d/puhui-design.conf` |
| 上传归档 | `puhui-design-dev-dist.tar.gz` | `puhui-design-dist.tar.gz` |
| GitHub Environment | `development` | `production` |

两个环境的站点目录、配置文件、归档文件名、端口全部不同，因此任一侧部署都不会影响另一侧。

## 3. 总体架构

```mermaid
flowchart LR
  A[本地仓库<br/>git push] --> B[GitHub Actions<br/>一次性 Ubuntu 虚拟机]
  B -->|npm ci / tsc / vitest / vite build| B
  B -->|scp 产物 + 配置| C[腾讯云服务器<br/>Nginx 静态站点]
  B -->|ssh 替换目录 + reload| C
  B -->|curl 健康检查| C
```

关键点：**构建发生在 GitHub 的机器上，服务器只负责存放静态文件**。服务器上没有 Node.js、没有源码，也不执行打包。

## 4. 仓库中相关文件

```text
.github/workflows/ci.yml       PR 与分支门禁（只验证不部署）
.github/workflows/deploy.yml   按分支发布到 dev / 生产
deploy/deploy.ps1              本地手动部署脚本（Windows PowerShell 7）
deploy/nginx-puhui-design.conf  Nginx 配置模板（含两个占位符）
vite.config.ts                 构建时注入 __COMMIT_TIME__，页面显示推送时间
```

Nginx 模板里的占位符由部署方替换：

| 占位符 | 替换为 | 替换者 |
| --- | --- | --- |
| `__WEB_PORT__` | 8081 / 8082 | `deploy.yml` 或 `deploy.ps1` |
| `__SITE_ROOT__` | `/var/www/puhui-design(-dev)` | `deploy.yml` 或 `deploy.ps1` |

## 5. 触发规则

| 事件 | CI（`ci.yml`） | Deploy（`deploy.yml`） | 结果 |
| --- | --- | --- | --- |
| 推送到 `dev` | ✅ 跑 | ✅ 跑 | 验证后发布到 8082 |
| 推送到 `main` | ❌ 不跑（`branches-ignore: main`） | ✅ 跑 | 验证后发布到 8081 |
| 推送其它分支 | ✅ 跑 | ❌ 不跑 | 只验证 |
| 提交 / 更新 PR | ✅ 跑 | ❌ 不跑 | PR 上显示测试结果 |
| 手动 Run workflow | ✅ 可手动 | ✅ 可手动 | 用于补发或重试 |

说明：

- 推 `dev` 时 CI 与 Deploy 都会跑，Deploy 内部也包含同样的测试步骤。这是有意的冗余——Deploy 测的是"这次真正要上线的代码"。
- Deploy 使用的 workflow 版本来自**被推送的那个提交**，因此改了 `deploy.yml` 会立即在新分支上生效，不需要等下一次。
- 没有配置 `paths` 过滤，改文档也会触发完整构建与部署。站点构建只需数秒，暂不做过滤。

## 6. CI 流水线

`.github/workflows/ci.yml`，单一 job `verify`，运行在 `ubuntu-latest`：

| 步骤 | 命令 | 作用 |
| --- | --- | --- |
| 拉代码 | `actions/checkout@v4` | 检出当前提交 |
| 装 Node | `actions/setup-node@v4`（Node 22 + `cache: npm`） | 固定运行时并缓存 npm 依赖 |
| 装依赖 | `npm ci` | 严格按 `package-lock.json` 还原，不改 lock |
| 类型检查 + 构建 | `npm run build`（`tsc --noEmit && vite build`） | 类型错误直接失败 |
| 测试 | `npx vitest run` | jsdom 环境跑全部单元/组件测试 |

## 7. CD 流水线

`.github/workflows/deploy.yml`，两个 job：

### 7.1 `build`：测试与构建

与 CI 相同，额外上传 `dist` 为 artifact（保留 3 天）。**job 之间不共享文件系统**，所以产物必须通过 artifact 传递。

### 7.2 `deploy`：发布到腾讯云

| 步骤 | 做的事 |
| --- | --- |
| 下载产物 | `actions/download-artifact@v4` 取回 `dist` |
| 选择部署目标 | 按分支写入 `SITE_NAME` / `REMOTE_PATH` / `WEB_PORT` / `ARCHIVE` / `NGINX_CONF` 到 `$GITHUB_ENV` |
| 准备 SSH 与配置 | 写入私钥、抓取主机指纹、用 `sed` 渲染 Nginx 配置 |
| 打包并上传 | `tar -czf` 后 `scp` 归档与配置到服务器 `/tmp` |
| 替换站点并重载 | `ssh` 执行解压、原子替换、`nginx -t`、`reload` |
| 线上健康检查 | `curl` 首页，返回 200 才判定成功，最多重试 10 次 |

并发控制：`concurrency: deploy-<分支名>`。同分支两次部署串行排队，不同分支互不阻塞。

## 8. 部署原理

### 8.1 为什么可以这样部署

构建产物是纯静态文件（`index.html` + 带哈希的 js/css），没有服务端进程、没有数据库迁移，因此"部署"等价于"把目录换成新的一批文件"。

### 8.2 原子替换

```bash
sudo rm -rf "$REMOTE_PATH.next"
sudo mkdir -p "$REMOTE_PATH.next"
sudo tar -xzf "/tmp/$ARCHIVE" -C "$REMOTE_PATH.next"   # 先解压到旁路目录
sudo rm -rf "$REMOTE_PATH"
sudo mv "$REMOTE_PATH.next" "$REMOTE_PATH"             # 同分区 mv，原子
sudo chmod -R 755 "$REMOTE_PATH"
sudo mv "/tmp/$NGINX_CONF" "/etc/nginx/conf.d/$NGINX_CONF"
sudo nginx -t
sudo systemctl reload nginx
```

- **先解压到 `.next` 再 `mv`**：访问者只会看到旧目录或新目录，不会撞上"解压到一半"的中间态。
- **`nginx -t` 前置校验**：配置写错时命令失败，Nginx 继续运行旧配置，不会全站不可用。
- **`reload` 而非 `restart`**：systemd 发 HUP 信号，新 worker 载入新配置，旧 worker 处理完存量请求再退出，连接不中断。
- **归档名与配置名带站点名**：dev 与生产使用不同的文件名，互不覆盖。

### 8.3 Nginx 侧的配合

| 配置 | 目的 |
| --- | --- |
| `try_files $uri $uri/ /index.html` | SPA 路由回退，刷新子路径不 404 |
| `/assets/` 缓存 1 年 + `immutable` | 文件名带内容哈希，内容变则文件名变，可长期缓存 |
| `index.html` `no-cache` | 保证用户总能拿到最新入口 |
| `gzip` | 压缩 js/css/json，减小传输体积 |

## 9. 密钥与安全

### 9.1 部署专用密钥

| 文件 | 位置 | 用途 |
| --- | --- | --- |
| `~/.ssh/puhui_deploy` | 本机 + GitHub Secret `SSH_KEY` | 私钥，ed25519，无口令 |
| `~/.ssh/puhui_deploy.pub` | 服务器 `~ubuntu/.ssh/authorized_keys` | 公钥，登录时校验 |

与个人服务器密钥 `id_ed25519_personal` 完全隔离，泄露或停用只影响这两个站点。

### 9.2 仓库 Secrets

路径：Settings → Secrets and variables → Actions。

| Secret | 必填 | 说明 |
| --- | --- | --- |
| `SSH_HOST` | ✅ | 服务器地址，如 `SERVER_IP` |
| `SSH_USER` | ✅ | 登录用户，如 `ubuntu` |
| `SSH_KEY` | ✅ | 部署私钥全文（含 `BEGIN` / `END` 行） |
| `SSH_PORT` | 可选 | 默认 `22` |

端口**不通过 Secret 配置**：`main` 固定 8081、`dev` 固定 8082，避免两个环境误改。

### 9.3 其它安全措施

- `SSH_KEY` 只注入到"准备 SSH 与配置"这一步的 `env`，不放到整个 job，缩小暴露面；日志中自动打码。
- `ssh-keyscan` 抓取主机指纹写入 `known_hosts`，连接时 `StrictHostKeyChecking=yes`，防止中间人。
- workflow 权限最小化：`permissions: contents: read`。
- 第三方 action 只用 GitHub 官方（`checkout` / `setup-node` / `upload-artifact` / `download-artifact`），SSH 走系统 `ssh` / `scp`。

### 9.4 密钥轮换

```powershell
rm ~/.ssh/puhui_deploy ~/.ssh/puhui_deploy.pub
ssh-keygen -t ed25519 -f ~/.ssh/puhui_deploy -N '' -C 'github-actions@puhui-design'
```

1. 把新的 `.pub` 追加到服务器 `~/.ssh/authorized_keys`，旧的删掉。
2. 把新的私钥内容更新到 GitHub Secret `SSH_KEY`。
3. 手动 Run 一次 Deploy 验证。

## 10. 日常操作

### 10.1 开发新需求

```bash
git switch dev
# 开发、提交
git push origin dev        # 自动部署到 http://SERVER_IP:8082/
```

在 8082 上自测、给同事或客户验收，确认无误后合并。

### 10.2 发布到生产

```bash
git switch main
git merge dev              # 或走 PR 合并
git push origin main       # 自动部署到 http://SERVER_IP:8081/
```

合并分析：

- 快进合并、普通合并提交、Squash、Rebase 都会在 `main` 产生新提交，因此**都会触发部署**。
- 唯一不触发的情况是合并后 `main` 没有新提交（`Already up to date`）。

### 10.3 回滚

```bash
git revert <有问题的提交>
git push origin main      # 再触发一次部署，线上退回
```

### 10.4 手动重跑或补发

GitHub → Actions → 选择 `Deploy` 或 `CI` → Run workflow，选择分支执行。

### 10.5 本地手动部署（GitHub 不可用时）

```powershell
# 生产（8081）
pwsh ./deploy/deploy.ps1 -Server my-server

# 开发（8082）
pwsh ./deploy/deploy.ps1 -Server my-server -SiteName puhui-design-dev -WebPort 8082
```

`deploy.ps1` 参数：

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `-Server` | 必填 | SSH 别名或 IP |
| `-User` | 空 | 使用 SSH 别名时可省略 |
| `-SshPort` | 22 | SSH 端口 |
| `-SiteName` | `puhui-design` | 决定站点目录、配置名、归档名 |
| `-WebPort` | 8081 | 对外端口 |
| `-RemotePath` | `/var/www/<SiteName>` | 一般不用传 |

## 11. 判断"是否真的部署成功"

1. **页面角标时间**：`vite.config.ts` 构建时执行 `git log -1 --format=%cI` 注入 `__COMMIT_TIME__`，页面品牌旁显示该时间。看到的时间与最新提交时间一致，说明线上确实是最新版本。
2. **服务器文件时间戳**：

```bash
ls -l --time-style=+%H:%M:%S /var/www/puhui-design/index.html
```

3. **Actions 日志**：最后一次运行应为绿色，且"线上健康检查"步骤输出 `站点可访问：...`。
4. **提交摘要**：Deploy 运行页面 Summary 会显示本次部署的站点名、端口与地址。

## 12. 故障排查

| 现象 | 常见原因 | 处理 |
| --- | --- | --- |
| 日志提示 `缺少 SSH_HOST / SSH_USER / SSH_KEY` | Secrets 未配置或名字拼错 | 到 Settings → Secrets 补齐，注意大小写 |
| `Permission denied (publickey)` | 公钥未写入服务器，或 Secret 里私钥不完整 | 检查 `authorized_keys`，重新粘贴含 `BEGIN`/`END` 的私钥全文 |
| `Host key verification failed` | 服务器重装导致指纹变化 | 下一次运行会重新 `ssh-keyscan`；若仍失败，手动更新 `known_hosts` |
| `nginx: configuration file test failed` | 渲染出的配置有语法错误 | 看日志里的具体行号，检查模板占位符是否都替换了 |
| 健康检查一直非 200 | 端口未放行、Nginx 未监听、站点目录权限错误 | 服务器上 `sudo ss -lntp`、`sudo ufw status`，并确认腾讯云安全组放行 8081/8082 |
| 部署成功但页面是旧版 | 浏览器缓存 `index.html`，或看的是另一个端口 | 强制刷新；确认访问的是 8081（生产）还是 8082（dev） |
| `dist` 为空或产物缺失 | 构建步骤失败但被忽略 | 检查 `build` job 是否成功，artifact 是否上传 |

服务器侧常用检查命令：

```bash
sudo nginx -t                                  # 配置语法
sudo systemctl status nginx                    # 服务状态
sudo ss -lntp | grep -E '8081|8082'            # 端口监听
sudo ufw status                                # 防火墙放行
ls -l /var/www/puhui-design /var/www/puhui-design-dev
cat /etc/nginx/conf.d/puhui-design.conf
tail -n 50 /var/log/nginx/error.log
```

## 13. 已知边界

| 边界 | 说明 | 可能的改进 |
| --- | --- | --- |
| 无回滚能力 | 替换时旧目录被直接删除，服务器上没有上一版 | 保留最近 N 个版本目录 + `current` 符号链接切换 |
| 无分支保护 | 仍可直接 `git push origin main` 绕过 PR 与 CI | 仓库 Settings → Branches 加规则，要求 PR 且 CI 通过 |
| 无代码规范检查 | 没有 ESLint / Prettier 步骤 | 引入依赖并在 CI 增加 lint 步骤 |
| 无安全扫描 | 依赖漏洞与密钥泄露不会自动发现 | 开启 Dependabot 与 CodeQL |
| 无端到端测试 | 只覆盖逻辑与组件，真实浏览器交互未测 | 引入 Playwright 覆盖导出/导入等关键流程 |
| 无部署通知 | 失败仅靠 GitHub 邮件 | 增加飞书 webhook 步骤 |
| 替换存在微秒级窗口 | 先删目录再 `mv` | 改为符号链接切换，实现零窗口 |
| 部署逻辑有两份 | `deploy.yml` 与 `deploy.ps1` 各自内嵌一份远端命令，改一处需同步另一处 | 抽出 `deploy/deploy-remote.sh`，两边共用 |

## 14. 维护约定

改动以下内容时，注意同步范围：

| 改动 | 需要同步 |
| --- | --- |
| 部署流程（增删步骤、改命令） | `deploy.yml` **与** `deploy.ps1` |
| Nginx 配置（缓存、回退、gzip） | `deploy/nginx-puhui-design.conf`（一份模板服务两个环境） |
| 新增环境或改端口 | `deploy.yml` 的"选择部署目标"步骤、`deploy.ps1` 用法说明、服务器 UFW 与腾讯云安全组、本文件第 2 节 |
| 构建或测试命令 | `package.json`（本地与 CI 共用同一脚本，无需改 workflow） |
