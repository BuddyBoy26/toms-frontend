'use client'

import { useRouter } from 'next/navigation'
import { ReactNode, useEffect, useState } from 'react'
import Loader from '@/components/Loader'
import NumericInput from '@/components/NumericInput'
import ExtensionDates from '@/components/ExtensionDates'
import GuaranteeStatus from '@/components/GuaranteeStatus'
import { errorText } from '@/utils/apiError'
import { triggerReminders } from '@/utils/reminderTrigger'

const CONFIG = {
  PBG: { prefix: 'pg', date: 'pbg_date', endpoint: 'performance_guarantee', title: 'Performance Guarantee' },
  MPG: { prefix: 'mpg', date: 'mpg_date', endpoint: 'material_performance_guarantee', title: 'Material Performance Guarantee' },
} as const

const input = 'w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500'

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
    {children}
  </div>
)

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="bg-white rounded-lg border border-gray-200 p-4">
    <h2 className="text-lg font-semibold mb-3">{title}</h2>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">{children}</div>
  </div>
)

export default function GuaranteeForm({ type, id }: { type: 'PBG' | 'MPG'; id?: string }) {
  const { prefix, date, endpoint, title } = CONFIG[type]
  const router = useRouter()
  const API = process.env.NEXT_PUBLIC_BACKEND_API_URL
  const k = (name: string) => `${prefix}_${name}`

  const [orders, setOrders] = useState<any[]>([])
  const [tcs, setTcs] = useState<any[]>([])
  const [form, setForm] = useState<Record<string, any>>({ [k('bank_or_deposit')]: 0, pending_status: 'NOT Issued' })
  const [savedStatus, setSavedStatus] = useState('NOT Issued')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = (field: string, value: any) => setForm(prev => ({ ...prev, [field]: value === '' ? null : value }))

  const tenderingCurrency = (orderId: number, orderList = orders, tcList = tcs) => {
    const o = orderList.find(x => x.order_id === orderId)
    const tc = tcList.find(x => x.tender_id === o?.tender_id && x.company_id === o?.company_id)
    return tc?.tendering_currency || o?.currency || 'AED'
  }

  useEffect(() => {
    const load = async (path: string) => {
      const res = await fetch(`${API}/${path}`, { headers: { Authorization: `Bearer ${localStorage.getItem('kkabbas_token')}` } })
      if (!res.ok) throw new Error(await errorText(res, 'Failed to load data'))
      return res.json()
    }
    Promise.all([load('order_detail/'), load('tendering_companies/'), id ? load(`${endpoint}/${id}`) : null])
      .then(([o, t, g]) => {
        setOrders(o)
        setTcs(t)
        if (g) {
          setForm(g)
          setSavedStatus(g.pending_status)
        } else {
          const orderId = Number(new URLSearchParams(window.location.search).get('order_id'))
          if (orderId) setForm(prev => ({ ...prev, order_id: orderId, [k('currency')]: tenderingCurrency(orderId, o, t) }))
        }
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [API, id])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaving(true)
    try {
      const deposit = form[k('bank_or_deposit')] === 1
      const res = await fetch(`${API}/${endpoint}/${id || ''}`, {
        method: id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('kkabbas_token')}` },
        body: JSON.stringify({ ...form, [k(deposit ? 'issuing_bank' : 'deposit_receipt_no')]: null }),
      })
      if (!res.ok) throw new Error(await errorText(res, `Failed to save ${type}`))
      triggerReminders(endpoint)
      router.push('/dashboard/guarantees')
    } catch (err: any) {
      setError(err.message || 'An error occurred while saving.')
      setSaving(false)
    }
  }

  if (loading) return <Loader />

  const text = (field: string) => <input type="text" value={form[field] || ''} onChange={e => set(field, e.target.value)} className={input} />
  const dateInput = (field: string) => <input type="date" value={form[field] || ''} onChange={e => set(field, e.target.value)} className={input} />
  const isDeposit = form[k('bank_or_deposit')] === 1

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-4">
      <h1 className="text-2xl font-bold">{id ? 'Edit' : 'Create'} {title}</h1>
      {error && <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-md">{error}</div>}

      <form
        onKeyDown={e => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault() }}
        onSubmit={handleSubmit}
        className="space-y-6"
      >
        <Card title="Guarantee Details">
          <Field label="Purchase Order (PO) *">
            <select
              value={form.order_id || ''}
              onChange={e => {
                const orderId = Number(e.target.value)
                setForm(prev => ({ ...prev, order_id: orderId || null, ...(id || !orderId ? {} : { [k('currency')]: tenderingCurrency(orderId) }) }))
              }}
              className={input}
              required
            >
              <option value="">-- Select PO --</option>
              {orders.map(o => <option key={o.order_id} value={o.order_id}>{o.po_number} - {o.order_description}</option>)}
            </select>
          </Field>
          <Field label={`${type} Number`}>{text(k('no'))}</Field>
          <Field label={`${type} Date`}>{dateInput(date)}</Field>
          <Field label="Type">
            <select value={form[k('bank_or_deposit')]} onChange={e => set(k('bank_or_deposit'), Number(e.target.value))} className={input}>
              <option value={0}>Bank Guarantee</option>
              <option value={1}>Deposit</option>
            </select>
          </Field>
          <Field label={isDeposit ? 'Deposit Receipt No' : 'Issuing Bank'}>{text(k(isDeposit ? 'deposit_receipt_no' : 'issuing_bank'))}</Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Currency">
              <select value={form[k('currency')] || 'AED'} onChange={e => set(k('currency'), e.target.value)} className={input}>
                {['AED', 'EUR', 'USD'].map(c => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <div className="col-span-2">
              <Field label={`${type} Value`}><NumericInput value={form[k('value')] ?? null} onChange={v => set(k('value'), v)} className={input} /></Field>
            </div>
          </div>
        </Card>

        <Card title="Dates & Status">
          <Field label="Submitted Date">{dateInput(k('submitted_date'))}</Field>
          <Field label="Expiry Date">{dateInput(k('expiry_date'))}</Field>
          <Field label="Extension Dates (new expiry)">
            <ExtensionDates dates={form[k('extension_dates')] || []} onChange={d => set(k('extension_dates'), d)} />
          </Field>
          <Field label="DEWA Release Date">{dateInput(k('release_date_dewa'))}</Field>
          <Field label="Bank Release Date">{dateInput(k('release_date_bank'))}</Field>
          <Field label="Status (automatic)">
            <GuaranteeStatus saved={savedStatus} value={form.pending_status} onChange={v => set('pending_status', v)} />
          </Field>
          <div className="md:col-span-3">
            <Field label="Remarks">
              <textarea value={form.remarks || ''} onChange={e => set('remarks', e.target.value)} rows={2} className={input} />
            </Field>
          </div>
        </Card>

        <div className="flex justify-end gap-3">
          <button type="button" onClick={() => router.push('/dashboard/guarantees')} className="px-6 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 transition">Cancel</button>
          <button type="submit" disabled={saving} className="px-6 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition disabled:opacity-50">{saving ? 'Saving...' : id ? `Update ${type}` : `Create ${type}`}</button>
        </div>
      </form>
    </div>
  )
}
