import type { Category, Transaction } from './types'

export interface MonthSummary {
  month: string // YYYY-MM
  income: number
  expenses: number // positivo (valor absoluto das saídas)
  balance: number
}

export function monthOf(date: string): string {
  return date.slice(0, 7)
}

export function summarize(transactions: Transaction[]): { income: number; expenses: number; balance: number } {
  let income = 0
  let expenses = 0
  for (const t of transactions) {
    if (t.amount > 0) income += t.amount
    else expenses += -t.amount
  }
  return { income, expenses, balance: income - expenses }
}

/** Totais por mês, ordenados cronologicamente (pra evolução). */
export function byMonth(transactions: Transaction[]): MonthSummary[] {
  const map = new Map<string, MonthSummary>()
  for (const t of transactions) {
    const month = monthOf(t.date)
    const entry = map.get(month) ?? { month, income: 0, expenses: 0, balance: 0 }
    if (t.amount > 0) entry.income += t.amount
    else entry.expenses += -t.amount
    entry.balance = entry.income - entry.expenses
    map.set(month, entry)
  }
  return [...map.values()].sort((a, b) => a.month.localeCompare(b.month))
}

/** Gastos (saídas) por categoria, do maior pro menor. */
export function expensesByCategory(
  transactions: Transaction[],
): Array<{ category: Category; total: number }> {
  const map = new Map<Category, number>()
  for (const t of transactions) {
    if (t.amount < 0) map.set(t.category, (map.get(t.category) ?? 0) + -t.amount)
  }
  return [...map.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total)
}

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function formatMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  const names = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
  return `${names[m - 1]}/${String(y).slice(2)}`
}
