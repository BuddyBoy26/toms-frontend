import { generatePDF } from './pdfGenerator'

export interface ReportSection {
  title?: string
  headers: string[]
  rows: string[][]
}

export interface Report {
  title: string
  sections: ReportSection[]
}

export const money = (v: unknown) =>
  (Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const day = (iso: string | null | undefined) => (iso ? iso.split('T')[0].split('-').reverse().join('/') : '-')

const fileName = (title: string) => title.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase()

export const downloadPdf = (report: Report) =>
  generatePDF({
    company: 'KK Abbas',
    reportName: report.title,
    assets: { backgroundImage: 'https://ik.imagekit.io/pritvik/Reports%20-%20generic%20bg.png' },
    components: [
      { type: 'header', style: { wrapper: 'px-0 py-2', title: 'text-3xl font-extrabold tracking-wide text-black center' }, props: { text: report.title.toUpperCase() } },
      ...report.sections.flatMap(s => [
        ...(s.title ? [{ type: 'subheader', props: { text: s.title } }] : []),
        { type: 'table', props: { headers: s.headers, rows: s.rows } },
      ]),
      { type: 'table', props: { headers: ['Report Generated', day(new Date().toISOString())], rows: [] } },
    ],
  }, 'download', `${fileName(report.title)}.pdf`)

export const downloadCsv = (report: Report) => {
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`
  const lines = report.sections.flatMap(s => [
    ...(s.title ? [cell(s.title)] : []),
    s.headers.map(cell).join(','),
    ...s.rows.map(r => r.map(cell).join(',')),
    '',
  ])
  const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${fileName(report.title)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
