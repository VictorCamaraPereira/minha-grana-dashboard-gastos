export const CATEGORIES = [
  'Alimentação',
  'Transporte',
  'Moradia',
  'Saúde',
  'Lazer',
  'Assinaturas',
  'Compras',
  'Educação',
  'Renda',
  'Outros',
] as const

export type Category = (typeof CATEGORIES)[number]

export interface Transaction {
  id: string
  /** ISO date: YYYY-MM-DD */
  date: string
  description: string
  /** Positivo = entrada, negativo = saída (em reais) */
  amount: number
  category: Category
  /** true quando veio dos dados fictícios de demonstração */
  isDemo?: boolean
}

export type Goals = Partial<Record<Category, number>>

export interface ParseResult {
  transactions: Omit<Transaction, 'id'>[]
  errors: string[]
  delimiter: ';' | ','
}
