import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { AuthScreen } from './components/AuthScreen'
import { BudgetPanel } from './components/BudgetPanel'
import {
  carregarDados, lerDadosLocaisAntigos, logout, salvarDados, sessaoAtual,
  type UsuarioPublico,
} from './lib/auth'
import { CategoryChart, MonthlyChart } from './components/Charts'
import { byMonth, expensesByCategory, formatBRL, formatMonth, monthOf, summarize } from './lib/aggregate'
import { budgetsByCategory, resolveBudgetMonth } from './lib/budget'
import { categorize } from './lib/categorize'
import { CATEGORY_META } from './lib/categoryMeta'
import { parseCsv } from './lib/csv'
import { dedupeImport } from './lib/dedupe'
import { exportFileName, transactionsToCsv } from './lib/exportCsv'
import { sampleTransactions } from './lib/sample'
import { CATEGORIES, type Category, type Goals, type ParseResult, type Transaction } from './lib/types'


const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

/** Anima o número do card de resumo até o valor novo (respeita reduced-motion). */
function useAnimatedNumber(value: number): number {
  const [display, setDisplay] = useState(value)
  const fromRef = useRef(value)
  const reducedMotion = useMemo(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  )
  useEffect(() => {
    const from = fromRef.current
    if (from === value || reducedMotion) {
      fromRef.current = value
      return
    }
    let raf = 0
    const start = performance.now()
    const duration = 650
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      const current = from + (value - from) * eased
      fromRef.current = current
      setDisplay(current)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, reducedMotion])
  return reducedMotion ? value : display
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  )
}

const icons = {
  upload: <Icon><path d="M12 16V4m0 0 4 4m-4-4L8 8" /><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></Icon>,
  download: <Icon><path d="M12 4v12m0 0 4-4m-4 4-4-4" /><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></Icon>,
  sparkles: <Icon><path d="M12 3l1.8 4.6L18 9l-4.2 1.4L12 15l-1.8-4.6L6 9l4.2-1.4L12 3Z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" /></Icon>,
  trash: <Icon><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7" /></Icon>,
  search: <Icon><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Icon>,
  arrowUp: <Icon><path d="M7 17 17 7M9 7h8v8" /></Icon>,
  arrowDown: <Icon><path d="m7 7 10 10M17 9v8H9" /></Icon>,
  plus: <Icon><path d="M12 5v14M5 12h14" /></Icon>,
}

function AnimatedMoney({ value, className }: { value: number; className: string }) {
  const animated = useAnimatedNumber(value)
  return <strong className={className}>{formatBRL(animated)}</strong>
}

function formatDateShort(iso: string): string {
  const d = new Date(`${iso}T12:00:00`)
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).replace('.', '')
}

