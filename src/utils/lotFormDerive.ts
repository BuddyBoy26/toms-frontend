import { addDays, calcLd, ldAmounts, INSPECTION_NOTICE_DAYS, PAYMENT_TERM_DAYS } from './lotCalculations'

const LD_INPUTS = [
  'item_total_value', 'contractual_delivery_date', 'actual_delivery_date', 'meter_delivery_date', 'delay_by_dewa',
  'other_delay_by_dewa', 'force_majeure', 'force_majeure_days', 'ld_delay_units_or_meters',
]

const money = (v: number) => v.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

// The create / edit forms keep every field as a string
export const deriveLotForm = <T extends object>(prev: T, next: T): T => {
  const before = prev as Record<string, any>
  const form = { ...next } as Record<string, any>
  const changed = (...keys: string[]) => keys.some(k => before[k] !== form[k])
  const show = (ld: Record<string, number | null>) => {
    for (const [k, v] of Object.entries(ld)) form[k] = v === null ? '' : k.endsWith('_amount') ? money(v) : String(v)
  }

  if (changed('contractual_delivery_date')) {
    form.inspection_call_date_tent = addDays(form.contractual_delivery_date, -INSPECTION_NOTICE_DAYS) || ''
  }
  if (changed('actual_delivery_date')) {
    form.contractual_payment_date = addDays(form.actual_delivery_date, PAYMENT_TERM_DAYS) || ''
  }
  if (changed(...LD_INPUTS)) show(calcLd(form as any))
  else if (changed('actual_delay_for_ld')) show(ldAmounts(form.actual_delay_for_ld, form.item_total_value))

  return form as T
}
