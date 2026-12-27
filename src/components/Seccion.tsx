import type { ReactNode } from 'react';
import { claseTarjeta } from './estilos';

interface Props {
  titulo: string;
  estado?: ReactNode;
  /** Dentro de un GrupoSeccion (que ya tiene su h2), el título es h3. */
  nivel?: 2 | 3;
  children: ReactNode;
}

/** Bloque secundario (formularios, ajustes): título más chico que el de Tarjeta. */
export function Seccion({ titulo, estado, nivel = 2, children }: Props) {
  const Titulo = nivel === 3 ? 'h3' : 'h2';
  return (
    <section className={`${claseTarjeta} p-5`}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
        <Titulo className="text-xl font-semibold">{titulo}</Titulo>
        {estado && <p className="text-tenue">{estado}</p>}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}
