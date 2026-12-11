'use client'

import { useEffect, useMemo, useState } from 'react'
import Loader from '@/components/Loader'
import ReportTables from '@/components/ReportTables'
import { GUARANTEE_STATUSES } from '@/components/GuaranteeStatus'
import { downloadCsv, downloadPdf } from '@/utils/reportExport'
import { buildReport, Filters, REPORTS, ReportData, ReportKey } from '@/utils/reports'

const SOURCES: Record<keyof ReportData, string> = {
  orders: 'order_detail', companies: 'company_master', items: 'order_item_detail', lots: 'lot_monitoring', procedures: 'delivery_procedure',
  tbgs: 'tendering_companies', pbgs: 'performance_guarantee', mpgs: 'material_performance_guarantee', tenders: 'tender', discrepancies: 'discrepancy',
}

const select = 'px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500'

export default function ReportsPage() {
  const [data, setData] = useState<ReportData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [key, setKey] = useState<ReportKey>('orders')
  const [filters, setFilters] = useState<Filters>({ year: '', orderId: '', pendingOnly: false, gType: '', status: '' })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const headers = { Authorization: `Bearer ${localStorage.getItem('kkabbas_token')}` }
    Promise.all(Object.entries(SOURCES).map(async ([name, path]) => {
      const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/${path}/`, { headers })
      if (!res.ok) throw new Error(`Failed to load ${path.replace(/_/g, ' ')}`)
      return [name, await res.json()]
    }))
      .then(entries => setData(Object.fromEntries(entries)))
      .catch(e => setError(e.message))
  }, [])

  const config = REPORTS.find(r => r.key === key)!
  const shows = (f: (typeof config.filters)[number]) => config.filters.includes(f)
  const set = (patch: Partial<Filters>) => setFilters(prev => ({ ...prev, ...patch }))

  const report = useMemo(() => {
    if (!data) return null
    // Ignore filters the chosen report does not show
    return buildReport(key, data, {
      year: shows('year') ? filters.year : '',
      orderId: shows('po') ? filters.orderId : '',
      pendingOnly: shows('pendingOnly') && filters.pendingOnly,
      gType: shows('gType') ? filters.gType : '',
      status: shows('status') ? filters.status : '',
    })
  }, [data, key, filters])

  if (error) return <p className="p-4 text-red-600">{error}</p>
  if (!data || !report) return <Loader />

  const dates = key === 'orders' ? data.orders.map(o => o.order_date) : data.lots.map(l => l.actual_delivery_date || l.meter_delivery_date)
  const years = [...new Set(dates.filter(Boolean).map((d: string) => d.slice(0, 4)))].sort().reverse()
  const needsPo = key === 'ld' && filters.orderId === ''
  const empty = !report.sections.some(s => s.rows.length)

  const pdf = async () => {
    setBusy(true)
    try {
      await downloadPdf(report)
    } catch {
      alert('Failed to generate the PDF. Please try again or use Excel (CSV).')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="p-4">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Reports</h1>
        <div className="flex gap-2">
          <button onClick={() => downloadCsv(report)} disabled={empty} className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50">Excel (CSV)</button>
          <button onClick={pdf} disabled={empty || busy} className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50">{busy ? 'Generating...' : 'PDF'}</button>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow p-4 mb-4 flex flex-wrap items-center gap-4">
        <select aria-label="Report" value={key} onChange={e => { setKey(e.target.value as ReportKey); set({ year: '' }) }} className={`${select} font-medium`}>
          {REPORTS.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
        </select>
        {shows('po') && (
          <select aria-label="PO" value={filters.orderId} onChange={e => set({ orderId: e.target.value === '' ? '' : Number(e.target.value) })} className={select}>
            <option value="">{key === 'ld' ? '-- Select PO --' : 'All POs'}</option>
            {data.orders.map(o => <option key={o.order_id} value={o.order_id}>{o.po_number}</option>)}
          </select>
        )}
        {shows('year') && (
          <select aria-label="Year" value={filters.year} onChange={e => set({ year: e.target.value })} className={select}>
            <option value="">{key === 'orders' ? 'All order years' : 'All delivery years'}</option>
            {years.map(y => <option key={y}>{y}</option>)}
          </select>
        )}
        {shows('pendingOnly') && (
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={filters.pendingOnly} onChange={e => set({ pendingOnly: e.target.checked })} />Delivery pending only</label>
        )}
        {shows('gType') && (
          <select aria-label="Guarantee type" value={filters.gType} onChange={e => set({ gType: e.target.value })} className={select}>
            <option value="">TBG, PBG and MPG</option>
            {['TBG', 'PBG', 'MPG'].map(t => <option key={t}>{t}</option>)}
          </select>
        )}
        {shows('status') && (
          <select aria-label="Status" value={filters.status} onChange={e => set({ status: e.target.value })} className={select}>
            <option value="">All statuses</option>
            {GUARANTEE_STATUSES.map(s => <option key={s}>{s}</option>)}
          </select>
        )}
      </div>

      {needsPo ? <p className="text-gray-500">Select a PO to see its LD statement.</p> : <ReportTables report={report} />}
    </div>
  )
}
