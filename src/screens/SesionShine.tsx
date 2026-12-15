import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { obtenerContexto } from '../audio/contexto';
import { sonarCuencoInicio } from '../audio/cuenco';
import { sonarMadera } from '../audio/madera';
import { cancelarSonidos, mantenerSonidos, terminarSonidos } from '../audio/sonidosSesion';
import { AnilloReloj } from '../components/AnilloReloj';
import { claseCampoNumero, clasePildora, clasesBoton } from '../components/estilos';
import { Lungta } from '../components/Lungta';
import { SelectorCantidad } from '../components/SelectorCantidad';
import { repositorio, type ShineEnCurso } from '../db/repositorio';
import { infoDelDia } from '../domain/calendario';
import { formatearMinutos } from '../domain/formato';
import { programa } from '../domain/programa';
import {
  pasosDeCantidad,
  pasosDeIntervalo,
  resumenRecordatorios,
  type ConfigRecordatorios,
  type TipoRecordatorios,
} from '../domain/recordatorios';
import { guiaShine, textoPagina } from '../domain/sesiones';
import {
  estadoTemporizador,
  formatearReloj,
  MINUTOS_MAXIMOS,
  MINUTOS_MINIMOS,
  minutosValidos,
  SEGUNDOS_MINIMOS_PARA_GUARDAR,
} from '../domain/temporizador';
import { useHoy } from '../hooks/useHoy';
import { usePantallaEncendida } from '../hooks/usePantallaEncendida';
import { usePreferencias } from '../hooks/usePreferencias';

const TIPOS_DE_RECORDATORIOS: { id: TipoRecordatorios; titulo: string }[] = [
  { id: 'no', titulo: 'No' },
  { id: 'azar', titulo: 'Al azar' },
  { id: 'fijos', titulo: 'Cada tanto' },
];

type Fin = { duracionSeg: number; guardada: boolean };

/** Temporizador de la sesión de Shiné: cuenco al comenzar y al terminar, y registro automático. */
export function SesionShine() {
  const enCurso = useLiveQuery(() => repositorio.shineEnCurso(), []);
  const [fin, setFin] = useState<Fin | null>(null);
  const pantallaEncendida = usePantallaEncendida();

  let contenido;
  if (fin) contenido = <Terminada fin={fin} />;
  else if (enCurso === undefined) contenido = null;
  else if (enCurso === null) contenido = <Preparar />;
  else contenido = <EnCurso enCurso={enCurso} alTerminar={setFin} />;

  return (
    <div className="tema-practica flex min-h-dvh flex-col bg-fondo pt-[env(safe-area-inset-top)] pb-[max(1rem,env(safe-area-inset-bottom))] text-tinta">
      <Lungta />
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 pt-4">
        {contenido}
        {!pantallaEncendida && !fin && (
          <p className="text-center text-tenue">
            Este navegador no puede mantener la pantalla encendida: si se apaga, el cuenco final puede no
            sonar.
          </p>
        )}
      </div>
    </div>
  );
}

