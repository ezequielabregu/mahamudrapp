// Contexto de audio único de la app. En iOS solo arranca después de un toque del usuario:
// quien lo pida desde un toque (contar, "Comenzar") lo deja habilitado para lo que siga.
// En iOS, 'playback' hace que suene aunque el interruptor de silencio esté activado.

type NavegadorConSesionDeAudio = Navigator & { audioSession?: { type: string } };

let contexto: AudioContext | null = null;

export function obtenerContexto(): AudioContext | null {
  if (!contexto) {
    if (typeof AudioContext === 'undefined') return null;
    const sesion = (navigator as NavegadorConSesionDeAudio).audioSession;
    if (sesion) sesion.type = 'playback';
    contexto = new AudioContext();
  }
  // Además de 'suspended', iOS usa 'interrupted' después de una llamada o de pasar a segundo plano. Si
  // todavía no lo permite, se intenta de nuevo en el próximo toque.
  if (contexto.state !== 'running' && contexto.state !== 'closed') contexto.resume().catch(() => {});
  return contexto;
}

/** El contexto, solo si ya está sonando. No lo crea ni lo despierta: se puede consultar seguido. */
export function contextoActivo(): AudioContext | null {
  return contexto?.state === 'running' ? contexto : null;
}
