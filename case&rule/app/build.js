/* build.js — 把 css + engine + data + ui 内联成单文件 HTML，便于直接双击打开或演示 */
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');

const css = read('style.css');
const engine = read('engine.js');
const data = read('data.js');
const ui = read('ui.js');

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Invoice Advance Desk · Kestrova Bank</title>
<style>
${css}
</style>
</head>
<body>

<header class="topbar">
  <div class="brand">
    <div class="brand-mark">KB</div>
    <div>
      <div class="brand-name">Invoice Advance Desk</div>
      <div class="brand-sub">Kestrova Bank · 代理人辅助贸易融资台原型</div>
    </div>
  </div>
  <div class="topbar-spacer"></div>
  <div class="topbar-meta">事件“今天” <b>2026-11-20</b> · 仅用于汇率与 SLA</div>
  <div class="role-switch">
    <label for="roleSelect">操作人</label>
    <select id="roleSelect"></select>
  </div>
  <button class="btn" id="resetBtn">重置演示</button>
</header>

<div class="shell">
  <aside class="queue">
    <div class="queue-head">案件队列</div>
    <div id="queueList"></div>
  </aside>
  <main class="stage" id="stage"></main>
  <aside class="rail">
    <div class="rail-head">审计轨迹</div>
    <div id="auditList"></div>
  </aside>
</div>

<script>
${engine}
</script>
<script>
${data}
</script>
<script>
${ui}
</script>
</body>
</html>
`;

const out = path.join(dir, 'invoice-advance-desk.html');
fs.writeFileSync(out, html, 'utf8');
console.log('built', out, (html.length / 1024).toFixed(1) + ' KB');
