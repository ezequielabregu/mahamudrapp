import { Component, useState, type ReactNode } from 'react';
import { hacerCopia, puedeCompartirArchivos, type MetodoCopia } from '../backup/exportar';
import { repositorio } from '../db/repositorio';
import { clasesBoton } from './estilos';
import { Lungta } from './Lungta';

/**
 * Lo que se ve si la app falla, en lugar de una pantalla en blanco o un error técnico. No usa el ruteo
 * ni lee preferencias, que pueden ser justamente lo que falló. Ofrece una copia por si el problema sigue.
 */
export function PantallaError() {
  const [ocupado, setOcupado] = useState(false);
  const [estado, setEstado] = useState<string | null>(null);
  const compartir = puedeCompartirArchivos();

  async function copiar(metodo: MetodoCopia) {
    setOcupado(true);
    setEstado(null);
    try {
      const hecha = await hacerCopia(repositorio, metodo);
      if (hecha === 'compartir') setEstado('Copia enviada.');
      if (hecha === 'descarga') setEstado('Copia descargada. Guardala fuera del teléfono.');
    } catch {
      setEstado('No se pudo hacer la copia. Volvé a abrir la app y probá de nuevo.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="min-h-dvh bg-fondo pt-[env(safe-area-inset-top)] pb-[max(1rem,env(safe-area-inset-bottom))] text-tinta">
      <Lungta />
      <main className="mx-auto max-w-xl space-y-5 px-4 pt-8">
        <h1 className="text-[1.75rem] leading-tight font-semibold">Algo no funcionó</h1>
        <p role="alert">
          La app tuvo un problema y no pudo seguir. No borró ninguno de tus registros. Volvé a abrirla.
        </p>
        <button type="button" className={clasesBoton('principal')} onClick={volverAAbrir}>
          Volver a abrir la app
        </button>
        <p className="pt-4 text-tenue">Si vuelve a pasar, guardá una copia de tus registros:</p>
        {compartir && (
          <button
            type="button"
            className={clasesBoton()}
            disabled={ocupado}
            onClick={() => copiar('compartir')}
          >
            Enviar una copia
          </button>
        )}
        <button type="button" className={clasesBoton()} disabled={ocupado} onClick={() => copiar('descarga')}>
          Descargar el archivo
        </button>
        {estado && <p role="status">{estado}</p>}
      </main>
    </div>
  );
}

/** Carga la app de nuevo, desde Hoy: la pantalla en la que estaba puede ser la que falla. */
function volverAAbrir() {
  window.location.hash = '#/';
  window.location.reload();
}

/** Atrapa los errores que ocurren fuera de las rutas (los de adentro llegan por `errorElement`). */
export class LimiteDeError extends Component<{ children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false };

  static getDerivedStateFromError() {
    return { fallo: true };
  }

  render() {
    return this.state.fallo ? <PantallaError /> : this.props.children;
  }
}
