// Números com largura fixa por dígito: o "1" ocupa o mesmo espaço que o "7",
// então o texto não encolhe nem estica enquanto o valor muda.
// `reserve` = texto mais largo possível; reserva o espaço para a caixa não crescer.
function cells(text) {
  return [...String(text)].map((c, i) => <span key={i} className={/\d/.test(c) ? 'dg' : 'ds'}>{c}</span>);
}

export default function Digits({ value, reserve }) {
  return (
    <span className="digits" aria-label={String(value)}>
      {reserve ? <span className="digits-ghost" aria-hidden="true">{cells(reserve)}</span> : null}
      <span className="digits-live" aria-hidden="true">{cells(value)}</span>
    </span>
  );
}
