/**
 * MiniXS Launcher 简体中文语言层（运行时注入）
 *
 * 设计目标：上游更新时零冲突。
 * - 不修改任何组件的 JSX/文案，只在 main.tsx 顶部引用本文件；
 * - 词条全部放在同目录的 zh-cn.json 中（strings 精确匹配 + patterns 模板匹配）；
 * - 上游新增的英文会自动保留英文，并记录到 window.__zhMissing，便于下次补齐。
 */
import zh from "./zh-cn.json";

type Block = { sel: string; startsWith: string; html: string };

type Dict = {
  strings?: Record<string, string>;
  patterns?: Array<[string, string]>;
  blocks?: Block[];
};

const data = zh as unknown as Dict;
const strings: Record<string, string> = data.strings ?? {};
const compiled: Array<[RegExp, string]> = (data.patterns ?? []).map(([p, r]) => [
  new RegExp(p),
  r,
]);
/** 整段替换：长段落里夹着 <code>/<strong>，逐片段翻译语序会乱，按整块重写 */
const blocks: Block[] = data.blocks ?? [];

const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "CODE",
  "PRE",
  "KBD",
  "SAMP",
  "SVG",
  "PATH",
  "TEXTAREA",
]);

const ATTRS = ["title", "placeholder", "aria-label", "alt", "data-tooltip", "label"];

const missing = new Set<string>();

function normalize(input: string): string {
  return input.replace(/\s+/g, " ").trim();
}

/** 返回中文；无命中返回 null */
export function translate(raw: string): string | null {
  const text = normalize(raw);
  if (!text) return null;
  const hit = strings[text];
  if (hit !== undefined && hit !== "") return hit;
  if (!/[A-Za-z]/.test(text)) return null;
  for (const [re, rep] of compiled) {
    if (re.test(text)) return text.replace(re, rep);
  }
  if (text.length >= 3 && /[A-Za-z]{2}/.test(text)) missing.add(text);
  return null;
}

function skipped(node: Node): boolean {
  let el = node.nodeType === 1 ? (node as Element) : node.parentElement;
  while (el) {
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (el.hasAttribute("data-no-zh")) return true;
    el = el.parentElement;
  }
  return false;
}

function doTextNode(node: Text) {
  const raw = node.nodeValue;
  if (!raw || !/[A-Za-z]/.test(raw)) return;
  if (skipped(node)) return;
  const out = translate(raw);
  if (out === null || out === raw) return;
  const lead = raw.match(/^\s*/)?.[0] ?? "";
  const tail = raw.match(/\s*$/)?.[0] ?? "";
  node.nodeValue = lead + out + tail;
}

function doAttributes(el: Element) {
  if (skipped(el)) return;
  for (const name of ATTRS) {
    const val = el.getAttribute(name);
    if (!val || !/[A-Za-z]/.test(val)) continue;
    const out = translate(val);
    if (out !== null && out !== val) el.setAttribute(name, out);
  }
}

function walk(root: Node) {
  if (root.nodeType === 3) {
    doTextNode(root as Text);
    return;
  }
  if (root.nodeType !== 1) return;
  const el = root as Element;
  doAttributes(el);
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n = walker.nextNode();
  while (n) {
    if (n.nodeType === 3) doTextNode(n as Text);
    else doAttributes(n as Element);
    n = walker.nextNode();
  }
}

let installed = false;

/** 整段替换：命中 startsWith 就把整个元素的 innerHTML 换掉（只做一次/元素） */
function applyBlocks() {
  if (!blocks.length || !document.body) return;
  for (const b of blocks) {
    let list: NodeListOf<Element>;
    try {
      list = document.body.querySelectorAll(b.sel);
    } catch {
      continue;
    }
    list.forEach((el) => {
      if (el.hasAttribute("data-zh-block")) return;
      const text = normalize(el.textContent || "");
      if (!text.startsWith(b.startsWith)) return;
      el.innerHTML = b.html;
      el.setAttribute("data-zh-block", "");
      // 内容已经是成品中文，别再让逐段词条二次改写（避免把 NVIDIA DLSS & Frame Gen SDK 这类专名拆开）
      el.setAttribute("data-no-zh", "");
    });
  }
}

/** 中文排版微调：按钮等短控件里中文不要按字竖排 */
function injectStyle() {
  const css = `
    button, .btn, select, th, .rail-btn span, .tag, .pill { white-space: nowrap; }
    .rail-btn span, button { word-break: keep-all; }
  `;
  const style = document.createElement("style");
  style.setAttribute("data-zh-cn", "");
  style.textContent = css;
  document.head.appendChild(style);
}

export function install() {
  if (installed || typeof document === "undefined") return;
  installed = true;

  document.documentElement.setAttribute("lang", "zh-CN");
  injectStyle();

  const apply = () => {
    if (document.body) walk(document.body);
    applyBlocks();
    const t = translate(document.title);
    if (t) document.title = t;
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", apply, { once: true });
  } else {
    apply();
  }

  const observer = new MutationObserver((records) => {
    for (const rec of records) {
      if (rec.type === "characterData") {
        if (rec.target.nodeType === 3) doTextNode(rec.target as Text);
      } else if (rec.type === "attributes") {
        if (rec.target.nodeType === 1) doAttributes(rec.target as Element);
      } else {
        rec.addedNodes.forEach((n) => walk(n));
      }
    }
    applyBlocks();
  });

  const start = () => {
    if (!document.body) return;
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS,
    });
    // React 首帧之后可能还有异步渲染，前几帧补扫
    let frames = 0;
    const tick = () => {
      apply();
      if (++frames < 90) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start, { once: true });

  // 开发/自检用：控制台执行 __zhReport() 可导出所有未翻译英文
  (window as unknown as Record<string, unknown>).__zhReport = () => {
    const list = Array.from(missing).sort();
    console.log(`[zh-cn] 未翻译条目 ${list.length} 条`);
    console.log(JSON.stringify(list, null, 2));
    return list;
  };
  (window as unknown as Record<string, unknown>).__zhMissing = missing;
}

install();