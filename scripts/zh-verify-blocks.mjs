import fs from "node:fs";

const dict = JSON.parse(fs.readFileSync("src/i18n/zh-cn.json", "utf8"));

function load(f) {
  let s = fs.readFileSync(f, "utf8");
  s = s
    .replace(/&amp;/g, "&")
    .replace(/&ldquo;/g, "\u201c")
    .replace(/&rdquo;/g, "\u201d")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\{\s*"[^"]*"\s*\}/g, " ")
    .replace(/\{\s*\n\s*\}/g, " ");
  return s.replace(/\s+/g, " ");
}

const src = [
  "src/components/FaqModal.tsx",
  "src/utils/whatsNew.ts",
  "src/components/WhatsNewModal.tsx",
]
  .filter((f) => fs.existsSync(f))
  .map(load)
  .join(" ");

let bad = 0;
for (const b of dict.blocks) {
  const key = b.startsWith.replace(/\s+/g, " ");
  const ok = src.includes(key);
  if (!ok) bad++;
  console.log(`${ok ? "OK " : "MISS"}  ${key.slice(0, 60)}`);
}
console.log(bad === 0 ? "\n全部命中" : `\n有 ${bad} 条没在源码中找到`);
process.exitCode = bad === 0 ? 0 : 1;