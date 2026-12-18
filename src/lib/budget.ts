import { expensesByCategory, monthOf } from './aggregate'
import { parseAmount } from './csv'
import { CATEGORIES, type Category, type Goals, type Transaction } from './types'

/** A partir de 80% do limite já acende o alerta amarelo. */
export const BUDGET_WARN_PERCENT = 80

export type BudgetStatus = 'sem-orcamento' | 'ok' | 'atencao' | 'estourado'

export interface CategoryBudget {
  category: Category
  /** Quanto já gastou (saídas) no mês de referência. */
  spent: number
  /** Limite definido, se houver. */
  limit?: number
  /** spent/limit em % (pode passar de 100). undefined sem orçamento. */
  percent?: number
  /** Percentual pra largura da barra, travado em 100. */
  barPercent: number
  /** limit - spent (negativo quando estourou). undefined sem orçamento. */
  remaining?: number
  status: BudgetStatus
}

/** Categorias de gasto — Renda é entrada, não faz sentido ter teto de gasto. */
export const EXPENSE_CATEGORIES = CATEGORIES.filter((c) => c !== 'Renda')

export function budgetForCategory(category: Category, spent: number, limit?: number): CategoryBudget {
  if (limit === undefined || !Number.isFinite(limit) || limit <= 0) {
    return { category, spent, barPercent: 0, status: 'sem-orcamento' }
  }
  const percent = (spent / limit) * 100
  const status: BudgetStatus = spent > limit ? 'estourado' : percent >= BUDGET_WARN_PERCENT ? 'atencao' : 'ok'
  return {
    category,
    spent,
    limit,
    percent,
    barPercent: Math.min(100, percent),
    remaining: limit - spent,
    status,
  }
}

/**
 * Orçamento de TODAS as categorias de gasto (mesmo as sem gasto no mês, pra
 * dar pra definir limite antes de gastar), ordenado: estourado primeiro,
 * depois maior gasto. `transactions` já deve vir recortado no mês de
 * referência — quem chama filtra, aqui só agrega.
 */
export function budgetsByCategory(transactions: Transaction[], goals: Goals): CategoryBudget[] {
  const spent = new Map(expensesByCategory(transactions).map((e) => [e.category, e.total]))
  const rank: Record<BudgetStatus, number> = { estourado: 0, atencao: 1, ok: 2, 'sem-orcamento': 3 }
  return EXPENSE_CATEGORIES.map((category) => budgetForCategory(category, spent.get(category) ?? 0, goals[category]))
    .sort((a, b) => rank[a.status] - rank[b.status] || b.spent - a.spent || a.category.localeCompare(b.category))
}

/**
 * Orçamento é MENSAL: se o filtro tá num mês, é esse mês; se tá em "todos",
 * usa o mês mais recente com lançamento (senão somaria vários meses contra um
 * teto mensal e estouraria à toa). Sem lançamento nenhum, mês atual.
 */
export function resolveBudgetMonth(monthFilter: string, transactions: Transaction[], now = new Date()): string {
  if (monthFilter !== 'todos') return monthFilter
  const latest = transactions.reduce<string | null>(
    (max, t) => (max === null || monthOf(t.date) > max ? monthOf(t.date) : max),
    null,
  )
  return latest ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

/**
 * Lê o limite digitado: aceita 500, 500,00, 1.234,56, R$ 500.
 * Vazio = remover o orçamento (undefined). Inválido ou <= 0 = null (não mexe).
 */
export function parseBudgetInput(raw: string): number | undefined | null {
  if (raw.trim() === '') return undefined
  const value = parseAmount(raw)
  if (value === null || value <= 0) return null
  return Math.round(value * 100) / 100
}
