import { describe, expect, it } from 'vitest';
import {
  cadaTantos,
  inicioAlAzar,
  maximoAlAzar,
  momentosDeRecordatorios,
  numeroDeRecordatoriosValido,
  pasosDeCantidad,
  pasosDeIntervalo,
  repartirAlAzar,
  resumenRecordatorios,
  separacionAlAzar,
} from './recordatorios';

const min = (m: number) => m * 60;

describe('al azar', () => {
  it('cuántos entran según la duración', () => {
    expect([1, 2, 3, 5, 10, 30, 45].map((m) => maximoAlAzar(min(m)))).toEqual([0, 0, 1, 2, 4, 12, 18]);
  });

  it('nunca suenan antes del 20 % de la sesión, y respetan la distancia entre sí y con el final', () => {
    for (const duracion of [3, 5, 10, 30, 45, 180].map(min)) {
      for (let n = 1; n <= maximoAlAzar(duracion); n++) {
        const separacion = separacionAlAzar(duracion, n);
        expect(separacion).toBeGreaterThanOrEqual(60);
        for (const azar of [Math.random, Math.random, () => 0, () => 1 - Number.EPSILON]) {
          const momentos = repartirAlAzar(duracion, n, azar);
          expect(momentos).toHaveLength(n);
          expect(momentos[0]).toBeGreaterThanOrEqual(duracion * 0.2 - 1e-6);
          const puntos = [...momentos, duracion];
          const distancias = puntos.slice(1).map((p, i) => p - puntos[i]!);
          expect(Math.min(...distancias)).toBeGreaterThanOrEqual(separacion - 1e-6);
        }
      }
    }
  });

  it('con 3 en 30 minutos: desde los 6 minutos y a 4 de distancia; con 1, el tope de 5', () => {
    expect(inicioAlAzar(min(30))).toBe(min(6));
    expect(separacionAlAzar(min(30), 3)).toBe(min(4));
    expect(separacionAlAzar(min(30), 1)).toBe(min(5));
  });

  it('si se piden más de los que entran, suenan los que entran', () => {
    expect(repartirAlAzar(min(10), 50)).toHaveLength(4);
    expect(repartirAlAzar(min(2), 2)).toEqual([]);
  });

  it('cada sesión es distinta', () => {
    expect(repartirAlAzar(min(30), 3)).not.toEqual(repartirAlAzar(min(30), 3));
  });
});

describe('fijos', () => {
  it('no suenan en el comienzo ni en el final, que ya tienen el cuenco', () => {
    expect(cadaTantos(min(30), 10)).toEqual([min(10), min(20)]);
  });

  it('si no divide justo la sesión, el último tramo es más corto', () => {
    expect(cadaTantos(min(30), 7)).toEqual([7, 14, 21, 28].map(min));
  });

  it('si el intervalo no entra, no suena ninguno', () => {
    expect(cadaTantos(min(10), 10)).toEqual([]);
    expect(cadaTantos(min(10), 25)).toEqual([]);
  });
});

describe('botones − y +', () => {
  it('la cantidad va de a uno, entre 1 y los que entran', () => {
    expect(pasosDeCantidad(3, min(30))).toEqual({ menos: 2, mas: 4 });
    expect(pasosDeCantidad(1, min(30))).toEqual({ menos: 1, mas: 2 });
    expect(pasosDeCantidad(12, min(30))).toEqual({ menos: 11, mas: 12 });
  });

  it('el intervalo va de a uno hasta 10 y después de a 5', () => {
    expect(pasosDeIntervalo(1, min(45))).toEqual({ menos: 1, mas: 2 });
    expect(pasosDeIntervalo(9, min(45))).toEqual({ menos: 8, mas: 10 });
    expect(pasosDeIntervalo(10, min(45))).toEqual({ menos: 9, mas: 15 });
    expect(pasosDeIntervalo(15, min(45))).toEqual({ menos: 10, mas: 20 });
    expect(pasosDeIntervalo(40, min(45))).toEqual({ menos: 35, mas: 40 });
  });

  it('si lo guardado no entra en la sesión, − lleva directo al mayor que entra', () => {
    expect(pasosDeCantidad(9, min(10))).toEqual({ menos: 4, mas: 9 });
    expect(pasosDeIntervalo(30, min(10))).toEqual({ menos: 9, mas: 30 });
    expect(pasosDeCantidad(3, min(1))).toEqual({ menos: 1, mas: 3 });
  });
});

it('apagados, no hay momentos', () => {
  expect(momentosDeRecordatorios({ tipo: 'no', cantidad: 3, cadaMin: 10 }, min(30))).toEqual([]);
});

it('la cantidad y el intervalo son enteros de 1 o más', () => {
  expect([1, 10].every(numeroDeRecordatoriosValido)).toBe(true);
  expect([0, -1, 2.5, NaN, Infinity, '3', null].some(numeroDeRecordatoriosValido)).toBe(false);
});

describe('resumen', () => {
  const azar = (cantidad: number, m: number) =>
    resumenRecordatorios({ tipo: 'azar', cantidad, cadaMin: 10 }, m);
  const fijos = (cadaMin: number, m: number) =>
    resumenRecordatorios({ tipo: 'fijos', cantidad: 3, cadaMin }, m);

  it('al azar', () => {
    expect(azar(3, 30)).toBe('Van a sonar 3 veces, en momentos que no se anuncian.');
    expect(azar(1, 30)).toBe('Va a sonar 1 vez, en un momento que no se anuncia.');
    expect(azar(3, 5)).toBe('En 5 minutos entran hasta 2.');
    expect(azar(3, 3)).toBe('En 3 minutos entra 1 solo.');
    expect(azar(9, 10)).toBe('En 10 minutos entran hasta 4.');
    expect(azar(3, 1)).toBe('En 1 minuto no va a sonar ninguno: la sesión es muy corta.');
  });

  it('fijos', () => {
    expect(fijos(10, 30)).toBe('Van a sonar 2 veces, a los 10 y 20 minutos.');
    expect(fijos(7, 30)).toBe('Van a sonar 4 veces, a los 7, 14, 21 y 28 minutos.');
    expect(fijos(20, 30)).toBe('Va a sonar 1 vez, a los 20 minutos.');
    expect(fijos(2, 30)).toBe('Van a sonar 14 veces, cada 2 minutos.');
    expect(fijos(1, 3)).toBe('Van a sonar 2 veces, cada minuto.');
    expect(fijos(1, 2)).toBe('Va a sonar 1 vez, al primer minuto.');
    expect(fijos(10, 10)).toBe('En 10 minutos no va a sonar ninguno.');
  });
});
