import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { sonarMadera } from '../audio/madera';
import { claseCampoFecha, claseOpcion, clasesBoton } from '../components/estilos';
import { GrupoSeccion } from '../components/GrupoSeccion';
import { Pantalla } from '../components/Pantalla';
import { Seccion } from '../components/Seccion';
import { repositorio, type Apariencia, type EscalaTexto, type Preferencias } from '../db/repositorio';
import { esFechaInicioValida, FECHA_MINIMA, sumarMeses } from '../domain/fechas';
import { contar, formatearFechaCorta, haceCuanto } from '../domain/formato';
import { novedades, ultimaFecha } from '../domain/novedades';
import { programa } from '../domain/programa';
import type { Madera } from '../domain/recordatorios';
import { useHoy } from '../hooks/useHoy';
import { useInstalacion } from '../hooks/useInstalacion';
import { usePreferencias } from '../hooks/usePreferencias';
import { useUnaVez } from '../hooks/useUnaVez';

const APARIENCIAS: { id: Apariencia; titulo: string; descripcion: string }[] = [
  { id: 'automatica', titulo: 'Automática', descripcion: 'Sigue el modo claro u oscuro del teléfono.' },
  { id: 'clara', titulo: 'Clara', descripcion: 'Fondo claro, como papel.' },
  { id: 'oscura', titulo: 'Oscura', descripcion: 'Poca luz en la pantalla, para meditar.' },
];

/** La fecha de las últimas novedades hace de versión: el número de package.json nunca cambió. */
const ultimaVersion = ultimaFecha(novedades);

const ESCALAS: { id: EscalaTexto; titulo: string }[] = [
  { id: 'pequeno', titulo: 'Pequeño' },
  { id: 'normal', titulo: 'Normal' },
  { id: 'grande', titulo: 'Grande' },
  { id: 'muy-grande', titulo: 'Muy grande' },
];

const MADERAS: { id: Madera; titulo: string }[] = [
  { id: 'grave', titulo: 'Grave' },
  { id: 'media', titulo: 'Media' },
  { id: 'aguda', titulo: 'Aguda' },
];

export function Ajustes() {
  const prefs = usePreferencias();
  if (!prefs) return null;
  return <FormularioAjustes prefs={prefs} />;
}

