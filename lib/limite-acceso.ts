// Freno a la fuerza bruta en el inicio de sesión: intentos fallidos por correo + IP, por correo y por IP, con bloqueos
// cada vez más largos. Lógica sin red: el almacén persistente (para compartir la cuenta entre instancias) se inyecta.

const MINUTO = 60_000;
/** Duración de cada bloqueo sucesivo; a partir del último se repite. */
export const ESCALONES_MS = [MINUTO, 5 * MINUTO, 15 * MINUTO, 60 * MINUTO];
/** Sin fallos durante este tiempo, la cuenta empieza de cero. */
export const OLVIDO_MS = 24 * 60 * MINUTO;
/**
 * Fallos que disparan el primer bloqueo. El estrecho es correo + IP; los otros dos son más holgados para que nadie pueda
 * dejar fuera a otra persona equivocándose a propósito, ni una oficina entera quede bloqueada por compartir IP.
 */
export const UMBRALES = { par: 5, cuenta: 20, ip: 30 } as const;

export interface RegistroAcceso {
  fallos: number;
  bloqueadoHasta: number;
  ultimo: number;
}

/** Copia compartida de los registros. Si falla, el freno sigue funcionando en memoria. */
export interface AlmacenAcceso {
  leer(claves: string[]): Promise<Map<string, RegistroAcceso>>;
  guardar(registros: Map<string, RegistroAcceso>): Promise<void>;
  borrar(claves: string[]): Promise<void>;
}

export interface Intento {
  /** Segundos que faltan para poder volver a probar; 0 = se puede comprobar la contraseña. */
  espera: number;
  /** La contraseña era correcta: se olvidan los fallos de esa cuenta y se descuenta este intento de la IP. */
  acierto(): Promise<void>;
  /** No se pudo comprobar (servicio caído): el intento no cuenta. */
  anular(): Promise<void>;
}

const vigente = (registro: RegistroAcceso | undefined, ahora: number) => (registro && ahora - registro.ultimo < OLVIDO_MS ? registro : undefined);

export function anotarFallo(previo: RegistroAcceso | undefined, umbral: number, ahora: number): RegistroAcceso {
  const fallos = (vigente(previo, ahora)?.fallos ?? 0) + 1;
  const escalon = ESCALONES_MS[Math.min(fallos - umbral, ESCALONES_MS.length - 1)];
  return { fallos, ultimo: ahora, bloqueadoHasta: fallos >= umbral ? ahora + escalon : 0 };
}

export const segundosDeEspera = (registros: Iterable<RegistroAcceso | undefined>, ahora: number) => {
  let hasta = 0;
  for (const registro of registros) hasta = Math.max(hasta, registro?.bloqueadoHasta ?? 0);
  return hasta > ahora ? Math.ceil((hasta - ahora) / 1000) : 0;
};

const peor = (a: RegistroAcceso | undefined, b: RegistroAcceso | undefined) => (!a ? b : !b ? a : { fallos: Math.max(a.fallos, b.fallos), bloqueadoHasta: Math.max(a.bloqueadoHasta, b.bloqueadoHasta), ultimo: Math.max(a.ultimo, b.ultimo) });

const sinEfecto = async () => {};

