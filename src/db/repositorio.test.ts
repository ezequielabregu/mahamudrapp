import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { borradorComoConteo, idConteoDeBorrador, leerCopia } from '../backup/importar';
import { crearRepositorio, PREFERENCIAS_POR_DEFECTO } from './repositorio';
import { BaseMahamudra } from './schema';
import type { Practica } from '../domain/programa';

// Cada test usa su propia base en memoria (fake-indexeddb): nunca toca la base real.
const abiertas: BaseMahamudra[] = [];
let reloj = new Date(2026, 9, 18, 9, 0);

function nuevoRepo() {
  const db = new BaseMahamudra(`test-${crypto.randomUUID()}`);
  abiertas.push(db);
  return { db, repo: crearRepositorio(db, () => reloj) };
}

afterEach(async () => {
  reloj = new Date(2026, 9, 18, 9, 0);
  await Promise.all(abiertas.splice(0).map((db) => db.delete()));
});

describe('repositorio', () => {
  it('usa las preferencias por defecto y guarda cambios', async () => {
    const { repo } = nuevoRepo();
    expect((await repo.leerPreferencias()).fechaInicio).toBe('2026-10-14');
    await repo.guardarPreferencia('compromiso', 'medio');
    expect((await repo.leerPreferencias()).compromiso).toBe('medio');
    await expect(repo.guardarPreferencia('fechaInicio', '2026-02-30')).rejects.toThrow();
  });

  it('genera un único id de dispositivo', async () => {
    const { repo } = nuevoRepo();
    const [a, b] = await Promise.all([repo.dispositivoId(), repo.dispositivoId()]);
    expect(a).toBe(b);
  });

  it('registra una sesión con el contexto del programa de esa fecha', async () => {
    const { repo } = nuevoRepo();
    const sesion = await repo.registrarSesion({
      tipo: 'shine',
      origen: 'manual',
      fechaLocal: '2026-10-16',
      duracionSeg: 1800,
    });
    expect(sesion).toMatchObject({
      trimestre: 1,
      diaSemana: 5,
      reflexion: 'karma',
      soporte: 'buda-enfrente',
    });
    expect(await repo.sesionesEntre('2026-10-14', '2026-10-19')).toHaveLength(1);
  });

  it('rechaza fechas futuras y duraciones inválidas', async () => {
    const { repo } = nuevoRepo();
    await expect(
      repo.registrarSesion({ tipo: 'shine', origen: 'manual', fechaLocal: '2026-10-19', duracionSeg: 1800 }),
    ).rejects.toThrow(/futura/);
    await expect(
      repo.registrarSesion({ tipo: 'shine', origen: 'app', fechaLocal: '2026-10-18', duracionSeg: 0 }),
    ).rejects.toThrow();
  });

  it('solo acepta cantidades negativas como corrección', async () => {
    const { repo } = nuevoRepo();
    await expect(
      repo.registrarConteo({
        practica: 'postraciones',
        cantidad: -5,
        fechaLocal: '2026-10-18',
        origen: 'manual',
      }),
    ).rejects.toThrow();
    const c = await repo.registrarConteo({
      practica: 'postraciones',
      cantidad: -5,
      fechaLocal: '2026-10-18',
      origen: 'correccion',
    });
    expect(c.cantidad).toBe(-5);
  });

  it('el contador escribe un borrador, deshace y consolida en un solo conteo', async () => {
    const { db, repo } = nuevoRepo();
    await repo.sumarAlBorrador('postraciones', 1);
    await repo.sumarAlBorrador('postraciones', 1);
    await repo.sumarAlBorrador('postraciones', 21);
    await repo.deshacerEnBorrador('postraciones');
    expect((await repo.borrador('postraciones'))?.pasos).toEqual([1, 1]);

    expect(await repo.guardarBorrador('postraciones')).toBe(2);
    expect(await repo.borrador('postraciones')).toBeUndefined();
    const conteos = await db.conteos.toArray();
    expect(conteos).toHaveLength(1);
    expect(conteos[0]).toMatchObject({ practica: 'postraciones', cantidad: 2, origen: 'contador' });
  });

  it('un borrador vacío no genera conteos', async () => {
    const { db, repo } = nuevoRepo();
    await repo.sumarAlBorrador('chenresi', 100);
    await repo.deshacerEnBorrador('chenresi');
    expect(await repo.guardarBorrador('chenresi')).toBe(0);
    expect(await db.conteos.count()).toBe(0);
  });

  it('si el borrador quedó de ayer, lo guarda en su día antes de seguir', async () => {
    const { db, repo } = nuevoRepo();
    await repo.sumarAlBorrador('postraciones', 10);
    reloj = new Date(2026, 9, 19, 7, 0);
    await repo.sumarAlBorrador('postraciones', 1);

    const conteos = await db.conteos.toArray();
    expect(conteos).toEqual([expect.objectContaining({ cantidad: 10, fechaLocal: '2026-10-18' })]);
    expect(await repo.borrador('postraciones')).toMatchObject({ fechaLocal: '2026-10-19', pasos: [1] });
  });

  it('al terminar, el conteo lleva el id estable del borrador (también si quedó de ayer)', async () => {
    const { db, repo } = nuevoRepo();
    await repo.sumarAlBorrador('postraciones', 10);
    const deAyer = await repo.borrador('postraciones');
    reloj = new Date(2026, 9, 19, 7, 0);
    await repo.sumarAlBorrador('postraciones', 3);
    const deHoy = await repo.borrador('postraciones');
    await repo.guardarBorrador('postraciones');
    expect((await db.conteos.toArray()).map((c) => c.id).sort()).toEqual(
      [idConteoDeBorrador(deAyer!), idConteoDeBorrador(deHoy!)].sort(),
    );
  });

  describe('restaurar con un conteo sin terminar en la copia', () => {
    const copiaDe = async (repo: ReturnType<typeof nuevoRepo>['repo']) => {
      const lectura = leerCopia(JSON.stringify(await repo.exportarTodo()));
      if (!lectura.ok) throw new Error(lectura.error);
      return lectura.copia;
    };
    const total = async (db: BaseMahamudra, practica: Practica) =>
      (await db.conteos.where('practica').equals(practica).toArray()).reduce((a, c) => a + c.cantidad, 0);

    it('si después se terminó en este teléfono, no lo duplica y queda el número final', async () => {
      const { db, repo } = nuevoRepo();
      await repo.sumarAlBorrador('chenresi', 7);
      const copia = await copiaDe(repo);
      await repo.sumarAlBorrador('chenresi', 5);
      await repo.guardarBorrador('chenresi');

      const resumen = await repo.importarCopia(copia);
      expect(resumen).toMatchObject({ conteosNuevos: 0, conteosRepetidos: 1 });
      expect(await db.conteos.count()).toBe(1);
      expect(await total(db, 'chenresi')).toBe(12);
    });

    it('si sigue abierto en este teléfono, no agrega nada y el borrador queda intacto', async () => {
      const { db, repo } = nuevoRepo();
      await repo.sumarAlBorrador('chenresi', 7);
      const copia = await copiaDe(repo);

      expect(await repo.planificarImportacion(copia)).toMatchObject({
        conteosNuevos: 0,
        conteosRepetidos: 1,
      });
      await repo.importarCopia(copia);
      expect(await db.conteos.count()).toBe(0);
      expect((await repo.borrador('chenresi'))?.pasos).toEqual([7]);

      await repo.guardarBorrador('chenresi');
      expect(await total(db, 'chenresi')).toBe(7);
    });

    it('en un teléfono nuevo, entra como conteo terminado de su día', async () => {
      const origen = nuevoRepo();
      await origen.repo.sumarAlBorrador('chenresi', 7);
      const copia = await copiaDe(origen.repo);

      const destino = nuevoRepo();
      await destino.repo.importarCopia(copia);
      expect(await destino.db.conteos.toArray()).toEqual([
        expect.objectContaining({ cantidad: 7, fechaLocal: '2026-10-18', origen: 'importacion' }),
      ]);
    });

    it('si se restauró antes del arreglo (conteo importado y borrador abierto), al terminar guarda solo la diferencia', async () => {
      const { db, repo } = nuevoRepo();
      await repo.sumarAlBorrador('chenresi', 7);
      const borrador = (await repo.borrador('chenresi'))!;
      // Lo que dejaba la restauración anterior: el conteo de la copia, con el id estable.
      await db.conteos.add({
        id: idConteoDeBorrador(borrador),
        practica: 'chenresi',
        cantidad: 7,
        origen: 'importacion',
        fechaLocal: '2026-10-18',
        creadoEn: '2026-10-18T09:00:00.000Z',
        dispositivoId: 'prueba',
        version: 1,
      });
      await repo.sumarAlBorrador('chenresi', 5);
      await repo.guardarBorrador('chenresi');
      expect(await total(db, 'chenresi')).toBe(12);
      expect(await db.conteos.count()).toBe(2);
    });

    it('si se restauró antes del arreglo y después se deshizo, guarda la diferencia como corrección', async () => {
      const { db, repo } = nuevoRepo();
      await repo.sumarAlBorrador('postraciones', 1);
      await repo.sumarAlBorrador('postraciones', 1);
      await repo.sumarAlBorrador('postraciones', 1);
      const borrador = (await repo.borrador('postraciones'))!;
      const idImportado = idConteoDeBorrador(borrador);
      await db.conteos.add({
        id: idImportado,
        practica: 'postraciones',
        cantidad: 3,
        origen: 'importacion',
        fechaLocal: '2026-10-18',
        creadoEn: '2026-10-18T09:00:00.000Z',
        dispositivoId: 'prueba',
        version: 1,
      });
      await repo.deshacerEnBorrador('postraciones');
      await repo.guardarBorrador('postraciones');
      expect(await total(db, 'postraciones')).toBe(2);
      expect(await db.conteos.toArray()).toContainEqual(
        expect.objectContaining({ cantidad: -1, origen: 'correccion', corrigeId: idImportado }),
      );
    });

    // Un teléfono que restauró antes del arreglo con el borrador abierto: su copia trae el conteo
    // importado y, con el mismo id, el borrador que siguió sumando.
    const copiaConChoque = async () => {
      const { db, repo } = nuevoRepo();
      await repo.sumarAlBorrador('chenresi', 7);
      const [importado] = (await copiaDe(repo)).borradores.map((b) => borradorComoConteo(b, 'prueba')!);
      await db.conteos.add(importado!);
      await repo.sumarAlBorrador('chenresi', 5);
      return { db, repo, copia: await copiaDe(repo) };
    };

    it('si la copia trae el conteo y su borrador abierto, en un teléfono nuevo queda uno solo, con el total del borrador', async () => {
      const { copia } = await copiaConChoque();
      const destino = nuevoRepo();
      expect(await destino.repo.importarCopia(copia)).toMatchObject({
        conteosNuevos: 1,
        conteosRepetidos: 0,
      });
      expect(await destino.db.conteos.count()).toBe(1);
      expect(await total(destino.db, 'chenresi')).toBe(12);

      expect(await destino.repo.importarCopia(copia)).toMatchObject({
        conteosNuevos: 0,
        conteosRepetidos: 1,
      });
      expect(await total(destino.db, 'chenresi')).toBe(12);
    });

    it('esa misma copia en el teléfono de origen no cambia el total, ni antes ni después de terminar', async () => {
      const { db, repo, copia } = await copiaConChoque();
      await repo.importarCopia(copia);
      await repo.guardarBorrador('chenresi');
      expect(await total(db, 'chenresi')).toBe(12);
      await repo.importarCopia(copia);
      expect(await total(db, 'chenresi')).toBe(12);
    });
  });

  it('la copia completa incluye todas las tablas y la versión del esquema', async () => {
    const { repo } = nuevoRepo();
    await repo.registrarSesion({ tipo: 'shine', origen: 'app', fechaLocal: '2026-10-18', duracionSeg: 1800 });
    await repo.registrarConteo({
      practica: 'chenresi',
      cantidad: 300,
      fechaLocal: '2026-10-18',
      origen: 'manual',
    });
    await repo.sumarAlBorrador('postraciones', 5);

    const copia = await repo.exportarTodo();
    expect(copia.app).toBe('mahamudrapp');
    expect(copia.versionEsquema).toBe(1);
    expect(copia.tablas.sesiones).toHaveLength(1);
    expect(copia.tablas.conteos).toHaveLength(1);
    expect(copia.tablas.borradores).toHaveLength(1);
    expect(copia.tablas.ajustes.some((a) => a.clave === 'dispositivoId')).toBe(true);
  });

  it('borrar los registros exige una copia de hoy y conserva los ajustes', async () => {
    const { db, repo } = nuevoRepo();
    await repo.guardarPreferencia('nivel', 2);
    await repo.registrarSesion({ tipo: 'shine', origen: 'app', fechaLocal: '2026-10-18', duracionSeg: 1800 });
    await repo.registrarConteo({
      practica: 'chenresi',
      cantidad: 100,
      fechaLocal: '2026-10-18',
      origen: 'manual',
    });
    await repo.sumarAlBorrador('postraciones', 3);

    await expect(repo.borrarRegistros()).rejects.toThrow(/copia/);
    expect(await db.sesiones.count()).toBe(1);

    await repo.registrarRespaldo('descarga', 2);
    await repo.borrarRegistros();
    expect(await db.sesiones.count()).toBe(0);
    expect(await db.conteos.count()).toBe(0);
    expect(await db.borradores.count()).toBe(0);
    expect((await repo.leerPreferencias()).nivel).toBe(2);
  });

  it('una copia de ayer no alcanza para borrar', async () => {
    const { repo } = nuevoRepo();
    await repo.registrarRespaldo('descarga', 0);
    reloj = new Date(2026, 9, 19, 9, 0);
    await expect(repo.borrarRegistros()).rejects.toThrow(/copia/);
  });

  it('el tamaño de texto por defecto es Pequeño y el valor viejo "chica" se convierte', async () => {
    const { db, repo } = nuevoRepo();
    expect((await repo.leerPreferencias()).escalaTexto).toBe('pequeno');
    await db.ajustes.put({ clave: 'escalaTexto', valor: 'chica', actualizadoEn: '' });
    expect((await repo.leerPreferencias()).escalaTexto).toBe('pequeno');
    await db.ajustes.put({ clave: 'escalaTexto', valor: 'gigante', actualizadoEn: '' });
    expect((await repo.leerPreferencias()).escalaTexto).toBe('pequeno');
  });

  it('la apariencia por defecto es oscura y un valor desconocido vuelve a oscura', async () => {
    const { db, repo } = nuevoRepo();
    expect((await repo.leerPreferencias()).apariencia).toBe('oscura');
    await repo.guardarPreferencia('apariencia', 'automatica');
    expect((await repo.leerPreferencias()).apariencia).toBe('automatica');
    await db.ajustes.put({ clave: 'apariencia', valor: 'violeta', actualizadoEn: '' });
    expect((await repo.leerPreferencias()).apariencia).toBe('oscura');
  });

  it.each([
    ['fechaInicio', 'mañana'],
    ['fechaInicio', '0202-10-14'],
    ['fechaInicio', 20261014],
    ['nivel', 99],
    ['nivel', '2'],
    ['compromiso', 'heroico'],
    ['sonidoContador', 'no'],
  ] as const)('un ajuste dañado (%s: %s) vuelve al de por defecto', async (clave, valor) => {
    const { db, repo } = nuevoRepo();
    await db.ajustes.put({ clave, valor, actualizadoEn: '' });
    expect(await repo.leerPreferencias()).toEqual(PREFERENCIAS_POR_DEFECTO);
  });

  it('la fecha de inicio elegida se respeta, y una imposible no se guarda', async () => {
    const { repo } = nuevoRepo();
    await repo.guardarPreferencia('fechaInicio', '2015-03-01');
    expect((await repo.leerPreferencias()).fechaInicio).toBe('2015-03-01');
    await expect(repo.guardarPreferencia('fechaInicio', '0202-10-14')).rejects.toThrow(/fecha/);
  });

  it('el temporizador de Shiné registra la sesión al cumplirse el tiempo, una sola vez', async () => {
    const { db, repo } = nuevoRepo();
    await repo.iniciarShine(30);
    expect((await repo.leerPreferencias()).minutosShine).toBe(30);
    expect(await repo.cerrarShineSiTermino()).toBe(false);

    reloj = new Date(reloj.getTime() + 31 * 60_000);
    expect(await repo.cerrarShineSiTermino()).toBe(true);
    expect(await repo.cerrarShineSiTermino()).toBe(false);
    expect(await repo.cerrarShine(true)).toBeNull();

    const sesiones = await db.sesiones.toArray();
    expect(sesiones).toHaveLength(1);
    expect(sesiones[0]).toMatchObject({
      tipo: 'shine',
      origen: 'app',
      duracionSeg: 1800,
      fechaLocal: '2026-10-18',
    });
    expect(await repo.shineEnCurso()).toBeNull();
  });

  it('los recordatorios están apagados por defecto y un valor desconocido vuelve al de por defecto', async () => {
    const { db, repo } = nuevoRepo();
    const porDefecto = {
      recordatoriosShine: 'no',
      recordatoriosCantidad: 3,
      recordatoriosCadaMin: 10,
      recordatoriosMadera: 'media',
    };
    expect(await repo.leerPreferencias()).toMatchObject(porDefecto);
    await db.ajustes.bulkPut([
      { clave: 'recordatoriosShine', valor: 'campana', actualizadoEn: '' },
      { clave: 'recordatoriosCantidad', valor: 0, actualizadoEn: '' },
      { clave: 'recordatoriosCadaMin', valor: '10', actualizadoEn: '' },
      { clave: 'recordatoriosMadera', valor: 'bambú', actualizadoEn: '' },
    ]);
    expect(await repo.leerPreferencias()).toMatchObject(porDefecto);
  });

  it('los recordatorios se guardan con la sesión en curso, y la elección queda para la próxima', async () => {
    const { db, repo } = nuevoRepo();
    const iniciada = await repo.iniciarShine(30, { tipo: 'azar', cantidad: 4, cadaMin: 10 });
    expect(iniciada.recordatoriosSeg).toHaveLength(4);
    expect(await repo.shineEnCurso()).toEqual(iniciada);
    expect(await repo.leerPreferencias()).toMatchObject({
      recordatoriosShine: 'azar',
      recordatoriosCantidad: 4,
    });

    // No forman parte del registro de práctica.
    reloj = new Date(reloj.getTime() + 30 * 60_000);
    await repo.cerrarShine(true);
    const [sesion] = await db.sesiones.toArray();
    expect(sesion).toMatchObject({ tipo: 'shine', duracionSeg: 1800 });
    expect(sesion).not.toHaveProperty('recordatoriosSeg');

    await repo.iniciarShine(30, { tipo: 'fijos', cantidad: 4, cadaMin: 10 });
    expect((await repo.shineEnCurso())?.recordatoriosSeg).toEqual([600, 1200]);
    await repo.iniciarShine(30, { tipo: 'no', cantidad: 4, cadaMin: 10 });
    expect(await repo.shineEnCurso()).not.toHaveProperty('recordatoriosSeg');
  });

  it('la madera elegida queda fija durante la sesión, y si está dañada vale la media', async () => {
    const { db, repo } = nuevoRepo();
    await repo.guardarPreferencia('recordatoriosMadera', 'aguda');
    const iniciada = await repo.iniciarShine(30, { tipo: 'fijos', cantidad: 3, cadaMin: 10 });
    await repo.guardarPreferencia('recordatoriosMadera', 'grave');
    expect((await repo.shineEnCurso())?.madera).toBe('aguda');

    await db.ajustes.put({ clave: 'shineEnCurso', valor: { ...iniciada, madera: 7 }, actualizadoEn: '' });
    expect(await repo.shineEnCurso()).toEqual({ ...iniciada, madera: 'media' });
  });

  it('una sesión en curso sin recordatorios (versión anterior) o con recordatorios dañados sigue', async () => {
    const { db, repo } = nuevoRepo();
    const valor = { inicioMs: reloj.getTime(), duracionSeg: 1800, fechaLocal: '2026-10-18' };
    await db.ajustes.put({ clave: 'shineEnCurso', valor, actualizadoEn: '' });
    expect(await repo.shineEnCurso()).toEqual(valor);
    for (const recordatoriosSeg of ['x', [600, null], {}]) {
      await db.ajustes.put({
        clave: 'shineEnCurso',
        valor: { ...valor, recordatoriosSeg },
        actualizadoEn: '',
      });
      expect(await repo.shineEnCurso()).toEqual(valor);
    }
  });

  it('terminar antes guarda lo transcurrido, o nada si fue menos de un minuto o se descarta', async () => {
    const { db, repo } = nuevoRepo();
    await repo.iniciarShine(30);
    reloj = new Date(reloj.getTime() + 12 * 60_000 + 30_000);
    expect((await repo.cerrarShine(true))?.duracionSeg).toBe(750);

    await repo.iniciarShine(30);
    reloj = new Date(reloj.getTime() + 40_000);
    expect(await repo.cerrarShine(true)).toEqual({ sesion: null, duracionSeg: 40 });

    await repo.iniciarShine(30);
    reloj = new Date(reloj.getTime() + 20 * 60_000);
    expect((await repo.cerrarShine(false))?.sesion).toBeNull();

    expect(await db.sesiones.count()).toBe(1);
  });

  it('una sesión que cruza la medianoche pertenece al día en que empezó', async () => {
    const { db, repo } = nuevoRepo();
    reloj = new Date(2026, 9, 18, 23, 50);
    await repo.iniciarShine(30);
    reloj = new Date(2026, 9, 19, 0, 25);
    await repo.cerrarShineSiTermino();
    expect((await db.sesiones.toArray())[0]?.fechaLocal).toBe('2026-10-18');
  });

  it('importar una copia en una app en 0 restaura todo: registros y ajustes', async () => {
    const origen = nuevoRepo();
    await origen.repo.guardarPreferencia('nivel', 2);
    await origen.repo.guardarPreferencia('apariencia', 'clara');
    await origen.repo.registrarSesion({
      tipo: 'shine',
      origen: 'app',
      fechaLocal: '2026-10-18',
      duracionSeg: 1800,
    });
    await origen.repo.registrarConteo({
      practica: 'chenresi',
      cantidad: 300,
      fechaLocal: '2026-10-17',
      origen: 'manual',
    });
    await origen.repo.sumarAlBorrador('postraciones', 21);
    const lectura = leerCopia(JSON.stringify(await origen.repo.exportarTodo()));
    if (!lectura.ok) throw new Error(lectura.error);

    const destino = nuevoRepo();
    expect(await destino.repo.planificarImportacion(lectura.copia)).toMatchObject({
      sesionesNuevas: 1,
      conteosNuevos: 2,
      sesionesRepetidas: 0,
    });
    await destino.repo.importarCopia(lectura.copia);
    expect(await destino.db.sesiones.count()).toBe(1);
    expect((await destino.db.conteos.toArray()).map((c) => c.cantidad).sort()).toEqual([21, 300]);
    expect(await destino.repo.leerPreferencias()).toMatchObject({ nivel: 2, apariencia: 'clara' });
    // El teléfono nuevo conserva su propio id de dispositivo.
    expect(await destino.repo.dispositivoId()).not.toBe(await origen.repo.dispositivoId());
  });

  it('importar dos veces no duplica, y nunca pisa lo que ya había', async () => {
    const origen = nuevoRepo();
    await origen.repo.guardarPreferencia('nivel', 3);
    await origen.repo.registrarSesion({
      tipo: 'shine',
      origen: 'app',
      fechaLocal: '2026-10-18',
      duracionSeg: 1800,
    });
    const lectura = leerCopia(JSON.stringify(await origen.repo.exportarTodo()));
    if (!lectura.ok) throw new Error(lectura.error);

    const destino = nuevoRepo();
    await destino.repo.guardarPreferencia('nivel', 1);
    await destino.repo.registrarSesion({
      tipo: 'shine',
      origen: 'app',
      fechaLocal: '2026-10-16',
      duracionSeg: 600,
    });
    await destino.repo.importarCopia(lectura.copia);
    const segunda = await destino.repo.importarCopia(lectura.copia);

    expect(segunda).toMatchObject({ sesionesNuevas: 0, sesionesRepetidas: 1, ajustesNuevos: 0 });
    expect(await destino.db.sesiones.count()).toBe(2);
    expect((await destino.repo.leerPreferencias()).nivel).toBe(1);
  });

  it('una copia con registros repetidos en cualquier tabla se restaura igual, sin duplicar', async () => {
    const origen = nuevoRepo();
    await origen.repo.guardarPreferencia('nivel', 2);
    await origen.repo.registrarSesion({
      tipo: 'shine',
      origen: 'app',
      fechaLocal: '2026-10-18',
      duracionSeg: 1800,
    });
    await origen.repo.registrarConteo({
      practica: 'chenresi',
      cantidad: 300,
      fechaLocal: '2026-10-18',
      origen: 'manual',
    });
    await origen.repo.registrarRespaldo('descarga', 2);
    const { tablas, ...resto } = await origen.repo.exportarTodo();
    const doble = <T>(lista: T[]) => [...lista, ...lista];
    const lectura = leerCopia(
      JSON.stringify({
        ...resto,
        tablas: {
          ...tablas,
          sesiones: doble(tablas.sesiones),
          conteos: doble(tablas.conteos),
          ajustes: doble(tablas.ajustes),
          respaldos: doble(tablas.respaldos),
        },
      }),
    );
    if (!lectura.ok) throw new Error(lectura.error);

    const { db, repo } = nuevoRepo();
    expect(await repo.importarCopia(lectura.copia)).toMatchObject({
      sesionesNuevas: 1,
      sesionesRepetidas: 0,
      conteosNuevos: 1,
      conteosRepetidos: 0,
      ajustesNuevos: 1,
    });
    expect(await db.sesiones.count()).toBe(1);
    expect(await db.conteos.count()).toBe(1);
    expect(await db.respaldos.count()).toBe(1);
    expect((await repo.leerPreferencias()).nivel).toBe(2);
  });

  it('novedades: una instalación nueva no es usuario existente; con un registro o un ajuste elegido, sí', async () => {
    const nueva = nuevoRepo();
    await nueva.repo.dispositivoId();
    expect(await nueva.repo.estadoNovedades()).toEqual({ usuarioExistente: false });

    const conAjuste = nuevoRepo();
    await conAjuste.repo.guardarPreferencia('apariencia', 'clara');
    expect((await conAjuste.repo.estadoNovedades()).usuarioExistente).toBe(true);

    const conRegistro = nuevoRepo();
    await conRegistro.repo.registrarConteo({
      practica: 'chenresi',
      cantidad: 100,
      fechaLocal: '2026-10-18',
      origen: 'manual',
    });
    expect((await conRegistro.repo.estadoNovedades()).usuarioExistente).toBe(true);
  });

  it('novedades: la marca guarda la fecha, nunca vuelve atrás y no la pisa una copia restaurada', async () => {
    const origen = nuevoRepo();
    await origen.repo.marcarNovedadesVistas('2026-12-01');
    const lectura = leerCopia(JSON.stringify(await origen.repo.exportarTodo()));
    if (!lectura.ok) throw new Error(lectura.error);

    const { repo } = nuevoRepo();
    await repo.marcarNovedadesVistas('2026-12-14');
    expect((await repo.estadoNovedades()).vista).toBe('2026-12-14');
    await repo.marcarNovedadesVistas('2026-11-01');
    expect((await repo.estadoNovedades()).vista).toBe('2026-12-14');
    await expect(repo.marcarNovedadesVistas('2026-02-30')).rejects.toThrow();

    await repo.importarCopia(lectura.copia);
    expect((await repo.estadoNovedades()).vista).toBe('2026-12-14');
  });
});
