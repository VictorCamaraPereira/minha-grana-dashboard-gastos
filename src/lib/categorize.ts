import type { Category } from './types'

/** Remove acentos e baixa a caixa pra comparar palavra-chave sem dor de cabeça. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

const RULES: Array<{ category: Category; keywords: string[] }> = [
  {
    category: 'Renda',
    keywords: ['salario', 'pagamento recebido', 'pix recebido', 'freela', 'freelance', 'pro-labore', 'rendimento', 'deposito'],
  },
  {
    category: 'Alimentação',
    keywords: ['mercado', 'supermercado', 'ifood', 'restaurante', 'padaria', 'acougue', 'hortifruti', 'lanchonete', 'pizzaria', 'delivery', 'atacadao', 'carrefour'],
  },
  {
    category: 'Transporte',
    keywords: ['uber', '99app', '99 ', 'gasolina', 'posto', 'combustivel', 'onibus', 'metro', 'estacionamento', 'pedagio', 'oficina'],
  },
  {
    category: 'Moradia',
    keywords: ['aluguel', 'condominio', 'energia', 'enel', 'sabesp', 'agua', 'internet', 'vivo fibra', 'claro residencial', 'iptu'],
  },
  {
    category: 'Saúde',
    keywords: ['farmacia', 'drogaria', 'consulta', 'dentista', 'academia', 'plano de saude', 'laboratorio', 'hospital'],
  },
  {
    category: 'Assinaturas',
    keywords: ['netflix', 'spotify', 'youtube premium', 'amazon prime', 'disney', 'hbo', 'assinatura', 'icloud', 'google one'],
  },
  {
    category: 'Lazer',
    keywords: ['cinema', 'show', 'ingresso', 'viagem', 'hotel', 'bar ', 'cerveja', 'game', 'steam', 'playstation'],
  },
  {
    category: 'Educação',
    keywords: ['curso', 'udemy', 'alura', 'faculdade', 'escola', 'livro', 'mensalidade'],
  },
  {
    category: 'Compras',
    keywords: ['amazon', 'mercado livre', 'shopee', 'magalu', 'loja', 'shopping', 'renner', 'nike'],
  },
]

/**
 * Categoriza pela descrição. Entrada positiva sem palavra-chave vira "Renda"
 * só se parecer salário/pix recebido; senão cai em "Outros" pro usuário ajustar.
 */
export function categorize(description: string, amount: number): Category {
  const text = normalize(description)
  for (const rule of RULES) {
    if (rule.keywords.some((k) => text.includes(normalize(k)))) {
      // "pagamento" de fatura não é renda: só aceita Renda se for entrada
      if (rule.category === 'Renda' && amount <= 0) continue
      return rule.category
    }
  }
  return 'Outros'
}

export function isCategory(value: string): value is Category {
  const valid = [
    'Alimentação', 'Transporte', 'Moradia', 'Saúde', 'Lazer',
    'Assinaturas', 'Compras', 'Educação', 'Renda', 'Outros',
  ]
  return valid.some((c) => normalize(c) === normalize(value))
}

export function toCategory(value: string): Category {
  const valid = [
    'Alimentação', 'Transporte', 'Moradia', 'Saúde', 'Lazer',
    'Assinaturas', 'Compras', 'Educação', 'Renda', 'Outros',
  ] as const
  return valid.find((c) => normalize(c) === normalize(value)) ?? 'Outros'
}
