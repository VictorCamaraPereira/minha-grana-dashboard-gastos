# 💚 Minha Grana · Dashboard de Gastos Pessoais

Fala, mano! Esse é um dashboard financeiro pessoal feito em **React + Vite + TypeScript**:
tu importa o extrato em CSV, ele categoriza os gastos sozinho e mostra pra onde o
dinheiro tá indo — resumo do mês, gráfico por categoria e evolução mês a mês.
Simples, direto e fácil de demonstrar em 10 segundos, tá ligado?

> ⚠️ Os dados de exemplo são **100% fictícios** (marcados com `[DEMO]` na tela).
> Nada de dado financeiro real no portfólio. O que tu importa fica salvo na
> **tua conta, no banco** (Vercel Blob privado) — sincroniza entre aparelhos.

## Conta, login e banco (Vercel Blob privado)

- **Criar conta / entrar** com nome, e-mail e senha (mínimo 8 caracteres). A conta
  e o extrato e as metas moram num **Vercel Blob privado** conectado ao projeto (mesmo padrão
  do mini-SIEM/encurtador/uptime): sincroniza entre celular e PC, e limpar o
  navegador não apaga nada. Token do Blob é injetado pela Vercel — nenhuma
  credencial no código.
- Senha nunca em texto puro: **scrypt + salt por conta no servidor**
  (`api/conta.js`); sessão de 7 dias em **cookie HttpOnly** (no banco fica
  só o hash do token). "Sair" invalida a sessão na hora.
- **Cada conta só vê os próprios dados**: o servidor tira o dono da sessão, nunca
  do corpo da requisição. Conta nova começa com os exemplos fictícios.
- **Migração sem perda**: quem já tinha conta/dados neste navegador (era
  localStorage) entra com o **mesmo e-mail** — se o servidor ainda não tem dados
  pra conta, os dados locais sobem pro banco e as chaves antigas são limpas
  (ver `src/lib/auth.ts`). localStorage não guarda mais conta, sessão nem dado.
- Limitações honestas: Blob não é banco relacional (duas gravações simultâneas
  da mesma conta = última escrita vence; escala de verdade pede Postgres), sem
  recuperação de senha por e-mail, e rodando local sem o token do Blob a API usa
  memória temporária só pra desenvolver (na Vercel sem store conectado, responde
  500 em vez de fingir que salvou). Conferir de fora: `GET /api/conta?acao=saude`.
## O que faz

- 📥 **Importa extrato CSV** em formato flexível, com prévia antes de confirmar:
  - delimitador `;` **ou** `,` (detectado automaticamente)
  - cabeçalho em português ou inglês (`data/descrição/valor` ou `date/description/amount`),
    ou até sem cabeçalho (assume `data;descrição;valor`)
  - datas `DD/MM/AAAA`, `DD-MM-AAAA` ou `AAAA-MM-DD`
  - valores `1.234,56`, `-123,45`, `123.45`, `R$ 89,90` e até `(45,00)` pra negativo
  - coluna `categoria` opcional; linha ruim vira aviso, não quebra a importação
- ♻️ **Deduplicação na importação**: importar o mesmo extrato duas vezes não
  duplica nada — cada lançamento é identificado por data + descrição
  normalizada + valor (hash), a prévia marca o que já existe e o aviso final
  diz quantos foram ignorados. Conta ocorrências: duas corridas iguais no
  mesmo dia continuam entrando as duas na primeira importação
- 🏷️ **Categoriza automaticamente** por palavra-chave (mercado → Alimentação,
  uber → Transporte, netflix → Assinaturas…) e tu pode **trocar a categoria na mão**
  em cada lançamento
- 📊 **Resumo do período**: header verde estilo app de banco com saldo em
  destaque, entradas e saídas com número animado (count-up), percentual
  comprometido das entradas e taxa de sobra
- 📈 **Gráficos em SVG próprio** (sem biblioteca pesada): donut de gastos por
  categoria com gradiente, hover sincronizado com a legenda e leitura central,
  e evolução mês a mês com barras entradas × saídas, linha de saldo, grade de
  valores e tooltip no hover
- 🎨 **Identidade fintech brasileira calorosa**: tema claro verde-dinheiro,
  fundo creme-menta, cards brancos arredondados com sombra suave, ações
  rápidas redondas estilo app de banco, tipografia Nunito, números
  tabulares, micro-interações (hover, transições, barras animadas) e layout
  responsivo pro celular — respeitando `prefers-reduced-motion`
- 🔎 **Filtro** por mês, categoria e busca na descrição
- 📤 **Exporta CSV** dos lançamentos **respeitando os filtros atuais**, em
  formato brasileiro (`data;descricao;valor;categoria`) que abre certo no
  Excel e pode ser reimportado pelo próprio dashboard sem perder a categoria
  ajustada na mão; o nome do arquivo reflete o filtro
  (`lancamentos-2026-11-alimentacao.csv`)
