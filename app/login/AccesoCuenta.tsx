"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { CircleAlert, CircleCheck, LoaderCircle, LogIn, MailCheck, UserPlus } from "lucide-react";
import { solicitarAlta } from "@/lib/alta-cuenta";
import { solicitarAcceso } from "@/lib/acceso-cuenta";
import { MAX_NOMBRE, MIN_CONTRASENA, destinoSeguro, validarRegistro, type DatosRegistro } from "@/lib/espacio";
import CampoContrasena from "@/app/components/CampoContrasena";

type Modo = "acceso" | "registro";

const etiqueta = "flex flex-col gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#6B6962]";
const entrada =
  "h-11 border border-[#D6D3D1] bg-white px-3 font-sans text-sm font-normal normal-case tracking-normal text-[#111111] outline-none placeholder:text-[#6B6962] focus:border-[#1B3B2B] focus-visible:ring-2 focus-visible:ring-[#1B3B2B]/30";
const boton =
  "flex h-11 w-full items-center justify-center gap-2 bg-[#1B3B2B] font-mono text-[11px] font-semibold uppercase tracking-wider text-white transition-colors hover:bg-[#14362B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B3B2B] disabled:cursor-not-allowed disabled:opacity-60";
const error = "text-xs text-[#9b422d]";
const avisoError = "flex scroll-my-4 items-start gap-2 border border-[#9b422d]/35 bg-[#FBEDEA] px-3 py-2.5 text-xs leading-5 text-[#9b422d]";
const avisoSinCargar = "aviso-sin-cargar text-xs leading-5 text-[#9b422d]";
const TARDA_EN_CARGAR = "Esto está tardando más de lo normal. Comprueba la conexión y recarga la página.";

// false en el servidor y hasta que React ha enganchado el formulario; true después.
const sinSuscripcion = () => () => undefined;
const useListo = () => useSyncExternalStore(sinSuscripcion, () => true, () => false);

/** Acceso y alta de cuenta con la estética editorial. `destino` (p. ej. un enlace de invitación) se conserva en ambos flujos. */
export default function AccesoCuenta({ modoInicial, confirmado }: { modoInicial: Modo; confirmado: boolean }) {
  const [modo, setModo] = useState<Modo>(modoInicial);
  const idBase = useId();
  const destino = () => destinoSeguro(new URLSearchParams(window.location.search).get("destino"));

  return (
    <div>
      <div aria-label="Acceso a LocaMAD" className="mb-6 grid grid-cols-2 border border-[#D6D3D1] bg-white p-0.5" role="tablist">
        {([
          ["acceso", "Iniciar sesión"],
          ["registro", "Crear cuenta"],
        ] as const).map(([id, texto]) => (
          <button
            aria-controls={`${idBase}-${id}`}
            aria-selected={modo === id}
            className={`h-10 font-mono text-[11px] uppercase tracking-wider transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1B3B2B] ${modo === id ? "bg-[#1B3B2B] text-white" : "text-[#4B4A45] hover:bg-[#F1F0EC]"}`}
            id={`${idBase}-tab-${id}`}
            key={id}
            onClick={() => setModo(id)}
            role="tab"
            type="button"
          >
            {texto}
          </button>
        ))}
      </div>
      {confirmado && modo === "acceso" && (
        <p className="mb-4 flex items-start gap-2 border border-[#B9C9BE] bg-[#EAF1EC] px-3 py-2.5 text-xs leading-5 text-[#1B3B2B]" role="status">
          <CircleCheck aria-hidden="true" className="mt-0.5 shrink-0" size={14} /> Correo confirmado. Ya puedes iniciar sesión con tu contraseña.
        </p>
      )}
      <div aria-labelledby={`${idBase}-tab-${modo}`} id={`${idBase}-${modo}`} role="tabpanel">
        {modo === "acceso" ? <FormularioAcceso destino={destino} idBase={idBase} /> : <FormularioRegistro destino={destino} idBase={idBase} irAAcceso={() => setModo("acceso")} />}
      </div>
    </div>
  );
}

