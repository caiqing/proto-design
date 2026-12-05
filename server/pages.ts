export function paperPage(title: string, paragraphs: string[], warn = ""): string {
  const body = paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("\n");
  const warning = warn ? `<p class="warn">${escapeHtml(warn)}</p>` : "";
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root { --ink: #1a2330; --paper: #f4f7fa; --mark: #9e3a2f; }
    body { margin: 0; background: var(--paper); color: var(--ink); font: 16px/1.55 "Noto Sans SC", "PingFang SC", "Microsoft YaHei", "WenQuanYi Micro Hei", sans-serif; padding: 1.75rem 2rem 3rem; }
    h1 { font-size: 1.5rem; font-weight: 700; }
    a { color: var(--ink); }
    .warn { color: var(--mark); font-weight: 700; }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  ${warning}
  ${body}
</body>
</html>`;
}

export function injectAuthFlag(html: string): string {
  if (html.includes("window.__PRECLASS_AUTH__")) return html;
  const marker = '<div id="root"></div>';
  if (!html.includes(marker)) return html;
  return html.replace(marker, `${marker}\n    <script>window.__PRECLASS_AUTH__=true</script>`);
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (char) => {
    switch (char) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return char;
    }
  });
}
