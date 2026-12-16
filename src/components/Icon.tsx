const caminhos = {
  inicio: <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />,
  financas: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 10h18M16 14.5h2" />
    </>
  ),
  contas: (
    <>
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
      <path d="M2.5 9.5h19M6 15h4" />
    </>
  ),
  mais: <path d="M12 5v14M5 12h14" />,
  sair: <path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />,
  lixo: <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />,
  voltar: <path d="M15 5l-7 7 7 7" />,
  esq: <path d="M15 6l-6 6 6 6" />,
  dir: <path d="M9 6l6 6-6 6" />,
}

export type NomeIcone = keyof typeof caminhos

export function Icon({ nome, tamanho = 22 }: { nome: NomeIcone; tamanho?: number }) {
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {caminhos[nome]}
    </svg>
  )
}