function Dashboard({ user, onSair }: { user: UsuarioPublico; onSair: () => void }) {
  // Conta e dados no servidor (banco): sincroniza entre aparelhos.
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [goals, setGoals] = useState<Goals>({})
  const [pronto, setPronto] = useState(false)
  const [erroCarregar, setErroCarregar] = useState('')
  const ultimoSalvoRef = useRef<string | null>(null)
  const [monthFilter, setMonthFilter] = useState<string>('todos')
  const [categoryFilter, setCategoryFilter] = useState<string>('todas')
  const [search, setSearch] = useState('')
  const [preview, setPreview] = useState<ParseResult | null>(null)
  const [notice, setNotice] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState(() => ({ date: new Date().toISOString().slice(0, 10), description: '', amount: '', type: 'saida' }))

  // Carrega extrato+metas da conta no banco. Conta sem dados no servidor +
  // dados antigos neste navegador (era localStorage, mesmo e-mail) = migra
  // pra cima e limpa as chaves antigas só depois de salvar confirmado.
  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const dados = await carregarDados()
        if (!vivo) return
        if (dados) {
          const tx = Array.isArray(dados.transactions) ? (dados.transactions as Transaction[]) : []
          const metas = (dados.goals ?? {}) as Goals
          ultimoSalvoRef.current = JSON.stringify({ transactions: tx, goals: metas })
          setTransactions(tx)
          setGoals(metas)
        } else {
          const antigos = lerDadosLocaisAntigos(user.email)
          if (antigos) {
            const tx = antigos.dados.transactions as Transaction[]
            const metas = antigos.dados.goals as Goals
            await salvarDados({ transactions: tx, goals: metas })
            antigos.limpar()
            if (!vivo) return
            ultimoSalvoRef.current = JSON.stringify({ transactions: tx, goals: metas })
            setTransactions(tx)
            setGoals(metas)
            setNotice('☁️ Teus dados que tavam só neste navegador subiram pra tua conta — agora sincronizam entre aparelhos.')
          } else {
            ultimoSalvoRef.current = JSON.stringify({ transactions: [], goals: {} })
          }
        }
        if (vivo) setPronto(true)
      } catch (e) {
        if (vivo) setErroCarregar(e instanceof Error ? e.message : 'Não consegui carregar teus dados do servidor.')
      }
    })()
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id])

  // Salva no banco (debounce) só depois de carregar — nunca sobrescreve o
  // servidor com estado vazio de tela recém-aberta.
  useEffect(() => {
    if (!pronto) return
    const payload = JSON.stringify({ transactions, goals })
    if (payload === ultimoSalvoRef.current) return
    const timer = setTimeout(() => {
      salvarDados({ transactions, goals })
        .then(() => { ultimoSalvoRef.current = payload })
        .catch(() => setNotice('⚠️ Não consegui salvar no servidor agora — confere a internet. A alteração tá na tela e tento de novo na próxima mexida.'))
    }, 600)
    return () => clearTimeout(timer)
  }, [transactions, goals, pronto])

  const months = useMemo(() => byMonth(transactions), [transactions])
  const hasDemo = transactions.some((t) => t.isDemo)

  const filtered = useMemo(
    () =>
      transactions
        .filter((t) => monthFilter === 'todos' || monthOf(t.date) === monthFilter)
        .filter((t) => categoryFilter === 'todas' || t.category === categoryFilter)
        .filter((t) => t.description.toLowerCase().includes(search.toLowerCase()))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [transactions, monthFilter, categoryFilter, search],
  )

  const periodTx = useMemo(
    () => transactions.filter((t) => monthFilter === 'todos' || monthOf(t.date) === monthFilter),
    [transactions, monthFilter],
  )
  const summary = summarize(periodTx)
  const byCategory = expensesByCategory(periodTx)
  const incomeCount = periodTx.filter((t) => t.amount > 0).length
  const expenseCount = periodTx.filter((t) => t.amount < 0).length
  const spentShare = summary.income > 0 ? (summary.expenses / summary.income) * 100 : null
  const savedShare = summary.income > 0 ? (summary.balance / summary.income) * 100 : null
  const periodLabel = monthFilter === 'todos' ? 'Todos os meses' : formatMonth(monthFilter)

  // Orçamento é mensal: mês filtrado, ou o mais recente se o filtro tá em "todos"
  const budgetMonth = resolveBudgetMonth(monthFilter, transactions)
  const budgets = useMemo(
    () => budgetsByCategory(transactions.filter((t) => monthOf(t.date) === budgetMonth), goals),
    [transactions, budgetMonth, goals],
  )

  // Prévia já separando o que é novo do que já existe (deduplicação)
  const previewDedupe = useMemo(
    () => (preview ? dedupeImport(transactions, preview.transactions) : null),
    [preview, transactions],
  )

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPreview(parseCsv(await file.text()))
    setNotice('')
  }

  function confirmImport() {
    if (!preview || !previewDedupe) return
    const imported = previewDedupe.toImport.map((t) => ({ ...t, id: uid() }))
    setTransactions((prev) => [...imported, ...prev])
    const parts = [`✅ ${imported.length} lançamento(s) importado(s)`]
    if (previewDedupe.duplicates.length > 0) {
      parts.push(`♻️ ${previewDedupe.duplicates.length} duplicado(s) ignorado(s) (já existia(m))`)
    }
    if (preview.errors.length > 0) parts.push(`⚠️ ${preview.errors.length} linha(s) com erro`)
    setNotice(`${parts.join(' · ')}.`)
    setPreview(null)
  }

  function exportCsv() {
    if (filtered.length === 0) return
    const fileName = exportFileName({ month: monthFilter, category: categoryFilter })
    // BOM no começo pro Excel em pt-BR abrir os acentos certos
    const blob = new Blob(['\uFEFF' + transactionsToCsv(filtered)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.click()
    URL.revokeObjectURL(url)
    setNotice(`📤 CSV exportado: ${filtered.length} lançamento(s) respeitando os filtros atuais (${fileName}).`)
  }

  function setBudget(category: Category, limit: number | undefined) {
    setGoals((prev) => {
      const next = { ...prev }
      if (limit === undefined) delete next[category]
      else next[category] = limit
      return next
    })
  }

  function loadDemo() {
    setTransactions((prev) => [...sampleTransactions(), ...prev.filter((t) => !t.isDemo)])
    setNotice('🧪 Dados de DEMONSTRAÇÃO (fictícios) carregados — marcados com [DEMO].')
  }

  function addManual(e: FormEvent) {
    e.preventDefault()
    const value = Number(form.amount.replace(',', '.'))
    if (!form.description.trim() || !Number.isFinite(value) || value <= 0) {
      setNotice('⚠️ Preenche descrição e um valor maior que zero, mano.')
      return
    }
    const amount = form.type === 'saida' ? -value : value
    setTransactions((prev) => [
      { id: uid(), date: form.date, description: form.description.trim(), amount, category: categorize(form.description, amount) },
      ...prev,
    ])
    setForm({ ...form, description: '', amount: '' })
    setNotice('✅ Lançamento adicionado (categoria automática — dá pra trocar na lista).')
  }

  if (!pronto) {
    return (
      <main className="page">
        <section className="card">
          {erroCarregar ? (
            <>
              <p className="auth-error" role="alert">⚠️ {erroCarregar}</p>
              <p className="hint">Nada foi apagado — recarrega a página pra tentar de novo.</p>
              <button type="button" className="btn" onClick={onSair}>Sair</button>
            </>
          ) : (
            <p>☁️ Carregando tua grana da conta…</p>
          )}
        </section>
      </main>
    )
  }

  return (
    <main className="page">
      <header className="hero">
        <div className="hero-top">
          <div className="brand">
            <span className="logo" aria-hidden>
              <svg viewBox="0 0 64 64">
                <circle cx="32" cy="32" r="27" fill="#ffc531" />
                <circle cx="32" cy="32" r="20.5" fill="none" stroke="#e8a90c" strokeWidth="2.5" strokeDasharray="3.5 4.5" strokeLinecap="round" />
                <text x="32" y="40.5" textAnchor="middle" fontSize="19" fontWeight="900" fill="#7a5200" fontFamily="Nunito, sans-serif">R$</text>
              </svg>
            </span>
            <div>
              <p className="eyebrow">Dashboard de gastos pessoais · React + Vite + TypeScript</p>
              <h1>Minha Grana 💚</h1>
              <p className="subtitle">
                Oi, {user.nome.split(' ')[0]}! Importa o extrato em CSV e vê pra onde tua grana tá indo — categoria,
                orçamento e evolução mês a mês, sem complicação. Só a tua conta vê esses dados.
              </p>
            </div>
          </div>
          <div className="hero-meta">
            <span className="period-pill big">{periodLabel}</span>
            <span className="hero-count">{transactions.length} lançamento(s) no total</span>
            <span className="hero-user">
              👤 {user.nome} <span className="hero-user-email">({user.email})</span>
              <button type="button" className="logout-btn" onClick={onSair}>Sair</button>
            </span>
          </div>
        </div>

        <div className="hero-balance">
          <span className="hero-balance-label">Saldo do período</span>
          <AnimatedMoney value={summary.balance} className="hero-balance-value" />
          <span className="hero-balance-sub">
            {savedShare !== null
              ? summary.balance >= 0
                ? `Sobrou ${savedShare.toFixed(0)}% do que entrou 🎉`
                : `Faltou ${Math.abs(savedShare).toFixed(0)}% pra fechar no azul`
              : 'Entradas menos saídas do período'}
          </span>
        </div>

        <div className="hero-flow">
          <div className="flow-pill income">
            <span className="flow-icon" aria-hidden>{icons.arrowUp}</span>
            <span className="flow-text">
              <span className="flow-label">Entradas</span>
              <AnimatedMoney value={summary.income} className="flow-value" />
              <span className="flow-sub">{incomeCount} lançamento(s)</span>
            </span>
          </div>
          <div className="flow-pill expense">
            <span className="flow-icon" aria-hidden>{icons.arrowDown}</span>
            <span className="flow-text">
              <span className="flow-label">Saídas</span>
              <AnimatedMoney value={-summary.expenses} className="flow-value" />
              <span className="flow-sub">
                {expenseCount} lançamento(s)
                {spentShare !== null ? ` · ${spentShare.toFixed(0)}% das entradas` : ''}
              </span>
            </span>
          </div>
        </div>
      </header>

      <section className="actions card" aria-label="Ações rápidas">
        <button className="quick primary" onClick={() => fileRef.current?.click()}
          title="Importar extrato em CSV">
          <span className="quick-icon">{icons.upload}</span>
          <span className="quick-label">Importar CSV</span>
        </button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={onFile} />
        <button className="quick" onClick={loadDemo} title="Carregar dados de exemplo (fictícios)">
          <span className="quick-icon">{icons.sparkles}</span>
          <span className="quick-label">Dados de exemplo</span>
        </button>
        <button className="quick" onClick={exportCsv} disabled={filtered.length === 0}
          title="Exporta só os lançamentos que passam nos filtros atuais (mês, categoria e busca)">
          <span className="quick-icon">{icons.download}</span>
          <span className="quick-label">Exportar CSV <span className="btn-count">{filtered.length}</span></span>
        </button>
        <button className="quick danger" title="Apagar todos os lançamentos da tua conta"
          onClick={() => { setTransactions([]); setNotice('🗑️ Todos os lançamentos foram apagados da tua conta.') }}>
          <span className="quick-icon">{icons.trash}</span>
          <span className="quick-label">Limpar tudo</span>
        </button>
        {notice && <p className="notice" role="status" aria-live="polite">{notice}</p>}
      </section>

      {hasDemo && (
        <p className="demo-banner">
          <span aria-hidden>🧪</span> Tem dado de <strong>DEMONSTRAÇÃO (fictício)</strong> na lista,
          marcado com <span className="badge demo">DEMO</span> — nada de dado financeiro real aqui.
        </p>
      )}

      {preview && previewDedupe && (
        <section className="card preview">
          <div className="card-head">
            <h2>Prévia da importação</h2>
            <span className="period-pill">delimitador “{preview.delimiter}”</span>
          </div>
          <p className="hint">
            {preview.transactions.length} lançamento(s) reconhecido(s)
            {' '}· 🆕 {previewDedupe.toImport.length} novo(s)
            {previewDedupe.duplicates.length > 0 && <> · ♻️ {previewDedupe.duplicates.length} já existe(m) e será(ão) ignorado(s)</>}
            {preview.errors.length > 0 && <> · {preview.errors.length} erro(s)</>}
          </p>
          {previewDedupe.toImport.length === 0 && preview.transactions.length > 0 && (
            <p className="hint">Nada novo pra importar — esse extrato já tá todo aqui, sem duplicar nada. 🎉</p>
          )}
          {preview.errors.map((err) => <p key={err} className="error">⚠️ {err}</p>)}
          <div className="table-wrap">
            <table>
              <thead><tr><th>Data</th><th>Descrição</th><th>Categoria (auto)</th><th className="num">Valor</th><th>Situação</th></tr></thead>
              <tbody>
                {preview.transactions.slice(0, 15).map((t, i) => (
                  <tr key={i} className={previewDedupe.duplicateFlags[i] ? 'dup-row' : ''}>
                    <td className="date-cell">{formatDateShort(t.date)}</td>
                    <td className="desc-cell">{t.description}</td>
                    <td>{t.category}</td>
                    <td className={`num amount ${t.amount < 0 ? 'neg' : 'pos'}`}>{formatBRL(t.amount)}</td>
                    <td>{previewDedupe.duplicateFlags[i]
                      ? <span className="badge dup">♻️ já existe — ignorado</span>
                      : <span className="badge new">🆕 novo</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview.transactions.length > 15 && <p className="hint">…e mais {preview.transactions.length - 15}.</p>}
          <div className="preview-actions">
            <button className="btn primary" onClick={confirmImport} disabled={previewDedupe.toImport.length === 0}>
              Confirmar importação ({previewDedupe.toImport.length} novo(s))
            </button>
            <button className="btn" onClick={() => setPreview(null)}>Cancelar</button>
          </div>
        </section>
      )}

      <section className="filters card" aria-label="Filtros">
        <label>Mês
          <select value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)}>
            <option value="todos">Todos os meses</option>
            {months.map((m) => <option key={m.month} value={m.month}>{formatMonth(m.month)}</option>)}
          </select>
        </label>
        <label>Categoria
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="todas">Todas</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="search-label">Buscar
          <span className="search-box">
            {icons.search}
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="mercado, uber…" />
          </span>
        </label>
      </section>

      <section className="grid charts-grid">
        <div className="card">
          <div className="card-head">
            <h2>Gastos por categoria</h2>
            <span className="period-pill">{periodLabel}</span>
          </div>
          <CategoryChart data={byCategory} />
        </div>
        <div className="card">
          <div className="card-head">
            <h2>Evolução mês a mês</h2>
            <p className="legend">
              <span className="dot green" /> entradas
              <span className="dot red" /> saídas
              <span className="dot amber" /> saldo
            </p>
          </div>
          <MonthlyChart data={months} />
        </div>
      </section>

      <section className="grid">
        <form className="card manual-form" onSubmit={addManual}>
          <div className="card-head">
            <h2><span className="head-icon" aria-hidden>✍️</span> Lançamento manual</h2>
          </div>
          <div className="segmented" role="radiogroup" aria-label="Tipo do lançamento">
            <button type="button" role="radio" aria-checked={form.type === 'saida'}
              className={form.type === 'saida' ? 'seg active expense' : 'seg'}
              onClick={() => setForm({ ...form, type: 'saida' })}>
              {icons.arrowDown} Saída
            </button>
            <button type="button" role="radio" aria-checked={form.type === 'entrada'}
              className={form.type === 'entrada' ? 'seg active income' : 'seg'}
              onClick={() => setForm({ ...form, type: 'entrada' })}>
              {icons.arrowUp} Entrada
            </button>
          </div>
          <label>Descrição
            <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Ex.: Supermercado" required />
          </label>
          <div className="form-row">
            <label>Valor
              <span className="money-input big">
                <span aria-hidden>R$</span>
                <input inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="123,45" required />
              </span>
            </label>
            <label>Data
              <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
            </label>
          </div>
          <button type="submit" className="btn primary block">{icons.plus} Adicionar lançamento</button>
          <p className="hint">A categoria é detectada sozinha pela descrição — e dá pra trocar depois na lista.</p>
        </form>

        <BudgetPanel
          budgets={budgets}
          monthLabel={formatMonth(budgetMonth)}
          usingLatestMonth={monthFilter === 'todos' && transactions.length > 0}
          onChange={setBudget}
        />
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Lançamentos</h2>
          <span className="period-pill">{filtered.length} exibido(s)</span>
        </div>
        {filtered.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon" aria-hidden>🧾</span>
            <p>Nada por aqui ainda. Importa um CSV ou carrega os dados de exemplo pra ver funcionando.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="tx-table">
              <thead><tr><th>Descrição</th><th>Data</th><th>Categoria</th><th className="num">Valor</th><th aria-label="Ações" /></tr></thead>
              <tbody>
                {filtered.map((t) => {
                  const meta = CATEGORY_META[t.category]
                  const description = t.description.replace(/^\[DEMO\]\s*/, '')
                  return (
                    <tr key={t.id}>
                      <td className="desc-cell">
                        <span className="tx-desc">
                          <span className="cat-chip" aria-hidden
                            style={{ background: `${meta.color}26`, boxShadow: `inset 0 0 0 1px ${meta.color}55` }}>
                            {meta.icon}
                          </span>
                          <span className="tx-name">
                            {description}
                            {t.isDemo && <span className="badge demo">DEMO</span>}
                          </span>
                        </span>
                      </td>
                      <td className="date-cell">{formatDateShort(t.date)}</td>
                      <td>
                        <select className="cat-select" value={t.category} aria-label={`Categoria de ${description}`}
                          style={{ color: meta.color, borderColor: `${meta.color}66`, backgroundColor: `${meta.color}14` }}
                          onChange={(e) => setTransactions((prev) =>
                            prev.map((p) => (p.id === t.id ? { ...p, category: e.target.value as Category } : p)))}>
                          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                        </select>
                      </td>
                      <td className={`num amount ${t.amount < 0 ? 'neg' : 'pos'}`}>
                        {t.amount > 0 ? '+' : ''}{formatBRL(t.amount)}
                      </td>
                      <td className="row-action">
                        <button className="ghost" aria-label={`Excluir ${description}`} title="Excluir lançamento"
                          onClick={() => setTransactions((prev) => prev.filter((p) => p.id !== t.id))}>✕</button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <footer>
        Minha Grana 💚 · React + Vite + TypeScript · gráficos em SVG próprio · conta e dados no banco (Vercel Blob privado), sincronizando entre aparelhos
      </footer>
    </main>
  )
}

/** Gate de conta: sem sessão válida, só a tela de login/cadastro aparece. */
export default function App() {
  const [user, setUser] = useState<UsuarioPublico | null>(null)
  const [conferindo, setConferindo] = useState(true)
  useEffect(() => {
    sessaoAtual()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setConferindo(false))
  }, [])
  if (conferindo) {
    return (
      <main className="page">
        <section className="card"><p>☁️ Conferindo tua sessão…</p></section>
      </main>
    )
  }
  if (!user) return <AuthScreen onEntrar={setUser} />
  return (
    <Dashboard
      key={user.id}
      user={user}
      onSair={() => { void logout(); setUser(null) }}
    />
  )
}
