import { LdFields, withLd } from './lotCalculations'
import { day, money, Report } from './reportExport'

export type LdLot = LdFields & { item_lot_no: string | null; quantity: number; currency: string }
export interface LdItem { label: string; lots: LdLot[] }

export const ldTotals = (lots: LdLot[]) => {
  const totals: Record<string, { value: number; actual: number; max: number; chargeable: number }> = {}
  for (const lot of lots.map(withLd)) {
    const t = (totals[lot.currency] ??= { value: 0, actual: 0, max: 0, chargeable: 0 })
    t.value += Number(lot.item_total_value) || 0
    t.actual += Number(lot.actual_ld_amount) || 0
    t.max += Number(lot.max_ld_amount) || 0
    t.chargeable += Number(lot.chargeable_ld_amount) || 0
  }
  return totals
}

export const buildLdStatement = (poNumber: string, items: LdItem[]): Report => ({
  title: `LD Statement - PO ${poNumber}`,
  sections: [
    ...items.filter(i => i.lots.length).map(item => ({
      title: item.label,
      headers: ['Lot', 'Qty', 'Lot Value', 'Contractual Delivery', 'Actual Delivery', 'Total Delay', 'DEWA Delay', 'Force Majeure', 'LD Days', 'LD Amount', 'Max LD (10%)', 'Chargeable LD'],
      rows: item.lots.map(withLd).map(l => {
        const accessories = Number(l.ld_delay_units_or_meters) === 1
        return [
          l.item_lot_no || '-',
          String(Number(l.quantity) || 0),
          `${l.currency} ${money(l.item_total_value)}`,
          day(l.contractual_delivery_date),
          day(accessories ? l.meter_delivery_date : l.actual_delivery_date),
          String((accessories ? l.accessories_delay_days : l.main_units_delay_days) ?? 0),
          String((Number(l.delay_by_dewa) || 0) + (Number(l.other_delay_by_dewa) || 0)),
          String(Number(l.force_majeure) === 1 ? l.force_majeure_days ?? 0 : 0),
          String(l.actual_delay_for_ld ?? 0),
          money(l.actual_ld_amount),
          money(l.max_ld_amount),
          money(l.chargeable_ld_amount),
        ]
      }),
    })),
    {
      title: 'Total for PO',
      headers: ['Currency', 'Lot Value', 'LD Amount', 'Max LD (10%)', 'Chargeable LD'],
      rows: Object.entries(ldTotals(items.flatMap(i => i.lots))).map(([c, t]) => [c, money(t.value), money(t.actual), money(t.max), money(t.chargeable)]),
    },
  ],
})