function Preparar() {
  const hoy = useHoy();
  const prefs = usePreferencias();
  // Como texto, igual que en Registrar: guardado como número, al borrar quedaba "0" y al escribir, "030".
  const [minutos, setMinutos] = useState<string | null>(null);
  const [tipoElegido, setTipo] = useState<TipoRecordatorios | null>(null);
  const [cantidad, setCantidad] = useState<number | null>(null);
  const [cadaMin, setCadaMin] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!prefs) return null;
  const elegidos = minutos ?? String(prefs.minutosShine);
  const info = infoDelDia(hoy, prefs.fechaInicio, programa);

  const tipo = tipoElegido ?? prefs.recordatoriosShine;
  const recordatorios: ConfigRecordatorios = {
    tipo,
    cantidad: cantidad ?? prefs.recordatoriosCantidad,
    cadaMin: cadaMin ?? prefs.recordatoriosCadaMin,
  };
  // Mientras el campo de minutos está vacío o a medio escribir, los topes son los de la última sesión.
  const minutosSesion = minutosValidos(Number(elegidos)) ? Number(elegidos) : prefs.minutosShine;

  async function comenzar() {
    const n = Number(elegidos);
    // Se revisa antes del cuenco, para que no suene si la sesión no va a empezar.
    if (elegidos.trim() === '' || !minutosValidos(n)) {
      setError(`Escribí un número de minutos entre ${MINUTOS_MINIMOS} y ${MINUTOS_MAXIMOS}.`);
      return;
    }
    // Primero el sonido, todavía dentro del toque: en iOS es lo que habilita el audio.
    sonarCuencoInicio();
    try {
      await repositorio.iniciarShine(n, recordatorios);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo comenzar.');
    }
  }

  return (
    <>
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-[2rem] leading-tight font-semibold">Shiné</h1>
        {/* En teléfonos angostos con letra muy grande se achica: si no, sobresalía de la pantalla. */}
        <Link
          to="/"
          className={`${clasesBoton('secundario', 'w-auto')} shrink-0 whitespace-nowrap max-[359px]:min-h-[max(48px,min(3rem,17vw))] max-[359px]:px-[min(1.5rem,8vw)] max-[359px]:text-[min(1rem,5.65vw)]`}
        >
          Volver
        </Link>
      </header>

      {info && (
        <p className="text-tenue">
          Soporte de hoy: <span className="font-semibold text-tinta">{info.soporte.titulo}</span>
        </p>
      )}

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Minutos de meditación</h2>
        <label htmlFor="minutos-shine" className="block text-tenue">
          Tocá el recuadro y escribí el número.
          <span className="sr-only"> Minutos de meditación</span>
        </label>
        <input
          id="minutos-shine"
          type="number"
          inputMode="numeric"
          min={MINUTOS_MINIMOS}
          max={MINUTOS_MAXIMOS}
          step={1}
          value={elegidos}
          onChange={(e) => {
            setMinutos(e.target.value);
            setError(null);
          }}
          className={claseCampoNumero}
        />
      </section>

      <section className="space-y-3">
        <h2 id="titulo-recordatorios" className="text-xl font-semibold">
          Recordatorios
        </h2>
        <p className="text-tenue">Un sonido de madera para notar si estás presente.</p>
        <div role="group" aria-labelledby="titulo-recordatorios" className="flex flex-wrap gap-2">
          {TIPOS_DE_RECORDATORIOS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tipo === t.id}
              className={clasePildora(tipo === t.id)}
              onClick={() => {
                setTipo(t.id);
                setError(null);
              }}
            >
              {t.titulo}
            </button>
          ))}
        </div>
        {tipo !== 'no' && (
          <>
            <p id="pregunta-recordatorios" className="font-semibold">
              {tipo === 'azar' ? '¿Cuántos?' : '¿Cada cuántos minutos?'}
            </p>
            {tipo === 'azar' ? (
              <SelectorCantidad
                key="azar"
                etiquetadoPor="pregunta-recordatorios"
                valor={recordatorios.cantidad}
                {...pasosDeCantidad(recordatorios.cantidad, minutosSesion * 60)}
                nombreMenos="Un recordatorio menos"
                nombreMas="Un recordatorio más"
                alElegir={setCantidad}
              />
            ) : (
              <SelectorCantidad
                key="fijos"
                etiquetadoPor="pregunta-recordatorios"
                valor={recordatorios.cadaMin}
                {...pasosDeIntervalo(recordatorios.cadaMin, minutosSesion * 60)}
                nombreMenos="Menos minutos"
                nombreMas="Más minutos"
                alElegir={setCadaMin}
              />
            )}
            {minutosValidos(Number(elegidos)) && (
              <p role="status">{resumenRecordatorios(recordatorios, minutosSesion)}</p>
            )}
            <button
              type="button"
              className={clasesBoton()}
              onClick={() => sonarMadera(prefs.recordatoriosMadera)}
            >
              Escuchar el sonido
            </button>
          </>
        )}
      </section>

      <div className="mt-auto space-y-3">
        {error && (
          <p role="alert" className="font-semibold">
            {error}
          </p>
        )}
        <button
          type="button"
          className={`${clasesBoton('principal')} min-h-[4.5rem] text-xl`}
          onClick={comenzar}
        >
          Comenzar
        </button>
        <p className="text-center text-tenue">
          Suena el cuenco al comenzar y al terminar. La pantalla queda encendida: no cierres la app ni
          bloquees el teléfono.
        </p>
      </div>
    </>
  );
}

