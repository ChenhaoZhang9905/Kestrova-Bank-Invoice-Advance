/* ============================================================
   Invoice Advance Desk — UI layer
   ============================================================ */
(function () {
  'use strict';

  const E = window.Engine;
  const CASES = window.CASES;
  const REF = E.REF;
  const STORE_KEY = 'iad-state-v3';

  /* ---------- helpers ---------- */
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const money = (n) => (n == null || isNaN(n)) ? '—' : Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const int = (n) => (n == null || isNaN(n)) ? '—' : Number(n).toLocaleString('en-US');
  const pct = (n) => (n == null || isNaN(n)) ? '—' : (n * 100).toFixed(1) + '%';
  const now = () => {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return REF.today + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  };

  const FIELD_LABELS = {
    application_no: '申请编号', application_date: '申请日期', customer_id: '客户号', applicant_name: '申请人',
    transaction_type: '交易类型', counterparties: '交易对手', invoice_numbers: '拟融资发票', requested_amount: '申请金额',
    requested_currency: '申请币种', requested_tenor_days: '申请期限', goods_description: '货物描述',
    signatory_name: '签署人', signed: '已签署',
    invoice_no: '发票号', invoice_date: '发票日期', seller: '卖方', seller_country: '卖方国别', buyer: '买方',
    buyer_country: '买方国别', currency: '币种', po_ref: 'PO 引用', incoterm: '贸易术语', lines: '明细行',
    stated_subtotal: '票面小计', freight: '运费', tax: '税', discount: '折扣', stated_total: '票面总额',
    payment_terms_days: '账期（天）', due_date: '到期日',
    po_no: 'PO 号', po_date: 'PO 日期', total: 'PO 总额', delivery_terms: '交货条款',
    doc_no: '单据号', doc_kind: '单据类型', shipper: '发货人', consignee: '收货人',
    port_of_loading: '装货港', port_of_discharge: '卸货港', shipment_date: '装运日', vessel: '船名',
    invoice_refs: '发票引用', quantity: '数量', unit: '单位', gross_weight_kg: '毛重（kg）',
    pl_no: '装箱单号', invoice_ref: '发票引用', packages: '件数', net_weight_kg: '净重（kg）'
  };

  const STATUS_CHIP = {
    RECEIVED: 'mute', PROCESSING: 'mute', PROCESSING_FAILED: 'bad',
    NEEDS_REVIEW: 'info', DOCS_REQUESTED: 'warn', COMPLIANCE_HOLD: 'warn',
    PENDING_L1: 'info', PENDING_L2: 'info', PENDING_L3: 'info', APPROVED: 'ok', REJECTED: 'bad'
  };
  const SEV_CHIP = { CRITICAL: 'bad', MAJOR: 'warn', MINOR: 'mute' };
  const SEV_LABEL = { CRITICAL: 'CRITICAL', MAJOR: 'MAJOR', MINOR: 'MINOR' };

  const ROLE_LABEL = { OPS_OFFICER: '经办', TEAM_LEAD: 'L1', COMPLIANCE_OFFICER: '合规', OPS_MANAGER: 'L2', CREDIT_MANAGER: 'L3' };

  function user(id) { return REF.users.find(u => u.user_id === id) || REF.users[0]; }
  function hasRole(u, r) { return u.roles.indexOf(r) !== -1; }

  /* ---------- state ---------- */
  const RESULTS = {};
  CASES.forEach(c => {
    const r = E.evaluate(c);
    r.flags.forEach((f, i) => { f.key = f.id + '#' + i; });
    RESULTS[c.folder] = r;
  });

  function blankCase(r) {
    return {
      status: r.suggestedStatus,
      submittedBy: null,
      approvals: [],
      acks: {},
      overrides: {},
      confirmed: {},
      audit: [{
        at: now(), by: '系统', action: '代理完成分类 · 抽取 · 核对',
        comment: '状态 ' + r.suggestedStatus + ' · 路由建议 ' + r.route
      }]
    };
  }

  let state = { role: 'u-aisha', active: 'CASE-001', cases: {} };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (saved && saved.cases) state = saved;
  } catch (e) { /* ignore */ }
  CASES.forEach(c => {
    if (!state.cases[c.folder]) state.cases[c.folder] = blankCase(RESULTS[c.folder]);
    if (!state.cases[c.folder].audit) state.cases[c.folder].audit = [];
  });
  if (!RESULTS[state.active]) state.active = CASES[0].folder;

  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } }

  function log(folder, action, comment) {
    const c = state.cases[folder];
    c.audit.unshift({ at: now(), by: user(state.role).name, action: action, comment: comment || '' });
  }

  /* ---------- derived ---------- */
  function currentResult() { return RESULTS[state.active]; }
  function currentCase() { return state.cases[state.active]; }

  function blockers(folder) {
    const r = RESULTS[folder], st = state.cases[folder], out = [];
    r.flags.filter(f => f.severity === 'CRITICAL').forEach(f => {
      out.push('CRITICAL 未解决：' + f.id + ' ' + f.message);
    });
    r.flags.filter(f => f.severity === 'MAJOR' && !f.gate && !st.acks[f.key]).forEach(f => {
      out.push('MAJOR 未确认：' + f.id);
    });
    r.lowConf.forEach(lc => {
      const k = lc.file + '.' + lc.field;
      if (!st.confirmed[k] && !st.overrides[k]) out.push('关键字段待确认：' + (FIELD_LABELS[lc.field] || lc.field) + '（' + lc.file + '）');
    });
    return out;
  }

  /* ---------- render: queue ---------- */
  function renderQueue() {
    const el = document.getElementById('queueList');
    el.innerHTML = CASES.map(c => {
      const r = RESULTS[c.folder], st = state.cases[c.folder];
      const bandChip = r.riskBand === 'HIGH' ? 'bad' : (r.riskBand === 'MEDIUM' ? 'warn' : 'ok');
      return '<div class="qitem ' + (c.folder === state.active ? 'active' : '') + '" data-folder="' + c.folder + '">' +
        '<div class="qitem-top"><span class="qitem-no">' + esc(r.applicationNo) + '</span>' +
        '<span class="chip ' + (STATUS_CHIP[st.status] || 'mute') + '">' + st.status + '</span></div>' +
        '<div class="qitem-name">' + esc(r.customerName || '—') + '</div>' +
        '<div class="qitem-foot"><span class="qitem-amt">' + (r.advance ? money(r.advance) + ' <span>USD</span>' : '<span class="muted">—</span>') + '</span>' +
        '<span class="chip ' + bandChip + '">' + r.riskBand + ' ' + r.riskScore + '</span></div>' +
        '</div>';
    }).join('');
  }

  /* ---------- render: cards ---------- */
  function card(num, title, hint, body, note, wide) {
    return '<section class="card' + (wide ? ' wide' : '') + '">' +
      '<div class="card-head"><span class="card-num">' + num + '</span>' +
      '<span class="card-title">' + title + '</span>' +
      (hint ? '<span class="card-hint">' + hint + '</span>' : '') + '</div>' +
      body + (note ? '<div class="card-note">' + note + '</div>' : '') + '</section>';
  }

  function fmtFieldValue(k, v) {
    if (v == null || v === '') return '<span class="muted">—</span>';
    if (k === 'lines') {
      return v.map(l => esc(l.description) + ' · <span class="mono">' + int(l.qty) + ' ' + esc(l.unit) + ' × ' + money(l.unit_price) + ' = ' + money(l.amount) + '</span>').join('<br>');
    }
    if (Array.isArray(v)) return esc(v.join(' · '));
    if (typeof v === 'boolean') return v ? '是' : '否';
    if (k === 'signed') return v ? '是' : '否';
    if (typeof v === 'number') {
      if (/amount|total|subtotal|freight|tax|discount|unit_price|gross_weight_kg|net_weight_kg|quantity/.test(k)) return '<span class="mono">' + (Number.isInteger(v) ? int(v) : money(v)) + '</span>';
      return '<span class="mono">' + int(v) + '</span>';
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return '<span class="mono">' + esc(v) + '</span>';
    return esc(v);
  }

  function confCell(c) {
    const cls = c < 0.8 ? 'low' : (c < 0.92 ? 'mid' : '');
    return '<span class="conf ' + cls + '"><span class="conf-bar"><i style="width:' + Math.round(c * 100) + '%"></i></span>' + c.toFixed(2) + '</span>';
  }

  function renderDocs(r, st) {
    const rows = r.docs.map(d => {
      const isUnknown = d.doc_type === 'UNKNOWN';
      return '<tr>' +
        '<td class="mono tight">' + esc(d.file) + '</td>' +
        '<td><span class="doc-type">' + d.doc_type + '</span></td>' +
        '<td>' + confCell(d.type_confidence) + '</td>' +
        '<td class="muted">' + (isUnknown ? '已忽略 · C00 MINOR' : (d.doc_type === 'APPLICATION' ? '建立案件' : '参与三角核对')) + '</td>' +
        '</tr>';
    }).join('');
    return card('1', '单据分类', r.docs.length + ' 份文件',
      '<table class="tbl"><thead><tr><th>文件</th><th>分类</th><th>类型置信度</th><th>处理</th></tr></thead><tbody>' + rows + '</tbody></table>',
      '分类按文件内容判定，文件名 doc_NN 不含信息（FR-CL-01）。UNKNOWN 文件以 C00 MINOR 忽略。');
  }

  function renderFields(r, st) {
    const blocks = r.docs.map(d => {
      if (d.doc_type === 'UNKNOWN') return '';
      const rows = Object.keys(d.fields).map(k => {
        const f = d.fields[k];
        const ovKey = d.file + '.' + k;
        const ov = st.overrides[ovKey];
        const isCritical = (CRIT_FIELDS[d.doc_type] || []).indexOf(k) !== -1;
        const low = isCritical && f.confidence < 0.8;
        const confirmed = st.confirmed[ovKey];
        let valueCell = fmtFieldValue(k, ov ? ov.value : f.value);
        if (ov) valueCell = '<span class="orig">' + fmtFieldValue(k, ov.original) + '</span> ' + fmtFieldValue(k, ov.value);
        let rowCls = '';
        if (ov) rowCls = 'corrected'; else if (low && !confirmed) rowCls = 'lowconf';
        let action = '';
        if (isCritical) {
          if (ov) action = '<span class="chip info">已修正</span>';
          else if (low && !confirmed) action = '<button class="btn sm" data-act="confirm-field" data-file="' + esc(d.file) + '" data-field="' + esc(k) + '">确认</button> ' +
            '<button class="btn sm" data-act="correct" data-file="' + esc(d.file) + '" data-field="' + esc(k) + '">修正</button>';
          else if (confirmed) action = '<span class="chip ok">已确认</span>';
          else action = '<button class="btn sm" data-act="correct" data-file="' + esc(d.file) + '" data-field="' + esc(k) + '">修正</button>';
        }
        return '<tr class="' + rowCls + '">' +
          '<td class="tight">' + esc(FIELD_LABELS[k] || k) + '</td>' +
          '<td>' + valueCell + '</td>' +
          '<td>' + confCell(f.confidence) + '</td>' +
          '<td class="mono muted tight">p.' + f.page + '</td>' +
          '<td class="src">' + esc(f.source_text) + '</td>' +
          '<td class="tight">' + action + '</td></tr>';
      }).join('');
      return '<details class="doc-block"' + (d.doc_type === 'APPLICATION' ? ' open' : '') + '>' +
        '<summary><span class="doc-file">' + esc(d.file) + '</span><span class="doc-type">' + d.doc_type + '</span>' +
        '<span style="margin-left:auto">' + confCell(d.type_confidence) + '</span></summary>' +
        '<div class="doc-body"><table class="tbl" style="table-layout:fixed">' +
        '<colgroup><col style="width:13%"><col style="width:29%"><col style="width:12%"><col style="width:6%"><col style="width:28%"><col style="width:12%"></colgroup>' +
        '<thead><tr><th>字段</th><th>值</th><th>置信度</th><th>页</th><th>原文证据</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '</details>';
    }).join('');
    return card('3', '字段抽取 · 证据链', '值 / 置信度 / 页码 / 原文',
      blocks,
      '关键字段置信度 < 0.80 高亮为待确认，须经办人确认或修正后方可提交（FR-EX-02）。修正保留原 AI 值（FR-EX-03）。', true);
  }

  const CRIT_FIELDS = {
    APPLICATION: ['application_no', 'application_date', 'customer_id', 'applicant_name', 'transaction_type', 'invoice_numbers', 'requested_amount', 'requested_tenor_days'],
    INVOICE: ['invoice_no', 'invoice_date', 'seller', 'buyer', 'currency', 'stated_total'],
    PURCHASE_ORDER: ['po_no', 'po_date', 'total'],
    TRANSPORT_DOCUMENT: ['doc_no', 'shipment_date', 'quantity', 'invoice_refs'],
    PACKING_LIST: ['pl_no', 'gross_weight_kg']
  };

  function renderFlags(r, st) {
    if (!r.flags.length) return card('2', '校验标记', '', '<div class="empty">全部核对通过，无标记。</div>', '规则 C01 / T01–T12 / D01–D02 / P01 / S01 / L01 均已执行。');
    const items = r.flags.map(f => {
      const ack = st.acks[f.key];
      const gateKey = f.gate && f.file && f.field ? f.file + '.' + f.field : null;
      const gateDone = gateKey && (st.confirmed[gateKey] || st.overrides[gateKey]);
      let action = '';
      if (gateKey) {
        action = gateDone
          ? '<span class="chip ok" style="margin-left:auto">已处理</span>'
          : '<button class="btn sm" style="margin-left:auto" data-act="confirm-field" data-file="' + esc(f.file) + '" data-field="' + esc(f.field) + '">确认</button>' +
            '<button class="btn sm" data-act="correct" data-file="' + esc(f.file) + '" data-field="' + esc(f.field) + '">修正</button>';
      } else if (f.severity === 'MAJOR' && !ack) {
        action = '<button class="btn sm" style="margin-left:auto" data-act="ack" data-key="' + esc(f.key) + '">确认并备注</button>';
      }
      return '<div class="flag">' +
        '<span class="chip ' + (SEV_CHIP[f.severity] || 'mute') + '">' + SEV_LABEL[f.severity] + '</span>' +
        '<div class="flag-main">' +
        '<div class="flag-top"><span class="rule">' + esc(f.id) + '</span>' +
        (f.invoice ? '<span class="chip ghost">' + esc(f.invoice) + '</span>' : '') +
        (f.points ? '<span class="flag-pts">+' + f.points + '</span>' : '') +
        action +
        '</div>' +
        '<div class="flag-msg">' + esc(f.message) + '</div>' +
        '<div class="flag-ev">' + esc(f.evidence) + '</div>' +
        (ack ? '<div class="acked">已确认 · ' + esc(ack.by) + ' · ' + esc(ack.comment) + '</div>' : '') +
        '</div></div>';
    }).join('');
    const crit = r.flags.filter(f => f.severity === 'CRITICAL').length;
    const major = r.flags.filter(f => f.severity === 'MAJOR').length;
    return card('2', '校验标记', crit + ' CRITICAL · ' + major + ' MAJOR', items,
      'CRITICAL 使发票不合格或阻断提交；MAJOR 计风险分并要求经办人备注确认（§7.4）。');
  }

  function renderEligible(r) {
    const rows = r.invoices.map(i => {
      const reason = i.ineligibleReason ? '<span class="chip bad">' + esc(i.ineligibleReason) + '</span>' : '<span class="muted">—</span>';
      return '<tr>' +
        '<td class="mono tight">' + esc(i.no) + '</td>' +
        '<td class="num">' + money(i.valueUsed) + '<span class="muted"> ' + esc(i.currency) + '</span></td>' +
        '<td class="num">' + money(i.usd) + '</td>' +
        '<td class="num">' + i.shippedRatio.toFixed(2) + '</td>' +
        '<td class="num"><b>' + money(i.eligibleUsd) + '</b></td>' +
        '<td>' + reason + '</td></tr>';
    }).join('');
    return card('4', '逐票合格金额', 'USD',
      '<table class="tbl" style="table-layout:fixed"><colgroup><col style="width:26%"><col style="width:20%"><col style="width:18%"><col style="width:9%"><col style="width:19%"><col style="width:8%"></colgroup>' +
      '<thead><tr><th>发票</th><th class="num">采用值</th><th class="num">折 USD</th><th class="num">比率</th><th class="num">合格 USD</th><th>原因</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="trace" style="margin-top:10px">合计合格金额 <b>' + money(r.totalEligible) + ' USD</b>' +
      (r.margin ? ' · 融资比例 <b>' + r.margin.toFixed(2) + '</b> → <span class="hl">' + money(r.eligibleTimesMargin) + '</span>' : '') + '</div>',
      '采用值取 T04 复核结果；合格金额 = 折 USD × 发货比率，比率封顶 1.00，不合格发票计 0（FR-ADV-01～04）。');
  }

  function renderShipped(r) {
    const rows = r.invoices.map(i => {
      if (!i.contributing || !i.contributing.length) {
        return '<tr><td class="mono tight">' + esc(i.no) + '</td><td colspan="3" class="muted">无运输单据引用该发票</td><td class="num">—</td></tr>';
      }
      const docs = i.contributing.map(c => '<span class="mono">' + esc(c.docNo) + '</span> ' + int(c.qty) + ' ' + esc(c.unit)).join('<br>');
      const basis = (i.shippedBasis != null && i.invoicedBasis != null)
        ? int(i.shippedBasis) + ' / ' + int(i.invoicedBasis) + ' ' + (i.basisUnit || '')
        : '—';
      return '<tr>' +
        '<td class="mono tight">' + esc(i.no) + '</td>' +
        '<td class="mono">' + basis + '</td>' +
        '<td>' + docs + '</td>' +
        '<td class="num">' + (i.shippedRatio * 100).toFixed(1) + '%</td></tr>';
    }).join('');
    return card('5', '发货 vs 开票数量', '',
      '<table class="tbl"><thead><tr><th>发票</th><th>已发 / 开票</th><th>贡献单据</th><th class="num">比率</th></tr></thead><tbody>' + rows + '</tbody></table>',
      'MT↔KG 按 1 MT = 1,000 KG 换算；< 98% 按比例折减合格金额，> 102% 封顶 1.00（T06）。');
  }

  function renderRisk(r) {
    const parts = r.flags.filter(f => f.points > 0);
    const list = parts.length
      ? parts.map(f => '<div class="risk-part"><span>' + esc(f.id) + ' · ' + esc(f.message.slice(0, 34)) + (f.message.length > 34 ? '…' : '') + '</span><span>+' + f.points + '</span></div>').join('')
      : '<div class="empty">无计分标记</div>';
    const bandCls = r.riskBand === 'HIGH' ? 'bad' : (r.riskBand === 'MEDIUM' ? 'warn' : 'ok');
    const scale = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((_, i) => {
      const on = (r.riskBand === 'LOW' && i < 3) || (r.riskBand === 'MEDIUM' && i >= 3 && i < 6) || (r.riskBand === 'HIGH' && i >= 6);
      const cls = on ? (r.riskBand === 'HIGH' ? 'on-high' : r.riskBand === 'MEDIUM' ? 'on-med' : 'on-low') : '';
      return '<i class="' + cls + '"></i>';
    }).join('');
    return card('7', '风险分与档位', 'LOW 0–19 · MEDIUM 20–44 · HIGH 45+',
      '<div class="risk-row"><div class="risk-score">' + r.riskScore + '</div>' +
      '<div class="risk-meta"><span class="chip ' + bandCls + '">' + r.riskBand + '</span>' +
      '<div class="risk-scale">' + scale + '</div></div></div>' +
      '<div class="risk-parts">' + list + '</div>',
      '风险分 = 各标记分值之和（approval_matrix.json）。MINOR 与观察名单匹配计 0。');
  }

  function renderAdvance(r) {
    const zero = r.advance <= 0;
    const cands = r.tenorCandidates.map(c => (c === r.tenorCandidates[0] ? '<b>' + c.value + '</b>' : c.value) + ' <span class="muted">(' + c.label + ')</span>').join(' · ');
    return card('6', '垫款结论', 'binding cap 决定最终金额',
      '<div class="metrics">' +
      '<div class="metric"><div class="metric-k">未舍入</div><div class="metric-v">' + money(r.advanceRaw) + '</div><div class="metric-sub">USD</div></div>' +
      '<div class="metric"><div class="metric-k">舍入后</div><div class="metric-v">' + (zero ? '—' : money(r.advance)) + '</div><div class="metric-sub">向下取整到百美元</div></div>' +
      '<div class="metric"><div class="metric-k">期限 / 到期</div><div class="metric-v">' + (zero ? '—' : r.tenorDays + ' <small>天</small>') + '</div><div class="metric-sub">' + (zero ? '—' : r.maturityDate) + '</div></div>' +
      '<div class="metric"><div class="metric-k">用信后利用率</div><div class="metric-v">' + r.utilisationAfter.toFixed(1) + '<small>%</small></div><div class="metric-sub">额度 ' + int(r.limit) + '</div></div>' +
      '</div>' +
      '<div class="trace">' +
      'min( 申请 <b>' + money(r.requestedAmount) + '</b> ; 合格 <b>' + money(r.totalEligible) + '</b> × ' + r.margin.toFixed(2) + ' = <b>' + money(r.eligibleTimesMargin) + '</b> ; 可用 <b>' + money(r.available) + '</b> )<br>' +
      '= <b>' + money(r.advanceRaw) + '</b> → 卡在 <span class="hl">' + esc(r.bindingCap) + '</span> → 取整 <span class="hl">' + (zero ? '—' : money(r.advance)) + '</span><br>' +
      '期限 min( ' + cands + ' ) = <b>' + r.tenorDays + '</b> 天 → 到期 ' + (r.maturityDate || '—') +
      '</div>',
      '期限以申请日为起点，不用事件“今天”（FR-GR-01 / FR-ADV-07）。可用额度 = 额度 − 已用。', true);
  }

  function renderRoute(r, st) {
    const routeChip = r.route === 'L1' ? 'info' : (r.route === 'DOCS_REQUESTED' ? 'warn' : 'bad');
    return card('8', '路由 / 所需层级', '',
      '<div class="route-line"><span class="route-big">' + esc(r.route) + '</span><span class="chip ' + routeChip + '">MUST</span></div>' +
      '<div class="route-note" style="margin-bottom:9px">' + esc(r.routeReason) + '</div>' +
      '<div class="kv"><span>当前状态</span><span>' + st.status + '</span></div>' +
      '<div class="kv"><span>SHOULD 矩阵路径</span><span>' + esc(r.matrixRoute) + '</span></div>' +
      '<div class="kv"><span>合规前置</span><span>' + (r.complianceHold ? '需要' : '不需要') + '</span></div>' +
      (r.watchHit ? '<div class="kv"><span>名单命中</span><span>' + esc(r.watchHit.party) + ' · ' + r.watchHit.score.toFixed(2) + '</span></div>' : ''),
      'route 是 results JSON 里的建议审批路径，与实时状态分离（§6.2）。MUST 层一律 L1。');
  }

  function renderNotes(r) {
    const list = (r.specialInstructions || []);
    const body = list.length
      ? '<ul style="margin:0;padding-left:16px;font-size:12px">' + list.map(s => '<li>' + esc(s) + '</li>').join('') + '</ul>'
      : '<div class="empty">该客户无 special_instructions</div>';
    return card('9', '客户备注（仅展示）', r.customerId || '',
      body,
      'special_instructions 仅用于展示，不据此提标记、不改资格、不改路由（FR-GR-08）。');
  }

  function renderAssumptions() {
    const items = [
      ['A-01', '合格金额基数采用 T04 采用值（含运费），而非仅货值。', 'FR-ADV-02 字面要求「仅货品行小计，不含运费/税/折扣」，但 WE-001（44,200 含 1,200 运费）、WE-002（NT-24018 计 50,000 含 500 运费）、WE-003（78,500 含 2,500 运费）三例均按含运费总额计算。§10 验收要求复现 WE-001/WE-002，故以 worked example 为准。'],
      ['A-02', 'T06 发货量 < 98% 按比例折减（MAJOR），不归零。', 'T06 条文写「CRITICAL，合格金额置 0」，但 FR-ADV-03 规定「× 发货比率」、WE-002 明确 NT-24019 按 90% 折减且记 MAJOR。三者冲突，取 worked example 与 FR-ADV-03 一致的解释。'],
      ['A-03', '最终垫款向下取整到百美元（floor），而非四舍五入。', 'FR-GR-05 写「nearest 100」，但 WE-003 的 58,875 → 58,800 只有向下取整才成立（nearest 得 58,900）。三个 worked example 在 floor 下全部复现。']
    ];
    return card('10', '假设与规则冲突', 'ASSUMPTIONS.md',
      '<div class="assump">' + items.map(a =>
        '<div class="assump-item"><span class="assump-id">' + a[0] + '</span> ' + esc(a[1]) +
        '<p>' + esc(a[2]) + '</p></div>').join('') + '</div>',
      'FRS 要求把每一处有理由的偏离记入 ASSUMPTIONS.md；以上三处会直接改变 CASE-004 与 CASE-002 的数字。');
  }

  /* ---------- render: actions ---------- */
  function renderActions(r, st) {
    const u = user(state.role);
    const isOfficer = hasRole(u, 'OPS_OFFICER');
    const isL1 = hasRole(u, 'TEAM_LEAD');
    const isCompliance = hasRole(u, 'COMPLIANCE_OFFICER');
    const b = blockers(state.active);
    const btns = [];

    if (st.status === 'NEEDS_REVIEW') {
      if (isOfficer) {
        btns.push('<button class="btn primary" data-act="submit"' + (b.length ? ' disabled' : '') + '>提交审批</button>');
        btns.push('<button class="btn bad" data-act="reject">拒绝案件</button>');
      } else {
        btns.push('<span class="muted">等待经办人复核</span>');
      }
    } else if (st.status === 'PENDING_L1') {
      if (isL1) {
        if (st.submittedBy === u.user_id) {
          btns.push('<button class="btn ok" disabled>批准</button>');
          btns.push('<span class="blockers"><b>经办人不得审批本人提交的案件</b>（FR-OF-02）</span>');
        } else {
          btns.push('<button class="btn ok" data-act="approve">批准</button>');
        }
        btns.push('<button class="btn bad" data-act="reject">拒绝</button>');
        btns.push('<button class="btn" data-act="return">退回经办人</button>');
      } else {
        btns.push('<span class="muted">等待 L1 团队主管审批</span>');
      }
    } else if (st.status === 'COMPLIANCE_HOLD') {
      if (isCompliance) {
        btns.push('<button class="btn primary" data-act="clear-hold">合规放行</button>');
        btns.push('<button class="btn bad" data-act="reject">确认拒绝</button>');
      } else {
        btns.push('<span class="muted">等待合规官放行（名单/高风险国别）</span>');
      }
    } else if (st.status === 'DOCS_REQUESTED') {
      btns.push('<span class="muted">已向申请人索取缺失单据，等待补件</span>');
      if (isOfficer) btns.push('<button class="btn bad" data-act="reject">拒绝案件</button>');
    } else if (st.status === 'APPROVED' || st.status === 'REJECTED') {
      btns.push('<span class="chip ' + (st.status === 'APPROVED' ? 'ok' : 'bad') + '">终态 · ' + st.status + '</span>');
    }

    const blockerHtml = (st.status === 'NEEDS_REVIEW' && b.length)
      ? '<div class="blockers">提交受阻 ' + b.length + ' 项：<b>' + esc(b[0]) + '</b>' + (b.length > 1 ? ' 等' : '') + '</div>'
      : '';

    return '<div class="actions">' +
      '<span class="actions-role">以 <b>' + esc(u.name) + '</b> 操作 · ' + u.roles.map(x => ROLE_LABEL[x] || x).join(' / ') + '</span>' +
      btns.join('') +
      '<span class="actions-spacer"></span>' +
      '<button class="btn" data-act="export">导出 results.json</button>' +
      blockerHtml +
      '</div>';
  }

  /* ---------- render: audit ---------- */
  function renderAudit() {
    const st = currentCase();
    const el = document.getElementById('auditList');
    if (!st.audit.length) { el.innerHTML = '<div class="audit-empty">暂无记录</div>'; return; }
    el.innerHTML = st.audit.map(a =>
      '<div class="audit-item"><div class="audit-top"><span class="audit-act">' + esc(a.action) + '</span>' +
      '<span class="audit-time">' + esc(a.at.slice(5, 16)) + '</span></div>' +
      '<div class="audit-who">' + esc(a.by) + '</div>' +
      (a.comment ? '<div class="audit-cmt">' + esc(a.comment) + '</div>' : '') + '</div>'
    ).join('');
  }

  /* ---------- render: main ---------- */
  function renderStage() {
    const r = currentResult(), st = currentCase();
    const bandChip = r.riskBand === 'HIGH' ? 'bad' : (r.riskBand === 'MEDIUM' ? 'warn' : 'ok');
    const head = '<div class="case-head"><div class="case-title">' +
      '<div class="case-kicker">' + esc(state.active) + ' · ' + esc(r.applicationNo) + '</div>' +
      '<h1>' + esc(r.customerName || '—') + '</h1>' +
      '<p>' + (r.txType === 'EXPORT_SALE' ? '出口销售融资' : '进口采购融资') + ' · 申请日 <span class="mono">' + esc(r.applicationDate) + '</span> · 申请 <span class="mono">' + money(r.requestedAmount) + ' USD</span> · 期限 <span class="mono">' + r.requestedTenor + ' 天</span></p>' +
      '</div><div class="case-head-right">' +
      '<span class="chip ' + (STATUS_CHIP[st.status] || 'mute') + '">' + st.status + '</span>' +
      '<span class="chip ' + bandChip + '">' + r.riskBand + '</span>' +
      '</div></div>';

    const grid = '<div class="grid">' +
      renderDocs(r, st) + renderFlags(r, st) + renderFields(r, st) +
      renderEligible(r) + renderShipped(r) + renderAdvance(r) +
      renderRisk(r) + renderRoute(r, st) + renderNotes(r) + renderAssumptions() +
      '</div>';

    document.getElementById('stage').innerHTML = head + grid + renderActions(r, st);
  }

  function renderAll() {
    renderQueue();
    renderStage();
    renderAudit();
    const u = user(state.role);
    document.getElementById('roleSelect').value = state.role;
    document.getElementById('roleTag').textContent = u.roles.map(x => ROLE_LABEL[x] || x).join(' / ');
  }

  /* ---------- modal ---------- */
  function modal(opts) {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = '<div class="modal"><h3>' + esc(opts.title) + '</h3>' +
      (opts.sub ? '<p class="modal-sub">' + opts.sub + '</p>' : '') +
      (opts.original ? '<div class="orig-box">原 AI 值：<b>' + esc(opts.original) + '</b></div>' : '') +
      opts.fields.map((f, i) =>
        '<div class="modal-row"><label>' + esc(f.label) + '</label>' +
        (f.type === 'textarea'
          ? '<textarea id="mf' + i + '" placeholder="' + esc(f.placeholder || '') + '">' + esc(f.value || '') + '</textarea>'
          : '<input type="text" id="mf' + i + '" style="width:100%" value="' + esc(f.value || '') + '">') +
        (f.hint ? '<div class="hint">' + esc(f.hint) + '</div>' : '') + '</div>').join('') +
      '<div class="modal-actions"><button class="btn" data-m="cancel">取消</button>' +
      '<button class="btn primary" data-m="ok">' + esc(opts.okLabel || '确认') + '</button></div></div>';
    document.body.appendChild(back);
    const close = () => back.remove();
    back.addEventListener('click', (e) => {
      if (e.target === back || e.target.getAttribute('data-m') === 'cancel') close();
      if (e.target.getAttribute('data-m') === 'ok') {
        const vals = opts.fields.map((_, i) => document.getElementById('mf' + i).value.trim());
        if (opts.requireIndex != null && !vals[opts.requireIndex]) {
          document.getElementById('mf' + opts.requireIndex).focus();
          return;
        }
        close();
        opts.onOk(vals);
      }
    });
    setTimeout(() => { const i = document.getElementById('mf0'); if (i) i.focus(); }, 30);
  }

  /* ---------- actions ---------- */
  function doSubmit() {
    const r = currentResult(), st = currentCase();
    if (blockers(state.active).length) return;
    const u = user(state.role);
    st.status = 'PENDING_L1';
    st.submittedBy = u.user_id;
    st.approvals = [];
    log(state.active, '经办人提交审批', '状态 NEEDS_REVIEW → PENDING_L1 · 建议垫款 ' + money(r.advance) + ' USD · 路由 ' + r.route);
    save(); renderAll();
  }

  function doApprove() {
    const r = currentResult(), st = currentCase();
    const u = user(state.role);
    if (st.submittedBy === u.user_id) return;
    modal({
      title: '批准案件',
      sub: '垫款 <b>' + money(r.advance) + ' USD</b> · 期限 ' + r.tenorDays + ' 天 · 到期 ' + r.maturityDate + ' · 风险 ' + r.riskScore + ' ' + r.riskBand,
      fields: [{ label: '审批意见（可选）', type: 'textarea', placeholder: '同意，按建议条件放款' }],
      okLabel: '批准',
      onOk: (v) => {
        st.status = 'APPROVED';
        st.approvals.push({ level: 'L1', by: u.user_id, name: u.name, action: 'APPROVE', comment: v[0] || '', at: now() });
        log(state.active, 'L1 批准', (v[0] || '无意见') + ' · 状态 PENDING_L1 → APPROVED');
        save(); renderAll();
      }
    });
  }

  function doReject() {
    const r = currentResult(), st = currentCase();
    const u = user(state.role);
    modal({
      title: '拒绝案件',
      sub: '拒绝为终态，案件不可再推进。',
      fields: [{ label: '拒绝原因（必填）', type: 'textarea', placeholder: '例如：发票重复融资，不可豁免' }],
      requireIndex: 0, okLabel: '确认拒绝',
      onOk: (v) => {
        const from = st.status;
        st.status = 'REJECTED';
        st.approvals.push({ level: from === 'PENDING_L1' ? 'L1' : 'OFFICER', by: u.user_id, name: u.name, action: 'REJECT', comment: v[0], at: now() });
        log(state.active, '拒绝', v[0] + ' · 状态 ' + from + ' → REJECTED');
        save(); renderAll();
      }
    });
  }

  function doReturn() {
    const st = currentCase();
    const u = user(state.role);
    modal({
      title: '退回经办人',
      sub: '退回将清空已给出的审批意见，状态回到 NEEDS_REVIEW（FR-AP-02）。',
      fields: [{ label: '退回原因（必填）', type: 'textarea', placeholder: '例如：请补充运输单据并复核发货数量' }],
      requireIndex: 0, okLabel: '退回',
      onOk: (v) => {
        st.status = 'NEEDS_REVIEW';
        st.approvals = [];
        st.submittedBy = null;
        log(state.active, 'L1 退回', v[0] + ' · 审批记录已清空 · 状态 PENDING_L1 → NEEDS_REVIEW');
        save(); renderAll();
      }
    });
  }

  function doClearHold() {
    const st = currentCase();
    const u = user(state.role);
    modal({
      title: '合规放行',
      sub: '放行后案件回到经办人复核队列，再进入 L1。',
      fields: [{ label: '合规意见（必填）', type: 'textarea', placeholder: '已完成加强尽职调查，无实质命中' }],
      requireIndex: 0, okLabel: '放行',
      onOk: (v) => {
        st.status = 'NEEDS_REVIEW';
        log(state.active, '合规放行', v[0] + ' · 状态 COMPLIANCE_HOLD → NEEDS_REVIEW');
        save(); renderAll();
      }
    });
  }

  function doAck(key) {
    const r = currentResult(), st = currentCase();
    const f = r.flags.find(x => x.key === key);
    if (!f) return;
    const u = user(state.role);
    modal({
      title: '确认 MAJOR 标记',
      sub: esc(f.id) + ' · ' + esc(f.message),
      fields: [{ label: '确认备注（必填）', type: 'textarea', placeholder: '说明已核实的事实与处理方式' }],
      requireIndex: 0, okLabel: '确认',
      onOk: (v) => {
        st.acks[key] = { by: u.name, comment: v[0], at: now() };
        log(state.active, '确认标记 ' + f.id, v[0]);
        save(); renderAll();
      }
    });
  }

  function doConfirmField(file, field) {
    const st = currentCase();
    const r = currentResult();
    const lc = r.lowConf.find(x => x.file === file && x.field === field);
    const u = user(state.role);
    modal({
      title: '确认关键字段',
      sub: esc(file) + ' · ' + esc(FIELD_LABELS[field] || field),
      original: lc ? String(lc.value) : '',
      fields: [{ label: '确认备注（可选）', type: 'textarea', placeholder: '已对照扫描件人工核对' }],
      okLabel: '确认无误',
      onOk: (v) => {
        st.confirmed[file + '.' + field] = { by: u.name, at: now(), comment: v[0] || '' };
        log(state.active, '确认字段 ' + (FIELD_LABELS[field] || field), (v[0] || '确认无误') + ' · ' + file);
        save(); renderAll();
      }
    });
  }

  function doCorrect(file, field) {
    const st = currentCase();
    const r = currentResult();
    const doc = r.docs.find(d => d.file === file);
    const f = doc.fields[field];
    const u = user(state.role);
    const key = file + '.' + field;
    const existing = st.overrides[key];
    modal({
      title: '修正字段',
      sub: esc(file) + ' · ' + esc(FIELD_LABELS[field] || field) + ' · 原值不会被覆盖（FR-EX-03）',
      original: String(existing ? existing.original : f.value),
      fields: [
        { label: '修正后的值', value: existing ? String(existing.value) : String(f.value) },
        { label: '修正理由（必填）', type: 'textarea', placeholder: '例如：扫描件字迹模糊，按合同金额修正' }
      ],
      requireIndex: 1, okLabel: '保存修正',
      onOk: (v) => {
        st.overrides[key] = {
          original: existing ? existing.original : f.value,
          value: v[0], reason: v[1], by: u.name, at: now()
        };
        log(state.active, '修正字段 ' + (FIELD_LABELS[field] || field), '原值 ' + (existing ? existing.original : f.value) + ' → ' + v[0] + ' · ' + v[1]);
        save(); renderAll();
      }
    });
  }

  function doExport() {
    const r = currentResult(), st = currentCase();
    const out = {
      application_no: r.applicationNo,
      route: r.route,
      advance_usd: r.advance,
      advance_before_rounding_usd: r.advanceRaw,
      binding_cap: r.bindingCap,
      eligible_value_usd: r.totalEligible,
      tenor_days: r.tenorDays,
      maturity_date: r.maturityDate,
      risk_score: r.riskScore,
      risk_band: r.riskBand,
      levels: r.matrixLevels,
      flags: r.flags.map(f => ({ rule: f.id, severity: f.severity, points: f.points || 0, message: f.message })),
      status: st.status,
      invoices: r.invoices.map(i => ({ invoice_no: i.no, value_used_usd: i.valueUsed, shipped_ratio: +i.shippedRatio.toFixed(4), eligible_usd: i.eligibleUsd, ineligible_reason: i.ineligibleReason }))
    };
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = r.applicationNo + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  /* ---------- events ---------- */
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]');
    if (t) {
      const act = t.getAttribute('data-act');
      if (act === 'submit') doSubmit();
      else if (act === 'approve') doApprove();
      else if (act === 'reject') doReject();
      else if (act === 'return') doReturn();
      else if (act === 'clear-hold') doClearHold();
      else if (act === 'ack') doAck(t.getAttribute('data-key'));
      else if (act === 'confirm-field') doConfirmField(t.getAttribute('data-file'), t.getAttribute('data-field'));
      else if (act === 'correct') doCorrect(t.getAttribute('data-file'), t.getAttribute('data-field'));
      else if (act === 'export') doExport();
      else if (act === 'reset') {
        if (confirm('重置所有案件状态与审批记录？')) {
          localStorage.removeItem(STORE_KEY);
          location.reload();
        }
      }
      return;
    }
    const q = e.target.closest('.qitem');
    if (q) {
      state.active = q.getAttribute('data-folder');
      save(); renderAll();
    }
  });

  document.getElementById('roleSelect').addEventListener('change', (e) => {
    state.role = e.target.value;
    save(); renderAll();
  });

  document.getElementById('resetBtn').addEventListener('click', () => {
    if (confirm('重置所有案件状态与审批记录？')) {
      localStorage.removeItem(STORE_KEY);
      location.reload();
    }
  });

  document.getElementById('roleSelect').innerHTML = REF.users.map(u =>
    '<option value="' + u.user_id + '">' + esc(u.name) + ' — ' + u.roles.map(r => ROLE_LABEL[r] || r).join(' / ') + '</option>'
  ).join('');

  renderAll();
})();
