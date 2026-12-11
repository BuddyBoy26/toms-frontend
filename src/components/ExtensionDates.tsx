'use client'

import { useState } from 'react'
import { day } from '@/utils/reportExport'

export default function ExtensionDates({ dates, onChange }: { dates: string[]; onChange: (dates: string[]) => void }) {
  const [date, setDate] = useState('')
  return (
    <div className="space-y-1">
      <div className="flex gap-1">
        <input type="date" value={date} onChange={e => setDate(e.target.value)} className="px-2 py-1 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-green-500" />
        <button type="button" disabled={!date} onClick={() => { onChange([...dates, date].sort()); setDate('') }} className="px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-40">Add</button>
      </div>
      {dates.map((d, i) => (
        <div key={i} className="flex items-center gap-2 text-xs text-gray-700">
          {day(d)}
          <button type="button" onClick={() => onChange(dates.filter((_, x) => x !== i))} className="text-red-600 hover:text-red-800">Remove</button>
        </div>
      ))}
    </div>
  )
}
