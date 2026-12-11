/* ============================================================
   Kestrova Bank · Invoice Advance Desk
   Deterministic rule engine — mirrors FRS-IA-HACK-001 v1.4
   All maths in code. No LLM. (FR-GR-07)
   ============================================================ */
(function (root) {
  'use strict';

  /* ---------- 1. Reference data (loaded from reference_data/*.json) ---------- */
  const REF = {
    customers: [
      { customer_id: 'CUST-1001', name: 'Sunfield Agro Supplies Ltd', aliases: ['Sunfield Agro Supplies Limited', 'Sunfield Agro'], country: 'Aldoria', limit_usd: 500000, outstanding_usd: 120000, margin_of_financing: 0.8, allowed_currencies: ['USD', 'EUR'], max_tenor_days: 120, approved_counterparties: ['Greenleaf Fertilisers Co.', 'Tidewater Grain Traders Ltd'], requires_packing_list: false, special_instructions: ['Agricultural inputs and grain only'] },
      { customer_id: 'CUST-1002', name: 'Bluecrest Marine Parts Co.', aliases: ['Bluecrest Marine Parts Company', 'Bluecrest Marine'], country: 'Aldoria', limit_usd: 1000000, outstanding_usd: 650000, margin_of_financing: 0.75, allowed_currencies: ['USD'], max_tenor_days: null, approved_counterparties: ['Halvorsen Engine Works Ltd'], requires_packing_list: true, special_instructions: ['Packing list is mandatory for every shipment', 'Marine engine parts only'] },
      { customer_id: 'CUST-1003', name: 'Northgate Textiles Ltd', aliases: ['Northgate Textiles Limited'], country: 'Aldoria', limit_usd: 300000, outstanding_usd: 40000, margin_of_financing: 0.85, allowed_currencies: ['USD', 'EUR'], max_tenor_days: null, approved_counterparties: ['Marlowe Apparel Co.', 'Riverside Garments Ltd'], requires_packing_list: false, special_instructions: [] },
      { customer_id: 'CUST-1004', name: 'Pinecrest Electronics Ltd', aliases: ['Pinecrest Electronics Limited'], country: 'Aldoria', limit_usd: 250000, outstanding_usd: 20000, margin_of_financing: 0.8, allowed_currencies: ['USD'], max_tenor_days: 90, approved_counterparties: ['Zentra Circuit Works Ltd'], requires_packing_list: false, special_instructions: [] }
    ],
    policy: {
      facility_currency: 'USD',
      max_tenor_days: 180,
      grace_days_after_payment_terms: 30,
      max_invoice_age_days: 90,
      min_advance_usd: 10000,
      required_documents: {
        IMPORT_PURCHASE: ['APPLICATION', 'INVOICE', 'PURCHASE_ORDER', 'TRANSPORT_DOCUMENT'],
        EXPORT_SALE: ['APPLICATION', 'INVOICE', 'TRANSPORT_DOCUMENT']
      },
      tolerances: {
        name_match_pass: 0.9, name_match_review: 0.8, amount_abs_usd: 1.0,
        quantity_pct: 0.02, weight_pct: 0.02, po_overrun_pct: 0.02,
        price_deviation_warn: 0.3, price_deviation_high: 0.5,
        screening_potential_match: 0.85, screening_strong_match: 0.95,
        near_duplicate_amount_pct: 0.005, near_duplicate_days: 7,
        extraction_confidence_min: 0.8
      }
    },
    matrix: {
      risk_points: { MAJOR_flag_default: 10, MINOR_flag: 0, counterparty_not_in_approved_list: 15, country_MEDIUM: 10, country_HIGH: 30, price_deviation_30_to_50_pct: 15, price_deviation_over_50_pct: 30, exact_duplicate_invoice: 40, near_duplicate_invoice: 20, utilisation_after_advance_over_90_pct: 10 },
      risk_bands: [{ band: 'LOW', min: 0, max: 19 }, { band: 'MEDIUM', min: 20, max: 44 }, { band: 'HIGH', min: 45, max: null }],
      tiers: [{ level: 'L1', role: 'TEAM_LEAD' }, { level: 'L2', role: 'OPS_MANAGER' }, { level: 'L3', role: 'CREDIT_MANAGER' }]
    },
    fx: { as_of: '2026-11-20', base: 'USD', rates_to_usd: { USD: 1.0, EUR: 1.08, GBP: 1.27 } },
    benchmarks: [
      { commodity_code: 'FERT-UREA', description: 'Urea fertiliser (granular)', unit: 'MT', benchmark_usd: 420.0, keywords: ['urea', 'fertiliser', 'fertilizer', 'granular urea'] },
      { commodity_code: 'GRAIN-WHEAT', description: 'Milling wheat', unit: 'MT', benchmark_usd: 280.0, keywords: ['wheat', 'milling wheat', 'grain'] },
      { commodity_code: 'MARINE-PUMP', description: 'Marine centrifugal pump', unit: 'UNIT', benchmark_usd: 1850.0, keywords: ['marine pump', 'centrifugal pump', 'bilge pump'] },
      { commodity_code: 'COTTON-YARN', description: 'Cotton yarn', unit: 'KG', benchmark_usd: 3.2, keywords: ['cotton yarn', 'combed yarn', 'ring-spun'] },
      { commodity_code: 'ELEC-PCB', description: 'Printed circuit board assembly', unit: 'UNIT', benchmark_usd: 12.5, keywords: ['pcb', 'printed circuit', 'circuit board'] }
    ],
    watchlist: [
      { entry_id: 'WL-001', name: 'OSTRANA MARINE TRADING LLC', country: 'Veldra' },
      { entry_id: 'WL-002', name: 'VELDRAN SHIPPING GROUP', country: 'Veldra' },
      { entry_id: 'WL-003', name: 'KARSK HOLDINGS LTD', country: 'Zorvath' },
      { entry_id: 'WL-004', name: 'BLACKTIDE COMMODITIES SA', country: 'Cassmere' }
    ],
    countryRisk: {
      countries: [
        { country: 'Aldoria', risk: 'LOW' }, { country: 'Brevonia', risk: 'LOW' },
        { country: 'Cassmere', risk: 'MEDIUM' }, { country: 'Veldra', risk: 'HIGH' },
        { country: 'Zorvath', risk: 'PROHIBITED' }
      ],
      ports: [
        { port: 'Port Aldor', country: 'Aldoria' }, { port: 'Brevon Harbour', country: 'Brevonia' },
        { port: 'Cassport', country: 'Cassmere' }, { port: 'Veldra Bay', country: 'Veldra' },
        { port: 'Zor City', country: 'Zorvath' }
      ]
    },
    registry: [
      { customer_id: 'CUST-1001', seller: 'Greenleaf Fertilisers Co.', invoice_no: 'INV-2026-0042', invoice_date: '2026-09-14', currency: 'USD', amount: 61500.0, financed_in_case: 'IA-2026-0815' },
      { customer_id: 'CUST-1001', seller: 'Greenleaf Fertilisers Co.', invoice_no: 'GF-INV-5390', invoice_date: '2026-08-01', currency: 'USD', amount: 44200.0, financed_in_case: 'IA-2026-0702' },
      { customer_id: 'CUST-1003', seller: 'Northgate Textiles Ltd', invoice_no: 'NT-23988', invoice_date: '2026-09-30', currency: 'USD', amount: 48000.0, financed_in_case: 'IA-2026-0861' },
      { customer_id: 'CUST-1002', seller: 'Halvorsen Engine Works Ltd', invoice_no: 'HEW-1184', invoice_date: '2026-10-02', currency: 'USD', amount: 92000.0, financed_in_case: 'IA-2026-0877' }
    ],
    users: [
      { user_id: 'u-aisha', name: 'Aisha Rahman', roles: ['OPS_OFFICER'] },
      { user_id: 'u-ben', name: 'Ben Okafor', roles: ['OPS_OFFICER'] },
      { user_id: 'u-chen', name: 'Chen Wei', roles: ['COMPLIANCE_OFFICER'] },
      { user_id: 'u-dana', name: 'Dana Kowalski', roles: ['TEAM_LEAD'] },
      { user_id: 'u-eli', name: 'Eli Navarro', roles: ['TEAM_LEAD', 'OPS_MANAGER'] },
      { user_id: 'u-farid', name: 'Farid Hassan', roles: ['OPS_MANAGER'] },
      { user_id: 'u-grace', name: 'Grace Lindqvist', roles: ['CREDIT_MANAGER'] }
    ],
    today: '2026-11-20'
  };

  /* ---------- 2. Helpers ---------- */
  const SUFFIXES = ['LTD', 'LIMITED', 'CO', 'COMPANY', 'LLC', 'INC', 'SA', 'PLC', 'CORP', 'CORPORATION'];

  function normName(s) {
    return String(s == null ? '' : s).toUpperCase()
      .replace(/[^A-Z0-9]+/g, ' ').trim()
      .split(' ').filter(t => t && SUFFIXES.indexOf(t) === -1).join(' ');
  }
  function normKey(s) {
    return String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]+/g, '');
  }
  // Token-sort similarity (rapidfuzz `token_sort_ratio` semantics, FR-NM-01):
  // normalise → sort tokens → normalised Levenshtein similarity 0..1
  function sim(a, b) {
    const A = normName(a).split(' ').filter(Boolean).sort().join(' ');
    const B = normName(b).split(' ').filter(Boolean).sort().join(' ');
    if (!A || !B) return 0;
    if (A === B) return 1;
    const m = A.length, n = B.length;
    let prev = new Array(n + 1), cur = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      cur[0] = i;
      for (let j = 1; j <= n; j++) {
        const cost = A.charCodeAt(i - 1) === B.charCodeAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      const t = prev; prev = cur; cur = t;
    }
    return +(1 - prev[n] / Math.max(m, n)).toFixed(4);
  }
  function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
  function toNum(v) { const n = Number(v); return isFinite(n) ? n : 0; }
  function parseDate(s) {
    if (!s) return null;
    const d = new Date(s + 'T00:00:00Z');
    return isNaN(d.getTime()) ? null : d;
  }
  function addDays(iso, n) {
    const d = parseDate(iso); if (!d) return null;
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function daysBetween(a, b) {
    const A = parseDate(a), B = parseDate(b);
    if (!A || !B) return null;
    return Math.round((B - A) / 86400000);
  }
  function toKG(qty, unit) {
    const u = String(unit || '').toUpperCase();
    if (u === 'KG') return toNum(qty);
    if (u === 'MT') return toNum(qty) * 1000;
    return null;
  }
  function commodityOf(text) {
    const t = String(text || '').toLowerCase();
    let best = null;
    REF.benchmarks.forEach(b => {
      b.keywords.forEach(k => {
        if (t.indexOf(k) !== -1) {
          if (!best || k.length > best.hit) best = { code: b.commodity_code, hit: k.length };
        }
      });
    });
    return best ? best.code : null;
  }
  function countryRiskOf(country) {
    const c = REF.countryRisk.countries.find(x => x.country === country);
    return c ? c.risk : null;
  }
  function portCountry(port) {
    const p = REF.countryRisk.ports.find(x => x.port === port);
    return p ? p.country : null;
  }
  const RISK_ORDER = { LOW: 0, MEDIUM: 1, HIGH: 2, PROHIBITED: 3 };

  /* ---------- 3. Engine ---------- */
  function evaluate(caseData) {
    const docs = caseData.docs;
    const byType = t => docs.filter(d => d.doc_type === t);
    const appDoc = byType('APPLICATION')[0];
    const app = appDoc ? appDoc.fields : {};
    const val = (f) => (f && f.value !== undefined) ? f.value : null;

    const applicationNo = val(app.application_no) || caseData.folder;
    const applicationDate = val(app.application_date);
    const customerId = val(app.customer_id);
    const customer = REF.customers.find(c => c.customer_id === customerId) || null;
    const txType = val(app.transaction_type);
    const requestedAmount = toNum(val(app.requested_amount));
    const requestedTenor = toNum(val(app.requested_tenor_days));

    const flags = [];
    const addFlag = (f) => flags.push(Object.assign({ points: 0, evidence: '' }, f));

    /* --- C00: UNKNOWN files --- */
    byType('UNKNOWN').forEach(d => {
      addFlag({ id: 'C00', severity: 'MINOR', points: 0, message: '无法识别的文件，已忽略', evidence: d.file + ' · 类型置信度 ' + d.type_confidence });
    });

    /* --- C01: required documents --- */
    const required = (REF.policy.required_documents[txType] || []).slice();
    if (customer && customer.requires_packing_list) required.push('PACKING_LIST');
    const missingDocs = required.filter(t => byType(t).length === 0);
    if (missingDocs.length) {
      addFlag({ id: 'C01', severity: 'CRITICAL', points: 0, message: '缺少必需单据：' + missingDocs.join('、'), evidence: '交易类型 ' + txType + ' 要求 ' + required.join(' / ') });
    }

    /* --- Invoices --- */
    const invoices = byType('INVOICE').map(d => {
      const f = d.fields;
      const lines = val(f.lines) || [];
      const linesSum = round2(lines.reduce((s, l) => s + toNum(l.qty) * toNum(l.unit_price), 0));
      const freight = toNum(val(f.freight));
      const tax = toNum(val(f.tax));
      const discount = toNum(val(f.discount));
      const recomputedTotal = round2(linesSum + freight + tax - discount);
      const statedTotal = toNum(val(f.stated_total));
      const statedSubtotal = toNum(val(f.stated_subtotal));
      return {
        file: d.file, typeConfidence: d.type_confidence, fields: f,
        no: val(f.invoice_no), date: val(f.invoice_date),
        seller: val(f.seller), sellerCountry: val(f.seller_country),
        buyer: val(f.buyer), buyerCountry: val(f.buyer_country),
        currency: val(f.currency), poRef: val(f.po_ref), incoterm: val(f.incoterm),
        lines: lines, linesSum: linesSum,
        freight: freight, tax: tax, discount: discount,
        recomputedTotal: recomputedTotal, statedTotal: statedTotal, statedSubtotal: statedSubtotal,
        paymentTermsDays: toNum(val(f.payment_terms_days)),
        dueDate: val(f.due_date),
        goodsDescription: lines.map(l => l.description).join(' '),
        valueUsed: statedTotal, valueBasis: 'stated_total',
        usd: 0, shippedRatio: 1, eligibleUsd: 0, ineligibleReason: null,
        shippedQty: 0, invoicedQty: toNum(lines.reduce((s, l) => s + toNum(l.qty), 0)),
        invoicedUnit: lines.length ? lines[0].unit : null,
        contributing: []
      };
    });
    const invByNo = {};
    invoices.forEach(i => { invByNo[normKey(i.no)] = i; });

    /* --- T03: invoice numbers on application vs provided --- */
    const listed = (val(app.invoice_numbers) || []).map(normKey);
    const provided = invoices.map(i => normKey(i.no));
    const missingInvoices = (val(app.invoice_numbers) || []).filter(n => provided.indexOf(normKey(n)) === -1);
    const extraInvoices = provided.filter(n => listed.indexOf(n) === -1);
    if (missingInvoices.length) {
      addFlag({ id: 'T03', severity: 'CRITICAL', points: 0, message: '申请表列明的发票未提供：' + missingInvoices.join('、'), evidence: '申请表：' + (val(app.invoice_numbers) || []).join(', ') });
    }
    extraInvoices.forEach(n => {
      const inv = invByNo[n];
      addFlag({ id: 'T03', severity: 'MINOR', points: 0, message: '发票不在申请表列明范围内，已排除：' + (inv ? inv.no : n), evidence: inv ? inv.file : '' });
      if (inv) { inv.excluded = true; inv.ineligibleReason = '未在申请表列明（T03），已排除'; }
    });

    /* --- T01: applicant vs invoice counterparty --- */
    invoices.forEach(inv => {
      if (inv.excluded) return;
      const applicant = val(app.applicant_name);
      const party = txType === 'EXPORT_SALE' ? inv.seller : inv.buyer;
      const s = sim(applicant, party);
      inv.nameScore = s;
      if (s < REF.policy.tolerances.name_match_pass) {
        const sev = s >= REF.policy.tolerances.name_match_review ? 'MAJOR' : 'CRITICAL';
        addFlag({ id: 'T01', severity: sev, points: sev === 'MAJOR' ? 10 : 0, message: '申请人与发票交易方名称相似度 ' + s.toFixed(2), evidence: '申请表「' + applicant + '」 vs 发票「' + party + '」', invoice: inv.no });
        if (sev === 'CRITICAL') { inv.ineligible = true; inv.ineligibleReason = '申请人名称不匹配（T01）'; }
      }
    });

    /* --- T04: invoice arithmetic --- */
    invoices.forEach(inv => {
      const diff = Math.abs(inv.statedTotal - inv.recomputedTotal);
      inv.t04Diff = round2(diff);
      if (diff > REF.policy.tolerances.amount_abs_usd) {
        addFlag({ id: 'T04', severity: 'MAJOR', points: 10, message: '发票算术复核偏差 ' + diff.toFixed(2) + ' USD', evidence: '行合计 ' + inv.linesSum.toFixed(2) + ' + 运费 ' + inv.freight.toFixed(2) + ' = ' + inv.recomputedTotal.toFixed(2) + '，票面 ' + inv.statedTotal.toFixed(2), invoice: inv.no });
        inv.valueUsed = Math.min(inv.statedTotal, inv.recomputedTotal);
        inv.valueBasis = 'min(stated_total, recomputed)';
      }
    });

    /* --- T07: dates --- */
    const pos = byType('PURCHASE_ORDER');
    invoices.forEach(inv => {
      if (inv.excluded) return;
      const age = daysBetween(inv.date, applicationDate);
      inv.ageDays = age;
      if (age != null && age > REF.policy.max_invoice_age_days) {
        addFlag({ id: 'T07', severity: 'CRITICAL', points: 0, message: '发票账龄 ' + age + ' 天，超过 ' + REF.policy.max_invoice_age_days + ' 天上限', evidence: '发票日 ' + inv.date + '，申请日 ' + applicationDate, invoice: inv.no });
        inv.ineligible = true; inv.ineligibleReason = '发票账龄超限（T07）';
      }
      if (age != null && age < 0) {
        addFlag({ id: 'T07', severity: 'CRITICAL', points: 0, message: '发票日期晚于申请日期', evidence: '发票日 ' + inv.date + '，申请日 ' + applicationDate, invoice: inv.no });
        inv.ineligible = true; inv.ineligibleReason = '发票日期晚于申请日（T07）';
      }
      const po = inv.poRef ? pos.find(p => normKey(val(p.fields.po_no)) === normKey(inv.poRef)) : null;
      if (po) {
        const poDate = val(po.fields.po_date);
        if (poDate && inv.date && poDate > inv.date) {
          addFlag({ id: 'T07', severity: 'MAJOR', points: 10, message: '采购订单日期晚于发票日期', evidence: 'PO ' + poDate + ' > 发票 ' + inv.date, invoice: inv.no });
        }
        const transports = byType('TRANSPORT_DOCUMENT').filter(t => (val(t.fields.invoice_refs) || []).some(r => normKey(r) === normKey(inv.no)));
        transports.forEach(t => {
          const sd = val(t.fields.shipment_date);
          if (sd && poDate && sd < poDate) addFlag({ id: 'T07', severity: 'MAJOR', points: 10, message: '装运日期早于采购订单日期', evidence: sd + ' < PO ' + poDate, invoice: inv.no });
          if (sd && applicationDate && sd > applicationDate) addFlag({ id: 'T07', severity: 'MAJOR', points: 10, message: '装运日期晚于申请日期', evidence: sd + ' > 申请 ' + applicationDate, invoice: inv.no });
        });
      }
    });

    /* --- T06: shipped vs invoiced --- */
    invoices.forEach(inv => {
      if (inv.excluded) return;
      const transports = byType('TRANSPORT_DOCUMENT').filter(t => (val(t.fields.invoice_refs) || []).some(r => normKey(r) === normKey(inv.no)));
      if (!transports.length) {
        addFlag({ id: 'T06', severity: 'CRITICAL', points: 0, message: '无运输单据可核对发货数量', evidence: '发票 ' + inv.no + ' 未被任何运输单据引用', invoice: inv.no });
        inv.ineligible = true; inv.ineligibleReason = '无运输单据（T06）';
        return;
      }
      const invUnit = String(inv.invoicedUnit || '').toUpperCase();
      const invKG = toKG(inv.invoicedQty, invUnit);
      let shippedTotal = 0, unconvertible = false, basisUnit = invKG != null ? 'KG' : invUnit;
      transports.forEach(t => {
        const q = toNum(val(t.fields.quantity)), u = String(val(t.fields.unit) || '').toUpperCase();
        let v;
        if (invKG != null) v = toKG(q, u);                                  // 双方均可换算为 KG
        else if (u === invUnit) v = q;                                       // 同单位直接比较（UNIT / UNIT）
        else v = null;                                                       // 不可换算
        if (v == null) unconvertible = true;
        else shippedTotal += v;
        inv.contributing.push({ file: t.file, docNo: val(t.fields.doc_no), qty: q, unit: u, basis: v });
      });
      const invoicedBasis = invKG != null ? invKG : inv.invoicedQty;
      if (unconvertible || !invoicedBasis) {
        addFlag({ id: 'T06', severity: 'MAJOR', points: 10, message: '计量单位不可换算，比率按 1.00 计', evidence: '开票 ' + inv.invoicedQty + ' ' + inv.invoicedUnit, invoice: inv.no });
        inv.shippedRatio = 1; inv.shippedQty = inv.invoicedQty; inv.shippedBasis = null; inv.invoicedBasis = null;
        return;
      }
      const ratio = shippedTotal / invoicedBasis;
      inv.shippedBasis = shippedTotal; inv.invoicedBasis = invoicedBasis; inv.basisUnit = basisUnit;
      inv.shippedQty = inv.invoicedQty * Math.min(ratio, 1);
      const fmtBasis = (n) => n.toLocaleString() + ' ' + basisUnit;
      if (ratio < 0.98) {
        addFlag({ id: 'T06', severity: 'MAJOR', points: 10, message: '发货量仅达开票量的 ' + (ratio * 100).toFixed(1) + '%，按比例折减', evidence: '已发 ' + fmtBasis(shippedTotal) + ' / 开票 ' + fmtBasis(invoicedBasis), invoice: inv.no });
        inv.shippedRatio = ratio;
      } else if (ratio > 1.02) {
        addFlag({ id: 'T06', severity: 'MINOR', points: 0, message: '发货量超开票量 ' + ((ratio - 1) * 100).toFixed(1) + '%，比率封顶 1.00', evidence: '已发 ' + fmtBasis(shippedTotal) + ' / 开票 ' + fmtBasis(invoicedBasis), invoice: inv.no });
        inv.shippedRatio = 1;
      } else {
        inv.shippedRatio = Math.min(ratio, 1);
      }
    });

    /* --- T05: PO linkage --- */
    invoices.forEach(inv => {
      if (inv.excluded) return;
      const po = inv.poRef ? pos.find(p => normKey(val(p.fields.po_no)) === normKey(inv.poRef)) : null;
      if (txType === 'IMPORT_PURCHASE') {
        if (!inv.poRef) addFlag({ id: 'T05', severity: 'MAJOR', points: 10, message: '进口发票未引用采购订单号', evidence: 'PO ref 为空', invoice: inv.no });
        else if (!po) addFlag({ id: 'T05', severity: 'CRITICAL', points: 0, message: '引用的采购订单未提供：' + inv.poRef, evidence: '发票引用 ' + inv.poRef, invoice: inv.no });
      }
      if (po) {
        const poTotal = toNum(val(po.fields.total));
        const goodsValue = inv.linesSum;
        if (poTotal > 0 && goodsValue > poTotal * (1 + REF.policy.tolerances.po_overrun_pct)) {
          addFlag({ id: 'T05', severity: 'MAJOR', points: 10, message: '货值超采购订单 ' + (((goodsValue / poTotal) - 1) * 100).toFixed(1) + '%', evidence: '货值 ' + goodsValue.toFixed(2) + ' vs PO ' + poTotal.toFixed(2), invoice: inv.no });
        }
      }
    });

    /* --- T02: parties agree across documents --- */
    invoices.forEach(inv => {
      if (inv.excluded) return;
      const po = inv.poRef ? pos.find(p => normKey(val(p.fields.po_no)) === normKey(inv.poRef)) : null;
      const transports = byType('TRANSPORT_DOCUMENT').filter(t => (val(t.fields.invoice_refs) || []).some(r => normKey(r) === normKey(inv.no)));
      const checks = [];
      transports.forEach(t => {
        checks.push({ label: '卖方/发货人', a: inv.seller, b: val(t.fields.shipper) });
        checks.push({ label: '买方/收货人', a: inv.buyer, b: val(t.fields.consignee) });
      });
      if (po) {
        checks.push({ label: '卖方/供应商', a: inv.seller, b: val(po.fields.seller) });
        checks.push({ label: '买方/采购方', a: inv.buyer, b: val(po.fields.buyer) });
      }
      checks.forEach(c => {
        const s = sim(c.a, c.b);
        if (s < REF.policy.tolerances.name_match_pass) {
          addFlag({ id: 'T02', severity: 'MAJOR', points: 10, message: c.label + '不一致（相似度 ' + s.toFixed(2) + '）', evidence: '「' + c.a + '」 vs 「' + c.b + '」', invoice: inv.no });
        }
      });
    });

    /* --- T08: currency allowed --- */
    if (customer) {
      invoices.forEach(inv => {
        if (inv.excluded) return;
        if (customer.allowed_currencies.indexOf(inv.currency) === -1) {
          addFlag({ id: 'T08', severity: 'CRITICAL', points: 0, message: '币种 ' + inv.currency + ' 不在客户许可清单内', evidence: '许可：' + customer.allowed_currencies.join(', '), invoice: inv.no });
          inv.ineligible = true; inv.ineligibleReason = '币种不允许（T08）';
        }
      });
    }

    /* --- T09: same commodity family --- */
    invoices.forEach(inv => {
      if (inv.excluded) return;
      const invC = commodityOf(inv.goodsDescription);
      inv.commodity = invC;
      const po = inv.poRef ? pos.find(p => normKey(val(p.fields.po_no)) === normKey(inv.poRef)) : null;
      const transports = byType('TRANSPORT_DOCUMENT').filter(t => (val(t.fields.invoice_refs) || []).some(r => normKey(r) === normKey(inv.no)));
      const others = [];
      if (po) others.push({ src: '采购订单', c: commodityOf(val(po.fields.goods_description) || (val(po.fields.lines) || []).map(l => l.description).join(' ')) });
      transports.forEach(t => others.push({ src: '运输单据', c: commodityOf(val(t.fields.goods_description)) }));
      others.forEach(o => {
        if (o.c && invC && o.c !== invC) {
          addFlag({ id: 'T09', severity: 'MAJOR', points: 10, message: '货物品类不一致：发票 ' + invC + ' vs ' + o.src + ' ' + o.c, evidence: inv.goodsDescription, invoice: inv.no });
        }
      });
    });

    /* --- T10: country / port risk --- */
    let worstRisk = 'LOW', worstWhere = '';
    const riskSources = [];
    invoices.forEach(inv => {
      if (inv.sellerCountry) riskSources.push({ where: inv.seller + '（' + inv.sellerCountry + '）', risk: countryRiskOf(inv.sellerCountry) });
      if (inv.buyerCountry) riskSources.push({ where: inv.buyer + '（' + inv.buyerCountry + '）', risk: countryRiskOf(inv.buyerCountry) });
    });
    byType('TRANSPORT_DOCUMENT').forEach(t => {
      ['port_of_loading', 'port_of_discharge'].forEach(k => {
        const p = val(t.fields[k]);
        if (p) riskSources.push({ where: p, risk: countryRiskOf(portCountry(p)) });
      });
    });
    riskSources.forEach(r => {
      if (r.risk && RISK_ORDER[r.risk] > RISK_ORDER[worstRisk]) { worstRisk = r.risk; worstWhere = r.where; }
    });
    if (worstRisk === 'MEDIUM') {
      addFlag({ id: 'T10', severity: 'MAJOR', points: REF.matrix.risk_points.country_MEDIUM, message: '国别/港口风险 MEDIUM：' + worstWhere, evidence: 'country_risk.json' });
    } else if (worstRisk === 'HIGH') {
      addFlag({ id: 'T10', severity: 'MAJOR', points: REF.matrix.risk_points.country_HIGH, message: '国别/港口风险 HIGH：' + worstWhere, evidence: 'country_risk.json · 需合规放行' });
    } else if (worstRisk === 'PROHIBITED') {
      addFlag({ id: 'T10', severity: 'CRITICAL', points: 0, message: '涉及 PROHIBITED 国别，不可豁免：' + worstWhere, evidence: 'country_risk.json' });
    }

    /* --- T11: packing list weight --- */
    const pls = byType('PACKING_LIST');
    pls.forEach(pl => {
      const ref = val(pl.fields.invoice_ref);
      const inv = invByNo[normKey(ref)];
      if (!inv) return;
      const transports = byType('TRANSPORT_DOCUMENT').filter(t => (val(t.fields.invoice_refs) || []).some(r => normKey(r) === normKey(inv.no)));
      const sumGross = transports.reduce((s, t) => s + toNum(val(t.fields.gross_weight_kg)), 0);
      const plGross = toNum(val(pl.fields.gross_weight_kg));
      if (sumGross > 0 && plGross > 0) {
        const dev = Math.abs(plGross - sumGross) / sumGross;
        if (dev > REF.policy.tolerances.weight_pct) {
          addFlag({ id: 'T11', severity: 'MAJOR', points: 10, message: '装箱单毛重与运输单据偏差 ' + (dev * 100).toFixed(2) + '%', evidence: '装箱单 ' + plGross.toLocaleString() + ' kg vs 运输合计 ' + sumGross.toLocaleString() + ' kg', invoice: inv.no });
        }
      }
    });

    /* --- T12: approved counterparty --- */
    if (customer) {
      invoices.forEach(inv => {
        if (inv.excluded) return;
        const party = txType === 'EXPORT_SALE' ? inv.buyer : inv.seller;
        const best = Math.max.apply(null, customer.approved_counterparties.map(n => sim(n, party)).concat([0]));
        inv.counterpartyScore = best;
        if (best < REF.policy.tolerances.name_match_pass) {
          addFlag({ id: 'T12', severity: 'MAJOR', points: REF.matrix.risk_points.counterparty_not_in_approved_list, message: '交易对手不在客户核准名单：' + party, evidence: '核准名单：' + customer.approved_counterparties.join(', ') + ' · 相似度 ' + best.toFixed(2), invoice: inv.no });
        }
      });
    }

    /* --- D01 / D02: duplicates --- */
    invoices.forEach(inv => {
      if (inv.excluded) return;
      const exact = REF.registry.find(r =>
        r.customer_id === customerId &&
        normName(r.seller) === normName(inv.seller) &&
        normKey(r.invoice_no) === normKey(inv.no));
      if (exact) {
        addFlag({ id: 'D01', severity: 'CRITICAL', points: REF.matrix.risk_points.exact_duplicate_invoice, message: '重复融资：该发票已在 ' + exact.financed_in_case + ' 融资', evidence: '登记簿 ' + exact.invoice_no + ' · ' + exact.invoice_date + ' · ' + exact.amount.toFixed(2) + ' ' + exact.currency, invoice: inv.no });
        inv.ineligible = true; inv.ineligibleReason = '重复融资（D01）';
        return;
      }
      const near = REF.registry.find(r => {
        if (r.customer_id !== customerId) return false;
        if (normName(r.seller) !== normName(inv.seller)) return false;
        const amtDev = Math.abs(r.amount - inv.statedTotal) / (r.amount || 1);
        const dayDev = Math.abs(daysBetween(r.invoice_date, inv.date) || 999);
        return amtDev <= REF.policy.tolerances.near_duplicate_amount_pct && dayDev <= REF.policy.tolerances.near_duplicate_days;
      });
      if (near) {
        addFlag({ id: 'D02', severity: 'MAJOR', points: REF.matrix.risk_points.near_duplicate_invoice, message: '疑似重复：与 ' + near.invoice_no + ' 金额/日期高度接近', evidence: near.invoice_date + ' · ' + near.amount.toFixed(2), invoice: inv.no });
      }
    });

    /* --- P01: price benchmark --- */
    invoices.forEach(inv => {
      if (inv.excluded) return;
      const c = commodityOf(inv.goodsDescription);
      if (!c) return;
      const bm = REF.benchmarks.find(b => b.commodity_code === c);
      const rate = REF.fx.rates_to_usd[inv.currency];
      if (!bm || !rate) return;
      const qty = inv.lines.reduce((s, l) => s + toNum(l.qty), 0);
      const amountUsd = inv.lines.reduce((s, l) => s + toNum(l.qty) * toNum(l.unit_price) * rate, 0);
      if (!qty) return;
      const avgUsd = amountUsd / qty;
      const dev = (avgUsd - bm.benchmark_usd) / bm.benchmark_usd;
      inv.avgUnitPriceUsd = round2(avgUsd);
      inv.benchmarkUsd = bm.benchmark_usd;
      inv.priceDeviation = +(dev * 100).toFixed(2);
      const abs = Math.abs(dev);
      if (abs > REF.policy.tolerances.price_deviation_high) {
        addFlag({ id: 'P01', severity: 'MAJOR', points: REF.matrix.risk_points.price_deviation_over_50_pct, message: '单价偏离基准 ' + (dev * 100).toFixed(1) + '%（>50%）', evidence: '加权均价 ' + avgUsd.toFixed(2) + ' USD vs 基准 ' + bm.benchmark_usd.toFixed(2) + ' USD/' + bm.unit, invoice: inv.no });
      } else if (abs > REF.policy.tolerances.price_deviation_warn) {
        addFlag({ id: 'P01', severity: 'MAJOR', points: REF.matrix.risk_points.price_deviation_30_to_50_pct, message: '单价偏离基准 ' + (dev * 100).toFixed(1) + '%（30–50%）', evidence: '加权均价 ' + avgUsd.toFixed(2) + ' USD vs 基准 ' + bm.benchmark_usd.toFixed(2) + ' USD/' + bm.unit, invoice: inv.no });
      }
    });

    /* --- S01: screening --- */
    const partyNames = [];
    invoices.forEach(inv => {
      if (inv.seller) partyNames.push({ n: inv.seller, role: '卖方' });
      if (inv.buyer) partyNames.push({ n: inv.buyer, role: '买方' });
    });
    byType('TRANSPORT_DOCUMENT').forEach(t => {
      const sh = val(t.fields.shipper); if (sh) partyNames.push({ n: sh, role: '发货人' });
    });
    let watchHit = null;
    partyNames.forEach(p => {
      REF.watchlist.forEach(w => {
        const s = sim(w.name, p.n);
        if (s >= REF.policy.tolerances.screening_strong_match) {
          if (!watchHit || s > watchHit.score) watchHit = { score: s, party: p.n, entry: w, level: '强匹配' };
        } else if (s >= REF.policy.tolerances.screening_potential_match) {
          if (!watchHit || s > watchHit.score) watchHit = { score: s, party: p.n, entry: w, level: '潜在匹配' };
        }
      });
    });
    if (watchHit) {
      addFlag({ id: 'S01', severity: 'MAJOR', points: 0, message: '观察名单' + watchHit.level + '：' + watchHit.party + '（' + watchHit.entry.entry_id + '）', evidence: '相似度 ' + watchHit.score.toFixed(2) + ' · ' + watchHit.entry.name });
    }

    /* --- Eligible value --- */
    invoices.forEach(inv => {
      const rate = REF.fx.rates_to_usd[inv.currency];
      inv.fxRate = rate == null ? null : rate;
      inv.usd = rate == null ? 0 : round2(inv.valueUsed * rate);
      if (inv.ineligible) { inv.eligibleUsd = 0; return; }
      if (rate == null) { inv.eligibleUsd = 0; inv.ineligibleReason = '无汇率（T08 前置）'; return; }
      inv.eligibleUsd = round2(inv.usd * Math.min(inv.shippedRatio, 1));
    });
    const totalEligible = round2(invoices.reduce((s, i) => s + (i.eligibleUsd || 0), 0));

    /* --- Advance --- */
    const margin = customer ? customer.margin_of_financing : 0;
    const available = customer ? round2(customer.limit_usd - customer.outstanding_usd) : 0;
    const eligibleTimesMargin = round2(totalEligible * margin);
    const candidates = [
      { label: '申请金额', value: requestedAmount },
      { label: '合格金额 × 融资比例', value: eligibleTimesMargin },
      { label: '可用额度', value: available }
    ];
    candidates.sort((a, b) => a.value - b.value);
    const binding = candidates[0];
    const advanceRaw = round2(Math.max(0, binding.value));
    // 向下取整到百美元：同时满足 WE-001 / WE-002 / WE-003（见 ASSUMPTIONS.md A-03）
    const advance = Math.max(0, Math.floor(advanceRaw / 100) * 100);
    const utilisationAfter = customer ? +(((customer.outstanding_usd + advance) / customer.limit_usd) * 100).toFixed(2) : 0;

    if (utilisationAfter > 90) {
      addFlag({ id: 'L01', severity: 'MAJOR', points: REF.matrix.risk_points.utilisation_after_advance_over_90_pct, message: '用信后利用率 ' + utilisationAfter.toFixed(2) + '% 超过 90%', evidence: '(已用 ' + customer.outstanding_usd.toLocaleString() + ' + 垫款 ' + advance.toLocaleString() + ') / 额度 ' + customer.limit_usd.toLocaleString() });
    }
    if (advance > 0 && advance < REF.policy.min_advance_usd) {
      addFlag({ id: 'FR-ADV-09', severity: 'CRITICAL', points: 0, message: '垫款 ' + advance.toLocaleString() + ' USD 低于产品起贷金额 ' + REF.policy.min_advance_usd.toLocaleString() + ' USD', evidence: 'product_policy.json' });
    }

    /* --- Tenor / maturity --- */
    const eligibleInvoices = invoices.filter(i => (i.eligibleUsd || 0) > 0);
    const termsList = eligibleInvoices.map(i => i.paymentTermsDays + REF.policy.grace_days_after_payment_terms);
    const tenorCandidates = [
      { label: '申请期限', value: requestedTenor },
      { label: '产品上限', value: REF.policy.max_tenor_days }
    ];
    if (customer && customer.max_tenor_days) tenorCandidates.push({ label: '客户上限', value: customer.max_tenor_days });
    if (termsList.length) tenorCandidates.push({ label: '账期 + 宽限', value: Math.min.apply(null, termsList) });
    tenorCandidates.sort((a, b) => a.value - b.value);
    const tenorBinding = tenorCandidates[0];
    const tenorDays = tenorBinding.value;
    const maturityDate = addDays(applicationDate, tenorDays);

    /* --- Risk --- */
    const riskScore = flags.reduce((s, f) => s + (f.points || 0), 0);
    let riskBand = 'LOW';
    REF.matrix.risk_bands.forEach(b => {
      if (riskScore >= b.min && (b.max === null || riskScore <= b.max)) riskBand = b.band;
    });

    /* --- Route --- */
    const hasCritical = flags.some(f => f.severity === 'CRITICAL');
    const prohibited = worstRisk === 'PROHIBITED';
    const complianceHold = !!watchHit || worstRisk === 'HIGH';

    let route, routeReason;
    if (missingDocs.length || missingInvoices.length) { route = 'DOCS_REQUESTED'; routeReason = '缺少必需单据或申请表列明的发票'; }
    else if (prohibited) { route = 'AUTO_REJECT_RECOMMENDED'; routeReason = '涉及 PROHIBITED 国别，不可豁免'; }
    else if (advance <= 0) { route = 'REJECT_RECOMMENDED'; routeReason = '无合格金额，无可融资标的'; }
    else { route = 'L1'; routeReason = 'MUST 单级审批（FR-AP-01）'; }

    // SHOULD 矩阵
    const matrixLevels = ['L1'];
    if (advance > 100000 || riskBand === 'MEDIUM' || riskBand === 'HIGH') matrixLevels.push('L2');
    if (advance > 300000 || riskBand === 'HIGH') matrixLevels.push('L3');
    const matrixRoute = (complianceHold ? 'COMPLIANCE_HOLD -> ' : '') + matrixLevels.join(' -> ');

    /* --- Low confidence critical fields --- */
    const CRITICAL_FIELDS = {
      APPLICATION: ['application_no', 'application_date', 'customer_id', 'applicant_name', 'transaction_type', 'invoice_numbers', 'requested_amount', 'requested_tenor_days'],
      INVOICE: ['invoice_no', 'invoice_date', 'seller', 'buyer', 'currency', 'stated_total'],
      PURCHASE_ORDER: ['po_no', 'po_date', 'total'],
      TRANSPORT_DOCUMENT: ['doc_no', 'shipment_date', 'quantity', 'invoice_refs'],
      PACKING_LIST: ['pl_no', 'gross_weight_kg']
    };
    const lowConf = [];
    docs.forEach(d => {
      const keys = CRITICAL_FIELDS[d.doc_type] || [];
      keys.forEach(k => {
        const f = d.fields[k];
        if (f && f.confidence != null && f.confidence < REF.policy.tolerances.extraction_confidence_min) {
          lowConf.push({ file: d.file, field: k, confidence: f.confidence, value: f.value });
        }
      });
    });
    lowConf.forEach(lc => {
      addFlag({ id: 'LOW_CONFIDENCE', severity: 'MAJOR', points: 0, message: '关键字段置信度 ' + lc.confidence.toFixed(2) + '：' + lc.field + '（' + lc.file + '）', evidence: '需经办人确认或修正后方可提交', gate: true, file: lc.file, field: lc.field });
    });

    const result = {
      applicationNo, applicationDate, customerId, customerName: customer ? customer.name : null,
      customerCountry: customer ? customer.country : null,
      txType, requestedAmount, requestedTenor, requestedCurrency: val(app.requested_currency),
      goodsDescription: val(app.goods_description),
      invoices, flags, docs,
      totalEligible, margin, limit: customer ? customer.limit_usd : 0,
      outstanding: customer ? customer.outstanding_usd : 0, available,
      eligibleTimesMargin, advanceRaw, advance, bindingCap: binding.label,
      tenorCandidates, tenorBinding: tenorBinding.label, tenorDays, maturityDate,
      utilisationAfter, riskScore, riskBand, route, routeReason, matrixRoute, matrixLevels,
      complianceHold, watchHit, worstRisk, worstWhere,
      missingDocs, missingInvoices, lowConf,
      hasCritical,
      specialInstructions: customer ? customer.special_instructions : [],
      suggestedStatus: (route === 'DOCS_REQUESTED') ? 'DOCS_REQUESTED'
        : (complianceHold ? 'COMPLIANCE_HOLD' : 'NEEDS_REVIEW')
    };
    return result;
  }

  root.Engine = { evaluate, normName, normKey, sim, round2, REF };
})(typeof window !== 'undefined' ? window : globalThis);
