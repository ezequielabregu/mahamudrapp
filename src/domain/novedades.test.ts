import { describe, expect, it } from 'vitest';
import { erroresDeNovedades, novedades, novedadesSinVer, ultimaFecha, type Novedad } from './novedades';

const lista: Novedad[] = [
  { fecha: '2027-02-01', cambios: ['Tercera.'] },
  { fecha: '2027-01-10', cambios: ['Segunda.'] },
  { fecha: '2026-12-14', cambios: ['Primera.'] },
];

describe('novedadesSinVer', () => {
  it('sin marca, quien ya usaba la app ve solo la última versión', () => {
    expect(novedadesSinVer(lista, undefined, true)).toEqual([lista[0]]);
  });

  it('sin marca, una instalación nueva no ve nada', () => {
    expect(novedadesSinVer(lista, undefined, false)).toEqual([]);
  });

  it('con marca, ve todo lo posterior aunque se haya salteado versiones, de lo más nuevo a lo más viejo', () => {
    expect(novedadesSinVer(lista, '2026-12-14', true)).toEqual([lista[0], lista[1]]);
    expect(novedadesSinVer(lista, '2027-01-10', true)).toEqual([lista[0]]);
  });

  it('con la última vista, o una marca más nueva, no hay nada para ver', () => {
    expect(novedadesSinVer(lista, '2027-02-01', true)).toEqual([]);
    expect(novedadesSinVer(lista, '2027-03-01', true)).toEqual([]);
  });

  it('la última fecha es la de la versión más nueva', () => {
    expect(ultimaFecha(lista)).toBe('2027-02-01');
    expect(ultimaFecha([])).toBeUndefined();
  });
});

describe('erroresDeNovedades', () => {
  it('la lista de la app está bien escrita', () => {
    expect(erroresDeNovedades(novedades)).toEqual([]);
    expect(novedades.length).toBeGreaterThan(0);
  });

  it('detecta fechas inválidas, repetidas o fuera de orden', () => {
    expect(erroresDeNovedades([{ fecha: '2026-02-30', cambios: ['a'] }])).toHaveLength(1);
    expect(
      erroresDeNovedades([
        { fecha: '2026-12-14', cambios: ['a'] },
        { fecha: '2026-12-14', cambios: ['b'] },
      ]),
    ).toHaveLength(1);
    expect(
      erroresDeNovedades([
        { fecha: '2026-12-01', cambios: ['a'] },
        { fecha: '2026-12-14', cambios: ['b'] },
      ]),
    ).toHaveLength(1);
  });

  it('pide al menos una frase, sin frases vacías ni guion largo', () => {
    expect(erroresDeNovedades([{ fecha: '2026-12-14', cambios: [] }])).toHaveLength(1);
    expect(erroresDeNovedades([{ fecha: '2026-12-14', cambios: ['a', 'b', 'c', 'd', 'e'] }])).toEqual([]);
    expect(erroresDeNovedades([{ fecha: '2026-12-14', cambios: [' '] }])).toHaveLength(1);
    expect(erroresDeNovedades([{ fecha: '2026-12-14', cambios: ['a — b'] }])).toHaveLength(1);
  });
});
