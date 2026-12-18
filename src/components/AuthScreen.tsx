import { useState, type FormEvent } from 'react'
import { AuthError, criarConta, login, type UsuarioPublico } from '../lib/auth'

/** Tela de entrada da Minha Grana: mesma cara verde/amigável do dashboard. */
export function AuthScreen({ onEntrar }: { onEntrar: (user: UsuarioPublico) => void }) {
  const [modo, setModo] = useState<'login' | 'criar'>('login')
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    setEnviando(true)
    try {
      const user =
        modo === 'criar'
          ? await criarConta({ nome, email, senha })
          : await login({ email, senha })
      onEntrar(user)
    } catch (err) {
      setErro(err instanceof AuthError ? err.message : 'Deu ruim aqui, tenta de novo.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main className="page auth-page">
      <section className="hero auth-hero">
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
              Cada conta com sua grana: teu saldo, teu extrato em CSV e tuas metas —
              sem misturar com a conta de ninguém. Salvo no banco da tua conta — entra no celular ou no PC que tá tudo lá.
            </p>
          </div>
        </div>
      </section>

      <form className="card auth-card" onSubmit={enviar}>
        <div className="segmented" role="tablist" aria-label="Entrar ou criar conta">
          <button type="button" role="tab" aria-selected={modo === 'login'}
            className={modo === 'login' ? 'seg active income' : 'seg'}
            onClick={() => { setModo('login'); setErro('') }}>
            Entrar
          </button>
          <button type="button" role="tab" aria-selected={modo === 'criar'}
            className={modo === 'criar' ? 'seg active income' : 'seg'}
            onClick={() => { setModo('criar'); setErro('') }}>
            Criar conta
          </button>
        </div>

        {modo === 'criar' && (
          <label>Teu nome
            <input value={nome} onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Victor" autoComplete="name" required />
          </label>
        )}
        <label>E-mail
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="voce@exemplo.com" autoComplete="email" required />
        </label>
        <label>Senha
          <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)}
            placeholder={modo === 'criar' ? 'Pelo menos 8 caracteres' : 'Tua senha'}
            autoComplete={modo === 'criar' ? 'new-password' : 'current-password'} required />
        </label>

        {erro && <p className="auth-error" role="alert">⚠️ {erro}</p>}

        <button type="submit" className="btn primary block" disabled={enviando}>
          {enviando ? 'Um segundinho…' : modo === 'criar' ? 'Criar minha conta' : 'Entrar na minha conta'}
        </button>
        <p className="hint auth-hint">
          🔒 A senha nunca é guardada em texto puro (hash scrypt com salt, no servidor). Se tu já tinha conta/dados neste navegador, entra com o mesmo e-mail que eles sobem pra tua conta.
          Sem conta ainda? Cria uma — leva 10 segundos.
        </p>
      </form>

      <footer>Minha Grana 💚 · conta e dados no banco (Vercel Blob privado), sincronizando entre aparelhos</footer>
    </main>
  )
}
