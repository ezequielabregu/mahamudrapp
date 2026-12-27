import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { repositorio } from '../db/repositorio';

/** Un instante después del final, para que el reloj ya marque que terminó. */
const MARGEN_MS = 100;

/**
 * Registra la sesión de Shiné que cumple su tiempo fuera de su pantalla: en el momento, si la app está
 * abierta, o al volver a ella. Si falla, la sesión sigue en la base y se intenta de nuevo al volver. No
 * se usa en la pantalla de la sesión, que la cierra ella misma para mostrar que terminó.
 */
export function useCierreDeShine(): void {
  const enCurso = useLiveQuery(() => repositorio.shineEnCurso(), []);

  useEffect(() => {
    if (!enCurso) return;
    const cerrar = () => void repositorio.cerrarShineSiTermino().catch(() => {});
    const falta = enCurso.inicioMs + enCurso.duracionSeg * 1000 - Date.now();
    const espera = setTimeout(cerrar, Math.max(0, falta) + MARGEN_MS);
    document.addEventListener('visibilitychange', cerrar);
    return () => {
      clearTimeout(espera);
      document.removeEventListener('visibilitychange', cerrar);
    };
  }, [enCurso]);
}
