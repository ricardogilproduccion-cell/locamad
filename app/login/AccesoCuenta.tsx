"use client";

import { useId, useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { CircleCheck, LoaderCircle, LogIn, MailCheck, UserPlus } from "lucide-react";
import { mensajeDeBloqueo } from "@/lib/limite-acceso";
import { MAX_NOMBRE, MIN_CONTRASENA, destinoSeguro, validarRegistro, type DatosRegistro } from "@/lib/espacio";
import CampoContrasena from "@/app/components/CampoContrasena";

type Modo = "acceso" | "registro";

const etiqueta = "flex flex-col gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#6B6962]";
const entrada =
  "h-11 border border-[#D6D3D1] bg-white px-3 font-sans text-sm font-normal normal-case tracking-normal text-[#111111] outline-none placeholder:text-[#6B6962] focus:border-[#1B3B2B] focus-visible:ring-2 focus-visible:ring-[#1B3B2B]/30";
const boton =
  "flex h-11 w-full items-center justify-center gap-2 bg-[#1B3B2B] font-mono text-[11px] font-semibold uppercase tracking-wider text-white transition-colors hover:bg-[#14362B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B3B2B] disabled:cursor-not-allowed disabled:opacity-60";
const error = "text-xs text-[#9b422d]";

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

function FormularioAcceso({ destino, idBase }: { destino: () => string; idBase: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fallo, setFallo] = useState("");
  const [pendiente, setPendiente] = useState(false);

  const enviar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    setFallo("");
    setPendiente(true);
    const adonde = destino();
    try {
      const resultado = await signIn("credentials", { email, password, redirect: false, callbackUrl: adonde });
      if (!resultado || resultado.error) {
        const bloqueo = mensajeDeBloqueo(resultado?.error);
        setFallo(bloqueo ?? (resultado?.error === "EMAIL_SIN_CONFIRMAR" ? "Todavía no has confirmado tu correo. Abre el enlace que te enviamos y vuelve a intentarlo." : "Correo o contraseña incorrectos."));
        return;
      }
      window.location.assign(adonde);
    } catch {
      setFallo("No se pudo iniciar sesión. Inténtalo de nuevo.");
    } finally {
      setPendiente(false);
    }
  };

  return (
    <form className="space-y-4" onSubmit={enviar}>
      <label className={etiqueta} htmlFor={`${idBase}-correo`}>
        Correo electrónico
        <input autoComplete="username" className={entrada} id={`${idBase}-correo`} onChange={(e) => setEmail(e.target.value)} placeholder="nombre@productora.es" required type="email" value={email} />
      </label>
      <div className={etiqueta}>
        <label htmlFor={`${idBase}-clave`}>Contraseña</label>
        <CampoContrasena autoComplete="current-password" className={entrada} id={`${idBase}-clave`} onChange={(e) => setPassword(e.target.value)} placeholder="Introduce tu contraseña" required value={password} />
      </div>
      {fallo && (
        <p className={error} role="alert">
          {fallo}
        </p>
      )}
      <button className={boton} disabled={pendiente} type="submit">
        {pendiente ? <LoaderCircle aria-hidden="true" className="animate-spin" size={16} /> : <LogIn aria-hidden="true" size={16} />}
        {pendiente ? "Validando…" : "Acceder"}
      </button>
    </form>
  );
}

function FormularioRegistro({ destino, idBase, irAAcceso }: { destino: () => string; idBase: string; irAAcceso: () => void }) {
  const [datos, setDatos] = useState<DatosRegistro>({ email: "", nombre: "", password: "", confirmar: "" });
  const [web, setWeb] = useState("");
  const [campos, setCampos] = useState<Partial<Record<keyof DatosRegistro, string>>>({});
  const [fallo, setFallo] = useState("");
  const [pendiente, setPendiente] = useState(false);
  const [enviado, setEnviado] = useState("");

  const cambiar = (campo: keyof DatosRegistro) => (e: { target: { value: string } }) => setDatos((actual) => ({ ...actual, [campo]: e.target.value }));

  const enviar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    setFallo("");
    const problemas = validarRegistro(datos);
    setCampos(problemas);
    if (Object.keys(problemas).length > 0) return;
    setPendiente(true);
    try {
      const respuesta = await fetch("/api/registro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...datos, web, destino: destino() }),
      });
      const cuerpo = (await respuesta.json().catch(() => ({}))) as { mensaje?: string; error?: string; campos?: typeof campos };
      if (!respuesta.ok) {
        if (cuerpo.campos) setCampos(cuerpo.campos);
        setFallo(cuerpo.error ?? "No se pudo crear la cuenta. Inténtalo de nuevo.");
        return;
      }
      setEnviado(cuerpo.mensaje ?? "Revisa tu correo para confirmar la cuenta.");
    } catch {
      setFallo("No se pudo contactar con el servidor. Comprueba la conexión.");
    } finally {
      setPendiente(false);
    }
  };

  if (enviado) {
    return (
      <div className="space-y-4" role="status">
        <p className="flex items-center gap-2 font-serif text-xl text-[#111111]">
          <MailCheck aria-hidden="true" className="text-[#1B3B2B]" size={20} /> Confirma tu correo
        </p>
        <p className="text-sm leading-6 text-[#4B4A45]">{enviado}</p>
        <p className="text-xs leading-5 text-[#6B6962]">¿No llega? Mira en spam o correo no deseado. Tu espacio de trabajo empieza vacío: solo verás lo que crees tú o aquello a lo que te inviten.</p>
        <button className={boton} onClick={irAAcceso} type="button">
          <LogIn aria-hidden="true" size={16} /> Ya lo he confirmado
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
      <p className="text-xs leading-5 text-[#6B6962]">Te enviaremos un enlace para confirmar el correo. Tu cuenta empieza con un espacio de trabajo propio y vacío.</p>
      {fallo && (
        <p className={error} role="alert">
          {fallo}
        </p>
      )}
      <button className={boton} disabled={pendiente} type="submit">
        {pendiente ? <LoaderCircle aria-hidden="true" className="animate-spin" size={16} /> : <UserPlus aria-hidden="true" size={16} />}
        {pendiente ? "Creando cuenta…" : "Crear cuenta"}
      </button>
    </form>
  );
}
