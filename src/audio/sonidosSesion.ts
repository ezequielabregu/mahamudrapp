// Sonidos de la sesión de Shiné en curso: los recordatorios y el cuenco final. Hay un único juego
// agendado para toda la app, así salir de la pantalla y volver no los duplica. Se agendan en el reloj
// de audio, para que suenen a tiempo aunque el navegador frene el JavaScript.
//
// En iOS, con la app en segundo plano el audio se pausa y ese reloj se atrasa respecto de la hora
// real. Al volver se agenda de nuevo lo que falta; los recordatorios que pasaron no suenan tarde,
// porque preguntan por ese momento.

import type { Madera } from '../domain/recordatorios';
import { contextoActivo, obtenerContexto } from './contexto';
import { agendarCuencoFinal } from './cuenco';
import { agendarMadera } from './madera';

export interface SesionConSonidos {
  inicioMs: number;
  duracionSeg: number;
  recordatoriosSeg?: number[];
  madera?: Madera;
}

/** Si se vuelve a la app más tarde que esto después del final, el cuenco ya no suena. */
const TOLERANCIA_CUENCO_MS = 60_000;
/** Diferencia entre el reloj de audio y la hora real a partir de la cual se agenda de nuevo. */
const DESFASE_MAXIMO_SEG = 0.5;
/** Al agendar de nuevo, no repetir un recordatorio que acaba de sonar. */
const MARGEN_REPETICION_SEG = 1;
const REVISION_MS = 500;

interface Programa {
  ctx: AudioContext;
  sesion: SesionConSonidos;
  /** Hora real menos reloj de audio, en segundos, al agendar. */
  desfase: number;
  /** Momento del cuenco final en el reloj de audio. */
  final: number;
  cancelaciones: (() => void)[];
}

let programa: Programa | null = null;
let revision: ReturnType<typeof setInterval> | undefined;
/** Última sesión que ya terminó o se canceló: no se vuelve a agendar. */
let cerrada: number | null = null;

const finMs = (s: SesionConSonidos) => s.inicioMs + s.duracionSeg * 1000;
const dentroDelMinuto = (s: SesionConSonidos) => Date.now() - finMs(s) < TOLERANCIA_CUENCO_MS;
const desfaseActual = (ctx: AudioContext) => Date.now() / 1000 - ctx.currentTime;

function soltar(): void {
  programa?.cancelaciones.forEach((cancelar) => cancelar());
  programa = null;
  clearInterval(revision);
}

function agendar(ctx: AudioContext, sesion: SesionConSonidos): void {
  soltar();
  const desfase = desfaseActual(ctx);
  const enReloj = (seg: number) => sesion.inicioMs / 1000 + seg - desfase;
  const final = enReloj(sesion.duracionSeg);
  const cancelaciones = (sesion.recordatoriosSeg ?? [])
    .map(enReloj)
    .filter((cuando) => cuando > ctx.currentTime + MARGEN_REPETICION_SEG)
    .map((cuando) => agendarMadera(ctx, cuando, sesion.madera));
  cancelaciones.push(agendarCuencoFinal(ctx, final));
  programa = { ctx, sesion, desfase, final, cancelaciones };
  revision = setInterval(revisar, REVISION_MS);
}

/** Corre mientras haya sonidos agendados, también si se salió de la pantalla de la sesión. */
function revisar(): void {
  if (!programa) return;
  const { ctx, sesion, desfase } = programa;
  if (Date.now() >= finMs(sesion)) terminarSonidos(sesion);
  else if (ctx.state === 'running' && Math.abs(desfaseActual(ctx) - desfase) > DESFASE_MAXIMO_SEG) {
    agendar(ctx, sesion);
  }
}

/**
 * Deja agendados los sonidos de la sesión, si no lo estaban. Se puede llamar seguido. Devuelve false
 * si el navegador todavía no habilitó el audio y hace falta un toque del usuario.
 */
export function mantenerSonidos(sesion: SesionConSonidos): boolean {
  const ctx = contextoActivo();
  if (!ctx) return false;
  const pendiente = programa?.sesion.inicioMs !== sesion.inicioMs;
  if (pendiente && cerrada !== sesion.inicioMs && Date.now() < finMs(sesion)) agendar(ctx, sesion);
  return true;
}

/** Al terminar antes: no suena nada más. */
export function cancelarSonidos(sesion: SesionConSonidos): void {
  cerrada = sesion.inicioMs;
  soltar();
}

/**
 * Al cumplirse el tiempo. Si el cuenco agendado ya está sonando, lo deja; si no (el audio estuvo
 * pausado, o no había nada agendado), suena ahora, salvo que se haya vuelto demasiado tarde.
 *
 * Con la app oculta y el audio pausado todavía no hay nada que hacer: `revisar` la llama de nuevo
 * hasta que se vuelva a la app o pase el minuto. Mientras tanto no le pide nada al navegador.
 */
export function terminarSonidos(sesion: SesionConSonidos): void {
  if (cerrada === sesion.inicioMs) return;
  const agendada = programa?.sesion.inicioMs === sesion.inicioMs ? programa : null;
  const oculta = document.visibilityState !== 'visible';
  if (agendada && agendada.ctx.state !== 'running' && oculta && dentroDelMinuto(sesion)) return;

  cerrada = sesion.inicioMs;
  clearInterval(revision);
  const ctx = obtenerContexto();
  const suena = ctx?.state === 'running' && programa !== null && programa.final - ctx.currentTime < 1.5;
  if (suena) {
    programa = null;
    return;
  }
  soltar();
  if (!ctx || !dentroDelMinuto(sesion)) return;
  const sonarSiEsATiempo = () => {
    if (ctx.state !== 'running' || document.visibilityState !== 'visible' || !dentroDelMinuto(sesion)) return;
    agendarCuencoFinal(ctx, ctx.currentTime + 0.05);
  };
  // Al volver a la app, iOS tarda un instante en arrancar el audio: hay que esperarlo. Y si nunca se
  // habilitó, la espera puede durar hasta un toque horas después: por eso se revisa todo recién ahí, y
  // no se deja nada agendado que después suene en el contador.
  if (ctx.state === 'running') sonarSiEsATiempo();
  else ctx.resume().then(sonarSiEsATiempo, () => {});
}
