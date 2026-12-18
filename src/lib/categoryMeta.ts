import type { Category } from './types'

/**
 * Identidade visual de cada categoria: cor principal, cor do gradiente e ícone.
 * Fica separado da lógica pra gráfico, orçamento e tabela usarem a MESMA paleta.
 * Paleta quente e saturada, pensada pro tema claro (legível em chip, donut e barra).
 */
export const CATEGORY_META: Record<Category, { color: string; color2: string; icon: string }> = {
  Alimentação: { color: '#ea7a1f', color2: '#fb923c', icon: '🛒' },
  Transporte: { color: '#0284c7', color2: '#38bdf8', icon: '🚗' },
  Moradia: { color: '#7c3aed', color2: '#a78bfa', icon: '🏠' },
  Saúde: { color: '#0d9488', color2: '#2dd4bf', icon: '💊' },
  Lazer: { color: '#db2777', color2: '#f472b6', icon: '🎬' },
  Assinaturas: { color: '#4f46e5', color2: '#818cf8', icon: '📺' },
  Compras: { color: '#dc4a3a', color2: '#fb7185', icon: '🛍️' },
  Educação: { color: '#65a30d', color2: '#a3e635', icon: '📚' },
  Renda: { color: '#00a651', color2: '#4ade80', icon: '💸' },
  Outros: { color: '#64748b', color2: '#94a3b8', icon: '🧾' },
}