export function FormularioAcceso({ destino, idBase }: { destino: () => string; idBase: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // Un objeto nuevo por intento: el aviso se vuelve a traer a la vista aunque el mensaje sea el mismo.
  const [fallo, setFallo] = useState<{ texto: string } | null>(null);
  const [pendiente, setPendiente] = useState(false);
  const listo = useListo();
  const aviso = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    aviso.current?.scrollIntoView({ block: "nearest" });
  }, [fallo]);

  const enviar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    setFallo(null);
    const correo = email.trim();
    if (!correo && !password) return setFallo({ texto: "Escribe tu correo y tu contraseña." });
    if (!correo.includes("@")) return setFallo({ texto: "Escribe un correo electrónico válido." });
    if (!password) return setFallo({ texto: "Escribe tu contraseña." });
    setPendiente(true);
    try {
      const adonde = destino();
      const resultado = await solicitarAcceso({ email: correo, password, destino: adonde });
      if (!resultado.ok) return setFallo({ texto: resultado.error });
      window.location.assign(adonde);
    } catch {
      setFallo({ texto: "No se pudo iniciar sesión. Recarga la página e inténtalo de nuevo." });
    } finally {
      setPendiente(false);
    }
  };

  return (
    <form className="space-y-4" noValidate onSubmit={enviar}>
      <label className={etiqueta} htmlFor={`${idBase}-correo`}>
        Correo electrónico
        <input autoComplete="username" className={entrada} id={`${idBase}-correo`} onChange={(e) => setEmail(e.target.value)} placeholder="nombre@productora.es" required type="email" value={email} />
      </label>
      <div className={etiqueta}>
        <label htmlFor={`${idBase}-clave`}>Contraseña</label>
        <CampoContrasena autoComplete="current-password" className={entrada} id={`${idBase}-clave`} onChange={(e) => setPassword(e.target.value)} placeholder="Introduce tu contraseña" required value={password} />
      </div>
      {fallo && (
        <div className={avisoError} ref={aviso} role="alert">
          <CircleAlert aria-hidden="true" className="mt-0.5 shrink-0" size={14} />
          <span>{fallo.texto}</span>
        </div>
      )}
      <button className={boton} disabled={!listo || pendiente} type="submit">
        {pendiente || !listo ? <LoaderCircle aria-hidden="true" className="animate-spin" size={16} /> : <LogIn aria-hidden="true" size={16} />}
        {!listo ? "Cargando…" : pendiente ? "Validando…" : "Acceder"}
      </button>
      {!listo && <p className={avisoSinCargar}>{TARDA_EN_CARGAR}</p>}
    </form>
  );
}

