#!/usr/bin/env node
/**
 * 公开稿通用校验：禁止内部路径、wikilink、REQ/PRD 等。
 * 用法：node apps/zpd/scripts/check-public.mjs [glob根目录，默认 apps/zpd]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const zpdRoot = path.resolve(__dirname, '..')
const targetArg = process.argv[2]
const scanRoot = targetArg ? path.resolve(targetArg) : zpdRoot

const ALLOWLIST_FILES = new Set([
  path.normalize(path.join(zpdRoot, 'scripts', 'check-public.mjs')),
  path.normalize(path.join(zpdRoot, 'ledger.json')),
])

/** @type {{ pattern: RegExp, message: string }[]} */
const RULES = [
  { pattern: /\[\[[^\]]+\]\]/, message: 'Obsidian / wiki 内链 [[...]]' },
  { pattern: /\breviews\//i, message: '内部路径 reviews/' },
  { pattern: /\bwiki\//i, message: '内部路径 wiki/' },
  { pattern: /\bwork\//i, message: '内部路径 work/' },
  { pattern: /\bkite-sanctum\b/i, message: '仓库名 kite-sanctum' },
  { pattern: /\bREQ-\d{8}/i, message: 'REQ 编号' },
  { pattern: /\bPRD-\d{8}/i, message: 'PRD 编号' },
  { pattern: /\bPRJ-/i, message: '项目 ID PRJ-' },
  { pattern: /\bPROD-/i, message: '产品 ID PROD-' },
  { pattern: /@[\u4e00-\u9fa5a-zA-Z][\u4e00-\u9fa5a-zA-Z0-9_]*/, message: '@ 提及（疑似同事称呼）' },
  { pattern: /(?<![=])==[^=\n]+==(?![=])/, message: 'Obsidian 高亮 ==...==' },
]

const TEXT_EXT = new Set(['.md', '.mdx', '.json', '.mts', '.ts', '.vue', '.mjs'])

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const name of fs.readdirSync(dir)) {
    if (name === 'node_modules' || name === '.vitepress/cache') continue
    const full = path.join(dir, name)
    const st = fs.statSync(full)
    if (st.isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

function shouldScan(file) {
  const norm = path.normalize(file)
  if (ALLOWLIST_FILES.has(norm)) return false
  if (norm.includes(`${path.sep}.vitepress${path.sep}cache${path.sep}`)) return false
  if (norm.includes(`${path.sep}dist${path.sep}`)) return false
  const ext = path.extname(file)
  if (!TEXT_EXT.has(ext)) return false
  if (ext === '.json' && norm.endsWith('ledger.json')) return false
  return true
}

const files = walk(scanRoot).filter(shouldScan)
let failed = false

for (const file of files) {
  const text = fs.readFileSync(file, 'utf8')
  const rel = path.relative(process.cwd(), file)
  for (const { pattern, message } of RULES) {
    if (pattern.test(text)) {
      const m = text.match(pattern)
      console.error(`[check-public] ${rel}: ${message}${m ? ` → 「${m[0]}」` : ''}`)
      failed = true
      break
    }
  }
}

if (failed) {
  console.error('\n公开稿校验未通过。请脱敏后再提交。')
  process.exit(1)
}

console.log(`[check-public] OK (${files.length} files)`)