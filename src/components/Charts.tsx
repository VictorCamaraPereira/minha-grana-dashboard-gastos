import { useState } from 'react'
import { formatBRL, formatMonth, type MonthSummary } from '../lib/aggregate'
import { CATEGORY_META } from '../lib/categoryMeta'
import type { Category } from '../lib/types'

/**
 * Gastos por categoria: donut em SVG próprio (gradiente por categoria,
 * hover sincronizado com a legenda e leitura central como tooltip) +
 * barras de proporção na legenda. Zero dependência de gráfico.
 */
export function CategoryChart({ data }: { data: Array<{ category: Category; total: number }> }) {
  const [hover, setHover] = useState<number | null>(null)
  if (data.length === 0) {
    return (
      <div className="empty-state">
        <span className="empty-icon" aria-hidden>◎</span>
        <p>Sem gastos no período. Importa um CSV ou carrega a demo pra ver o donut montar.</p>
      </div>
    )
  }
  const total = data.reduce((s, d) => s + d.total, 0)
  const max = Math.max(...data.map((d) => d.total))

  // Geometria do donut: círculos com stroke-dasharray, começando no topo.
  const R = 74
  const C = 2 * Math.PI * R
  const GAP = data.length > 1 ? 3 : 0
  const segments = data.reduce<
    Array<{ category: Category; value: number; frac: number; len: number; offset: number; i: number }>
  >((accSegs, { category, total: value }, i) => {
    const frac = value / total
    const start = accSegs.reduce((sum, seg) => sum + seg.frac, 0)
    accSegs.push({
      category, value, frac, i,
      len: Math.max(0, frac * C - GAP),
      offset: -start * C,
    })
    return accSegs
  }, [])
  const active = hover !== null ? segments[hover] : null

  return (
    <div className="cat-chart" onMouseLeave={() => setHover(null)}>
      <div className="donut-wrap">
        <svg className="donut" viewBox="0 0 200 200" role="img"
          aria-label={`Gastos por categoria, total de ${formatBRL(total)}`}>
          <defs>
            {segments.map(({ category, i }) => (
              <linearGradient key={category} id={`cat-grad-${i}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={CATEGORY_META[category].color} />
                <stop offset="100%" stopColor={CATEGORY_META[category].color2} />
              </linearGradient>
            ))}
          </defs>
          <circle cx="100" cy="100" r={R} fill="none" stroke="#eaf2eb" strokeWidth="24" />
          <g transform="rotate(-90 100 100)">
            {segments.map(({ category, value, frac, len, offset, i }) => (
              <circle
                key={category}
                className="donut-seg"
                cx="100" cy="100" r={R} fill="none"
                stroke={`url(#cat-grad-${i})`}
                strokeWidth={hover === i ? 30 : 24}
                strokeLinecap="butt"
                strokeDasharray={`${len} ${C - len}`}
                strokeDashoffset={offset}
                opacity={hover === null || hover === i ? 1 : 0.22}
                onMouseEnter={() => setHover(i)}
              >
                <title>{`${category}: ${formatBRL(value)} (${(frac * 100).toFixed(1)}%)`}</title>
              </circle>
            ))}
          </g>
        </svg>
        <div className="donut-center" aria-live="polite">
          <span className="donut-center-label">{active ? active.category : 'Total'}</span>
          <strong className="donut-center-value">{formatBRL(active ? active.value : total)}</strong>
          <span className="donut-center-sub">
            {active ? `${(active.frac * 100).toFixed(1)}% do total` : `${data.length} categoria(s)`}
          </span>
        </div>
      </div>

      <ul className="cat-legend">
        {segments.map(({ category, value, frac, i }) => (
          <li
            key={category}
            className={`cat-row${hover === i ? ' active' : ''}${hover !== null && hover !== i ? ' dim' : ''}`}
            onMouseEnter={() => setHover(i)}
          >
            <span className="cat-dot" style={{ background: `linear-gradient(135deg, ${CATEGORY_META[category].color}, ${CATEGORY_META[category].color2})` }} />
            <span className="cat-label">{CATEGORY_META[category].icon} {category}</span>
            <span className="cat-bar" aria-hidden>
              <span
                className="cat-bar-fill"
                style={{
                  width: `${Math.max(3, (value / max) * 100)}%`,
                  background: `linear-gradient(90deg, ${CATEGORY_META[category].color}, ${CATEGORY_META[category].color2})`,
                  transitionDelay: `${i * 60}ms`,
                }}
              />
            </span>
            <span className="cat-value">
              {formatBRL(value)} <small>{(frac * 100).toFixed(0)}%</small>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function compactBRL(v: number): string {
  if (v === 0) return '0'
  const abs = Math.abs(v)
  const sign = v < 0 ? '-' : ''
  if (abs >= 1000) return `${sign}R$ ${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1).replace('.', ',')}k`
  return `${sign}R$ ${abs.toFixed(0)}`
}

/**
 * Evolução mês a mês: barras agrupadas entradas × saídas com gradiente,
 * linha de saldo por cima, grade com valores e tooltip no hover.
 * Tudo SVG próprio, sem biblioteca.
 */
export function MonthlyChart({ data }: { data: MonthSummary[] }) {
  const [hover, setHover] = useState<number | null>(null)
  if (data.length === 0) {
    return (
      <div className="empty-state">
        <span className="empty-icon" aria-hidden>▥</span>
        <p>Sem dados ainda pra montar a evolução.</p>
      </div>
    )
  }
  const width = Math.max(340, data.length * 96)
  const height = 264
  const padL = 52
  const padR = 14
  const padT = 18
  const padB = 34
  const max = Math.max(...data.flatMap((d) => [d.income, d.expenses, d.balance]), 1)
  const min = Math.min(0, ...data.map((d) => d.balance))
  const range = max - min || 1
  const plotW = width - padL - padR
  const plotH = height - padT - padB
  const slot = plotW / data.length
  const barW = Math.min(24, slot / 3.2)
  const y = (v: number) => padT + ((max - v) / range) * plotH
  const y0 = y(0)
  const gridValues = [0, 0.25, 0.5, 0.75, 1].map((f) => min + range * f)
  const balancePoints = data
    .map((d, i) => `${padL + slot * i + slot / 2},${y(d.balance)}`)
    .join(' ')
  const active = hover !== null ? data[hover] : null

  return (
    <div className="monthly-wrap" onMouseLeave={() => setHover(null)}>
      {active && (
        <div
          className="chart-tooltip"
          style={{ left: `clamp(92px, ${((padL + slot * (hover ?? 0) + slot / 2) / width) * 100}%, calc(100% - 92px))` }}
          role="status"
        >
          <strong>{formatMonth(active.month)}</strong>
          <span><i className="dot green" /> Entradas <b className="pos">{formatBRL(active.income)}</b></span>
          <span><i className="dot red" /> Saídas <b className="neg">{formatBRL(-active.expenses)}</b></span>
          <span><i className="dot amber" /> Saldo <b className={active.balance >= 0 ? 'pos' : 'neg'}>{formatBRL(active.balance)}</b></span>
        </div>
      )}
      <svg viewBox={`0 0 ${width} ${height}`} className="monthly-chart" role="img"
        aria-label="Gráfico de entradas, saídas e saldo por mês">
        <defs>
          <linearGradient id="bar-income" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4ade80" />
            <stop offset="100%" stopColor="#00a651" />
          </linearGradient>
          <linearGradient id="bar-expense" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ff9a8a" />
            <stop offset="100%" stopColor="#f0524f" />
          </linearGradient>
          <linearGradient id="line-balance" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#ffc531" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
        </defs>

        {gridValues.map((v) => (
          <g key={v}>
            <line x1={padL} y1={y(v)} x2={width - padR} y2={y(v)}
              stroke={v === 0 ? 'rgba(23,53,42,.28)' : 'rgba(23,53,42,.08)'}
              strokeDasharray={v === 0 ? undefined : '3 5'} />
            <text x={padL - 8} y={y(v) + 4} textAnchor="end" className="axis-label">
              {compactBRL(v)}
            </text>
          </g>
        ))}

        {data.map((d, i) => {
          const cx = padL + slot * i + slot / 2
          const dim = hover !== null && hover !== i
          return (
            <g key={d.month} opacity={dim ? 0.35 : 1} className="month-group">
              {hover === i && (
                <rect x={padL + slot * i + 3} y={padT - 6} width={slot - 6} height={plotH + 12}
                  rx="12" fill="rgba(0,166,81,.07)" />
              )}
              <rect className="bar-anim" style={{ animationDelay: `${i * 90}ms` }}
                x={cx - barW - 2.5} y={y(d.income)} width={barW}
                height={Math.max(0, y0 - y(d.income))} rx="7" fill="url(#bar-income)">
                <title>{`${formatMonth(d.month)} entradas: ${formatBRL(d.income)}`}</title>
              </rect>
              <rect className="bar-anim" style={{ animationDelay: `${i * 90 + 45}ms` }}
                x={cx + 2.5} y={y(d.expenses)} width={barW}
                height={Math.max(0, y0 - y(d.expenses))} rx="7" fill="url(#bar-expense)">
                <title>{`${formatMonth(d.month)} saídas: ${formatBRL(d.expenses)}`}</title>
              </rect>
              <text x={cx} y={height - 12} textAnchor="middle"
                className={`axis-label month-label${hover === i ? ' active' : ''}`}>
                {formatMonth(d.month)}
              </text>
              {/* área de hover generosa por mês */}
              <rect x={padL + slot * i} y={0} width={slot} height={height}
                fill="transparent" onMouseEnter={() => setHover(i)} />
            </g>
          )
        })}

        {data.length > 1 && (
          <polyline points={balancePoints} fill="none" stroke="url(#line-balance)"
            strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="balance-line" />
        )}
        {data.map((d, i) => (
          <circle key={`bal-${d.month}`} cx={padL + slot * i + slot / 2} cy={y(d.balance)}
            r={hover === i ? 5 : 3.5} fill="#ffffff" stroke="#f59e0b" strokeWidth="2.5"
            className="balance-dot">
            <title>{`${formatMonth(d.month)} saldo: ${formatBRL(d.balance)}`}</title>
          </circle>
        ))}
      </svg>
    </div>
  )
}
