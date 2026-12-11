import { Report } from '@/utils/reportExport'

export default function ReportTables({ report }: { report: Report }) {
  return (
    <div className="space-y-6">
      {report.sections.map((s, i) => (
        <div key={i}>
          {s.title && <h3 className="text-md font-semibold text-gray-800 mb-2">{s.title}</h3>}
          <div className="overflow-x-auto border border-gray-200 rounded-md">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>{s.headers.map(h => <th key={h} className="px-3 py-2 text-left text-xs font-medium text-gray-600 uppercase whitespace-nowrap">{h}</th>)}</tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {s.rows.length === 0 && <tr><td colSpan={s.headers.length} className="px-3 py-4 text-center text-gray-500">No records</td></tr>}
                {s.rows.map((r, ri) => (
                  <tr key={ri} className={`hover:bg-gray-50 ${r[0] === 'Total' ? 'font-semibold bg-gray-50' : ''}`}>
                    {r.map((c, ci) => <td key={ci} className="px-3 py-2 whitespace-nowrap text-gray-800">{c}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  )
}
