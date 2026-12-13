# 铺绘（puhui-design）

室外悬浮地板图案设计、运动场地排版、用量统计与报价工具。纯前端应用，数据保存在浏览器本地，可导出文件备份。

## 功能

- 按场地尺寸与地板规格逐块铺装，支持画笔、矩形、橡皮、油漆桶、吸管填充
- 运动场地模板（篮球 / 羽毛球 / 网球 / 排球），图形可平移、旋转、缩放、改色、改线宽、复制、锁定、删除
- 多方案编辑：新建、复制、切换，方案集可导出 / 导入到本地文件
- 导出效果图、施工图（PNG）、用料表（CSV）、报价单（HTML）、项目文件（JSON）

## 快速开始

```bash
npm install
npm run dev        # 本地开发
npm run build      # 类型检查 + 生产构建
npm test           # 单元与组件测试
```

## 目录结构

```text
src/domain/     领域逻辑：铺装、场地几何、统计、导入导出
src/hooks/      状态与持久化（useProject：多方案 + 撤销栈）
src/components/ 界面组件
deploy/         本地部署脚本与 Nginx 配置模板
docs/           设计与实施文档
```

## 分支与环境

| 分支 | 环境 | 地址 | 服务器目录 | Nginx 配置 |
| --- | --- | --- | --- | --- |
| `dev` | 开发联调 | `http://<服务器IP>:8082/` | `/var/www/puhui-design-dev` | `puhui-design-dev.conf` |
| `main` | 生产 | `http://<服务器IP>:8081/` | `/var/www/puhui-design` | `puhui-design.conf` |

日常流程：

1. 新需求在 `dev` 分支提交，push 后自动部署到 8082，自测/联调都在这里做。
2. 验证没问题后合并回 `main`，自动部署到 8081 作为正式版本。
3. 合并建议走 Pull Request，[ci.yml](.github/workflows/ci.yml) 会跑类型检查与测试，绿了再合。

```bash
git switch dev
# ...开发与提交...
git push origin dev        # 自动部署到 8082
git switch main
git merge dev              # 或走 PR 合并
git push origin main       # 自动部署到 8081
```

## 部署

线上站点：`http://<服务器IP>:8081/`（Ubuntu + Nginx 静态站点，服务器地址见 `SSH_HOST`）。

### 自动部署（GitHub Actions）

推送到 `main` 或 `dev` 后，[deploy.yml](.github/workflows/deploy.yml) 会自动跑测试、构建并按分支发布到对应站点；PR 由 [ci.yml](.github/workflows/ci.yml) 做门禁。

需要在仓库 Settings → Secrets and variables → Actions 配置：

| Secret | 说明 |
| --- | --- |
| `SSH_HOST` | 服务器地址，如 `203.0.113.10` |
| `SSH_USER` | 登录用户，如 `ubuntu` |
| `SSH_KEY` | 部署专用私钥全文（含 `BEGIN` / `END` 行） |
| `SSH_PORT` | 可选，默认 `22` |

端口不通过 Secret 配置：`main` 固定 8081、`dev` 固定 8082，避免两个环境互相覆盖。

### 本地手动部署

```powershell
# 生产（8081）
pwsh ./deploy/deploy.ps1 -Server <SSH别名或IP>

# 开发（8082）
pwsh ./deploy/deploy.ps1 -Server <SSH别名或IP> -SiteName puhui-design-dev -WebPort 8082
```

### 详细文档

部署原理、流水线逐步说明、日常操作与故障排查见 [docs/devops.md](docs/devops.md)。