function FormularioAjustes({ prefs }: { prefs: Preferencias }) {
  const instalacion = useInstalacion();
  // El año de práctica puede empezar más adelante, pero no más de un año: sería un error de tipeo.
  const fechaMaxima = sumarMeses(useHoy(), 12);
  const [fecha, setFecha] = useState(prefs.fechaInicio);
  const [fechaGuardada, setFechaGuardada] = useState(false);
  const almacenamiento = useAlmacenamientoPersistente();

  const fechaUtil = esFechaInicioValida(fecha) && fecha <= fechaMaxima;

  async function guardarFecha() {
    if (!fechaUtil) return;
    await repositorio.guardarPreferencia('fechaInicio', fecha);
    setFechaGuardada(true);
  }

  return (
    <Pantalla titulo="Ajustes">
      {/* Primero lo que se usa seguido; después, en el orden en que se configura la primera vez. */}
      <GrupoSeccion titulo="Tus registros">
        <Registros />
      </GrupoSeccion>

      <GrupoSeccion titulo="Tu programa">
        <Seccion nivel={3} titulo="Inicio del año de práctica">
          <p className="text-tenue">Ahora: {formatearFechaCorta(prefs.fechaInicio)}.</p>
          <label htmlFor="fecha-inicio" className="sr-only">
            Fecha de inicio
          </label>
          <input
            id="fecha-inicio"
            type="date"
            min={FECHA_MINIMA}
            max={fechaMaxima}
            value={fecha}
            onChange={(e) => {
              setFecha(e.target.value);
              setFechaGuardada(false);
            }}
            className={claseCampoFecha}
          />
          <button
            type="button"
            className={clasesBoton()}
            disabled={fecha === prefs.fechaInicio || !fechaUtil}
            onClick={guardarFecha}
          >
            Guardar la fecha
          </button>
          {fechaGuardada && <p role="status">Fecha guardada.</p>}
        </Seccion>

        <Seccion nivel={3} titulo="Nivel">
          <fieldset className="space-y-2">
            <legend className="sr-only">Nivel del programa</legend>
            {programa.niveles.map((n) => (
              <label key={n.numero} className={claseOpcion}>
                <input
                  type="radio"
                  name="nivel"
                  checked={prefs.nivel === n.numero}
                  onChange={() => repositorio.guardarPreferencia('nivel', n.numero)}
                  className="size-6 shrink-0 accent-acento"
                />
                <span>
                  <span className="block">
                    Nivel {n.numero} · {n.nombre}
                  </span>
                  {prefs.nivel === n.numero && (
                    <span className="block font-normal text-tenue">{n.compromiso}</span>
                  )}
                </span>
              </label>
            ))}
          </fieldset>
        </Seccion>

        {prefs.nivel === 1 && (
          <Seccion nivel={3} titulo="Compromiso de práctica">
            <fieldset className="space-y-2">
              <legend className="sr-only">Compromiso de práctica</legend>
              {programa.compromisos.map((c) => (
                <label key={c.id} className={claseOpcion}>
                  <input
                    type="radio"
                    name="compromiso"
                    checked={prefs.compromiso === c.id}
                    onChange={() => repositorio.guardarPreferencia('compromiso', c.id)}
                    className="size-6 shrink-0 accent-acento"
                  />
                  <span>
                    <span className="block">{c.titulo}</span>
                    <span className="block font-normal text-tenue">{c.descripcion}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          </Seccion>
        )}
      </GrupoSeccion>

      <GrupoSeccion titulo="Pantalla y sonido">
        <Seccion nivel={3} titulo="Tamaño del texto">
          <fieldset className="space-y-2">
            <legend className="sr-only">Tamaño del texto</legend>
            {ESCALAS.map((e) => (
              <label key={e.id} className={claseOpcion}>
                <input
                  type="radio"
                  name="escala"
                  checked={prefs.escalaTexto === e.id}
                  onChange={() => repositorio.guardarPreferencia('escalaTexto', e.id)}
                  className="size-6 accent-acento"
                />
                {e.titulo}
              </label>
            ))}
          </fieldset>
        </Seccion>

        <Seccion nivel={3} titulo="Apariencia">
          <fieldset className="space-y-2">
            <legend className="sr-only">Apariencia</legend>
            {APARIENCIAS.map((a) => (
              <label key={a.id} className={claseOpcion}>
                <input
                  type="radio"
                  name="apariencia"
                  checked={prefs.apariencia === a.id}
                  onChange={() => repositorio.guardarPreferencia('apariencia', a.id)}
                  className="size-6 shrink-0 accent-acento"
                />
                <span>
                  <span className="block">{a.titulo}</span>
                  <span className="block font-normal text-tenue">{a.descripcion}</span>
                </span>
              </label>
            ))}
          </fieldset>
        </Seccion>

        <Seccion nivel={3} titulo="Sonido al contar">
          <fieldset className="space-y-2">
            <legend className="sr-only">Sonido al contar</legend>
            {[true, false].map((valor) => (
              <label key={String(valor)} className={claseOpcion}>
                <input
                  type="radio"
                  name="sonido"
                  checked={prefs.sonidoContador === valor}
                  onChange={() => repositorio.guardarPreferencia('sonidoContador', valor)}
                  className="size-6 accent-acento"
                />
                {valor ? 'Sí, un sonido suave en cada toque' : 'No, en silencio'}
              </label>
            ))}
          </fieldset>
        </Seccion>

        <Seccion nivel={3} titulo="Madera de los recordatorios">
          <p className="text-tenue">
            Suena en Shiné, si activás los recordatorios. Tocá una para escucharla.
          </p>
          <fieldset className="space-y-2">
            <legend className="sr-only">Madera de los recordatorios</legend>
            {MADERAS.map((m) => (
              <label key={m.id} className={claseOpcion}>
                {/* El sonido va en onClick: así también suena al tocar la que ya está elegida. */}
                <input
                  type="radio"
                  name="madera"
                  checked={prefs.recordatoriosMadera === m.id}
                  onChange={() => repositorio.guardarPreferencia('recordatoriosMadera', m.id)}
                  onClick={() => sonarMadera(m.id)}
                  className="size-6 accent-acento"
                />
                {m.titulo}
              </label>
            ))}
          </fieldset>
        </Seccion>
      </GrupoSeccion>

      <GrupoSeccion titulo="Este teléfono">
        <Seccion nivel={3} titulo="Este teléfono">
          <p>{instalacion.instalada ? 'La app está instalada.' : 'La app todavía no está instalada.'}</p>
          {!instalacion.instalada && (
            <Link to="/instalar" className={clasesBoton()}>
              Cómo instalarla
            </Link>
          )}
          {almacenamiento !== null && (
            <p className="text-tenue">
              {almacenamiento
                ? 'El navegador se comprometió a no borrar tus registros.'
                : 'El navegador no garantiza conservar tus registros: hacé copias seguido.'}
            </p>
          )}
        </Seccion>

        <BorrarRegistros />
      </GrupoSeccion>

      {/* Al pie, con el mismo estilo de botón que los accesos de arriba (una fila fina se veía poco). */}
      <div className="space-y-2">
        <Link to="/novedades" state={{ desde: '/ajustes' }} className={clasesBoton()}>
          Ver las novedades
        </Link>
        {ultimaVersion && (
          <p className="text-center text-tenue">Versión del {formatearFechaCorta(ultimaVersion)}</p>
        )}
      </div>
    </Pantalla>
  );
}

function Registros() {
  const hoy = useHoy();
  const ultima = useLiveQuery(() => repositorio.ultimoRespaldo(), []);
  return (
    <Seccion nivel={3} titulo="Registros">
      <Link to="/historial" className={clasesBoton()}>
        Ver lo registrado
      </Link>
      <Link to="/registrar" className={clasesBoton()}>
        Registrar o corregir
      </Link>
      <Link to="/respaldo" className={clasesBoton()}>
        Copia de seguridad
      </Link>
      <p className="text-tenue">
        {ultima
          ? `Última copia: ${haceCuanto(ultima.fechaLocal, hoy)}.`
          : 'Todavía no hiciste ninguna copia de seguridad.'}
      </p>
    </Seccion>
  );
}

const claseBotonPeligro =
  'inline-flex w-full min-h-[max(56px,3rem)] items-center justify-center rounded-full border-2 border-peligro px-6 ' +
  'font-semibold';

/**
 * Borrado de todos los registros, con resguardos: exige una copia hecha hoy y una
 * confirmación que dice cuánto se va a borrar. Los ajustes se conservan.
 */
function BorrarRegistros() {
  const hoy = useHoy();
  const ultima = useLiveQuery(() => repositorio.ultimoRespaldo(), []);
  const registros = useLiveQuery(() => repositorio.cantidadDeRegistros(), []);
  const [confirmando, setConfirmando] = useState(false);
  const [estado, setEstado] = useState<string | null>(null);
  const { ocupado, correr } = useUnaVez();
  if (!registros) return null;

  const total = registros.sesiones + registros.conteos;
  const copiaDeHoy = ultima?.fechaLocal === hoy;

  function borrar() {
    const terminar = (mensaje: string) => {
      setEstado(mensaje);
      setConfirmando(false);
    };
    void correr(
      async () => {
        await repositorio.borrarRegistros();
        terminar('Se borraron todos los registros.');
      },
      (err) => terminar(err instanceof Error ? err.message : 'No se pudo borrar.'),
    );
  }

  return (
    <Seccion nivel={3} titulo="Borrar todos los registros">
      {estado && <p role="status">{estado}</p>}
      {total === 0 ? (
        !estado && <p className="text-tenue">No hay registros guardados.</p>
      ) : (
        <>
          <p className="text-tenue">
            Borra todas las sesiones y conteos de este teléfono; tus ajustes se conservan. Lo borrado solo se
            puede recuperar restaurando la copia de hoy.
          </p>
          {!copiaDeHoy ? (
            <>
              <p>Para poder borrar, primero hacé una copia de seguridad hoy.</p>
              <Link to="/respaldo" className={clasesBoton()}>
                Hacer una copia
              </Link>
            </>
          ) : !confirmando ? (
            <button
              type="button"
              className={`${claseBotonPeligro} text-peligro`}
              onClick={() => setConfirmando(true)}
            >
              Borrar todos los registros
            </button>
          ) : (
            <div className="space-y-3 rounded-2xl border-2 border-peligro p-4">
              <p role="alert" className="font-semibold">
                ¿Seguro? Se van a borrar {contar(registros.sesiones, 'sesión', 'sesiones')} y{' '}
                {contar(registros.conteos, 'conteo', 'conteos')}. No se puede deshacer.
              </p>
              <button
                type="button"
                className={`${claseBotonPeligro} bg-peligro text-superficie`}
                disabled={ocupado}
                onClick={borrar}
              >
                Sí, borrar todo
              </button>
              <button type="button" className={clasesBoton()} onClick={() => setConfirmando(false)}>
                No, cancelar
              </button>
            </div>
          )}
        </>
      )}
    </Seccion>
  );
}

function useAlmacenamientoPersistente(): boolean | null {
  const [persistente, setPersistente] = useState<boolean | null>(null);
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersistente, () => setPersistente(null));
  }, []);
  return persistente;
}
