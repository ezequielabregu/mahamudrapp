import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const INICIO = Date.UTC(2026, 9, 22, 12);
const MIN = 60_000;

/** Reloj de audio simulado: avanza con la hora real, salvo en pausa (iOS en segundo plano). */
class ContextoFalso {
  state = 'running';
  private base = Date.now();
  private pausadoEn: number | null = null;
  private bloqueado = false;
  private pendientes: (() => void)[] = [];
  pedidos = 0;
  get currentTime() {
    return ((this.pausadoEn ?? Date.now()) - this.base) / 1000;
  }
  pausar() {
    this.state = 'interrupted';
    this.pausadoEn = Date.now();
  }
  /** El navegador no deja arrancar el audio hasta un toque: resume() queda pendiente, sin fallar. */
  bloquear() {
    this.pausar();
    this.state = 'suspended';
    this.bloqueado = true;
  }
  tocar() {
    this.bloqueado = false;
    void this.resume();
    this.pendientes.splice(0).forEach((cumplir) => cumplir());
  }
  resume(): Promise<void> {
    this.pedidos++;
    if (this.bloqueado) return new Promise((cumplir) => this.pendientes.push(cumplir));
    if (this.pausadoEn !== null) this.base += Date.now() - this.pausadoEn;
    this.pausadoEn = null;
    this.state = 'running';
    return Promise.resolve();
  }
}

interface Sonido {
  que: 'madera' | 'cuenco';
  cuando: number;
  cancelado: boolean;
  madera?: string;
}

let ctx: ContextoFalso;
let agendados: Sonido[];
let sonidos: typeof import('./sonidosSesion');
let obtenerContexto: () => unknown;

const instrumento = (que: Sonido['que']) => (_: unknown, cuando: number, madera?: string) => {
  const sonido: Sonido = { que, cuando, cancelado: false, madera };
  agendados.push(sonido);
  return () => void (sonido.cancelado = true);
};
/** Minutos de la sesión en que va a sonar lo que sigue en pie, según la hora real. */
const enPie = (que: Sonido['que']) =>
  agendados
    .filter((s) => s.que === que && !s.cancelado)
    .map((s) => Math.round(((Date.now() - INICIO) / 1000 + s.cuando - ctx.currentTime) / 6) / 10);

const sesion = { inicioMs: INICIO, duracionSeg: 1800, recordatoriosSeg: [600, 1200] };

