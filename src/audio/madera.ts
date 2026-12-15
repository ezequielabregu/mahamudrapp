// Golpe de madera sintetizado, como unas claves: el sonido de los recordatorios de Shiné. Igual que
// el cuenco, sin archivos ni licencias. Una varilla de madera tiene pocos parciales, inarmónicos, un
// ataque casi instantáneo y se apaga en una décima de segundo: no se confunde con el cuenco.

import { MADERA_POR_DEFECTO, type Madera } from '../domain/recordatorios';
import { obtenerContexto } from './contexto';

/** [relación con la fundamental, amplitud relativa, parte de la duración que tarda en apagarse] */
const PARCIALES: [number, number, number][] = [
  [1, 1, 1],
  [2.76, 0.3, 0.5],
  [5.4, 0.1, 0.25],
];
/** La aguda es la más parecida a las claves reales, pero ahí es donde más se pierde el oído con la
 * edad: por eso la de por defecto es la media. */
const MADERAS: Record<Madera, { hz: number; duracion: number }> = {
  grave: { hz: 650, duracion: 0.11 },
  media: { hz: 1000, duracion: 0.085 },
  aguda: { hz: 2400, duracion: 0.06 },
};
const ATAQUE = 0.0015;
const VOLUMEN = 0.35;

/** Agenda un golpe en el reloj de audio. Devuelve una función que lo cancela. */
export function agendarMadera(
  ctx: AudioContext,
  cuando: number,
  madera: Madera = MADERA_POR_DEFECTO,
): () => void {
  const { hz, duracion } = MADERAS[madera];
  const salida = ctx.createGain();
  salida.gain.value = VOLUMEN;
  salida.connect(ctx.destination);

  for (const [relacion, amplitud, parte] of PARCIALES) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const fin = cuando + duracion * parte;
    osc.type = 'sine';
    osc.frequency.value = hz * relacion;
    env.gain.setValueAtTime(0.0001, cuando);
    env.gain.exponentialRampToValueAtTime(amplitud, cuando + ATAQUE);
    env.gain.exponentialRampToValueAtTime(0.0001, fin);
    osc.connect(env).connect(salida);
    osc.start(cuando);
    osc.stop(fin + 0.02);
  }

  // Es tan corto que no hace falta apagarlo de a poco: alcanza con desconectarlo.
  return () => salida.disconnect();
}

/** Un golpe ahora, para escucharla. Llamar desde un toque del usuario. */
export function sonarMadera(madera: Madera): void {
  const ctx = obtenerContexto();
  if (ctx) agendarMadera(ctx, ctx.currentTime + 0.05, madera);
}
