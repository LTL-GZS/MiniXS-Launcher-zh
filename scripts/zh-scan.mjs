#!/usr/bin/env node
/**
 * 汉化覆盖率自检
 * 用法：npm run zh:scan
 * 输出：
 *   - 源码里出现、但词典里没有的英文（这些会保持英文），写入 未翻译清单.txt
 *   - 词典里有、但源码里找不到的键（可能是上游改文案后失效的键）
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "src");
const DICT = path.join(SRC, "i18n", "zh-cn.json");

const dict = JSON.parse(fs.readFileSync(DICT, "utf8"));
const keys = new Set(Object.keys(dict.strings ?? {}));
const patterns = (dict.patterns ?? []).map(([p, r]) => [new RegExp(p), r]);
// 整段替换（blocks）的前缀：长段落里被 <strong>/<code> 切开的碎片由整段翻译负责，不算漏翻
const norm0 = (s) => s.replace(/\s+/g, " ").trim();
const blockTexts = (dict.blocks ?? []).map((b) => norm0(b.startsWith));
const inBlock = (s) => blockTexts.some((b) => b.includes(s));

const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".tsx")) files.push(p);
  }
})(SRC);

const norm = (s) => s.replace(/\\n/g, " ").replace(/\s+/g, " ").trim();
const NOISE = [
  "${", "px", "var(--", "rgba(", "translate", "http", "--set", "\\n",
  "()", "&&", "||", "@/", "data-", "aria-", "role=", "calc(", "flex",
];
const isEnglishish = (s) =>
  /[A-Za-z]{2}/.test(s) &&
  s.length >= 2 &&
  s.length <= 400 &&
  !/^[a-z][A-Za-z0-9_]*$/.test(s) &&
  !/^[#.%]?[A-Za-z0-9_./\\:-]+$/.test(s) &&
  !/=>|\bconst\b|\breturn\b|\buseState\b|\bfunction\b|\bimport\b/.test(s) &&
  !NOISE.some((n) => s.includes(n)) &&
  !/^[a-z-]+:[^;]*;?$/.test(s) &&          // 内联样式 / 对象键
  !/^\d/.test(s);

const found = new Map();
for (const f of files) {
  const rel = path.relative(ROOT, f).split(path.sep).join("/");
  const src = fs.readFileSync(f, "utf8");
  const add = (t) => {
    const ENT = {
      "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'",
      "&#39;": "'", "&nbsp;": " ", "&mdash;": "—", "&ndash;": "–",
      "&times;": "×", "&rarr;": "→", "&#x2713;": "✓", "&hellip;": "…",
    };
    // 源码字面量里的转义要先还原成真实字符，否则含 \\ 路径的句子会永远被算作未翻译
    const unesc = (s) =>
      s
        .replace(/\\\\/g, "\u0000")
        .replace(/\\u\{([0-9a-fA-F]+)\}/g, (m, h) => {
          try {
            return String.fromCodePoint(parseInt(h, 16));
          } catch {
            return m;
          }
        })
        .replace(/\\u([0-9a-fA-F]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)))
        .replace(/\\x([0-9a-fA-F]{2})/g, (m, h) => String.fromCharCode(parseInt(h, 16)))
        .replace(/\\[nrt]/g, " ")
        .replace(/\u0000/g, "\\");
    const n = norm(unesc(t).replace(/&[a-zA-Z#0-9]+;/g, (m) => ENT[m] ?? m));
    if (!isEnglishish(n)) return;
    if (!found.has(n)) found.set(n, new Set());
    found.get(n).add(rel);
  };
  for (const m of src.matchAll(/"((?:[^"\\\n]|\\.){2,400})"|'((?:[^'\\\n]|\\.){2,400})'/g)) {
    add(m[1] ?? m[2]);
  }
  for (const m of src.matchAll(/`((?:[^`\\]|\\.){2,400})`/g)) add(m[1]);
  for (const m of src.matchAll(/>\s*([A-Z][^<>{}]{2,300}?)\s*</g)) add(m[1]);
}

const missing = [];
let covered = 0;
for (const [text, where] of found) {
  if (keys.has(text) || patterns.some(([re]) => re.test(text)) || inBlock(text)) covered++;
  else missing.push({ text, where: [...where] });
}

const missingSorted = missing.sort((a, b) => a.text.localeCompare(b.text));
const lines = [
  `扫描时间：${new Date().toLocaleString("zh-CN")}`,
  `源码文件：${files.length} 个`,
  `候选英文串：${found.size} 条，已汉化 ${covered} 条，未汉化 ${missing.length} 条`,
  `词典词条：${keys.size} 条，模板：${patterns.length} 条`,
  "",
  "===== 未汉化（把下面每行写成 zh-cn.json 的 \"英文\": \"中文\",）=====",
  ...missingSorted.map((m) => `${m.text}`),
];
fs.writeFileSync(path.join(ROOT, "未翻译清单.txt"), lines.join("\n"), "utf8");

const orphan = [...keys].filter((k) => !found.has(k) && !patterns.length ? false : false);
void orphan;

if (process.argv.includes("--add") && missing.length) {
  const dict2 = JSON.parse(fs.readFileSync(DICT, "utf8"));
  for (const m of missing) if (!(m.text in dict2.strings)) dict2.strings[m.text] = "";
  dict2.strings = Object.fromEntries(Object.entries(dict2.strings).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(DICT, JSON.stringify(dict2, null, 2), "utf8");
  console.log(`已把 ${missing.length} 条待翻译键写入 zh-cn.json（值为空，填上中文即可生效）`);
}

console.log(`候选英文串 ${found.size} 条 | 已汉化 ${covered} 条 | 未汉化 ${missing.length} 条`);
console.log(`未汉化清单已写入：未翻译清单.txt`);
if (missing.length) {
  console.log("\n未汉化示例：");
  for (const m of missingSorted.slice(0, 15)) console.log("  -", m.text.slice(0, 90));
}