'use client'

import { useRouter } from 'next/navigation'
import { ReactNode, useEffect, useState } from 'react'
import Loader from '@/components/Loader'
import { GUARANTEE_STATUSES } from '@/components/GuaranteeStatus'
import { errorText } from '@/utils/apiError'

const input = 'w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500'

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
    {children}
  </div>
)

export default function CounterGuaranteeForm({ id }: { id?: string }) {
  const router = useRouter()
  const API = process.env.NEXT_PUBLIC_BACKEND_API_URL
  const [form, setForm] = useState<Record<string, any>>({ guarantee_type: 'PBG', pending_status: 'NOT Issued' })
  const [numbers, setNumbers] = useState<Record<string, string[]>>({ TBG: [], PBG: [], MPG: [] })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = (field: string, value: string) => setForm(prev => ({ ...prev, [field]: value || null }))

  useEffect(() => {
    const load = async (path: string) => {
      const res = await fetch(`${API}/${path}`, { headers: { Authorization: `Bearer ${localStorage.getItem('kkabbas_token')}` } })
      if (!res.ok) throw new Error(await errorText(res, 'Failed to load data'))
      return res.json()
    }
    Promise.all([
      load('tendering_companies/'), load('performance_guarantee/'), load('material_performance_guarantee/'),
      id ? load(`counter_guarantee/${id}`) : null,
    ])
      .then(([tcs, pbgs, mpgs, cg]) => {
        setNumbers({
          TBG: tcs.map((t: any) => (t.tbg_credit_card_option === 1 ? t.credit_card_payment_ref : t.tbg_no)).filter(Boolean),
          PBG: pbgs.map((p: any) => p.pg_no).filter(Boolean),
          MPG: mpgs.map((m: any) => m.mpg_no).filter(Boolean),
        })
        const query = new URLSearchParams(window.location.search)
        if (cg) setForm(cg)
        else if (query.get('type')) setForm(prev => ({ ...prev, guarantee_type: query.get('type'), guarantee_ref_number: query.get('ref') }))
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [API, id])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaving(true)
    try {
      const res = await fetch(`${API}/counter_guarantee/${id || ''}`, {
        method: id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('kkabbas_token')}` },
        body: JSON.stringify(form),
      })
      if (!res.ok) throw new Error(await errorText(res, 'Failed to save Counter Guarantee'))
      router.push('/dashboard/guarantees')
    } catch (err: any) {
      setError(err.message || 'An error occurred while saving.')
      setSaving(false)
    }
  }

  if (loading) return <Loader />

  const options = [...new Set([form.guarantee_ref_number, ...numbers[form.guarantee_type]].filter(Boolean))]

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-4">
      <h1 className="text-2xl font-bold">{id ? 'Edit' : 'Create'} Counter Guarantee</h1>
      {error && <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-md">{error}</div>}
      <form
        onKeyDown={e => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault() }}
        onSubmit={handleSubmit}
        className="space-y-6"
      >
        <div className="bg-white rounded-lg border border-gray-200 p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Guarantee Type *">
            <select value={form.guarantee_type} onChange={e => setForm(prev => ({ ...prev, guarantee_type: e.target.value, guarantee_ref_number: null }))} className={input} required>
              <option value="TBG">Tender Bond Guarantee (TBG)</option>
              <option value="PBG">Performance Bond Guarantee (PBG)</option>
              <option value="MPG">Material Performance Guarantee (MPG)</option>
            </select>
          </Field>
          <Field label={`For ${form.guarantee_type} Number *`}>
            <select value={form.guarantee_ref_number || ''} onChange={e => set('guarantee_ref_number', e.target.value)} className={input} required>
              <option value="">-- Select --</option>
              {options.map(n => <option key={n}>{n}</option>)}
            </select>
          </Field>
          <Field label="CG Number"><input type="text" value={form.cg_no || ''} onChange={e => set('cg_no', e.target.value)} className={input} /></Field>
          <Field label="Issuing Bank"><input type="text" value={form.issuing_bank || ''} onChange={e => set('issuing_bank', e.target.value)} className={input} /></Field>
          <Field label="CG Date"><input type="date" value={form.cg_date || ''} onChange={e => set('cg_date', e.target.value)} className={input} /></Field>
          <Field label="Expiry Date"><input type="date" value={form.expiry_date || ''} onChange={e => set('expiry_date', e.target.value)} className={input} /></Field>
          <Field label="Status">
            <select value={form.pending_status} onChange={e => set('pending_status', e.target.value)} className={input}>
              {GUARANTEE_STATUSES.map(s => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Remarks"><textarea value={form.remarks || ''} onChange={e => set('remarks', e.target.value)} rows={2} className={input} /></Field>
        </div>
        <div className="flex justify-end gap-3">
          <button type="button" onClick={() => router.push('/dashboard/guarantees')} className="px-6 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 transition">Cancel</button>
          <button type="submit" disabled={saving} className="px-6 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition disabled:opacity-50">{saving ? 'Saving...' : id ? 'Update Counter Guarantee' : 'Create Counter Guarantee'}</button>
        </div>
      </form>
    </div>
  )
}
