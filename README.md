# Assessor

App pessoal de finanças, metas e demandas. React + TypeScript + Vite, instalável no celular (PWA), com Supabase.

## Rodar no computador

```bash
npm install
cp .env.example .env.local   # preencha com a URL e a chave publishable do Supabase
npm run dev                  # abre em http://localhost:5173
```

## Banco de dados

Os arquivos em `supabase/migrations` criam tudo no Supabase, em ordem:

1. `..._inicial.sql`: tabelas, cálculo da fatura e segurança (RLS)
2. `..._recibos.sql`: pasta privada para fotos de recibos
3. `..._ajustes.sql`: índices e ajustes de segurança

## Como a fatura é calculada

No cartão você informa só o dia do vencimento. O fechamento é o vencimento menos
"dias_fechamento_antes" (padrão 7). Compra no dia do fechamento ou depois cai na
fatura seguinte; cada parcela vai para a fatura do mês certo.

## Publicar na Vercel

Importe o repositório na Vercel e cadastre as variáveis `VITE_SUPABASE_URL` e
`VITE_SUPABASE_PUBLISHABLE_KEY`. Depois, adicione o endereço da Vercel em
Supabase > Authentication > URL Configuration.
