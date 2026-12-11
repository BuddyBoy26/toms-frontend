export const GUARANTEE_STATUSES = ['NOT Issued', 'Issued', 'Extended', 'Extension Required', 'To be released', 'Released by DEWA', 'Released']

const COLORS: Record<string, string> = {
  'NOT Issued': 'bg-gray-200 text-gray-700',
  'Issued': 'bg-blue-100 text-blue-800',
  'Extended': 'bg-indigo-100 text-indigo-800',
  'Extension Required': 'bg-red-100 text-red-800',
  'To be released': 'bg-amber-100 text-amber-800',
  'Released by DEWA': 'bg-teal-100 text-teal-800',
  'Released': 'bg-green-100 text-green-800',
}

interface Props {
  saved: string
  value: string
  onChange: (status: string) => void
}

// The API works the status out from the number and dates. "Extension Required" is the only manual choice.
export default function GuaranteeStatus({ saved, value, onChange }: Props) {
  const required = value === 'Extension Required'
  const pending = required !== (saved === 'Extension Required')
  const locked = ['NOT Issued', 'Released', 'Released by DEWA'].includes(saved)
  return (
    <div className="flex flex-col items-start gap-1">
      <span className={`px-2 py-1 rounded text-xs font-semibold whitespace-nowrap ${COLORS[required ? value : saved] || COLORS['NOT Issued']}`}>
        {required ? value : pending ? 'Updates on save' : saved}
      </span>
      {!locked && (
        <label className="flex items-center gap-1 text-xs text-gray-600 whitespace-nowrap">
          <input type="checkbox" checked={required} onChange={e => onChange(e.target.checked ? 'Extension Required' : 'Issued')} />
          Extension required
        </label>
      )}
    </div>
  )
}