beforeEach(async () => {
  vi.useFakeTimers({ now: INICIO });
  ctx = new ContextoFalso();
  agendados = [];
  vi.stubGlobal('AudioContext', function () {
    return ctx;
  });
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('document', { visibilityState: 'visible' });
  vi.resetModules();
  vi.doMock('./madera', () => ({ agendarMadera: instrumento('madera') }));
  vi.doMock('./cuenco', () => ({ agendarCuencoFinal: instrumento('cuenco') }));
  ({ obtenerContexto } = await import('./contexto'));
  sonidos = await import('./sonidosSesion');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('sonidos de la sesión', () => {
  it('sin audio habilitado avisa que falta un toque y no agenda nada', () => {
    expect(sonidos.mantenerSonidos(sesion)).toBe(false);
    expect(agendados).toEqual([]);
    obtenerContexto();
    expect(sonidos.mantenerSonidos(sesion)).toBe(true);
    expect(enPie('madera')).toEqual([10, 20]);
    expect(enPie('cuenco')).toEqual([30]);
  });

  it('salir de la pantalla y volver no duplica, y terminar antes no deja nada sonando', () => {
    obtenerContexto();
    sonidos.mantenerSonidos(sesion);
    vi.advanceTimersByTime(5 * MIN);
    sonidos.mantenerSonidos({ ...sesion });
    expect(agendados).toHaveLength(3);
    sonidos.cancelarSonidos(sesion);
    sonidos.mantenerSonidos(sesion);
    vi.advanceTimersByTime(40 * MIN);
    expect(agendados).toHaveLength(3);
    expect(agendados.every((s) => s.cancelado)).toBe(true);
  });

  it('al retomar a mitad de sesión agenda solo lo que falta', () => {
    vi.setSystemTime(INICIO + 12 * MIN);
    ctx = new ContextoFalso();
    obtenerContexto();
    sonidos.mantenerSonidos(sesion);
    expect(enPie('madera')).toEqual([20]);
    expect(enPie('cuenco')).toEqual([30]);
  });

  it('si iOS pausó el audio, lo que pasó no suena tarde y lo que falta vuelve a su hora', () => {
    obtenerContexto();
    sonidos.mantenerSonidos(sesion);
    vi.advanceTimersByTime(8 * MIN);
    ctx.pausar();
    vi.advanceTimersByTime(5 * MIN);
    obtenerContexto();
    vi.advanceTimersByTime(1000);
    expect(enPie('madera')).toEqual([20]);
    expect(enPie('cuenco')).toEqual([30]);
  });

  it('al cumplirse el tiempo deja sonar el cuenco agendado, una sola vez', () => {
    obtenerContexto();
    sonidos.mantenerSonidos(sesion);
    vi.advanceTimersByTime(30 * MIN + 1000);
    sonidos.terminarSonidos(sesion);
    expect(agendados.filter((s) => s.que === 'cuenco' && !s.cancelado)).toHaveLength(1);
  });

  it.each([
    ['hasta un minuto tarde, el cuenco suena al volver', 30.5, 1],
    ['más tarde, ya no suena', 40, 0],
  ])('si el final pasó en segundo plano: %s', (_, vuelta, cuencos) => {
    obtenerContexto();
    sonidos.mantenerSonidos(sesion);
    vi.advanceTimersByTime(25 * MIN);
    ctx.pausar();
    vi.setSystemTime(INICIO + vuelta * MIN);
    vi.advanceTimersByTime(1000);
    sonidos.terminarSonidos(sesion);
    expect(agendados.filter((s) => s.que === 'cuenco' && !s.cancelado)).toHaveLength(cuencos);
  });

  const cuencosEnPie = () => agendados.filter((s) => s.que === 'cuenco' && !s.cancelado);

  it.each([
    ['horas después, no suena nada', 180, 0],
    ['dentro del minuto, suena una sola vez', 0.5, 1],
  ])('si al terminar el audio no estaba habilitado y se toca %s', async (_, minutos, cuencos) => {
    ctx.bloquear();
    obtenerContexto();
    expect(sonidos.mantenerSonidos(sesion)).toBe(false);
    vi.setSystemTime(INICIO + 30 * MIN);
    sonidos.terminarSonidos(sesion);
    sonidos.terminarSonidos(sesion);
    expect(cuencosEnPie()).toHaveLength(0);

    vi.setSystemTime(INICIO + (30 + minutos) * MIN);
    ctx.tocar();
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(1000);
    expect(cuencosEnPie()).toHaveLength(cuencos);
  });

  it.each([
    ['dentro del minuto, suena al volver, una sola vez', 0.5, 1],
    ['después del minuto, ya no suena', 2, 0],
  ])('si terminó con la app oculta y el audio pausado, y se vuelve %s', async (_, minutos, cuencos) => {
    obtenerContexto();
    sonidos.mantenerSonidos(sesion);
    vi.advanceTimersByTime(29 * MIN);
    vi.stubGlobal('document', { visibilityState: 'hidden' });
    ctx.bloquear();
    const pedidos = ctx.pedidos;
    vi.advanceTimersByTime(MIN);
    // La pantalla de la sesión también avisa que terminó.
    sonidos.terminarSonidos(sesion);
    vi.advanceTimersByTime(minutos * MIN);
    // Mientras espera, solo mira: no le pide al navegador que arranque el audio en cada vuelta.
    expect(ctx.pedidos - pedidos).toBeLessThanOrEqual(1);

    vi.stubGlobal('document', { visibilityState: 'visible' });
    ctx.tocar();
    await vi.advanceTimersByTimeAsync(1000);
    expect(cuencosEnPie()).toHaveLength(cuencos);
    expect(cuencosEnPie().every((s) => s.cuando - ctx.currentTime < 1)).toBe(true);
  });

  it('suena la madera con la que empezó la sesión', () => {
    obtenerContexto();
    sonidos.mantenerSonidos({ ...sesion, madera: 'grave' });
    expect(agendados.filter((s) => s.que === 'madera').map((s) => s.madera)).toEqual(['grave', 'grave']);
  });

  it('una sesión nueva reemplaza los sonidos de la anterior', () => {
    obtenerContexto();
    sonidos.mantenerSonidos(sesion);
    vi.advanceTimersByTime(2 * MIN);
    sonidos.cancelarSonidos(sesion);
    sonidos.mantenerSonidos({ inicioMs: Date.now(), duracionSeg: 600 });
    expect(enPie('madera')).toEqual([]);
    expect(enPie('cuenco')).toEqual([12]);
  });
});
