import { buildLdStatement } from './ldStatement'
import { day, money, Report, ReportSection } from './reportExport'

export type ReportKey = 'orders' | 'payments_pending' | 'ld' | 'po_status' | 'deliveries_pending' | 'payments_received' | 'guarantees' | 'discrepancies'

export const REPORTS: { key: ReportKey; label: string; filters: ('year' | 'po' | 'pendingOnly' | 'gType' | 'status')[] }[] = [
  { key: 'orders', label: 'Purchase Orders', filters: ['year', 'pendingOnly'] },
  { key: 'payments_pending', label: 'Payments Pending', filters: ['po'] },
  { key: 'ld', label: 'LD Statement', filters: ['po'] },
  { key: 'po_status', label: 'PO-wise Deliveries and Payments', filters: ['po'] },
  { key: 'deliveries_pending', label: 'Deliveries Pending', filters: ['po'] },
  { key: 'payments_received', label: 'Payments Received', filters: ['year', 'po'] },
  { key: 'guarantees', label: 'Guarantees by Status', filters: ['gType', 'status'] },
  { key: 'discrepancies', label: 'Discrepancies Pending', filters: ['po'] },
]

export interface ReportData {
  orders: any[]; companies: any[]; items: any[]; lots: any[]; procedures: any[]
  tbgs: any[]; pbgs: any[]; mpgs: any[]; tenders: any[]; discrepancies: any[]
}

export interface Filters { year: string; orderId: number | ''; pendingOnly: boolean; gType: string; status: string }

const num = (v: unknown) => Number(v) || 0
const deliveredOn = (l: any): string | null => l.actual_delivery_date || l.meter_delivery_date
const deliveredQty = (l: any) => (l.delivered_quantity !== null ? num(l.delivered_quantity) : deliveredOn(l) ? num(l.quantity) : 0)
const pendingQty = (l: any) => Math.max(0, num(l.quantity) - deliveredQty(l))
const amountDue = (l: any) => num(l.invoice_value) || num(l.delivery_total_value) || deliveredQty(l) * num(l.item_unit_price)

const totalRows = (headers: string[], at: number, entries: [string, number][]) => {
  const sums: Record<string, number> = {}
  for (const [currency, v] of entries) sums[currency] = (sums[currency] || 0) + v
  return Object.entries(sums).map(([c, v]) => headers.map((_, i) => (i === 0 ? 'Total' : i === at ? `${c} ${money(v)}` : '')))
}