export function FormularioRegistro({ destino, idBase, irAAcceso }: { destino: () => string; idBase: string; irAAcceso: () => void }) {
  const [datos, setDatos] = useState<DatosRegistro>({ email: "", nombre: "", password: "", confirmar: "" });
  const [web, setWeb] = useState("");
  const [campos, setCampos] = useState<Partial<Record<keyof DatosRegistro, string>>>({});
  const [fallo, setFallo] = useState("");
  const [pendiente, setPendiente] = useState(false);
  const [enviado, setEnviado] = useState<{ mensaje: string; confirmacion: boolean } | null>(null);
  const listo = useListo();
  const aviso = useRef<HTMLDivElement | null>(null);
  const confirmacion = useRef<HTMLDivElement | null>(null);

  // Con el teclado del móvil abierto cabe media pantalla: el aviso, o la confirmación, se trae a la vista.
  // `campos` es un objeto nuevo en cada intento, así que también se repite si el mensaje es el mismo.
  useEffect(() => {
    aviso.current?.scrollIntoView({ block: "nearest" });
  }, [fallo, campos]);
  useEffect(() => {
    confirmacion.current?.scrollIntoView({ block: "nearest" });
  }, [enviado]);

  const cambiar = (campo: keyof DatosRegistro) => (e: { target: { value: string } }) => setDatos((actual) => ({ ...actual, [campo]: e.target.value }));

  const enviar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    setFallo("");
    // Los errores de un campo se repiten junto al botón: en un móvil, el campo puede haber quedado fuera de la pantalla.
    const problemas = validarRegistro(datos);
    setCampos(problemas);
    if (Object.keys(problemas).length > 0) {
      setFallo(Object.values(problemas).join(" "));
      return;
    }
    setPendiente(true);
    try {
      const resultado = await solicitarAlta({ ...datos, email: datos.email.trim(), web, destino: destino() });
      if (resultado.ok) {
        setEnviado({ mensaje: resultado.mensaje, confirmacion: resultado.confirmacion });
        return;
      }
      setCampos(resultado.campos ?? {});
      const detalle = Object.values(resultado.campos ?? {}).join(" ");
      setFallo(detalle ? `${resultado.error} ${detalle}` : resultado.error);
    } catch {
      setFallo("No se pudo crear la cuenta. Recarga la página e inténtalo de nuevo.");
    } finally {
      setPendiente(false);
    }
  };

  if (enviado) {
    return (
      <div className="space-y-4" ref={confirmacion} role="status">
        <p className="flex items-center gap-2 font-serif text-xl text-[#111111]">
          {enviado.confirmacion ? <MailCheck aria-hidden="true" className="text-[#1B3B2B]" size={20} /> : <CircleCheck aria-hidden="true" className="text-[#1B3B2B]" size={20} />}
          {enviado.confirmacion ? "Confirma tu correo" : "Cuenta lista"}
        </p>
        <p className="text-sm leading-6 text-[#4B4A45]">{enviado.mensaje}</p>
        <p className="text-xs leading-5 text-[#6B6962]">{enviado.confirmacion ? "¿No llega? Mira en spam o correo no deseado. " : ""}Tu espacio de trabajo empieza vacío: solo verás lo que crees tú o aquello a lo que te inviten.</p>
        <button className={boton} onClick={irAAcceso} type="button">
          <LogIn aria-hidden="true" size={16} /> {enviado.confirmacion ? "Ya lo he confirmado" : "Iniciar sesión"}
        </button>
      </div>
    );
  }

  return (
    <form className="space-y-4" noValidate onSubmit={enviar}>
      <label className={etiqueta} htmlFor={`${idBase}-r-correo`}>
        Correo electrónico
        <input aria-describedby={campos.email ? `${idBase}-e-correo` : undefined} aria-invalid={Boolean(campos.email)} autoComplete="email" className={entrada} id={`${idBase}-r-correo`} onChange={cambiar("email")} placeholder="nombre@productora.es" required type="email" value={datos.email} />
        {campos.email && (
          <span className={error} id={`${idBase}-e-correo`} role="alert">
            {campos.email}
          </span>
        )}
      </label>
      <label className={etiqueta} htmlFor={`${idBase}-r-nombre`}>
        Nombre o cargo <span className="normal-case tracking-normal">(opcional)</span>
        <input autoComplete="name" className={entrada} id={`${idBase}-r-nombre`} maxLength={MAX_NOMBRE} onChange={cambiar("nombre")} placeholder="Ana Ruiz · Localizadora" type="text" value={datos.nombre} />
      </label>
      <div className={etiqueta}>
        <label htmlFor={`${idBase}-r-clave`}>Contraseña</label>
        <CampoContrasena aria-describedby={`${idBase}-ayuda-clave`} aria-invalid={Boolean(campos.password)} autoComplete="new-password" className={entrada} id={`${idBase}-r-clave`} onChange={cambiar("password")} required value={datos.password} />
        <span className={campos.password ? error : "text-xs normal-case tracking-normal text-[#6B6962]"} id={`${idBase}-ayuda-clave`} role={campos.password ? "alert" : undefined}>
          {campos.password ?? `Mínimo ${MIN_CONTRASENA} caracteres, con letras y al menos un número.`}
        </span>
      </div>
      <div className={etiqueta}>
        <label htmlFor={`${idBase}-r-confirmar`}>Repite la contraseña</label>
        <CampoContrasena aria-describedby={campos.confirmar ? `${idBase}-e-confirmar` : undefined} aria-invalid={Boolean(campos.confirmar)} autoComplete="new-password" className={entrada} id={`${idBase}-r-confirmar`} onChange={cambiar("confirmar")} required value={datos.confirmar} />
        {campos.confirmar && (
          <span className={error} id={`${idBase}-e-confirmar`} role="alert">
            {campos.confirmar}
          </span>
        )}
      </div>
      {/* Campo trampa para bots: oculto a personas y a lectores de pantalla. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          No rellenar
          <input autoComplete="off" name="web" onChange={(e) => setWeb(e.target.value)} tabIndex={-1} type="text" value={web} />
        </label>
      </div>
      <p className="text-xs leading-5 text-[#6B6962]">Si hay que confirmar el correo, te enviaremos un enlace. Tu cuenta empieza con un espacio de trabajo propio y vacío.</p>
      {fallo && (
        <div className={avisoError} ref={aviso} role="alert">
          <CircleAlert aria-hidden="true" className="mt-0.5 shrink-0" size={14} />
          <span>{fallo}</span>
        </div>
      )}
      {/* Hasta que la página está lista no se puede pulsar: un envío nativo recargaría sin crear la cuenta ni decir nada. */}
      <button className={boton} disabled={!listo || pendiente} type="submit">
        {pendiente || !listo ? <LoaderCircle aria-hidden="true" className="animate-spin" size={16} /> : <UserPlus aria-hidden="true" size={16} />}
        {!listo ? "Cargando…" : pendiente ? "Creando cuenta…" : "Crear cuenta"}
      </button>
      {!listo && <p className={avisoSinCargar}>{TARDA_EN_CARGAR}</p>}
    </form>
  );
}
