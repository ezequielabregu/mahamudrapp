import { useRef, useState } from 'react';

/**
 * Para acciones que no se pueden repetir (guardar, comenzar): un doble toque la ejecuta una sola vez.
 * La traba va en un ref porque es inmediata; `ocupado` llega recién al redibujar. Se libera solo si la
 * acción falla, para poder probar de nuevo: si sale bien, la pantalla cambia. Las validaciones van
 * antes de `correr`. La acción empieza dentro del mismo toque, que es lo que iOS exige para el audio.
 */
export function useUnaVez() {
  const trabado = useRef(false);
  const [ocupado, setOcupado] = useState(false);

  async function correr(accion: () => Promise<void>, alFallar: (error: unknown) => void) {
    if (trabado.current) return;
    trabado.current = true;
    setOcupado(true);
    try {
      await accion();
    } catch (error) {
      trabado.current = false;
      setOcupado(false);
      alFallar(error);
    }
  }

  return { ocupado, correr };
}
