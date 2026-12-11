// FastAPI returns `detail` as a string or, for validation errors, a list of objects.
export const errorText = async (res: Response, fallback: string): Promise<string> => {
  const body = await res.json().catch(() => null)
  const d = body?.detail
  if (typeof d === 'string') return d
  if (Array.isArray(d)) return d.map(e => `${(e.loc || []).slice(1).join('.')}: ${e.msg}`).join('; ')
  return fallback
}
