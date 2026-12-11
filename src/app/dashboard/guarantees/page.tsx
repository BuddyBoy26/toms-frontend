'use client'

import { Fragment, ReactNode, useEffect, useState } from 'react'
import Link from 'next/link'
import Loader from '@/components/Loader'
import NumericInput from '@/components/NumericInput'
import ExtensionDates from '@/components/ExtensionDates'
import GuaranteeStatus, { GUARANTEE_STATUSES } from '@/components/GuaranteeStatus'
import { errorText } from '@/utils/apiError'
import { money } from '@/utils/reportExport'
import { triggerReminders } from '@/utils/reminderTrigger'

type GType = 'TBG' | 'PBG' | 'MPG'
type ViewMode = 'guarantees' | 'po_tender'

const fieldsFor = (prefix: string, date: string) => ({
  id: `${prefix}_id`, mode: `${prefix}_bank_or_deposit`, no: `${prefix}_no`, altNo: `${prefix}_no`,
  bank: `${prefix}_issuing_bank`, receipt: `${prefix}_deposit_receipt_no`, value: `${prefix}_value`, currency: `${prefix}_currency`,
  date, submitted: `${prefix}_submitted_date`, expiry: `${prefix}_expiry_date`, ext: `${prefix}_extension_dates`,
  dewa: `${prefix}_release_date_dewa`, bankRelease: `${prefix}_release_date_bank`, status: 'pending_status',
})

const CONFIG = {
  TBG: {
    title: 'Tender Bond Guarantees (TBG)', endpoint: 'tendering_companies', page: 'tendering_company_details', reminder: 'tendering_companies',
    modes: ['TBG', 'CC / Cash'], head: 'bg-blue-50', text: 'text-blue-700',
    f: {
      id: 'tendering_companies_id', mode: 'tbg_credit_card_option', no: 'tbg_no', altNo: 'credit_card_payment_ref',
      bank: 'tbg_issuing_bank', receipt: 'tender_deposit_receipt_no', value: 'tbg_value', currency: 'tendering_currency',
      date: 'tbg_date', submitted: 'tbg_submitted_date', expiry: 'tbg_expiry_date', ext: 'tender_extension_dates',
      dewa: 'tbg_release_date_dewa', bankRelease: 'tbg_release_date_bank', status: 'tbg_status',
    },
  },
  PBG: {
    title: 'Performance Bond Guarantees (PBG)', endpoint: 'performance_guarantee', page: 'performance_guarantee', reminder: 'performance_guarantee',
    modes: ['Bank', 'Deposit'], head: 'bg-purple-50', text: 'text-purple-700', f: fieldsFor('pg', 'pbg_date'),
  },
  MPG: {
    title: 'Material Performance Guarantees (MPG)', endpoint: 'material_performance_guarantee', page: 'material_performance_guarantee', reminder: 'material_performance_guarantee',
    modes: ['Bank', 'Deposit'], head: 'bg-green-50', text: 'text-green-700', f: fieldsFor('mpg', 'mpg_date'),
  },
} as const

const TYPES: GType[] = ['TBG', 'PBG', 'MPG']

interface Row {
  key: string
  type: GType
  refDoc: string
  company: string
  tendered?: number
  saved: Record<string, any>
  data: Record<string, any>
  savedCg: Record<string, any> | null
  cg: Record<string, any> | null
}

const isDeposit = (r: Row) => r.data[CONFIG[r.type].f.mode] === 1
const noField = (r: Row) => (isDeposit(r) ? CONFIG[r.type].f.altNo : CONFIG[r.type].f.no)
const numberOf = (type: GType, d: Record<string, any>) => d[d[CONFIG[type].f.mode] === 1 ? CONFIG[type].f.altNo : CONFIG[type].f.no]
const isDirty = (r: Row) => JSON.stringify([r.data, r.cg]) !== JSON.stringify([r.saved, r.savedCg])

