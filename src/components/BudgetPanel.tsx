import { useRef, useState } from 'react'
import { formatBRL } from '../lib/aggregate'
import { parseBudgetInput, type CategoryBudget } from '../lib/budget'
import { CATEGORY_META } from '../lib/categoryMeta'
import type { Category } from '../lib/types'

interface Props {
  budgets: CategoryBudget[]
  /** Ex.: "nov/26" — mês de referência do orçamento. */
  monthLabel: string
  /** true quando o filtro tá em "todos" e o mês veio do lançamento mais recente. */
  usingLatestMonth: boolean
  onChange: (category: Category, limit: number | undefined) => void
}

function statusText(b: CategoryBudget): string {
  if (b.status === 'sem-orcamento' || b.limit === undefined) {
    return `gasto ${formatBRL(b.spent)} · sem limite definido`
  }
  if (b.status === 'estourado') {
    return `${formatBRL(b.spent)} de ${formatBRL(b.limit)} — estourou ${formatBRL(-(b.remaining ?? 0))} além do limite!`
  }
  if (b.status === 'atencao') {
    return (b.remaining ?? 0) <= 0
      ? `${formatBRL(b.spent)} de ${formatBRL(b.limit)} — bateu o limite!`
      : `${formatBRL(b.spent)} de ${formatBRL(b.limit)} — sobra só ${formatBRL(b.remaining ?? 0)}`
  }
  return `${formatBRL(b.spent)} de ${formatBRL(b.limit)} · sobra ${formatBRL(b.remaining ?? 0)}`
}

function BudgetRow({ budget, onChange }: { budget: CategoryBudget; onChange: Props['onChange'] }) {
  const formatDraft = (limit?: number) => (limit === undefined ? '' : String(limit).replace('.', ','))
  const [draft, setDraft] = useState(() => formatDraft(budget.limit))
  const [invalid, setInvalid] = useState(false)
  const skipCommit = useRef(false)
  const meta = CATEGORY_META[budget.category]

  function commit() {
    if (skipCommit.current) {
      skipCommit.current = false
      return
    }
    const parsed = parseBudgetInput(draft)
    if (parsed === null) {
      // inválido: volta pro valor salvo e avisa, sem apagar o orçamento
      setDraft(formatDraft(budget.limit))
      setInvalid(true)
      return
    }
    setInvalid(false)
    setDraft(formatDraft(parsed))
    if (parsed !== budget.limit) onChange(budget.category, parsed)
  }

  return (
    <div className={`budget-row ${budget.status}`}>
      <div className="budget-head">
        <span className="budget-category">
          <span
            className="cat-chip"
            style={{ background: `${meta.color}26`, boxShadow: `inset 0 0 0 1px ${meta.color}55` }}
            aria-hidden
          >
            {meta.icon}
          </span>
          {budget.category}
          {budget.limit !== undefined && (
            <span className={`percent-pill ${budget.status}`}>{Math.round(budget.percent ?? 0)}%</span>
          )}
        </span>
        <span className="money-input">
          <span aria-hidden>R$</span>
          <input
            inputMode="decimal"
            placeholder="limite"
            aria-label={`Limite mensal de ${budget.category}`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') {
                skipCommit.current = true
                setDraft(formatDraft(budget.limit))
                e.currentTarget.blur()
              }
            }}
          />
        </span>
      </div>
      {budget.limit !== undefined && (
        <div
          className="budget-bar"
          role="progressbar"
          aria-label={`Uso do orçamento de ${budget.category}`}
          aria-valuenow={Math.round(budget.percent ?? 0)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className={`budget-fill ${budget.status}`} style={{ width: `${budget.barPercent}%` }} />
        </div>
      )}
      <p className={`budget-status ${budget.status === 'estourado' ? 'neg' : ''}`}>
        {statusText(budget)}
        {invalid && <span className="error"> · valor inválido, mantive o limite anterior</span>}
      </p>
    </div>
  )
}

/** Orçamento mensal por categoria: limite editável, barra de progresso e alerta ao estourar. */
export function BudgetPanel({ budgets, monthLabel, usingLatestMonth, onChange }: Props) {
  const over = budgets.filter((b) => b.status === 'estourado')
  const warning = budgets.filter((b) => b.status === 'atencao')

  return (
    <div className="card">
      <div className="card-head">
        <h2><span className="head-icon" aria-hidden>🎯</span> Orçamento por categoria</h2>
        <span className="period-pill">{monthLabel}</span>
      </div>
      <p className="hint">
        Define o teto mensal de cada categoria (Enter ou sair do campo salva; vazio remove).
        Fica salvo no teu navegador. Amarelo a partir de 80%, vermelho quando estoura.
        {usingLatestMonth && ' Como o filtro tá em "todos os meses", tô mostrando o mês mais recente — filtra um mês pra ver outro.'}
      </p>
      {over.length > 0 && (
        <p className="budget-alert over" role="alert">
          🚨 Orçamento estourado em {over.map((b) => b.category).join(', ')} — passou{' '}
          {formatBRL(over.reduce((sum, b) => sum - (b.remaining ?? 0), 0))} do limite no total.
        </p>
      )}
      {over.length === 0 && warning.length > 0 && (
        <p className="budget-alert warn" role="alert">
          ⚠️ Quase no limite: {warning.map((b) => b.category).join(', ')}. Segura a onda, mano.
        </p>
      )}
      <div className="budget-list">
        {budgets.map((budget) => (
          <BudgetRow key={`${budget.category}-${budget.limit ?? 'sem-limite'}`} budget={budget} onChange={onChange} />
        ))}
      </div>
    </div>
  )
}