export const buildReport = (key: ReportKey, d: ReportData, f: Filters): Report => {
  const order = (id: number) => d.orders.find(o => o.order_id === id)
  const po = (id: number) => order(id)?.po_number || '-'
  const company = (id: number) => d.companies.find(c => c.company_id === id)?.company_name || '-'
  const itemName = (id: number) => {
    const i = d.items.find(x => x.order_item_detail_id === id)
    return i?.item_description || i?.item_no_dewa || '-'
  }
  const inPo = (l: any) => f.orderId === '' || l.order_id === f.orderId
  const byPo = (a: any, b: any) => po(a.order_id).localeCompare(po(b.order_id)) || a.lot_id - b.lot_id
  const lots = d.lots.filter(inPo).sort(byPo)
  const groupByPo = (list: any[], headers: string[], toRow: (l: any) => string[], totals?: (l: any[]) => string[][]): ReportSection[] => {
    const ids = [...new Set(list.map(l => l.order_id))]
    return ids.length
      ? ids.map(id => {
          const own = list.filter(l => l.order_id === id)
          return { title: `PO ${po(id)} - ${company(order(id)?.company_id)}`, headers, rows: [...own.map(toRow), ...(totals?.(own) || [])] }
        })
      : [{ headers, rows: [] }]
  }

  switch (key) {
    case 'orders': {
      const headers = ['PO No', 'Company', 'Description', 'Order Date', 'Value', 'Value (AED)', 'Last Contractual Delivery', 'Ordered Qty', 'Delivered Qty', 'Pending Qty']
      const list = d.orders
        .map(o => {
          const ordered = d.items.filter(i => i.order_id === o.order_id).reduce((s, i) => s + num(i.item_quantity), 0)
          const delivered = d.lots.filter(l => l.order_id === o.order_id).reduce((s, l) => s + deliveredQty(l), 0)
          return { o, ordered, delivered, pending: Math.max(0, ordered - delivered) }
        })
        // A PO with no items entered yet is still undelivered
        .filter(x => !f.pendingOnly || x.pending > 0 || (x.ordered === 0 && !x.o.actual_last_delivery))
        .filter(x => !f.year || x.o.order_date.startsWith(f.year))
      const years = [...new Set(list.map(x => x.o.order_date.slice(0, 4)))].sort().reverse()
      const sections = years.map(y => {
        const own = list.filter(x => x.o.order_date.startsWith(y)).sort((a, b) => a.o.order_date.localeCompare(b.o.order_date))
        return {
          title: `Year ${y}`, headers,
          rows: [
            ...own.map(({ o, ordered, delivered, pending }) => [
              o.po_number, company(o.company_id), o.order_description, day(o.order_date), `${o.currency} ${money(o.order_value)}`, money(o.order_value_aed),
              day(o.last_contractual_delivery), String(ordered), String(delivered), String(pending),
            ]),
            ...totalRows(headers, 5, own.map(x => ['AED', num(x.o.order_value_aed)])),
          ],
        }
      })
      return { title: `Purchase Orders${f.pendingOnly ? ' - Delivery Pending' : ''}${f.year ? ` ${f.year}` : ''}`, sections: sections.length ? sections : [{ headers, rows: [] }] }
    }

    case 'payments_pending': {
      const headers = ['Lot', 'Item', 'Delivered', 'Delivered Qty', 'Invoice No', 'Amount Due', 'Payment Due', 'Days Overdue']
      const today = Date.now()
      return {
        title: 'Payments Pending',
        sections: groupByPo(
          lots.filter(l => deliveredOn(l) && !l.payment_received_date), headers,
          l => {
            const late = l.contractual_payment_date ? Math.floor((today - Date.parse(l.contractual_payment_date)) / 86400000) : 0
            return [l.item_lot_no || '-', itemName(l.order_item_detail_id), day(deliveredOn(l)), String(deliveredQty(l)), l.invoice_no || l.srm_invoice_no || '-',
              `${l.currency} ${money(amountDue(l) - num(l.payment_amount_received))}`, day(l.contractual_payment_date), late > 0 ? String(late) : '-']
          },
          own => totalRows(headers, 5, own.map(l => [l.currency, amountDue(l) - num(l.payment_amount_received)]))
        ),
      }
    }

    case 'ld': {
      if (f.orderId === '') return { title: 'LD Statement', sections: [] }
      return buildLdStatement(po(f.orderId), d.items.filter(i => i.order_id === f.orderId).map(i => ({
        label: itemName(i.order_item_detail_id), lots: lots.filter(l => l.order_item_detail_id === i.order_item_detail_id),
      })))
    }

    case 'po_status': {
      const headers = ['Lot', 'Item', 'Qty', 'Contractual Delivery', 'Actual Delivery', 'Delivered Qty', 'Pending Qty', 'Invoice No', 'Amount', 'Payment Due', 'Payment Received', 'Amount Received', 'Status']
      return {
        title: 'PO-wise Deliveries and Payments',
        sections: groupByPo(lots, headers, l => [
          l.item_lot_no || '-', itemName(l.order_item_detail_id), String(num(l.quantity)), day(l.contractual_delivery_date), day(deliveredOn(l)),
          String(deliveredQty(l)), String(pendingQty(l)), l.invoice_no || l.srm_invoice_no || '-', `${l.currency} ${money(amountDue(l))}`,
          day(l.contractual_payment_date), day(l.payment_received_date), money(l.payment_amount_received),
          l.payment_received_date ? 'Paid' : pendingQty(l) === 0 ? 'Delivered, payment pending' : deliveredQty(l) ? 'Partly delivered' : 'Delivery pending',
        ]),
      }
    }

    case 'deliveries_pending': {
      const headers = ['Lot', 'Item', 'Pending Qty', 'Contractual Delivery', 'ETD', 'ETA', 'Document Status', 'CD Exemption', 'DEWA Exemption / CEPA', 'ASN No', 'Delivery Note No']
      return {
        title: 'Deliveries Pending',
        sections: groupByPo(lots.filter(l => pendingQty(l) > 0), headers, l => {
          const p = d.procedures.filter(x => x.lot_id === l.lot_id).sort((a, b) => b.dp_id - a.dp_id)[0]
          return [
            l.item_lot_no || '-', itemName(l.order_item_detail_id), String(pendingQty(l)), day(l.contractual_delivery_date), day(l.etd_date), day(l.eta_date),
            p ? ['Not Received', 'Partial', 'All Received'][p.document_status ?? 0] : 'Not started',
            p ? (p.cd_exemption === 1 ? 'Exempted' : 'Not Exempted') : '-',
            p && p.cepa_ddu !== null ? (p.cepa_ddu === 0 ? 'DEWA Exemption' : 'CEPA') : '-',
            p?.asn_no || '-', p?.delivery_note_no || '-',
          ]
        }),
      }
    }

    case 'payments_received': {
      const headers = ['Lot', 'Item', 'Delivered', 'Invoice No', 'Invoice Amount', 'Payment Due', 'Received On', 'Amount Received', 'Days Late']
      return {
        title: `Payments Received${f.year ? ` - Delivered in ${f.year}` : ''}`,
        sections: groupByPo(
          lots.filter(l => l.payment_received_date && (!f.year || (deliveredOn(l) || '').startsWith(f.year))), headers,
          l => [l.item_lot_no || '-', itemName(l.order_item_detail_id), day(deliveredOn(l)), l.invoice_no || l.srm_invoice_no || '-', `${l.currency} ${money(amountDue(l))}`,
            day(l.contractual_payment_date), day(l.payment_received_date), `${l.currency} ${money(l.payment_amount_received)}`, String(l.delay_in_payment_days ?? 0)],
          own => totalRows(headers, 7, own.map(l => [l.currency, num(l.payment_amount_received)]))
        ),
      }
    }

    case 'guarantees': {
      const headers = ['Status', 'PO / Tender', 'Company', 'Guarantee No', 'Bank / Receipt No', 'Value', 'Date', 'Current Expiry', 'DEWA Release', 'Bank Release']
      const sections = (['TBG', 'PBG', 'MPG'] as const).filter(t => !f.gType || t === f.gType).map(t => {
        const p = { TBG: 'tbg', PBG: 'pg', MPG: 'mpg' }[t]
        const list = t === 'TBG' ? d.tbgs.filter(x => x.tbg_no || x.credit_card_payment_ref || x.tender_receipt_no) : t === 'PBG' ? d.pbgs : d.mpgs
        const rows = list.map(g => {
          const tbg = t === 'TBG'
          const deposit = tbg ? g.tbg_credit_card_option === 1 : g[`${p}_bank_or_deposit`] === 1
          const ext = (tbg ? g.tender_extension_dates : g[`${p}_extension_dates`]) || []
          return [
            tbg ? g.tbg_status : g.pending_status,
            tbg ? d.tenders.find(x => x.tender_id === g.tender_id)?.tender_no || '-' : po(g.order_id),
            company(tbg ? g.company_id : order(g.order_id)?.company_id),
            (tbg && deposit ? g.credit_card_payment_ref : g[`${p}_no`]) || '-',
            (deposit ? (tbg ? g.tender_deposit_receipt_no : g[`${p}_deposit_receipt_no`]) : g[`${p}_issuing_bank`]) || '-',
            `${(tbg ? g.tendering_currency : g[`${p}_currency`]) || ''} ${money(g[`${p}_value`])}`.trim(),
            day(tbg ? g.tbg_date : t === 'PBG' ? g.pbg_date : g.mpg_date),
            day([g[`${p}_expiry_date`], ...ext].filter(Boolean).sort().pop()),
            day(g[`${p}_release_date_dewa`]), day(g[`${p}_release_date_bank`]),
          ]
        })
        return { title: t, headers, rows: rows.filter(r => !f.status || r[0] === f.status).sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1])) }
      })
      return { title: `Guarantees${f.gType ? ` ${f.gType}` : ''}${f.status ? ` - ${f.status}` : ''}`, sections }
    }

    case 'discrepancies': {
      const headers = ['Lot', 'Item', 'DEWA Letter Ref', 'Letter Date', 'Qty', 'Discrepancy', 'Remarks']
      const open = d.discrepancies.flatMap(x => {
        const lot = d.lots.find(l => l.lot_id === x.lot_id)
        return lot && inPo(lot) ? x.details.filter((r: any) => r.pending_status).map((r: any) => ({ ...lot, x, r })) : []
      }).sort(byPo)
      return {
        title: 'Discrepancies Pending',
        sections: groupByPo(open, headers, l => [l.item_lot_no || '-', itemName(l.order_item_detail_id), l.x.dewa_letter_ref || '-', day(l.x.letter_date), String(l.r.qty), l.r.nature_of_discrepancy, l.r.remarks || '-']),
      }
    }
  }
}
