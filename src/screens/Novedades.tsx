import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { clasesBoton } from '../components/estilos';
import { Pantalla } from '../components/Pantalla';
import { Tarjeta } from '../components/Tarjeta';
import { repositorio } from '../db/repositorio';
import { formatearFechaCorta } from '../domain/formato';
import { novedades, ultimaFecha } from '../domain/novedades';

/**
 * Qué cambió en la app. Hoy la abre una sola vez después de una actualización, con lo que no se
 * vio (`state.fechas`); desde Ajustes muestra todas las versiones, para releerlas.
 */
export function Novedades() {
  const fechas = (useLocation().state as { fechas?: string[] } | null)?.fechas;

  // Se marca al mostrarla, no al tocar el botón: así se ve una sola vez aunque se salga por las
  // pestañas. Si alguien la cerró sin leer, la encuentra en Ajustes.
  useEffect(() => {
    const ultima = ultimaFecha(novedades);
    if (ultima) void repositorio.marcarNovedadesVistas(ultima);
  }, []);

  if (fechas) {
    const cambios = novedades.filter((n) => fechas.includes(n.fecha)).flatMap((n) => n.cambios);
    return (
      <Pantalla titulo="Novedades" volver={{ a: '/', texto: 'Hoy' }}>
        <Tarjeta titulo="La app se actualizó" subtitulo="Tus registros están intactos.">
          <ListaCambios cambios={cambios} />
        </Tarjeta>
        <Link to="/" replace className={clasesBoton('principal')}>
          Ir a Hoy
        </Link>
      </Pantalla>
    );
  }

  return (
    <Pantalla titulo="Novedades" volver={{ a: '/ajustes', texto: 'Ajustes' }}>
      {novedades.map((n) => (
        <Tarjeta key={n.fecha} titulo={formatearFechaCorta(n.fecha)}>
          <ListaCambios cambios={n.cambios} />
        </Tarjeta>
      ))}
    </Pantalla>
  );
}

function ListaCambios({ cambios }: { cambios: string[] }) {
  return (
    <ul className="list-disc space-y-3 pl-6 leading-relaxed marker:text-oro">
      {cambios.map((c) => (
        <li key={c}>{c}</li>
      ))}
    </ul>
  );
}
