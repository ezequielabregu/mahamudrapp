import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { repositorio } from '../db/repositorio';
import { novedades, novedadesSinVer, ultimaFecha, type Novedad } from '../domain/novedades';

/**
 * Novedades que este teléfono todavía no vio (undefined mientras carga). En una instalación nueva
 * no hay nada que contar: se marca la última versión como vista sin mostrar nada.
 */
export function useNovedadesSinVer(): Novedad[] | undefined {
  const estado = useLiveQuery(() => repositorio.estadoNovedades(), []);
  const ultima = ultimaFecha(novedades);

  useEffect(() => {
    if (estado && estado.vista === undefined && !estado.usuarioExistente && ultima) {
      void repositorio.marcarNovedadesVistas(ultima);
    }
  }, [estado, ultima]);

  return estado && novedadesSinVer(novedades, estado.vista, estado.usuarioExistente);
}
