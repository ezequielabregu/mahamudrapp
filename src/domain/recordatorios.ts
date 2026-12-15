// Recordatorios de la sesión de Shiné: un sonido breve que le pregunta al meditador si está
// consciente en ese momento. Acá se decide cuándo suenan, en segundos desde el comienzo; el 0 y el
// final no cuentan, porque ya tienen el cuenco.

/** 'azar': repartidos sin anunciar; 'fijos': cada tantos minutos. */
export type TipoRecordatorios = 'no' | 'azar' | 'fijos';

/** Qué madera suena (se elige en Ajustes). */
export type Madera = 'grave' | 'media' | 'aguda';

export const MADERA_POR_DEFECTO: Madera = 'media';

export interface ConfigRecordatorios {
  tipo: TipoRecordatorios;
  /** Cuántos, si son al azar. */
  cantidad: number;
  /** Cada cuántos minutos, si son fijos. */
  cadaMin: number;
}

/**
 * Parte del comienzo en que los recordatorios al azar no suenan: en los primeros minutos la mente
 * recién se asienta y no tiene sentido preguntar si uno está distraído. Se cambia solo acá.
 * TODO(contenido): el 20 % es un criterio provisorio; Lama Rinchen puede indicar otro porcentaje.
 */
const COMIENZO_SIN_RECORDATORIOS = 0.2;
/** Al azar, nunca hay menos de esto entre dos recordatorios, ni con el final. */
const SEPARACION_MINIMA_SEG = 60;
/** En sesiones largas con pocos recordatorios no hace falta alejarlos más que esto. */
const SEPARACION_MAXIMA_SEG = 5 * 60;
/** Hasta esta cantidad, el resumen de los fijos nombra cada minuto. */
const MAXIMO_A_NOMBRAR = 6;

export function esTipoRecordatorios(v: unknown): v is TipoRecordatorios {
  return v === 'no' || v === 'azar' || v === 'fijos';
}

export function esMadera(v: unknown): v is Madera {
  return v === 'grave' || v === 'media' || v === 'aguda';
}

/** Vale tanto para la cantidad como para el intervalo en minutos. */
export function numeroDeRecordatoriosValido(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 1;
}

/** Desde cuándo pueden sonar los recordatorios al azar, en segundos desde el comienzo. */
export function inicioAlAzar(duracionSeg: number): number {
  return duracionSeg * COMIENZO_SIN_RECORDATORIOS;
}

/** Cuántos entran al azar sin que la separación baje del mínimo. */
export function maximoAlAzar(duracionSeg: number): number {
  return Math.floor((duracionSeg - inicioAlAzar(duracionSeg)) / (2 * SEPARACION_MINIMA_SEG));
}

/** Distancia que se respeta entre recordatorios al azar y con el final. */
export function separacionAlAzar(duracionSeg: number, cuantos: number): number {
  return Math.min(SEPARACION_MAXIMA_SEG, (duracionSeg - inicioAlAzar(duracionSeg)) / cuantos / 2);
}

/**
 * Reparte al azar, pasado el comienzo. Primero se aparta la separación de cada tramo y solo se sortea
 * el tiempo que sobra (la mitad o más), así la distancia se cumple siempre y sin volver a sortear.
 */
export function repartirAlAzar(
  duracionSeg: number,
  cuantos: number,
  azar: () => number = Math.random,
): number[] {
  const n = Math.min(cuantos, maximoAlAzar(duracionSeg));
  if (n <= 0) return [];
  const inicio = inicioAlAzar(duracionSeg);
  const separacion = separacionAlAzar(duracionSeg, n);
  const libre = duracionSeg - inicio - n * separacion;
  return Array.from({ length: n }, () => azar() * libre)
    .sort((a, b) => a - b)
    .map((s, i) => inicio + s + separacion * i);
}

/** Cada tantos minutos desde el comienzo. Si no divide justo la sesión, el último tramo es más corto. */
export function cadaTantos(duracionSeg: number, minutos: number): number[] {
  const paso = minutos * 60;
  const cuantos = Math.max(0, Math.ceil(duracionSeg / paso) - 1);
  return Array.from({ length: cuantos }, (_, i) => (i + 1) * paso);
}

/** Los valores a los que llevan los botones − y +. Si no hay adónde ir, el mismo valor. */
export interface Pasos {
  menos: number;
  mas: number;
}

/** Cuántos recordatorios al azar: de a uno, hasta los que entran en la sesión. */
export function pasosDeCantidad(cantidad: number, duracionSeg: number): Pasos {
  return conTope(cantidad, cantidad - 1, cantidad + 1, maximoAlAzar(duracionSeg));
}

/** Cada cuántos minutos: de a uno hasta 10 y después de a 5, mientras suene alguno en la sesión. */
export function pasosDeIntervalo(minutos: number, duracionSeg: number): Pasos {
  const menos = minutos <= 10 ? minutos - 1 : Math.ceil(minutos / 5) * 5 - 5;
  const mas = minutos < 10 ? minutos + 1 : Math.floor(minutos / 5) * 5 + 5;
  return conTope(minutos, menos, mas, Math.ceil(duracionSeg / 60) - 1);
}

/** Si el valor guardado no entra en esta sesión, "−" salta directo al mayor que entra. */
function conTope(valor: number, menos: number, mas: number, maximo: number): Pasos {
  return { menos: Math.max(1, Math.min(menos, maximo)), mas: mas <= maximo ? mas : valor };
}

/** Momentos de la sesión en que suenan, en segundos desde el comienzo. */
export function momentosDeRecordatorios(
  { tipo, cantidad, cadaMin }: ConfigRecordatorios,
  duracionSeg: number,
): number[] {
  if (tipo === 'azar') return repartirAlAzar(duracionSeg, cantidad);
  if (tipo === 'fijos') return cadaTantos(duracionSeg, cadaMin);
  return [];
}

/** Lo que va a pasar con lo elegido, en una frase. */
export function resumenRecordatorios(
  { tipo, cantidad, cadaMin }: ConfigRecordatorios,
  minutosSesion: number,
): string {
  if (tipo === 'no') return '';
  const enLaSesion = minutosSesion === 1 ? 'En 1 minuto' : `En ${minutosSesion} minutos`;

  if (tipo === 'azar') {
    const maximo = maximoAlAzar(minutosSesion * 60);
    if (maximo === 0) return `${enLaSesion} no va a sonar ninguno: la sesión es muy corta.`;
    if (cantidad > maximo) {
      return maximo === 1 ? `${enLaSesion} entra 1 solo.` : `${enLaSesion} entran hasta ${maximo}.`;
    }
    return cantidad === 1
      ? 'Va a sonar 1 vez, en un momento que no se anuncia.'
      : `Van a sonar ${cantidad} veces, en momentos que no se anuncian.`;
  }

  const minutos = cadaTantos(minutosSesion * 60, cadaMin).map((s) => s / 60);
  if (minutos.length === 0) return `${enLaSesion} no va a sonar ninguno.`;
  if (minutos.length === 1) {
    return cadaMin === 1
      ? 'Va a sonar 1 vez, al primer minuto.'
      : `Va a sonar 1 vez, a los ${cadaMin} minutos.`;
  }
  if (cadaMin === 1) return `Van a sonar ${minutos.length} veces, cada minuto.`;
  if (minutos.length > MAXIMO_A_NOMBRAR)
    return `Van a sonar ${minutos.length} veces, cada ${cadaMin} minutos.`;
  return `Van a sonar ${minutos.length} veces, a los ${minutos.slice(0, -1).join(', ')} y ${minutos.at(-1)} minutos.`;
}
