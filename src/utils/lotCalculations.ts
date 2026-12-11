export const LD_RATE_PER_WEEK = 0.0125
export const LD_CAP = 0.1
export const PAYMENT_TERM_DAYS = 90
export const INSPECTION_NOTICE_DAYS = 75

const DAY = 86400000

export const addDays = (iso: string | null | undefined, days: number): string | null => {
  const t = Date.parse(iso || '')
  return isNaN(t) ? null : new Date(t + days * DAY).toISOString().split('T')[0]
}

const daysLate = (due: string | null, actual: string | null): number | null => {
  const a = Date.parse(due || ''), b = Date.parse(actual || '')
  return isNaN(a) || isNaN(b) ? null : Math.max(0, Math.round((b - a) / DAY))
}

const n = (v: unknown) => Number(String(v ?? '').replace(/,/g, '')) || 0

export interface LdFields {
  contractual_delivery_date: string | null
  actual_delivery_date: string | null
  meter_delivery_date: string | null
  item_total_value: number
  delay_by_dewa: number | null
  other_delay_by_dewa: number | null
  force_majeure: number | null
  force_majeure_days: number | null
  ld_delay_units_or_meters: number | null
  main_units_delay_days: number | null
  accessories_delay_days: number | null
  ld_delay_units: number | null
  ld_delay_meters: number | null
  actual_delay_for_ld: number | null
  actual_ld_amount: number | null
  max_ld_amount: number | null
  chargeable_ld_amount: number | null
}

export const ldAmounts = (delayDays: unknown, lotValue: unknown) => {
  const days = n(delayDays), value = n(lotValue)
  const actual = (days / 7) * LD_RATE_PER_WEEK * value
  const max = days > 0 ? LD_CAP * value : 0
  return { actual_ld_amount: actual, max_ld_amount: max, chargeable_ld_amount: Math.min(actual, max) }
}

// DEWA and force majeure days are not chargeable, so both come off the delay.
export const calcLd = (lot: LdFields) => {
  const main = daysLate(lot.contractual_delivery_date, lot.actual_delivery_date)
  const accessories = daysLate(lot.contractual_delivery_date, lot.meter_delivery_date)
  const excused = n(lot.delay_by_dewa) + n(lot.other_delay_by_dewa)
  const units = Math.max(0, (main ?? 0) - excused)
  const meters = Math.max(0, (accessories ?? 0) - excused)
  const base = n(lot.ld_delay_units_or_meters) === 1 ? meters : units
  const delay = Math.max(0, base - (n(lot.force_majeure) === 1 ? n(lot.force_majeure_days) : 0))
  return {
    main_units_delay_days: main,
    accessories_delay_days: accessories,
    ld_delay_units: units,
    ld_delay_meters: meters,
    actual_delay_for_ld: delay,
    ...ldAmounts(delay, lot.item_total_value),
  }
}

// Lots saved before unit delay was calculated get their LD filled in; a delay typed by hand is kept.
export const withLd = <T extends LdFields>(lot: T): T => {
  const delivered = lot.actual_delivery_date || lot.meter_delivery_date
  const typedByHand = n(lot.force_majeure) !== 1 && n(lot.actual_delay_for_ld) > 0
  if (!lot.contractual_delivery_date || !delivered || lot.main_units_delay_days !== null || typedByHand) return lot
  return { ...lot, ...calcLd(lot) }
}