export default function GuaranteesDashboard() {
  const API = process.env.NEXT_PUBLIC_BACKEND_API_URL

  const [viewMode, setViewMode] = useState<ViewMode>('guarantees')
  const [statusFilter, setStatusFilter] = useState('All')
  const [rows, setRows] = useState<Row[]>([])
  const [orders, setOrders] = useState<any[]>([])
  const [tenders, setTenders] = useState<any[]>([])
  const [tenderId, setTenderId] = useState<number | ''>('')
  const [orderId, setOrderId] = useState<number | ''>('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [menuOpen, setMenuOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const request = async (path: string, method = 'GET', body?: unknown) => {
    const res = await fetch(`${API}/${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('kkabbas_token')}` },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (!res.ok) throw new Error(await errorText(res, `Request failed (${res.status})`))
    return res.json()
  }

  useEffect(() => {
    Promise.all(
      ['counter_guarantee/', 'tendering_companies/', 'performance_guarantee/', 'material_performance_guarantee/', 'order_detail/', 'tender/', 'tender_company_items/', 'company_master/']
        .map(p => request(p))
    )
      .then(([cgs, tcs, pbgs, mpgs, orderList, tenderList, tcItems, companies]) => {
        const companyName = (id: number) => companies.find((c: any) => c.company_id === id)?.company_name || ''
        const build = (type: GType, data: any): Row => {
          const no = numberOf(type, data)
          const cg = (no && cgs.find((c: any) => c.guarantee_type === type && c.guarantee_ref_number === no)) || null
          const order = orderList.find((o: any) => o.order_id === data.order_id)
          return {
            key: `${type}-${data[CONFIG[type].f.id]}`, type, data, saved: data, cg, savedCg: cg,
            refDoc: type === 'TBG' ? tenderList.find((t: any) => t.tender_id === data.tender_id)?.tender_no || '' : order?.po_number || '',
            company: companyName(type === 'TBG' ? data.company_id : order?.company_id),
            tendered: type !== 'TBG' ? undefined : tcItems
              .filter((i: any) => i.tendering_companies_id === data.tendering_companies_id)
              .reduce((sum: number, i: any) => sum + (Number(i.item_total_value) || 0) - (Number(i.discount_value) || 0), 0),
          }
        }
        setOrders(orderList)
        setTenders(tenderList)
        setRows([
          ...tcs.filter((t: any) => t.tbg_no || t.credit_card_payment_ref || t.tender_receipt_no).map((t: any) => build('TBG', t)),
          ...pbgs.map((p: any) => build('PBG', p)),
          ...mpgs.map((m: any) => build('MPG', m)),
        ])
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [API])

  const change = (key: string, patch: Partial<Row>) => setRows(prev => prev.map(r => (r.key === key ? { ...r, ...patch } : r)))
  const set = (r: Row, field: string, value: any) => change(r.key, { data: { ...r.data, [field]: value === '' ? null : value } })
  const setCg = (r: Row, field: string, value: any) => change(r.key, { cg: { ...r.cg, [field]: value === '' ? null : value } })

  const save = async (toSave: Row[]) => {
    setSaving(true)
    setError(null)
    const errors: string[] = []
    for (const r of toSave.filter(isDirty)) {
      const { endpoint, f, reminder } = CONFIG[r.type]
      const label = `${r.type} ${numberOf(r.type, r.data) || r.refDoc}`
      try {
        const data = await request(`${endpoint}/${r.data[f.id]}`, 'PUT', r.data)
        change(r.key, { data, saved: data })
        triggerReminders(reminder)
        if (r.cg && JSON.stringify(r.cg) !== JSON.stringify(r.savedCg)) {
          const no = numberOf(r.type, data)
          if (!no) throw new Error('enter the guarantee number before adding a counter guarantee')
          const cg = await request(`counter_guarantee/${r.cg.cg_id || ''}`, r.cg.cg_id ? 'PUT' : 'POST', { ...r.cg, guarantee_type: r.type, guarantee_ref_number: no })
          change(r.key, { cg, savedCg: cg })
        }
      } catch (e: any) {
        errors.push(`${label}: ${e.message}`)
      }
    }
    if (errors.length) setError(errors.join('\n'))
    setSaving(false)
  }

  const selectOrder = (value: string) => {
    const id = value === '' ? '' : Number(value)
    setOrderId(id)
    const order = orders.find(o => o.order_id === id)
    if (order) setTenderId(order.tender_id)
  }

  const selectTender = (value: string) => {
    const id = value === '' ? '' : Number(value)
    setTenderId(id)
    if (orders.find(o => o.order_id === orderId)?.tender_id !== id) setOrderId('')
  }

  const selectedOrder = orders.find(o => o.order_id === orderId)
  const visible = (type: GType) => rows.filter(r => {
    if (r.type !== type) return false
    if (viewMode === 'guarantees') return statusFilter === 'All' || r.saved[CONFIG[type].f.status] === statusFilter
    if (type !== 'TBG') return r.saved.order_id === orderId
    return r.saved.tender_id === tenderId && (!selectedOrder || r.saved.company_id === selectedOrder.company_id)
  })

  if (loading) return <Loader />

  const small = 'px-2 py-1 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-green-500'
  const large = 'w-full px-3 py-2 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-green-500'

  // One definition of every field, used by both the grid and the form view
  const guaranteeCells = (r: Row, grid: boolean): [string, ReactNode][] => {
    const { f, modes } = CONFIG[r.type]
    const css = (w: string) => (grid ? `${small} ${w}` : large)
    const text = (field: string, w = 'w-28') => <input type="text" value={r.data[field] || ''} onChange={e => set(r, field, e.target.value)} className={css(w)} />
    const date = (field: string) => <input type="date" value={r.data[field] || ''} onChange={e => set(r, field, e.target.value)} className={css('w-28')} />
    return [
      ['Type', <select key="m" value={r.data[f.mode]} onChange={e => set(r, f.mode, Number(e.target.value))} className={css('w-24')}>{modes.map((m, i) => <option key={m} value={i}>{m}</option>)}</select>],
      [r.type === 'TBG' ? 'TBG / Payment Ref No' : `${r.type} No`, text(noField(r))],
      [grid ? 'Bank / Receipt No' : isDeposit(r) ? 'Receipt No' : 'Issuing Bank', text(isDeposit(r) ? f.receipt : f.bank)],
      ...(r.type === 'TBG' ? [['Tendered Value', <input key="t" readOnly value={money(r.tendered)} className={`${css('w-28')} bg-gray-100`} />] as [string, ReactNode]] : []),
      ['Currency', <select key="c" value={r.data[f.currency] || 'AED'} onChange={e => set(r, f.currency, e.target.value)} className={css('w-20')}>{['AED', 'EUR', 'USD'].map(c => <option key={c}>{c}</option>)}</select>],
      ['Value', <NumericInput key="v" value={r.data[f.value]} onChange={v => set(r, f.value, v)} className={css('w-28')} />],
      [`${r.type} Date`, date(f.date)],
      ['Submitted', date(f.submitted)],
      ['Expiry Date', date(f.expiry)],
      ['Extension Dates', <ExtensionDates key="e" dates={r.data[f.ext] || []} onChange={d => set(r, f.ext, d)} />],
      ['DEWA Release', date(f.dewa)],
      ['Bank Release', date(f.bankRelease)],
      ['Status', <GuaranteeStatus key="s" saved={r.saved[f.status]} value={r.data[f.status]} onChange={v => set(r, f.status, v)} />],
      ...(r.type === 'TBG' ? [['ENBD Ref', text('dewa_enbd_ref')] as [string, ReactNode]] : []),
      ['Remarks', text('remarks', 'w-40')],
    ]
  }

  const cgCells = (r: Row, grid: boolean): [string, ReactNode][] => {
    const cg = r.cg || {}
    const css = (w: string) => `${grid ? `${small} ${w}` : large} disabled:bg-gray-100`
    const field = (name: string, type = 'text') => <input type={type} disabled={!r.cg} value={cg[name] || ''} onChange={e => setCg(r, name, e.target.value)} className={css('w-28')} />
    return [
      ['CG No', field('cg_no')],
      ['CG Date', field('cg_date', 'date')],
      ['CG Bank', field('issuing_bank')],
      ['CG Expiry', field('expiry_date', 'date')],
      ['CG Status', <select key="s" disabled={!r.cg} value={cg.pending_status || 'NOT Issued'} onChange={e => setCg(r, 'pending_status', e.target.value)} className={css('w-36')}>{GUARANTEE_STATUSES.map(s => <option key={s}>{s}</option>)}</select>],
      ['CG Remarks', field('remarks')],
    ]
  }

  const addCg = (r: Row) => (
    <button
      type="button"
      disabled={!numberOf(r.type, r.data)}
      title={numberOf(r.type, r.data) ? '' : 'Enter the guarantee number first'}
      onClick={() => change(r.key, { cg: { pending_status: 'NOT Issued' } })}
      className="text-xs px-3 py-1 bg-green-100 text-green-700 font-semibold rounded hover:bg-green-200 disabled:opacity-40 whitespace-nowrap"
    >
      + Add CG
    </button>
  )

  const grid = (type: GType) => {
    const list = visible(type)
    const { title, head, text, page, f } = CONFIG[type]
    const blank: Row = { key: '', type, refDoc: '', company: '', saved: {}, data: {}, savedCg: null, cg: null }
    const th = 'px-2 py-2 text-left text-xs font-medium text-gray-700 uppercase whitespace-nowrap'
    return (
      <div key={type} className="bg-white rounded-lg shadow p-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className={`text-md font-semibold ${text}`}>{title} ({list.length})</h3>
          <button onClick={() => setCollapsed(c => ({ ...c, [type]: !c[type] }))} className="text-xs px-2 py-1 border rounded hover:bg-gray-100">{collapsed[type] ? 'Expand' : 'Minimise'}</button>
        </div>
        {!collapsed[type] && (
          <>
            <div className="overflow-x-auto border border-gray-200 rounded-md">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className={head}>
                  <tr>
                    <th className={th}>{type === 'TBG' ? 'Tender No' : 'PO No'}</th>
                    <th className={th}>Company</th>
                    {guaranteeCells(blank, true).map(([h]) => <th key={h} className={th}>{h}</th>)}
                    <th className={th}>Edit</th>
                    {cgCells(blank, true).map(([h]) => <th key={h} className={th}>{h}</th>)}
                    <th className={th}>CG Action</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {list.length === 0 && <tr><td colSpan={25} className="px-3 py-6 text-center text-gray-500">No {type} with this status.</td></tr>}
                  {list.map(r => (
                    <tr key={r.key} className={`align-top ${isDirty(r) ? 'bg-yellow-50' : 'hover:bg-gray-50'}`}>
                      <td className="px-2 py-2 font-medium text-gray-700 whitespace-nowrap">{r.refDoc}</td>
                      <td className="px-2 py-2 text-xs text-gray-600">{r.company}</td>
                      {guaranteeCells(r, true).map(([h, cell], i) => <td key={i} className="px-2 py-2">{cell}</td>)}
                      <td className="px-2 py-2 border-r-2 border-gray-200"><Link href={`/dashboard/${page}/${r.data[f.id]}`} className="text-blue-600 hover:underline text-xs">Edit</Link></td>
                      {cgCells(r, true).map(([h, cell]) => <td key={h} className="px-2 py-2">{cell}</td>)}
                      <td className="px-2 py-2">{r.cg?.cg_id ? <Link href={`/dashboard/counter_guarantee/${r.cg.cg_id}`} className="text-blue-600 hover:underline text-xs">Edit CG</Link> : !r.cg && addCg(r)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end mt-3">
              <button onClick={() => save(list)} disabled={saving || !list.some(isDirty)} className="px-6 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50">{saving ? 'Saving...' : `Save ${type} changes`}</button>
            </div>
          </>
        )}
      </div>
    )
  }

  const form = (r: Row) => (
    <div key={r.key} className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
      <div className="flex items-center gap-3 mb-4 pb-2 border-b">
        <h2 className={`text-xl font-bold ${CONFIG[r.type].text}`}>{r.type}</h2>
        <span className="text-sm font-medium text-gray-500 px-3 py-1 bg-gray-100 rounded">{r.refDoc} {r.company && `- ${r.company}`}</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4 mb-6">
        {guaranteeCells(r, false).map(([label, cell], i) => <div key={i}><label className="block text-xs font-medium text-gray-700 mb-1">{label}</label>{cell}</div>)}
      </div>
      <div className="bg-gray-50 p-4 rounded border border-gray-200 mb-4">
        <div className="flex justify-between items-center mb-3">
          <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wider">Counter Guarantee for {r.type} {numberOf(r.type, r.data) || '(no number yet)'}</h3>
          {!r.cg && addCg(r)}
        </div>
        {r.cg
          ? <div className="grid grid-cols-1 md:grid-cols-3 gap-4">{cgCells(r, false).map(([label, cell]) => <div key={label}><label className="block text-xs font-medium text-gray-700 mb-1">{label}</label>{cell}</div>)}</div>
          : <p className="text-sm text-gray-500 italic">No Counter Guarantee attached.</p>}
      </div>
      <div className="flex justify-end">
        <button onClick={() => save([r])} disabled={saving || !isDirty(r)} className="px-6 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50">{saving ? 'Saving...' : 'Save This Guarantee'}</button>
      </div>
    </div>
  )

  const createLink = (type: GType) =>
    type === 'TBG' ? '/dashboard/tendering_company_details/create' : `/dashboard/${CONFIG[type].page}/create${orderId ? `?order_id=${orderId}` : ''}`

  const select = 'w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500'

  return (
    <div className="p-4">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Guarantees Dashboard</h1>
        <div className="relative">
          <button onClick={() => setMenuOpen(o => !o)} className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition font-medium">+ Create</button>
          {menuOpen && (
            <div className="absolute right-0 mt-1 w-56 bg-white border border-gray-200 rounded-md shadow-lg z-50">
              {[['Create PBG', createLink('PBG')], ['Create MPG', createLink('MPG')], ['Create Counter Guarantee', '/dashboard/counter_guarantee/create']].map(([label, href]) => (
                <Link key={label} href={href} className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">{label}</Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow p-4 mb-4 flex flex-col md:flex-row gap-6">
        <div className="flex-1 max-w-sm">
          <label className="block text-sm font-medium text-gray-700 mb-1">View By:</label>
          <select value={viewMode} onChange={e => setViewMode(e.target.value as ViewMode)} className={select}>
            <option value="guarantees">List by Guarantees (Grid View)</option>
            <option value="po_tender">List by PO / Tender Number (Form View)</option>
          </select>
        </div>
        {viewMode === 'guarantees' ? (
          <div className="flex-1 max-w-sm">
            <label className="block text-sm font-medium text-gray-700 mb-1">Filter by Status:</label>
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={select}>
              <option value="All">All Statuses</option>
              {GUARANTEE_STATUSES.map(s => <option key={s}>{s}</option>)}
            </select>
          </div>
        ) : (
          <>
            <div className="flex-1 max-w-sm">
              <label className="block text-sm font-medium text-gray-700 mb-1">Select Tender</label>
              <select value={tenderId} onChange={e => selectTender(e.target.value)} className={select}>
                <option value="">-- All Tenders --</option>
                {tenders.map(t => <option key={t.tender_id} value={t.tender_id}>{t.tender_no}</option>)}
              </select>
            </div>
            <div className="flex-1 max-w-sm">
              <label className="block text-sm font-medium text-gray-700 mb-1">Select PO</label>
              <select value={orderId} onChange={e => selectOrder(e.target.value)} className={select}>
                <option value="">-- Select PO --</option>
                {orders.filter(o => tenderId === '' || o.tender_id === tenderId).map(o => <option key={o.order_id} value={o.order_id}>{o.po_number}</option>)}
              </select>
            </div>
          </>
        )}
      </div>

      {error && <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-md whitespace-pre-line">{error}</div>}

      {viewMode === 'guarantees' ? (
        <div className="space-y-6">{TYPES.map(grid)}</div>
      ) : tenderId === '' && orderId === '' ? (
        <p className="text-gray-500">Select a tender or PO to see its guarantees.</p>
      ) : (
        <div className="space-y-6">
          {TYPES.filter(t => t === 'TBG' || orderId !== '').map(t => {
            const list = visible(t)
            return (
              <Fragment key={t}>
                {list.map(form)}
                {list.length === 0 && (
                  <div className="bg-gray-50 border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
                    <p className="text-sm text-gray-500 mb-4">No {t} found for this {t === 'TBG' ? 'tender' : 'PO'}.</p>
                    <Link href={createLink(t)} className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm font-medium">+ Create {t}</Link>
                  </div>
                )}
              </Fragment>
            )
          })}
        </div>
      )}
    </div>
  )
}
