# kite-zpd

公开静态期刊站点（VitePress），部署路径：`https://xiaofengzeng.github.io/kite-nest/zpd/`。

## 本地

```bash
# 仓库根目录
pnpm install --no-frozen-lockfile
pnpm run dev:kite-zpd
pnpm run check:zpd-public
pnpm run build:kite-zpd
```

## 目录

| 路径 | 说明 |
| --- | --- |
| `posts/` | 各期 Markdown |
| `ledger.json` | 已发布主题索引（去重用） |
| `scripts/check-public.mjs` | 公开稿通用校验 |

每日生成与飞书提醒由 **kite-sanctum** 的 Hermes `/ks-zpd-daily`（12:10）负责。