- 🎯 **Orçamento mensal por categoria**: limite editável por categoria (todas
  aparecem, mesmo sem gasto no mês), barra de progresso com percentual e
  sobra, amarelo a partir de 80% e alerta vermelho quando estoura — salvo no
  na conta (banco). Com o filtro em "todos os meses", o orçamento olha o mês
  mais recente (teto mensal não compara contra vários meses somados)
- ✍️ **Lançamento manual** (entrada ou saída), exclusão e botão de limpar tudo
- 🧪 **Botão de dados de exemplo** pra demonstrar sem precisar de arquivo

## Como rodar

Pré-requisito: Node.js 20+ (foi testado com Node 24).

```bash
npm install
npm run dev      # abre em http://localhost:5173
```

Outros comandos:

```bash
npm test         # testes (Vitest): CSV, categorização, agregações, deduplicação, exportação e orçamento
npm run build    # build de produção (tsc + vite build) em dist/
npm run preview  # serve o build pra conferir
```

Pra demonstrar rápido: abre o app e clica em **“Carregar dados de exemplo”** —
já entra 3 meses de lançamentos fictícios e os gráficos montam na hora.

## Exemplo de CSV

Tem um arquivo pronto em [`exemplo-extrato.csv`](./exemplo-extrato.csv) pra testar a importação:

```csv
data;descricao;valor
05/11/2026;Salário mensal;4.200,00
03/11/2026;Supermercado Boa Praça;-486,32
12/11/2026;Uber corrida centro;-32,50
15/11/2026;Aluguel apartamento;-1.400,00
20/11/2026;Netflix assinatura;-39,90
```

Também funciona com vírgula e cabeçalho em inglês:

```csv
date,description,amount
2026-11-12,Uber ride,-32.50
```

Valor positivo = entrada, negativo = saída. Simples assim.

## Estrutura

```
src/
  App.tsx              tela principal (estado, filtros, importação, exportação)
  components/
    Charts.tsx         gráficos em SVG (donut por categoria + evolução mensal c/ saldo)
    BudgetPanel.tsx    orçamento por categoria (limite, barra, alertas)
  lib/
    csv.ts             parsing flexível de CSV (delimitador, data, valor)
    dedupe.ts          identidade do lançamento (hash) e deduplicação da importação
    exportCsv.ts       exportação CSV brasileira (round-trip com o importador)
    budget.ts          orçamento por categoria (status, percentual, mês de referência)
    categoryMeta.ts    cor/gradiente/ícone de cada categoria (paleta única da UI)
    categorize.ts      regras de categoria por palavra-chave
    aggregate.ts       totais por mês/categoria, formatação em R$
    sample.ts          dados fictícios de demonstração
    types.ts           tipos (Transaction, Category, Goals…)
    *.test.ts          testes com Vitest
```

A lógica de negócio fica separada da tela em `src/lib/` — é isso que os testes cobrem,
sem precisar montar componente nenhum.

## O que isso demonstra pra recrutador

- **React puro + Vite + TypeScript**, sem framework por cima: componente, hooks
  (`useState`, `useEffect`, `useMemo`), estado e build rápido — o front mais pedido em vaga
- **Parsing de arquivo de verdade**: extrato bancário vem bagunçado (delimitador,
  formato de data e de moeda variam), então o importador trata isso e reporta erro por linha
- **Agregação de dados**: totais por mês e por categoria a partir dos lançamentos crus
- **Gráfico sem biblioteca**: SVG gerado a partir dos dados, leve e sob controle
- **TypeScript na prática**: lançamento, categoria e meta tipados, erro pego antes da tela
- **Testes automatizados** (Vitest, 63 testes) na parte que mais quebra: parsing,
  categorização, deduplicação, exportação (com round-trip) e orçamento
- **Produto**: valor óbvio em segundos — importa (ou carrega a demo) e já vê o resumo

## Limitações honestas / próximos passos

- Conta e dados no Vercel Blob privado (ver seção acima): Blob não é banco
  relacional — duas gravações simultâneas da mesma conta = última escrita vence.
  Escala de verdade pediria Postgres; sem recuperação de senha por e-mail.
- Categorização é por palavra-chave (regras fixas em `src/lib/categorize.ts`) —
  não aprende com a tua correção ainda; dá pra evoluir pra lembrar a escolha manual.
- Sem exportação em PDF nem gráfico de pizza — CSV resolve a portabilidade e
  as barras são mais legíveis.
- A deduplicação identifica lançamento por data + descrição + valor: dois
  gastos genuinamente idênticos no mesmo dia são tratados como repetição
  legítima só até o número de ocorrências já existente (reimportar o mesmo
  arquivo nunca duplica, mas lançar na mão um gasto idêntico a um importado
  faz o próximo import ignorar um deles).
