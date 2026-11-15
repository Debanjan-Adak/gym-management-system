// Build and download a CSV file in the browser. Nothing is sent anywhere.

type Cell = string | number | null | undefined

// A cell starting with = + - @ is read as a formula by spreadsheets; a leading quote makes it plain text.
function escape(cell: Cell) {
  let s = cell === null || cell === undefined ? '' : String(cell)
  if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: Cell[][]) {
  return rows.map((r) => r.map(escape).join(',')).join('\r\n')
}

export function downloadCsv(filename: string, rows: Cell[][]) {
  // BOM so Excel reads rupee signs and accents correctly.
  const blob = new Blob(['﻿', toCsv(rows)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
