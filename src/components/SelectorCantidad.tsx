interface Props {
  /** Id del título que dice qué se elige. */
  etiquetadoPor: string;
  valor: number;
  /** Nombres de los botones para el lector de pantalla. */
  nombreMenos: string;
  nombreMas: string;
  /** El valor al que lleva cada botón; si es el mismo que el actual, el botón se apaga. */
  menos: number;
  mas: number;
  alElegir: (valor: number) => void;
}

const claseBoton =
  'flex size-[max(56px,min(3.5rem,18vw))] shrink-0 items-center justify-center rounded-full border-2 ' +
  'border-acento text-acento select-none active:bg-resalte ' +
  'disabled:cursor-not-allowed disabled:opacity-40';

/** Dibujado y no escrito: como letra, la tipografía lo apoya más abajo del centro. Ocupa todo el botón,
 * para que su centro sea el del círculo. */
function Signo({ mas = false }: { mas?: boolean }) {
  return (
    <svg viewBox="0 0 48 48" className="size-full" aria-hidden="true">
      <path
        d={mas ? 'M16 24H32M24 16V32' : 'M16 24H32'}
        fill="none"
        stroke="currentColor"
        strokeWidth={3}
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Elegir un número chico con − y +, sin teclado. Quien lo usa decide los pasos y los topes. */
export function SelectorCantidad(p: Props) {
  return (
    <div
      role="group"
      aria-labelledby={p.etiquetadoPor}
      className="flex items-center justify-center gap-[min(1.5rem,5vw)]"
    >
      <button
        type="button"
        aria-label={p.nombreMenos}
        disabled={p.menos === p.valor}
        onClick={() => p.alElegir(p.menos)}
        className={claseBoton}
      >
        <Signo />
      </button>
      <span className="min-w-[2.5ch] text-center font-serif text-[2.5rem] leading-none font-semibold tabular-nums">
        {p.valor}
      </span>
      <button
        type="button"
        aria-label={p.nombreMas}
        disabled={p.mas === p.valor}
        onClick={() => p.alElegir(p.mas)}
        className={claseBoton}
      >
        <Signo mas />
      </button>
    </div>
  );
}
