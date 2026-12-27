import { useEffect, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

/** Cada cuánto, como máximo, se busca una versión nueva al volver a la app. */
const ESPERA_MS = 60 * 60 * 1000;

export interface EstadoActualizacion {
  actualizacionLista: boolean;
  actualizar: () => void;
}

/**
 * Registra el service worker, una sola vez para toda la app, y avisa si hay una versión nueva. El
 * navegador la busca al abrir la app, pero instalada puede quedar abierta varios días: por eso también
 * se busca al volver a ella. Nunca se aplica sola: Hoy muestra el aviso y la persona decide.
 */
export function useActualizacion(): EstadoActualizacion {
  const registro = useRef<ServiceWorkerRegistration | undefined>(undefined);
  const {
    needRefresh: [actualizacionLista],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW: (_url, r) => {
      registro.current = r;
    },
  });

  useEffect(() => {
    let ultima = Date.now();
    const buscar = () => {
      if (document.visibilityState !== 'visible' || Date.now() - ultima < ESPERA_MS) return;
      // Sin conexión falla: se busca de nuevo la próxima vez que se vuelva.
      registro.current?.update().then(
        () => {
          ultima = Date.now();
        },
        () => {},
      );
    };
    document.addEventListener('visibilitychange', buscar);
    return () => document.removeEventListener('visibilitychange', buscar);
  }, []);

  function actualizar() {
    // En una app recién instalada que nunca se recargó, el service worker todavía no controla la página.
    // Entonces la librería no la recarga, y la versión nueva suele activarse sola, sin quedar esperando:
    // el botón parecía no hacer nada.
    if (!navigator.serviceWorker.controller) {
      const nueva = registro.current?.waiting;
      if (!nueva) return window.location.reload();
      nueva.addEventListener('statechange', () => {
        if (nueva.state === 'activated') window.location.reload();
      });
    }
    void updateServiceWorker();
  }

  return { actualizacionLista, actualizar };
}
