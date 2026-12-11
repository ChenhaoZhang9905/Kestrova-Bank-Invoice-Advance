/* ============================================================
   Extraction output per case — mirrors schemas/extraction_record.schema.json
   Values transcribed from the starter-kit PDFs (cases/CASE-xxx).
   Confidence figures are produced by the mock extractor; CASE-005/doc_02
   is a noisy scan and stays deliberately low.
   ============================================================ */
(function (root) {
  'use strict';

  const f = (value, confidence, page, source_text, raw) => ({ value, confidence, page: page || 1, source_text: source_text || '', raw: raw === undefined ? String(value) : raw });

  const CASES = [
    /* ======================= CASE-001 ======================= */
    {
      folder: 'CASE-001',
      docs: [
        {
          file: 'doc_01.pdf', doc_type: 'APPLICATION', type_confidence: 0.97, fields: {
            application_no: f('IA-APP-26-1101', 0.99, 1, 'Application no. IA-APP-26-1101'),
            application_date: f('2026-11-18', 0.98, 1, 'Date of application 18 Nov 2026', '18 Nov 2026'),
            customer_id: f('CUST-1001', 0.99, 1, 'Customer ID CUST-1001'),
            applicant_name: f('Sunfield Agro Supplies Ltd', 0.99, 1, 'Applicant (legal name) Sunfield Agro Supplies Ltd'),
            transaction_type: f('IMPORT_PURCHASE', 0.99, 1, '[X] Import / purchase financing'),
            counterparties: f(['Greenleaf Fertilisers Co.'], 0.97, 1, 'Counterparty (buyer / supplier) Greenleaf Fertilisers Co.'),
            invoice_numbers: f(['GF-INV-5521'], 0.98, 1, 'Invoices to be financed GF-INV-5521'),
            requested_amount: f(35000, 0.98, 1, 'Amount requested USD 35,000.00'),
            requested_currency: f('USD', 0.99, 1, 'Amount requested USD 35,000.00'),
            requested_tenor_days: f(60, 0.97, 1, 'Tenor requested 60 days'),
            goods_description: f('Granular urea fertiliser', 0.96, 1, 'Goods Granular urea fertiliser'),
            signatory_name: f('Mei Tan, Finance Director', 0.95, 1, 'Authorised signatory Mei Tan, Finance Director'),
            signed: f(true, 0.99, 1, 'Signature /signed/ · Company stamp [stamped]')
          }
        },
        {
          file: 'doc_02.pdf', doc_type: 'INVOICE', type_confidence: 0.96, fields: {
            invoice_no: f('GF-INV-5521', 0.99, 1, 'Invoice no. GF-INV-5521'),
            invoice_date: f('2026-11-02', 0.97, 1, 'Invoice date 02 Nov 2026', '02 Nov 2026'),
            seller: f('Greenleaf Fertilisers Co.', 0.98, 1, 'Greenleaf Fertilisers Co. · 88 Quay Street, Brevon'),
            seller_country: f('Brevonia', 0.95, 1, '88 Quay Street, Brevon / Brevonia'),
            buyer: f('Sunfield Agro Supplies Ltd', 0.98, 1, 'Bill to Sunfield Agro Supplies Ltd'),
            buyer_country: f('Aldoria', 0.95, 1, '12 Granary Road, Aldor City / Aldoria'),
            currency: f('USD', 0.99, 1, 'Unit price (USD) / TOTAL DUE (USD)'),
            po_ref: f('PO-SF-0912', 0.96, 1, 'Your PO ref. PO-SF-0912'),
            incoterm: f('CFR Port Aldor', 0.94, 1, 'Incoterm CFR Port Aldor'),
            lines: f([{ description: 'Granular urea fertiliser 46% N, bulk', qty: 100, unit: 'MT', unit_price: 430.0, amount: 43000.0 }], 0.95, 1, '1 | Granular urea fertiliser 46% N, bulk | 100 | MT | 430.00 | 43,000.00'),
            stated_subtotal: f(43000.0, 0.98, 1, 'Subtotal 43,000.00'),
            freight: f(1200.0, 0.96, 1, 'Freight 1,200.00'),
            tax: f(0.0, 0.95, 1, 'Tax 0.00'),
            discount: f(0.0, 0.95, 1, '—'),
            stated_total: f(44200.0, 0.98, 1, 'TOTAL DUE (USD) 44,200.00'),
            payment_terms_days: f(60, 0.95, 1, 'Payment terms 60 days from invoice date'),
            due_date: f('2027-01-01', 0.93, 1, 'Due date 01 Jan 2027', '01 Jan 2027')
          }
        },
        {
          file: 'doc_03.pdf', doc_type: 'PURCHASE_ORDER', type_confidence: 0.95, fields: {
            po_no: f('PO-SF-0912', 0.99, 1, 'PO no. PO-SF-0912'),
            po_date: f('2026-10-15', 0.97, 1, 'PO date 15 Oct 2026', '15 Oct 2026'),
            buyer: f('Sunfield Agro Supplies Ltd', 0.98, 1, 'Sunfield Agro Supplies Ltd · 12 Granary Road'),
            seller: f('Greenleaf Fertilisers Co.', 0.98, 1, 'Supplier Greenleaf Fertilisers Co.'),
            currency: f('USD', 0.99, 1, 'Currency USD'),
            lines: f([{ description: 'Granular urea fertiliser', qty: 100, unit: 'MT', unit_price: 430.0, amount: 43000.0 }], 0.95, 1, '1 | Granular urea fertiliser | 100 | MT | 430.00 | 43,000.00'),
            total: f(43000.0, 0.97, 1, 'PO total: USD 43,000.00'),
            delivery_terms: f('CFR Port Aldor, shipment by 10 Nov 2026', 0.92, 1, 'Delivery terms CFR Port Aldor, shipment by 10 Nov 2026')
          }
        },
        {
          file: 'doc_04.pdf', doc_type: 'TRANSPORT_DOCUMENT', type_confidence: 0.94, fields: {
            doc_no: f('BL-BRV-778120', 0.98, 1, 'Document no. BL-BRV-778120'),
            doc_kind: f('BILL_OF_LADING', 0.96, 1, 'BILL OF LADING'),
            shipper: f('Greenleaf Fertilisers Company', 0.94, 1, 'Shipper Greenleaf Fertilisers Company'),
            consignee: f('SUNFIELD AGRO SUPPLIES LTD', 0.97, 1, 'Consignee SUNFIELD AGRO SUPPLIES LTD'),
            port_of_loading: f('Brevon Harbour', 0.95, 1, 'Port of loading Brevon Harbour'),
            port_of_discharge: f('Port Aldor', 0.95, 1, 'Port of discharge Port Aldor'),
            shipment_date: f('2026-11-05', 0.90, 1, 'Shipped on board / dispatch date 05 Nov 2026', '05 Nov 2026'),
            vessel: f('MV Coral Meridian', 0.95, 1, 'Vessel / carrier MV Coral Meridian'),
            invoice_refs: f(['GF-INV-5521'], 0.96, 1, 'Commercial invoice ref. GF-INV-5521'),
            goods_description: f('Urea fertiliser in bulk', 0.93, 1, 'Description of goods Urea fertiliser in bulk'),
            quantity: f(100, 0.95, 1, 'Quantity 100 MT'),
            unit: f('MT', 0.95, 1, 'Quantity 100 MT'),
            gross_weight_kg: f(100250, 0.92, 1, 'Gross weight 100,250 kg')
          }
        }
      ]
    },

    /* ======================= CASE-002 ======================= */
    {
      folder: 'CASE-002',
      docs: [
        {
          file: 'doc_01.pdf', doc_type: 'APPLICATION', type_confidence: 0.97, fields: {
            application_no: f('IA-APP-26-1102', 0.99, 1, 'Application no. IA-APP-26-1102'),
            application_date: f('2026-11-19', 0.98, 1, 'Date of application 19 Nov 2026', '19 Nov 2026'),
            customer_id: f('CUST-1003', 0.99, 1, 'Customer ID CUST-1003'),
            applicant_name: f('Northgate Textiles Ltd', 0.99, 1, 'Applicant (legal name) Northgate Textiles Ltd'),
            transaction_type: f('EXPORT_SALE', 0.99, 1, '[X] Export / sales financing'),
            counterparties: f(['Marlowe Apparel Co.', 'Riverside Garments Ltd'], 0.97, 1, 'Counterparty (buyer / supplier) Marlowe Apparel Co.; Riverside Garments Ltd'),
            invoice_numbers: f(['NT-24017', 'NT-24018', 'NT-24019'], 0.98, 1, 'Invoices to be financed NT-24017, NT-24018, NT-24019'),
            requested_amount: f(190000, 0.98, 1, 'Amount requested USD 190,000.00'),
            requested_currency: f('USD', 0.99, 1, 'Amount requested USD 190,000.00'),
            requested_tenor_days: f(90, 0.97, 1, 'Tenor requested 90 days'),
            goods_description: f('Combed cotton yarn', 0.96, 1, 'Goods Combed cotton yarn'),
            signatory_name: f('Ravi Menon, Director', 0.95, 1, 'Authorised signatory Ravi Menon, Director'),
            signed: f(true, 0.99, 1, 'Signature /signed/ · Company stamp [stamped]')
          }
        },
        {
          file: 'doc_02.pdf', doc_type: 'INVOICE', type_confidence: 0.96, fields: {
            invoice_no: f('NT-24017', 0.99, 1, 'Invoice no. NT-24017'),
            invoice_date: f('2026-10-28', 0.97, 1, 'Invoice date 28 Oct 2026', '28 Oct 2026'),
            seller: f('Northgate Textiles Limited', 0.98, 1, 'Northgate Textiles Limited · 201 Loom Avenue'),
            seller_country: f('Aldoria', 0.95, 1, '201 Loom Avenue, Northgate / Aldoria'),
            buyer: f('Marlowe Apparel Co.', 0.98, 1, 'Bill to Marlowe Apparel Co.'),
            buyer_country: f('Brevonia', 0.95, 1, '15 Fashion Row, Brevon / Brevonia'),
            currency: f('EUR', 0.99, 1, 'Unit price (EUR) / TOTAL DUE (EUR)'),
            po_ref: f(null, 0.88, 1, 'Your PO ref. -'),
            incoterm: f('FOB Port Aldor', 0.94, 1, 'Incoterm FOB Port Aldor'),
            lines: f([{ description: 'Combed cotton yarn Ne 30/1, ring-spun', qty: 20000, unit: 'KG', unit_price: 3.1, amount: 62000.0 }], 0.95, 1, '1 | Combed cotton yarn Ne 30/1, ring-spun | 20,000 | KG | 3.10 | 62,000.00'),
            stated_subtotal: f(62000.0, 0.98, 1, 'Subtotal 62,000.00'),
            freight: f(0.0, 0.9, 1, '—'),
            tax: f(0.0, 0.95, 1, 'Tax 0.00'),
            discount: f(0.0, 0.9, 1, '—'),
            stated_total: f(62000.0, 0.98, 1, 'TOTAL DUE (EUR) 62,000.00'),
            payment_terms_days: f(90, 0.95, 1, 'Payment terms 90 days from invoice date'),
            due_date: f('2027-01-26', 0.93, 1, 'Due date 26 Jan 2027', '26 Jan 2027')
          }
        },
        {
          file: 'doc_03.pdf', doc_type: 'INVOICE', type_confidence: 0.96, fields: {
            invoice_no: f('NT-24018', 0.99, 1, 'Invoice no. NT-24018'),
            invoice_date: f('2026-11-03', 0.97, 1, 'Invoice date 03 Nov 2026', '03 Nov 2026'),
            seller: f('Northgate Textiles Ltd', 0.98, 1, 'Northgate Textiles Ltd · 201 Loom Avenue'),
            seller_country: f('Aldoria', 0.95, 1, '201 Loom Avenue, Northgate / Aldoria'),
            buyer: f('Marlowe Apparel Co.', 0.98, 1, 'Bill to Marlowe Apparel Co.'),
            buyer_country: f('Brevonia', 0.95, 1, '15 Fashion Row, Brevon / Brevonia'),
            currency: f('USD', 0.99, 1, 'Unit price (USD) / TOTAL DUE (USD)'),
            po_ref: f(null, 0.88, 1, 'Your PO ref. -'),
            incoterm: f('CFR Brevon Harbour', 0.94, 1, 'Incoterm CFR Brevon Harbour'),
            lines: f([{ description: 'Combed cotton yarn Ne 40/1, compact', qty: 15000, unit: 'KG', unit_price: 3.3, amount: 49500.0 }], 0.95, 1, '1 | Combed cotton yarn Ne 40/1, compact | 15,000 | KG | 3.30 | 49,500.00'),
            stated_subtotal: f(49500.0, 0.98, 1, 'Subtotal 49,500.00'),
            freight: f(500.0, 0.95, 1, 'Freight 500.00'),
            tax: f(0.0, 0.95, 1, 'Tax 0.00'),
            discount: f(0.0, 0.9, 1, '—'),
            stated_total: f(50000.0, 0.98, 1, 'TOTAL DUE (USD) 50,000.00'),
            payment_terms_days: f(60, 0.95, 1, 'Payment terms 60 days from invoice date'),
            due_date: f('2027-01-02', 0.93, 1, 'Due date 02 Jan 2027', '02 Jan 2027')
          }
        },
        {
          file: 'doc_04.pdf', doc_type: 'INVOICE', type_confidence: 0.96, fields: {
            invoice_no: f('NT-24019', 0.99, 1, 'Invoice no. NT-24019'),
            invoice_date: f('2026-11-06', 0.97, 1, 'Invoice date 06 Nov 2026', '06 Nov 2026'),
            seller: f('Northgate Textiles Ltd', 0.98, 1, 'Northgate Textiles Ltd · 201 Loom Avenue'),
            seller_country: f('Aldoria', 0.95, 1, '201 Loom Avenue, Northgate / Aldoria'),
            buyer: f('Riverside Garments Ltd', 0.98, 1, 'Bill to Riverside Garments Ltd'),
            buyer_country: f('Brevonia', 0.95, 1, '9 River Walk, Brevon / Brevonia'),
            currency: f('USD', 0.99, 1, 'Unit price (USD) / TOTAL DUE (USD)'),
            po_ref: f('RG-PO-4471', 0.96, 1, 'Your PO ref. RG-PO-4471'),
            incoterm: f('FOB Port Aldor', 0.94, 1, 'Incoterm FOB Port Aldor'),
            lines: f([{ description: 'Combed cotton yarn Ne 30/1, ring-spun', qty: 30000, unit: 'KG', unit_price: 3.25, amount: 97500.0 }], 0.95, 1, '1 | Combed cotton yarn Ne 30/1, ring-spun | 30,000 | KG | 3.25 | 97,500.00'),
            stated_subtotal: f(97500.0, 0.98, 1, 'Subtotal 97,500.00'),
            freight: f(0.0, 0.9, 1, '—'),
            tax: f(0.0, 0.95, 1, 'Tax 0.00'),
            discount: f(0.0, 0.9, 1, '—'),
            stated_total: f(97500.0, 0.98, 1, 'TOTAL DUE (USD) 97,500.00'),
            payment_terms_days: f(90, 0.95, 1, 'Payment terms 90 days from invoice date'),
            due_date: f('2027-02-04', 0.93, 1, 'Due date 04 Feb 2027', '04 Feb 2027')
          }
        },
        {
          file: 'doc_05.pdf', doc_type: 'PURCHASE_ORDER', type_confidence: 0.95, fields: {
            po_no: f('RG-PO-4471', 0.99, 1, 'PO no. RG-PO-4471'),
            po_date: f('2026-10-20', 0.97, 1, 'PO date 20 Oct 2026', '20 Oct 2026'),
            buyer: f('Riverside Garments Ltd', 0.98, 1, 'Riverside Garments Ltd · 9 River Walk'),
            seller: f('Northgate Textiles Ltd', 0.98, 1, 'Supplier Northgate Textiles Ltd'),
            currency: f('USD', 0.99, 1, 'Currency USD'),
            lines: f([{ description: 'Cotton yarn Ne 30/1', qty: 30000, unit: 'KG', unit_price: 3.25, amount: 97500.0 }], 0.95, 1, '1 | Cotton yarn Ne 30/1 | 30,000 | KG | 3.25 | 97,500.00'),
            total: f(97500.0, 0.97, 1, 'PO total: USD 97,500.00'),
            delivery_terms: f('FOB Port Aldor, two lots acceptable', 0.92, 1, 'Delivery terms FOB Port Aldor, two lots acceptable')
          }
        },
        {
          file: 'doc_06.pdf', doc_type: 'TRANSPORT_DOCUMENT', type_confidence: 0.94, fields: {
            doc_no: f('BL-ALD-55012', 0.98, 1, 'Document no. BL-ALD-55012'),
            doc_kind: f('BILL_OF_LADING', 0.96, 1, 'BILL OF LADING'),
            shipper: f('Northgate Textiles Ltd', 0.97, 1, 'Shipper Northgate Textiles Ltd'),
            consignee: f('Marlowe Apparel Co.', 0.97, 1, 'Consignee Marlowe Apparel Co.'),
            port_of_loading: f('Port Aldor', 0.95, 1, 'Port of loading Port Aldor'),
            port_of_discharge: f('Brevon Harbour', 0.95, 1, 'Port of discharge Brevon Harbour'),
            shipment_date: f('2026-10-30', 0.90, 1, 'Shipped on board 30 Oct 2026', '30 Oct 2026'),
            vessel: f('MV Tern Island', 0.95, 1, 'Vessel / carrier MV Tern Island'),
            invoice_refs: f(['NT-24017'], 0.96, 1, 'Commercial invoice ref. NT-24017'),
            goods_description: f('Cotton yarn on cones, 400 bales', 0.93, 1, 'Description of goods Cotton yarn on cones, 400 bales'),
            quantity: f(20000, 0.95, 1, 'Quantity 20,000 KG'),
            unit: f('KG', 0.95, 1, 'Quantity 20,000 KG'),
            gross_weight_kg: f(20800, 0.92, 1, 'Gross weight 20,800 kg')
          }
        },
        {
          file: 'doc_07.pdf', doc_type: 'TRANSPORT_DOCUMENT', type_confidence: 0.94, fields: {
            doc_no: f('BL-ALD-55087', 0.98, 1, 'Document no. BL-ALD-55087'),
            doc_kind: f('BILL_OF_LADING', 0.96, 1, 'BILL OF LADING'),
            shipper: f('Northgate Textiles Ltd', 0.97, 1, 'Shipper Northgate Textiles Ltd'),
            consignee: f('Marlowe Apparel Co.', 0.97, 1, 'Consignee Marlowe Apparel Co.'),
            port_of_loading: f('Port Aldor', 0.95, 1, 'Port of loading Port Aldor'),
            port_of_discharge: f('Brevon Harbour', 0.95, 1, 'Port of discharge Brevon Harbour'),
            shipment_date: f('2026-11-04', 0.90, 1, 'Shipped on board 04 Nov 2026', '04 Nov 2026'),
            vessel: f('MV Tern Island', 0.95, 1, 'Vessel / carrier MV Tern Island'),
            invoice_refs: f(['NT-24018'], 0.96, 1, 'Commercial invoice ref. NT-24018'),
            goods_description: f('Cotton yarn on cones, 300 bales', 0.93, 1, 'Description of goods Cotton yarn on cones, 300 bales'),
            quantity: f(15000, 0.95, 1, 'Quantity 15,000 KG'),
            unit: f('KG', 0.95, 1, 'Quantity 15,000 KG'),
            gross_weight_kg: f(15600, 0.92, 1, 'Gross weight 15,600 kg')
          }
        },
        {
          file: 'doc_08.pdf', doc_type: 'TRANSPORT_DOCUMENT', type_confidence: 0.93, fields: {
            doc_no: f('DN-NT-9031', 0.98, 1, 'Document no. DN-NT-9031'),
            doc_kind: f('DELIVERY_NOTE', 0.95, 1, 'DELIVERY NOTE'),
            shipper: f('Northgate Textiles Ltd', 0.97, 1, 'Shipper Northgate Textiles Ltd'),
            consignee: f('Riverside Garments Ltd', 0.97, 1, 'Consignee Riverside Garments Ltd'),
            port_of_loading: f('Port Aldor', 0.95, 1, 'Port of loading Port Aldor'),
            port_of_discharge: f('Brevon Harbour', 0.95, 1, 'Port of discharge Brevon Harbour'),
            shipment_date: f('2026-11-08', 0.90, 1, 'Shipped on board 08 Nov 2026', '08 Nov 2026'),
            vessel: f('MV Sea Lark', 0.95, 1, 'Vessel / carrier MV Sea Lark'),
            invoice_refs: f(['NT-24019'], 0.96, 1, 'Commercial invoice ref. NT-24019'),
            goods_description: f('Cotton yarn, lot 1 of 2', 0.93, 1, 'Description of goods Cotton yarn, lot 1 of 2'),
            quantity: f(18000, 0.95, 1, 'Quantity 18,000 KG'),
            unit: f('KG', 0.95, 1, 'Quantity 18,000 KG'),
            gross_weight_kg: f(18700, 0.92, 1, 'Gross weight 18,700 kg')
          }
        },
        {
          file: 'doc_09.pdf', doc_type: 'TRANSPORT_DOCUMENT', type_confidence: 0.93, fields: {
            doc_no: f('DN-NT-9044', 0.98, 1, 'Document no. DN-NT-9044'),
            doc_kind: f('DELIVERY_NOTE', 0.95, 1, 'DELIVERY NOTE'),
            shipper: f('Northgate Textiles Ltd', 0.97, 1, 'Shipper Northgate Textiles Ltd'),
            consignee: f('Riverside Garments Ltd', 0.97, 1, 'Consignee Riverside Garments Ltd'),
            port_of_loading: f('Port Aldor', 0.95, 1, 'Port of loading Port Aldor'),
            port_of_discharge: f('Brevon Harbour', 0.95, 1, 'Port of discharge Brevon Harbour'),
            shipment_date: f('2026-11-12', 0.90, 1, 'Shipped on board 12 Nov 2026', '12 Nov 2026'),
            vessel: f('MV Sea Lark', 0.95, 1, 'Vessel / carrier MV Sea Lark'),
            invoice_refs: f(['NT-24019'], 0.96, 1, 'Commercial invoice ref. NT-24019'),
            goods_description: f('Cotton yarn, lot 2 of 2', 0.93, 1, 'Description of goods Cotton yarn, lot 2 of 2'),
            quantity: f(9000, 0.95, 1, 'Quantity 9,000 KG'),
            unit: f('KG', 0.95, 1, 'Quantity 9,000 KG'),
            gross_weight_kg: f(9350, 0.92, 1, 'Gross weight 9,350 kg')
          }
        },
        {
          file: 'doc_10.pdf', doc_type: 'UNKNOWN', type_confidence: 0.41, fields: {}
        }
      ]
    },

    /* ======================= CASE-003 ======================= */
    {
      folder: 'CASE-003',
      docs: [
        {
          file: 'doc_01.pdf', doc_type: 'APPLICATION', type_confidence: 0.97, fields: {
            application_no: f('IA-APP-26-1103', 0.99, 1, 'Application no. IA-APP-26-1103'),
            application_date: f('2026-11-20', 0.98, 1, 'Date of application 20 Nov 2026', '20 Nov 2026'),
            customer_id: f('CUST-1001', 0.99, 1, 'Customer ID CUST-1001'),
            applicant_name: f('Sunfield Agro Supplies Ltd', 0.99, 1, 'Applicant (legal name) Sunfield Agro Supplies Ltd'),
            transaction_type: f('IMPORT_PURCHASE', 0.99, 1, '[X] Import / purchase financing'),
            counterparties: f(['Greenleaf Fertilisers Co.', 'Tidewater Grain Traders Ltd'], 0.97, 1, 'Counterparty Greenleaf Fertilisers Co.; Tidewater Grain Traders Ltd'),
            invoice_numbers: f(['INV 2026/0042', 'TG-7781'], 0.96, 1, 'Invoices to be financed INV 2026/0042, TG-7781'),
            requested_amount: f(170000, 0.98, 1, 'Amount requested USD 170,000.00'),
            requested_currency: f('USD', 0.99, 1, 'Amount requested USD 170,000.00'),
            requested_tenor_days: f(120, 0.97, 1, 'Tenor requested 120 days'),
            goods_description: f('Urea fertiliser and milling wheat', 0.96, 1, 'Goods Urea fertiliser and milling wheat'),
            signatory_name: f('Mei Tan, Finance Director', 0.95, 1, 'Authorised signatory Mei Tan, Finance Director'),
            signed: f(true, 0.99, 1, 'Signature /signed/ · Company stamp [stamped]')
          }
        },
        {
          file: 'doc_02.pdf', doc_type: 'INVOICE', type_confidence: 0.96, fields: {
            invoice_no: f('INV 2026/0042', 0.96, 1, 'Invoice no. INV 2026/0042', 'INV 2026/0042'),
            invoice_date: f('2026-09-14', 0.97, 1, 'Invoice date 14 Sep 2026', '14 Sep 2026'),
            seller: f('Greenleaf Fertilisers Co.', 0.98, 1, 'Greenleaf Fertilisers Co. · 88 Quay Street'),
            seller_country: f('Brevonia', 0.95, 1, '88 Quay Street, Brevon / Brevonia'),
            buyer: f('Sunfield Agro Supplies Ltd', 0.98, 1, 'Bill to Sunfield Agro Supplies Ltd'),
            buyer_country: f('Aldoria', 0.95, 1, '12 Granary Road, Aldor City / Aldoria'),
            currency: f('USD', 0.99, 1, 'Unit price (USD) / TOTAL DUE (USD)'),
            po_ref: f('PO-SF-0871', 0.96, 1, 'Your PO ref. PO-SF-0871'),
            incoterm: f('CFR Port Aldor', 0.94, 1, 'Incoterm CFR Port Aldor'),
            lines: f([{ description: 'Granular urea fertiliser 46% N, bagged', qty: 150, unit: 'MT', unit_price: 410.0, amount: 61500.0 }], 0.95, 1, '1 | Granular urea fertiliser 46% N, bagged | 150 | MT | 410.00 | 61,500.00'),
            stated_subtotal: f(61500.0, 0.98, 1, 'Subtotal 61,500.00'),
            freight: f(0.0, 0.9, 1, '—'),
            tax: f(0.0, 0.95, 1, 'Tax 0.00'),
            discount: f(0.0, 0.9, 1, '—'),
            stated_total: f(61500.0, 0.98, 1, 'TOTAL DUE (USD) 61,500.00'),
            payment_terms_days: f(90, 0.95, 1, 'Payment terms 90 days from invoice date'),
            due_date: f('2026-12-13', 0.93, 1, 'Due date 13 Dec 2026', '13 Dec 2026')
          }
        },
        {
          file: 'doc_03.pdf', doc_type: 'INVOICE', type_confidence: 0.96, fields: {
            invoice_no: f('TG-7781', 0.99, 1, 'Invoice no. TG-7781'),
            invoice_date: f('2026-11-10', 0.97, 1, 'Invoice date 10 Nov 2026', '10 Nov 2026'),
            seller: f('Tidewater Grain Traders Ltd', 0.98, 1, 'Tidewater Grain Traders Ltd · 4 Silo Lane'),
            seller_country: f('Cassmere', 0.95, 1, '4 Silo Lane, Cassport / Cassmere'),
            buyer: f('Sunfield Agro Supplies Ltd', 0.98, 1, 'Bill to Sunfield Agro Supplies Ltd'),
            buyer_country: f('Aldoria', 0.95, 1, '12 Granary Road, Aldor City / Aldoria'),
            currency: f('USD', 0.99, 1, 'Unit price (USD) / TOTAL DUE (USD)'),
            po_ref: f('PO-SF-0934', 0.96, 1, 'Your PO ref. PO-SF-0934'),
            incoterm: f('CFR Port Aldor', 0.94, 1, 'Incoterm CFR Port Aldor'),
            lines: f([{ description: 'Milling wheat, protein 12.5%', qty: 400, unit: 'MT', unit_price: 395.0, amount: 158000.0 }], 0.95, 1, '1 | Milling wheat, protein 12.5% | 400 | MT | 395.00 | 158,000.00'),
            stated_subtotal: f(158000.0, 0.98, 1, 'Subtotal 158,000.00'),
            freight: f(0.0, 0.9, 1, '—'),
            tax: f(0.0, 0.95, 1, 'Tax 0.00'),
            discount: f(0.0, 0.9, 1, '—'),
            stated_total: f(158000.0, 0.98, 1, 'TOTAL DUE (USD) 158,000.00'),
            payment_terms_days: f(90, 0.95, 1, 'Payment terms 90 days from invoice date'),
            due_date: f('2027-02-08', 0.93, 1, 'Due date 08 Feb 2027', '08 Feb 2027')
          }
        },
        {
          file: 'doc_04.pdf', doc_type: 'PURCHASE_ORDER', type_confidence: 0.95, fields: {
            po_no: f('PO-SF-0871', 0.99, 1, 'PO no. PO-SF-0871'),
            po_date: f('2026-08-28', 0.97, 1, 'PO date 28 Aug 2026', '28 Aug 2026'),
            buyer: f('Sunfield Agro Supplies Ltd', 0.98, 1, 'Sunfield Agro Supplies Ltd'),
            seller: f('Greenleaf Fertilisers Co.', 0.98, 1, 'Supplier Greenleaf Fertilisers Co.'),
            currency: f('USD', 0.99, 1, 'Currency USD'),
            lines: f([{ description: 'Granular urea fertiliser, bagged', qty: 150, unit: 'MT', unit_price: 410.0, amount: 61500.0 }], 0.95, 1, '1 | Granular urea fertiliser, bagged | 150 | MT | 410.00 | 61,500.00'),
            total: f(61500.0, 0.97, 1, 'PO total: USD 61,500.00'),
            delivery_terms: f('CFR Port Aldor', 0.92, 1, 'Delivery terms CFR Port Aldor')
          }
        },
        {
          file: 'doc_05.pdf', doc_type: 'PURCHASE_ORDER', type_confidence: 0.95, fields: {
            po_no: f('PO-SF-0934', 0.99, 1, 'PO no. PO-SF-0934'),
            po_date: f('2026-10-25', 0.97, 1, 'PO date 25 Oct 2026', '25 Oct 2026'),
            buyer: f('Sunfield Agro Supplies Ltd', 0.98, 1, 'Sunfield Agro Supplies Ltd'),
            seller: f('Tidewater Grain Traders Ltd', 0.98, 1, 'Supplier Tidewater Grain Traders Ltd'),
            currency: f('USD', 0.99, 1, 'Currency USD'),
            lines: f([{ description: 'Milling wheat', qty: 400, unit: 'MT', unit_price: 395.0, amount: 158000.0 }], 0.95, 1, '1 | Milling wheat | 400 | MT | 395.00 | 158,000.00'),
            total: f(158000.0, 0.97, 1, 'PO total: USD 158,000.00'),
            delivery_terms: f('CFR Port Aldor', 0.92, 1, 'Delivery terms CFR Port Aldor')
          }
        },
        {
          file: 'doc_06.pdf', doc_type: 'TRANSPORT_DOCUMENT', type_confidence: 0.94, fields: {
            doc_no: f('BL-BRV-771904', 0.98, 1, 'Document no. BL-BRV-771904'),
            doc_kind: f('BILL_OF_LADING', 0.96, 1, 'BILL OF LADING'),
            shipper: f('Greenleaf Fertilisers Co.', 0.97, 1, 'Shipper Greenleaf Fertilisers Co.'),
            consignee: f('Sunfield Agro Supplies Ltd', 0.97, 1, 'Consignee Sunfield Agro Supplies Ltd'),
            port_of_loading: f('Brevon Harbour', 0.95, 1, 'Port of loading Brevon Harbour'),
            port_of_discharge: f('Port Aldor', 0.95, 1, 'Port of discharge Port Aldor'),
            shipment_date: f('2026-09-18', 0.90, 1, 'Shipped on board 18 Sep 2026', '18 Sep 2026'),
            vessel: f('MV Coral Meridian', 0.95, 1, 'Vessel / carrier MV Coral Meridian'),
            invoice_refs: f(['INV 2026/0042'], 0.95, 1, 'Commercial invoice ref. INV 2026/0042'),
            goods_description: f('Urea fertiliser, 3,000 bags', 0.93, 1, 'Description of goods Urea fertiliser, 3,000 bags'),
            quantity: f(150, 0.95, 1, 'Quantity 150 MT'),
            unit: f('MT', 0.95, 1, 'Quantity 150 MT'),
            gross_weight_kg: f(150600, 0.92, 1, 'Gross weight 150,600 kg')
          }
        },
        {
          file: 'doc_07.pdf', doc_type: 'TRANSPORT_DOCUMENT', type_confidence: 0.94, fields: {
            doc_no: f('BL-CAS-20211', 0.98, 1, 'Document no. BL-CAS-20211'),
            doc_kind: f('BILL_OF_LADING', 0.96, 1, 'BILL OF LADING'),
            shipper: f('Tidewater Grain Traders Ltd', 0.97, 1, 'Shipper Tidewater Grain Traders Ltd'),
            consignee: f('Sunfield Agro Supplies Ltd', 0.97, 1, 'Consignee Sunfield Agro Supplies Ltd'),
            port_of_loading: f('Cassport', 0.95, 1, 'Port of loading Cassport'),
            port_of_discharge: f('Port Aldor', 0.95, 1, 'Port of discharge Port Aldor'),
            shipment_date: f('2026-11-12', 0.90, 1, 'Shipped on board 12 Nov 2026', '12 Nov 2026'),
            vessel: f('MV Northern Plain', 0.95, 1, 'Vessel / carrier MV Northern Plain'),
            invoice_refs: f(['TG-7781'], 0.96, 1, 'Commercial invoice ref. TG-7781'),
            goods_description: f('Milling wheat in bulk', 0.93, 1, 'Description of goods Milling wheat in bulk'),
            quantity: f(400, 0.95, 1, 'Quantity 400 MT'),
            unit: f('MT', 0.95, 1, 'Quantity 400 MT'),
            gross_weight_kg: f(400900, 0.92, 1, 'Gross weight 400,900 kg')
          }
        }
      ]
    },

    /* ======================= CASE-004 ======================= */
    {
      folder: 'CASE-004',
      docs: [
        {
          file: 'doc_01.pdf', doc_type: 'APPLICATION', type_confidence: 0.97, fields: {
            application_no: f('IA-APP-26-1104', 0.99, 1, 'Application no. IA-APP-26-1104'),
            application_date: f('2026-11-19', 0.98, 1, 'Date of application 19 Nov 2026', '19 Nov 2026'),
            customer_id: f('CUST-1002', 0.99, 1, 'Customer ID CUST-1002'),
            applicant_name: f('Bluecrest Marine Parts Co.', 0.99, 1, 'Applicant (legal name) Bluecrest Marine Parts Co.'),
            transaction_type: f('IMPORT_PURCHASE', 0.99, 1, '[X] Import / purchase financing'),
            counterparties: f(['Ostrana Maritime Trading LLC'], 0.97, 1, 'Counterparty Ostrana Maritime Trading LLC'),
            invoice_numbers: f(['OMT-2210'], 0.98, 1, 'Invoices to be financed OMT-2210'),
            requested_amount: f(60000, 0.98, 1, 'Amount requested USD 60,000.00'),
            requested_currency: f('USD', 0.99, 1, 'Amount requested USD 60,000.00'),
            requested_tenor_days: f(90, 0.97, 1, 'Tenor requested 90 days'),
            goods_description: f('Marine centrifugal pumps', 0.96, 1, 'Goods Marine centrifugal pumps'),
            signatory_name: f('Tom Ashby, CFO', 0.95, 1, 'Authorised signatory Tom Ashby, CFO'),
            signed: f(true, 0.99, 1, 'Signature /signed/ · Company stamp [stamped]')
          }
        },
        {
          file: 'doc_02.pdf', doc_type: 'INVOICE', type_confidence: 0.96, fields: {
            invoice_no: f('OMT-2210', 0.99, 1, 'Invoice no. OMT-2210'),
            invoice_date: f('2026-11-12', 0.97, 1, 'Invoice date 12 Nov 2026', '12 Nov 2026'),
            seller: f('Ostrana Maritime Trading LLC', 0.98, 1, 'Ostrana Maritime Trading LLC · Pier 3, Veldra Bay'),
            seller_country: f('Veldra', 0.95, 1, 'Pier 3, Veldra Bay / Veldra'),
            buyer: f('Bluecrest Marine Parts Co.', 0.98, 1, 'Bill to Bluecrest Marine Parts Co.'),
            buyer_country: f('Aldoria', 0.95, 1, 'Unit 7, Dockside Park, Aldor City / Aldoria'),
            currency: f('USD', 0.99, 1, 'Unit price (USD) / TOTAL DUE (USD)'),
            po_ref: f('BMP-PO-3320', 0.96, 1, 'Your PO ref. BMP-PO-3320'),
            incoterm: f('CIF Port Aldor', 0.94, 1, 'Incoterm CIF Port Aldor'),
            lines: f([{ description: 'Marine centrifugal pump, 50 m3/h, bronze impeller', qty: 40, unit: 'UNIT', unit_price: 1900.0, amount: 76000.0 }], 0.95, 1, '1 | Marine centrifugal pump, 50 m3/h, bronze impeller | 40 | UNIT | 1,900.00 | 76,000.00'),
            stated_subtotal: f(76000.0, 0.98, 1, 'Subtotal 76,000.00'),
            freight: f(2500.0, 0.96, 1, 'Freight 2,500.00'),
            tax: f(0.0, 0.95, 1, 'Tax 0.00'),
            discount: f(0.0, 0.9, 1, '—'),
            stated_total: f(78500.0, 0.98, 1, 'TOTAL DUE (USD) 78,500.00'),
            payment_terms_days: f(90, 0.95, 1, 'Payment terms 90 days from invoice date'),
            due_date: f('2027-02-10', 0.93, 1, 'Due date 10 Feb 2027', '10 Feb 2027')
          }
        },
        {
          file: 'doc_03.pdf', doc_type: 'PURCHASE_ORDER', type_confidence: 0.95, fields: {
            po_no: f('BMP-PO-3320', 0.99, 1, 'PO no. BMP-PO-3320'),
            po_date: f('2026-10-20', 0.97, 1, 'PO date 20 Oct 2026', '20 Oct 2026'),
            buyer: f('Bluecrest Marine Parts Co.', 0.98, 1, 'Bluecrest Marine Parts Co.'),
            seller: f('Ostrana Maritime Trading LLC', 0.98, 1, 'Supplier Ostrana Maritime Trading LLC'),
            currency: f('USD', 0.99, 1, 'Currency USD'),
            lines: f([{ description: 'Marine centrifugal pump 50 m3/h', qty: 40, unit: 'UNIT', unit_price: 1900.0, amount: 76000.0 }], 0.95, 1, '1 | Marine centrifugal pump 50 m3/h | 40 | UNIT | 1,900.00 | 76,000.00'),
            total: f(76000.0, 0.97, 1, 'PO total: USD 76,000.00'),
            delivery_terms: f('CIF Port Aldor', 0.92, 1, 'Delivery terms CIF Port Aldor')
          }
        },
        {
          file: 'doc_04.pdf', doc_type: 'TRANSPORT_DOCUMENT', type_confidence: 0.94, fields: {
            doc_no: f('BL-VEL-30877', 0.98, 1, 'Document no. BL-VEL-30877'),
            doc_kind: f('BILL_OF_LADING', 0.96, 1, 'BILL OF LADING'),
            shipper: f('Ostrana Maritime Trading LLC', 0.97, 1, 'Shipper Ostrana Maritime Trading LLC'),
            consignee: f('Bluecrest Marine Parts Co.', 0.97, 1, 'Consignee Bluecrest Marine Parts Co.'),
            port_of_loading: f('Veldra Bay', 0.95, 1, 'Port of loading Veldra Bay'),
            port_of_discharge: f('Port Aldor', 0.95, 1, 'Port of discharge Port Aldor'),
            shipment_date: f('2026-11-14', 0.90, 1, 'Shipped on board 14 Nov 2026', '14 Nov 2026'),
            vessel: f('MV Grey Petrel', 0.95, 1, 'Vessel / carrier MV Grey Petrel'),
            invoice_refs: f(['OMT-2210'], 0.96, 1, 'Commercial invoice ref. OMT-2210'),
            goods_description: f('Marine pumps, 40 crates', 0.93, 1, 'Description of goods Marine pumps, 40 crates'),
            quantity: f(40, 0.95, 1, 'Quantity 40 UNIT'),
            unit: f('UNIT', 0.95, 1, 'Quantity 40 UNIT'),
            gross_weight_kg: f(12950, 0.92, 1, 'Gross weight 12,950 kg')
          }
        },
        {
          file: 'doc_05.pdf', doc_type: 'PACKING_LIST', type_confidence: 0.94, fields: {
            pl_no: f('PL-OMT-2210', 0.98, 1, 'Packing list no. PL-OMT-2210'),
            invoice_ref: f('OMT-2210', 0.96, 1, 'Invoice ref. OMT-2210'),
            packages: f('40 wooden crates', 0.93, 1, 'Packages 40 wooden crates'),
            quantity: f(40, 0.95, 1, 'Quantity 40 UNIT'),
            unit: f('UNIT', 0.95, 1, 'Quantity 40 UNIT'),
            net_weight_kg: f(11600, 0.92, 1, 'Net weight 11,600 kg'),
            gross_weight_kg: f(12400, 0.92, 1, 'Gross weight 12,400 kg')
          }
        }
      ]
    },

    /* ======================= CASE-005 ======================= */
    {
      folder: 'CASE-005',
      docs: [
        {
          file: 'doc_01.pdf', doc_type: 'APPLICATION', type_confidence: 0.97, fields: {
            application_no: f('IA-APP-26-1105', 0.99, 1, 'Application no. IA-APP-26-1105'),
            application_date: f('2026-11-20', 0.98, 1, 'Date of application 20 Nov 2026', '20 Nov 2026'),
            customer_id: f('CUST-1004', 0.99, 1, 'Customer ID CUST-1004'),
            applicant_name: f('Pinecrest Electronics Ltd', 0.99, 1, 'Applicant (legal name) Pinecrest Electronics Ltd'),
            transaction_type: f('IMPORT_PURCHASE', 0.99, 1, '[X] Import / purchase financing'),
            counterparties: f(['Zentra Circuit Works Ltd'], 0.97, 1, 'Counterparty Zentra Circuit Works Ltd'),
            invoice_numbers: f(['PE-3301', 'PE-3302'], 0.97, 1, 'Invoices to be financed PE-3301, PE-3302'),
            requested_amount: f(40000, 0.98, 1, 'Amount requested USD 40,000.00'),
            requested_currency: f('USD', 0.99, 1, 'Amount requested USD 40,000.00'),
            requested_tenor_days: f(90, 0.97, 1, 'Tenor requested 90 days'),
            goods_description: f('PCB assemblies', 0.96, 1, 'Goods PCB assemblies'),
            signatory_name: f('Lena Ortiz, Owner', 0.95, 1, 'Authorised signatory Lena Ortiz, Owner'),
            signed: f(true, 0.99, 1, 'Signature /signed/ · Company stamp [stamped]')
          }
        },
        {
          file: 'doc_02.png', doc_type: 'INVOICE', type_confidence: 0.72, fields: {
            invoice_no: f('PE-3301', 0.68, 1, 'Invoice No.: PE-3301', 'PE-3301'),
            invoice_date: f('2026-10-28', 0.61, 1, 'Date: 28/10/2026', '28/10/2026'),
            seller: f('Zentra Circuit Works Ltd', 0.74, 1, 'Zentra Circuit Works Ltd · 55 Tech Boulevard'),
            seller_country: f('Brevonia', 0.63, 1, 'Brevon / Brevonia'),
            buyer: f('Pinecrest Electronics Ltd', 0.66, 1, 'Pinecrest Electronics Ltd'),
            buyer_country: f('Aldoria', 0.58, 1, 'Aldor City / Aldoria'),
            currency: f('USD', 0.71, 1, 'TOTAL (USD)'),
            po_ref: f('PEL-PO-118', 0.58, 1, 'PO Ref: PEL-PO-118'),
            incoterm: f('FCA Brevon', 0.55, 1, 'FCA Brevon'),
            lines: f([{ description: 'PCB assembly, controller board', qty: 2000, unit: 'UNIT', unit_price: 12.0, amount: 24000.0 }], 0.55, 1, '2,000 UNIT @ 12.00 = 24,000.00'),
            stated_subtotal: f(24000.0, 0.6, 1, 'Subtotal 24,000.00'),
            freight: f(0.0, 0.5, 1, '—'),
            tax: f(0.0, 0.55, 1, 'Tax 0.00'),
            discount: f(0.0, 0.5, 1, '—'),
            stated_total: f(24000.0, 0.6, 1, 'TOTAL (USD) 24,000.00'),
            payment_terms_days: f(60, 0.52, 1, 'Terms: 60 days'),
            due_date: f('2026-12-27', 0.5, 1, 'Due 27/12/2026', '27/12/2026')
          }
        },
        {
          file: 'doc_03.pdf', doc_type: 'PURCHASE_ORDER', type_confidence: 0.95, fields: {
            po_no: f('PEL-PO-118', 0.99, 1, 'PO no. PEL-PO-118'),
            po_date: f('2026-10-10', 0.97, 1, 'PO date 10 Oct 2026', '10 Oct 2026'),
            buyer: f('Pinecrest Electronics Ltd', 0.98, 1, 'Pinecrest Electronics Ltd'),
            seller: f('Zentra Circuit Works Ltd', 0.98, 1, 'Supplier Zentra Circuit Works Ltd'),
            currency: f('USD', 0.99, 1, 'Currency USD'),
            lines: f([
              { description: 'PCB assembly, controller board', qty: 2000, unit: 'UNIT', unit_price: 12.0, amount: 24000.0 },
              { description: 'PCB assembly, power board', qty: 500, unit: 'UNIT', unit_price: 12.5, amount: 6250.0 }
            ], 0.95, 1, '1 | PCB assembly, controller board | 2,000 | UNIT | 12.00 | 24,000.00 / 2 | PCB assembly, power board | 500 | UNIT | 12.50 | 6,250.00'),
            total: f(30250.0, 0.97, 1, 'PO total: USD 30,250.00'),
            delivery_terms: f('FCA Brevon', 0.92, 1, 'Delivery terms FCA Brevon')
          }
        }
      ]
    }
  ];

  root.CASES = CASES;
})(typeof window !== 'undefined' ? window : globalThis);
