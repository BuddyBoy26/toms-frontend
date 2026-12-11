'use client'

import { useState } from 'react'
import { buildLdStatement, LdItem, ldTotals } from '@/utils/ldStatement'
import { downloadCsv, downloadPdf, money } from '@/utils/reportExport'

interface Props {
  poNumber: string
  items: LdItem[]
  onRecalculate: () => void
}

export default function LdSummary({ poNumber, items, onRecalculate }: Props) {
  const [busy, setBusy] = useState(false)
  const rows = items.flatMap(i => Object.entries(ldTotals(i.lots)).map(([currency, t]) => ({ label: i.label, currency, ...t })))
  const totals = Object.entries(ldTotals(items.flatMap(i => i.lots)))

  const pdf = async () => {
    setBusy(true)
    try {
      await downloadPdf(buildLdStatement(poNumber, items))
    } catch {
      alert('Failed to generate the LD statement. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="bg-white rounded-lg shadow p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="text-lg font-bold text-red-600">LD Charges for PO {poNumber}</h2>
        <div className="flex gap-2 text-sm">
          <button onClick={onRecalculate} title="Replaces LD values typed by hand. Save the lots to keep the result." className="px-3 py-1.5 border border-gray-300 rounded hover:bg-gray-50">Recalculate all LD</button>
          <button onClick={() => downloadCsv(buildLdStatement(poNumber, items))} className="px-3 py-1.5 border border-gray-300 rounded hover:bg-gray-50">Excel (CSV)</button>
          <button onClick={pdf} disabled={busy} className="px-3 py-1.5 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50">{busy ? 'Generating...' : 'LD Statement (PDF)'}</button>
        </div>
      </div>
      <div className="overflow-x-auto border border-gray-200 rounded-md">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-orange-50">
            <tr>{['Item', 'Currency', 'Lot Value', 'Actual LD', 'Max LD', 'Chargeable LD'].map(h => <th key={h} className="px-3 py-2 text-left text-xs font-medium text-gray-700 uppercase">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {rows.map((r, i) => (
              <tr key={i}>
                <td className="px-3 py-2">{r.label}</td><td className="px-3 py-2">{r.currency}</td><td className="px-3 py-2">{money(r.value)}</td>
                <td className="px-3 py-2">{money(r.actual)}</td><td className="px-3 py-2">{money(r.max)}</td><td className="px-3 py-2">{money(r.chargeable)}</td>
              </tr>
            ))}
            {totals.map(([c, t]) => (
              <tr key={c} className="bg-gray-50 font-semibold">
                <td className="px-3 py-2">Total for PO</td><td className="px-3 py-2">{c}</td><td className="px-3 py-2">{money(t.value)}</td>
                <td className="px-3 py-2">{money(t.actual)}</td><td className="px-3 py-2">{money(t.max)}</td><td className="px-3 py-2 text-red-600">{money(t.chargeable)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