export function crearLimitador({ almacen, huella, ahora = Date.now }: { almacen?: AlmacenAcceso; huella: (texto: string) => string; ahora?: () => number }) {
  const memoria = new Map<string, RegistroAcceso>();

  const clavesDe = (correo: string, ip: string | null) => [
    { clave: huella(`cuenta:${correo}`), umbral: UMBRALES.cuenta, deCuenta: true },
    ...(ip ? [{ clave: huella(`par:${correo}|${ip}`), umbral: UMBRALES.par, deCuenta: true }, { clave: huella(`ip:${ip}`), umbral: UMBRALES.ip, deCuenta: false }] : [{ clave: huella(`par:${correo}|`), umbral: UMBRALES.par, deCuenta: true }]),
  ];

  const compartido = async <T>(accion: (a: AlmacenAcceso) => Promise<T>): Promise<T | null> => {
    if (!almacen) return null;
    try {
      return await accion(almacen);
    } catch {
      return null;
    }
  };

  return async function abrirIntento(correo: string, ip: string | null): Promise<Intento> {
    const claves = clavesDe(correo, ip);
    const instante = ahora();
    const bloqueado = (espera: number): Intento => ({ espera, acierto: sinEfecto, anular: sinEfecto });

    const locales = claves.map(({ clave }) => memoria.get(clave));
    const esperaLocal = segundosDeEspera(locales, instante);
    if (esperaLocal > 0) return bloqueado(esperaLocal);

    // El intento se cuenta ANTES de comprobar la contraseña (y sin esperas de por medio): una ráfaga en paralelo no cuela.
    claves.forEach(({ clave, umbral }, i) => memoria.set(clave, anotarFallo(locales[i], umbral, instante)));
    if (memoria.size > 5000) for (const [clave, registro] of memoria) if (!vigente(registro, instante)) memoria.delete(clave);

    const remotos = await compartido((a) => a.leer(claves.map((c) => c.clave)));
    const esperaRemota = remotos ? segundosDeEspera(remotos.values(), instante) : 0;
    if (esperaRemota > 0) {
      for (const { clave } of claves) {
        const unido = peor(memoria.get(clave), remotos?.get(clave));
        if (unido) memoria.set(clave, unido);
      }
      return bloqueado(esperaRemota);
    }

    const previos = claves.map(({ clave }, i) => peor(locales[i], remotos?.get(clave)));
    const contados = new Map(claves.map(({ clave, umbral }, i) => [clave, anotarFallo(previos[i], umbral, instante)]));
    for (const [clave, registro] of contados) memoria.set(clave, registro);
    await compartido((a) => a.guardar(contados));

    const deshacer = async (olvidarCuenta: boolean) => {
      const borrar: string[] = [];
      const restaurar = new Map<string, RegistroAcceso>();
      claves.forEach(({ clave, deCuenta }, i) => {
        const previo = previos[i];
        if ((olvidarCuenta && deCuenta) || !previo) {
          memoria.delete(clave);
          borrar.push(clave);
        } else {
          memoria.set(clave, previo);
          restaurar.set(clave, previo);
        }
      });
      if (borrar.length > 0) await compartido((a) => a.borrar(borrar));
      if (restaurar.size > 0) await compartido((a) => a.guardar(restaurar));
    };

    return { espera: 0, acierto: () => deshacer(true), anular: () => deshacer(false) };
  };
}

/** Error que `authorize` lanza hacia el formulario cuando hay bloqueo. */
export const errorDeBloqueo = (segundos: number) => `ACCESO_BLOQUEADO:${segundos}`;

export function mensajeDeBloqueo(error: string | null | undefined): string | null {
  const segundos = Number(/^ACCESO_BLOQUEADO:(\d+)$/.exec(error ?? "")?.[1]);
  if (!Number.isFinite(segundos)) return null;
  const minutos = Math.max(1, Math.ceil(segundos / 60));
  return `Demasiados intentos fallidos. Por seguridad, el acceso queda bloqueado temporalmente: vuelve a probar en ${minutos} ${minutos === 1 ? "minuto" : "minutos"}.`;
}

/** IP del cliente según la cabecera que pone la plataforma; null si no hay ninguna. */
export function ipDeCabeceras(cabeceras: Record<string, unknown> | undefined): string | null {
  const real = cabeceras?.["x-real-ip"];
  const reenviada = cabeceras?.["x-forwarded-for"];
  const bruto = typeof real === "string" && real.trim() ? real : typeof reenviada === "string" ? reenviada.split(",")[0] : "";
  return bruto.trim().slice(0, 60) || null;
}