function EnCurso({ enCurso, alTerminar }: { enCurso: ShineEnCurso; alTerminar: (fin: Fin) => void }) {
  const navigate = useNavigate();
  const [ahora, setAhora] = useState(() => Date.now());
  const [confirmando, setConfirmando] = useState(false);
  const [sonidoPendiente, setSonidoPendiente] = useState(false);
  const cerrando = useRef(false);
  const estado = estadoTemporizador(enCurso.inicioMs, enCurso.duracionSeg, ahora);

  // El reloj se redibuja con la hora real; nunca se cuentan ticks. De paso se agendan los sonidos que
  // falten: si la sesión se retomó tras cerrar la app, el navegador pide un toque antes. Salir de la
  // pantalla no los cancela: la sesión sigue y suenan igual.
  useEffect(() => {
    const actualizar = () => {
      setAhora(Date.now());
      setSonidoPendiente(!mantenerSonidos(enCurso));
    };
    const alVolver = () => {
      if (document.visibilityState === 'visible') obtenerContexto();
      setAhora(Date.now());
    };
    obtenerContexto();
    const intervalo = setInterval(actualizar, 250);
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [enCurso]);

  // Al cumplirse el tiempo: cuenco (si no se vuelve demasiado tarde) y registro automático.
  useEffect(() => {
    if (!estado.terminado || cerrando.current) return;
    cerrando.current = true;
    terminarSonidos(enCurso);
    // Se avisa antes de cerrar en la base, para no mostrar un instante la pantalla de preparar.
    alTerminar({ duracionSeg: enCurso.duracionSeg, guardada: true });
    void repositorio.cerrarShine(true);
  }, [estado.terminado, enCurso, alTerminar]);

  async function terminarAntes(guardar: boolean) {
    cerrando.current = true;
    cancelarSonidos(enCurso);
    if (guardar) {
      alTerminar({ duracionSeg: estado.transcurridoSeg, guardada: true });
      await repositorio.cerrarShine(true);
    } else {
      await repositorio.cerrarShine(false);
      navigate('/');
    }
  }

  // El anillo avanza con fracciones de segundo, para que se mueva suave.
  const fraccionFina = Math.min(1, Math.max(0, (ahora - enCurso.inicioMs) / (enCurso.duracionSeg * 1000)));

  if (confirmando) {
    const puedeGuardar = estado.transcurridoSeg >= SEGUNDOS_MINIMOS_PARA_GUARDAR;
    const minutos = formatearMinutos(estado.transcurridoSeg);
    return (
      <div className="my-auto space-y-4">
        <h1 className="text-[1.75rem] leading-tight font-semibold">¿Terminar la sesión ahora?</h1>
        <p className="text-tenue">
          {puedeGuardar ? `Llevás ${minutos}.` : 'Pasó menos de un minuto: no hay nada para guardar.'}
        </p>
        {puedeGuardar && (
          <button type="button" className={clasesBoton('principal')} onClick={() => terminarAntes(true)}>
            Guardar {minutos}
          </button>
        )}
        <button type="button" className={clasesBoton()} onClick={() => terminarAntes(false)}>
          No guardar
        </button>
        <button type="button" className={clasesBoton()} onClick={() => setConfirmando(false)}>
          Seguir meditando
        </button>
      </div>
    );
  }

  return (
    <>
      <h1 className="sr-only">Sesión de Shiné en curso</h1>
      <div className="flex flex-1 flex-col justify-center gap-6">
        <AnilloReloj
          fraccion={fraccionFina}
          centro={formatearReloj(estado.restanteSeg)}
          pie={`de ${formatearMinutos(enCurso.duracionSeg)}`}
        />
        <p className="sr-only" aria-live="polite">
          {estado.restanteSeg % 300 === 0 ? `Quedan ${formatearMinutos(estado.restanteSeg)}` : ''}
        </p>
      </div>
      {sonidoPendiente && (
        <button type="button" className={clasesBoton('principal')} onClick={obtenerContexto}>
          {enCurso.recordatoriosSeg?.some((s) => s > estado.transcurridoSeg)
            ? 'Activar los sonidos'
            : 'Activar el cuenco final'}
        </button>
      )}
      <button type="button" className={clasesBoton()} onClick={() => setConfirmando(true)}>
        Terminar antes
      </button>
    </>
  );
}

function Terminada({ fin }: { fin: Fin }) {
  const dedicacion = guiaShine.pasos.at(-1);
  return (
    <div className="my-auto space-y-5 text-center">
      <p className="font-serif text-[2rem] leading-tight font-semibold">Sesión terminada</p>
      <p className="text-lg">
        {fin.guardada ? `Quedó registrada: ${formatearMinutos(fin.duracionSeg)}.` : 'No se registró.'}
      </p>
      {dedicacion && (
        <p className="text-tenue">
          Para cerrar: {dedicacion.titulo.toLowerCase()} ({textoPagina(dedicacion)}).
        </p>
      )}
      <Link to="/" className={clasesBoton('principal')}>
        Volver a Hoy
      </Link>
    </div>
  );
}
