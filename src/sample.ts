import { detect, type Source } from './data'
function sample(name: string, customer: string, rows: string[][]): Source {
  const sheets = [{ name: 'Gabbro', rows: rows.map((cells, i) => ({ n: i + 1, cells })) }]
  const id = crypto.randomUUID()
  return { id, name, customer, sheets, columns: detect(sheets), fingerprint: id }
}
export function samples() {
  return [
    sample('Clearing — Gabbro.xlsx', '', [
      ['Gabbro • Port dispatches'],
      ['Date', 'Ticket no.', 'Truck No.', 'Net weight (kg)', 'Material'],
      ...[
        '27654',
        '45821',
        '83560',
        '34718',
        '45821',
        '63579',
        '75128',
        '87432',
        '65421',
        '27654',
        '46782',
        '78321',
      ].map((p, i) => [
        i < 7 ? '2026-06-16' : '2026-06-17',
        'WB-' + (4151 + i),
        p,
        String([26850, 31250, 32780, 28400, 29500, 26800, 31500, 28900, 32400, 27850, 26400, 32800][i]),
        i % 3 === 1 ? 'Gabbro 10 mm' : 'Gabbro 20 mm',
      ]),
    ]),
    sample('Palm Trading.xlsx', 'Palm Trading', [
      ['Vehicle No', 'Delivery note', 'Qty (MT)'],
      ['27-654', 'WB4151', '26.85'],
      ['83560', 'WB4153', '32.78'],
      ['45821', 'WB4155', '29.5'],
      ['87432', 'WB4158', '28.90'],
      ['46 782', 'WB4161', '26.4'],
    ]),
    sample('Dune Materials.xlsx', 'Dune Materials', [
      ['Gabbro receipts'],
      ['Delivery date', 'Plate #', 'Weight (t)'],
      ['16/06/2026', '34 718', '28.4'],
      ['16/06/2026', '63579', '26.8'],
      ['17/06/2026', '65421', '32.4'],
      ['17/06/2026', '27654', '27.85'],
    ]),
    sample('Gulf Stone.xlsx', 'Gulf Stone', [
      ['Vehicle', 'Net Weight (t)'],
      ['75128', '31.5'],
      ['45821', ''],
      ['78321', '32.8'],
    ]),
  ]
}
