'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import CustomTable, { Column } from '@/components/CustomTable'
import Loader from '@/components/Loader'
import { GUARANTEE_STATUSES } from '@/components/GuaranteeStatus'
import { day, money } from '@/utils/reportExport'

const CONFIG = {
  PBG: { prefix: 'pg', date: 'pbg_date', path: 'performance_guarantee', title: 'Performance Guarantees (PBG)' },
  MPG: { prefix: 'mpg', date: 'mpg_date', path: 'material_performance_guarantee', title: 'Material Performance Guarantees (MPG)' },
}

interface Row { id: number; po: string; no: string; currency: string; value: string; date: string; expiry: string; status: string }

const columns: Column<Row>[] = [
  { key: 'po', header: 'PO No.' }, { key: 'no', header: 'Guarantee No.' }, { key: 'currency', header: 'Currency' }, { key: 'value', header: 'Value' },
  { key: 'date', header: 'Date' }, { key: 'expiry', header: 'Current Expiry' }, { key: 'status', header: 'Status' },
]

export default function GuaranteeList({ type }: { type: 'PBG' | 'MPG' }) {
  const { prefix, date, path, title } = CONFIG[type]
  const router = useRouter()
  const [rows, setRows] = useState<Row[]>([])
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const load = (p: string) =>
      fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/${p}/`, { headers: { Authorization: `Bearer ${localStorage.getItem('kkabbas_token')}` } })
        .then(r => { if (!r.ok) throw new Error('Failed to load guarantees'); return r.json() })
    Promise.all([load(path), load('order_detail')])
      .then(([items, orders]) => setRows(items.map((g: any) => ({
        id: g[`${prefix}_id`],
        po: orders.find((o: any) => o.order_id === g.order_id)?.po_number || '',
        no: g[`${prefix}_no`] || '',
        currency: g[`${prefix}_currency`] || '',
        value: money(g[`${prefix}_value`]),
        date: day(g[date]),
        expiry: day([g[`${prefix}_expiry_date`], ...(g[`${prefix}_extension_dates`] || [])].filter(Boolean).sort().pop()),
        status: g.pending_status,
      }))))
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <Loader />

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">{title}</h1>
        <div className="flex gap-2">
          <select value={status} onChange={e => setStatus(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-md">
            <option value="">All Statuses</option>
            {GUARANTEE_STATUSES.map(s => <option key={s}>{s}</option>)}
          </select>
          <button onClick={() => router.push(`/dashboard/${path}/create`)} className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition">+ Create</button>
        </div>
      </div>
      {error ? <p className="text-red-600">{error}</p> : (
        <CustomTable data={rows.filter(r => !status || r.status === status)} columns={columns} idField="id" linkPrefix={`/dashboard/${path}`} />
      )}
    </div>
  )
}
