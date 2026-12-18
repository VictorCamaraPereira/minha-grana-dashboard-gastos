import { normalize } from './categorize'
import type { Transaction } from './types'

/**
 * Escapa campo CSV: aspas quando tem ;, " ou quebra de linha (aspas
 * dobrada) e neutraliza fórmula de planilha — descrição começando com
 * =, +, - ou @ ganha um ' na frente pra não executar no Excel/Sheets
 * (o importador desfaz esse ' na volta).
 */
function escapeCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** Valor no formato BR que o próprio importador lê de volta: -486,32 */
function formatAmountBR(amount: number): string {
  return amount.toFixed(2).replace('.', ',')
}

/** YYYY-MM-DD -> DD/MM/YYYY (formato do extrato brasileiro). */
function formatDateBR(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

/**
 * Exporta lançamentos em CSV brasileiro (data;descricao;valor;categoria),
 * ordenados cronologicamente. O arquivo gerado pode ser reimportado pelo
 * próprio dashboard sem perder nada — inclusive a categoria ajustada na mão,
 * que vai na coluna `categoria`. Quem chama decide o recorte (ex.: só os
 * filtrados na tela); aqui só formata o que recebeu.
 */
export function transactionsToCsv(transactions: Transaction[]): string {
  const sorted = [...transactions].sort(
    (a, b) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description),
  )
  const lines = ['data;descricao;valor;categoria']
  for (const t of sorted) {
    lines.push(
      [formatDateBR(t.date), escapeCell(t.description), formatAmountBR(t.amount), escapeCell(t.category)].join(';'),
    )
  }
  return lines.join('\n')
}

/** Nome do arquivo refletindo o filtro ativo: lancamentos-2026-11-alimentacao.csv */
export function exportFileName(filter: { month?: string; category?: string }): string {
  const parts = ['lancamentos']
  parts.push(filter.month && filter.month !== 'todos' ? filter.month : 'todos-os-meses')
  if (filter.category && filter.category !== 'todas') {
    parts.push(normalize(filter.category).replace(/\s+/g, '-'))
  }
  return `${parts.join('-')}.csv`
}
