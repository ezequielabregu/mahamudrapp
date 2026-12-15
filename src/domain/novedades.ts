import datos from '../content/novedades.json';
import { esFechaValida } from './fechas';

/** Lo que cambió en una versión, contado para el grupo: una frase por cambio. */
export interface Novedad {
  /** Fecha de publicación (YYYY-MM-DD). Es también la marca de lo que cada uno ya vio. */
  fecha: string;
  cambios: string[];
}

/** Todas las versiones con novedades, de la más nueva a la más vieja. */
export const novedades: Novedad[] = datos;

export function ultimaFecha(lista: Novedad[]): string | undefined {
  return lista[0]?.fecha;
}

/**
 * Lo que falta ver, de lo más nuevo a lo más viejo. Sin marca (la primera vez que se abre una
 * versión con novedades), quien ya usaba la app ve solo la última versión, no toda la historia, y
 * una instalación nueva no ve nada.
 */
export function novedadesSinVer(
  lista: Novedad[],
  vista: string | undefined,
  usuarioExistente: boolean,
): Novedad[] {
  if (vista === undefined) return usuarioExistente ? lista.slice(0, 1) : [];
  return lista.filter((n) => n.fecha > vista);
}

/** Problemas de la lista (para los tests): fechas inválidas, repetidas o fuera de orden, versiones vacías. */
export function erroresDeNovedades(lista: Novedad[]): string[] {
  const errores: string[] = [];
  lista.forEach((n, i) => {
    if (!esFechaValida(n.fecha)) errores.push(`Fecha inválida: ${n.fecha}`);
    const anterior = lista[i - 1];
    if (anterior && n.fecha >= anterior.fecha) {
      errores.push(`${n.fecha} debe ser anterior a ${anterior.fecha} (las más nuevas primero, sin repetir)`);
    }
    if (n.cambios.length === 0) {
      errores.push(`${n.fecha}: sin cambios`);
    }
    if (n.cambios.some((c) => c.trim() === '' || c.includes('—'))) {
      errores.push(`${n.fecha}: frase vacía o con guion largo`);
    }
  });
  return errores;
}
