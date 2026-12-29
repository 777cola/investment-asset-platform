# 恺皓资本 · 资产管理平台

KaiHao Capital Asset Management Platform

在线访问：[https://investment.qijunhao.xyz/](https://investment.qijunhao.xyz/)

## 目录结构

- [index.html](index.html)：官网主入口（分流至研究报告与资产管理平台）
- [app.html](app.html) 与 `app-assets/`：资产管理平台 v2 生产构建产物
- `platform/`：资产管理平台 v2 源码（React 19 + TypeScript + Tailwind CSS v4 + ECharts + Zod + Vitest）
- `data/vault/`：纯静态分人加密库（`manifest.json` + 各账号独立 `AES-256-GCM` 密文分片，不含任何明文姓名与账目）
- `data/demo.json`：公开演示账户数据包（九宫格大类资产配置模拟组合）
- `research/`：多语言公司研究报告静态页面

## 核心特性

- **双层财务核算**：管理后台与投资者端均按「当前新阶段运行」与「历史与全周期累计」严格分层，支持多阶段策略拆解、在途现值与已落袋利润双分支展示、以及实际资金运作去向溯源。
- **份额净值法与分段按日计息**：采用时间加权份额净值（TWR / Unit NAV）与 ACT/365 分段积数按日计息口径，支持期货去杠杆名义本金净值与无杠杆综合基准同轴对比。
- **客户端分人加密（PBKDF2 + AES-256-GCM）**：每位投资人拥有独立 256-bit DEK，登录后仅下载并解密本人分片，支持管理员在后台更新数据后直接重新加密发布。
- **三语支持与深浅色主题**：完整覆盖简体中文、繁體中文与 English 切换，以及浅色 / 深色模式。
- **管理后台细粒度维护**：支持投资者账户角色与保本协议配置、策略产品多阶段配置、利润提取与管理人分成显式绑定产品及阶段、批量估值录入与期货 AI Excel 导入。

## 本地开发与构建

```bash
cd platform
pnpm install
pnpm run dev        # 启动开发服务器
pnpm run test       # 运行单元测试与对账回归校验
pnpm run build      # 类型检查、构建并同步至仓库根目录 app.html 与 app-assets/
```

## 自动部署与 Gitee 镜像同步

- `.github/workflows/deploy-pages.yml`：推送至 GitHub `main` 分支后自动部署至 GitHub Pages。
- `.github/workflows/sync-gitee.yml`：推送至 GitHub `main` 分支后自动镜像同步至 Gitee 仓库（在 GitHub 仓库 Secrets 中配置 `GITEE_TOKEN` 后生效）。

## License

MIT License © 2026 AutumnPants
