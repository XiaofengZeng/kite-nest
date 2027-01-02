import { defineConfig } from 'vitepress'

export default defineConfig({
  title: 'Kite ZPD',
  description: '最近发展区：每日拓展认知边界的公开学习笔记',
  lang: 'zh-CN',
  base: '/kite-nest/zpd/',
  cleanUrls: true,
  themeConfig: {
    nav: [
      { text: '首页', link: '/' },
      { text: '关于', link: '/about' },
    ],
    sidebar: [
      {
        text: '期刊',
        items: [
          { text: '第 01 期 · 代理的边界', link: '/posts/2026-12-28-vue-reactivity-proxy-boundary' },
          { text: '第 02 期 · 点积查表', link: '/posts/2026-12-29-attention-scaled-dot-product' },
          { text: '第 03 期 · 相位即距离', link: '/posts/2026-12-30-rope-rotary-phase-relative-position' },
          { text: '第 04 期 · 边界即长度', link: '/posts/2026-12-31-utf8-prefix-code-self-sync' },
          { text: '第 05 期 · 约定与接管', link: '/posts/2027-01-01-proxy-convention-vs-tun-takeover' },
          { text: '第 06 期 · 一次只能拿四样', link: '/posts/2027-01-02-cognitive-load-working-memory-chunking' },
        ],
      },
    ],
    socialLinks: [
      { icon: 'github', link: 'https://github.com/XiaofengZeng/kite-nest/tree/main/apps/zpd' },
    ],
    docFooter: {
      prev: false,
      next: false,
    },
    outline: { level: [2, 3] },
  },
})