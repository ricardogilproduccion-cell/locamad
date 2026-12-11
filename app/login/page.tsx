import type { Metadata } from "next";
import { connection } from "next/server";
import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { authOptions } from "@/auth";
import { destinoSeguro } from "@/lib/espacio";
import AccesoCuenta from "./AccesoCuenta";
import LimpiezaSinSesion from "./LimpiezaSinSesion";

export const metadata: Metadata = {
  title: "Acceso | LocaMad",
  description: "Inicia sesión o crea tu cuenta de LocaMad para organizar localizaciones de rodaje.",
};

type Parametros = Promise<{ [clave: string]: string | string[] | undefined }>;

export default function LoginPage({ searchParams }: { searchParams: Parametros }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F3EE]" />}>
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginContent({ searchParams }: { searchParams: Parametros }) {
  await connection();
  const parametros = await searchParams;
  const session = await getServerSession(authOptions);
  // Con sesión iniciada se vuelve a donde se iba (p. ej. el enlace de invitación), nunca a otro sitio.
  if (session) redirect(destinoSeguro(typeof parametros.destino === "string" ? parametros.destino : ""));
  const registro = parametros.modo === "registro";

  return (
    <main className="lienzo grid min-h-screen place-items-center bg-[#F5F3EE] px-5 py-10 text-[#111111]">
      <LimpiezaSinSesion />
      <div className="w-full max-w-[440px] border border-[#D6D3D1] bg-[#FBFAF6] shadow-sm">
        <div className="border-b border-[#E0DCD0] px-7 py-6">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center bg-[#1B3B2B] text-white">
              <span className="font-serif text-[17px] font-bold tracking-[0.02em]">LM</span>
            </div>
            <div>
              <p className="font-serif text-lg font-semibold tracking-[0.06em]">LOCAMAD</p>
              <p className="meta-tecnica mt-0.5 text-[10px] uppercase tracking-[0.12em] text-[#6B6962]">Localizaciones de rodaje</p>
            </div>
          </div>
        </div>
        <div className="px-7 py-7">
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#6B6962]">Área de trabajo</p>
          <h1 className="mt-2 font-serif text-3xl leading-tight">{registro ? "Crea tu cuenta" : "Bienvenido"}</h1>
          <p className="mt-2 text-sm leading-6 text-[#4B4A45]">
            {registro ? "Tu propio espacio para proyectos y localizaciones. Si te han invitado a un proyecto, entrarás directo a él." : "Accede al catálogo y a las herramientas de producción."}
          </p>
          {parametros.caducada === "1" && (
            <p className="mt-4 border border-[#B9C9BE] bg-[#EAF1EC] px-3 py-2.5 text-xs leading-5 text-[#1B3B2B]" role="status">
              Tu sesión ha caducado. Vuelve a iniciar sesión para seguir trabajando.
            </p>
          )}
          <div className="mt-6">
            <AccesoCuenta confirmado={parametros.confirmado === "1"} modoInicial={registro ? "registro" : "acceso"} />
          </div>
        </div>
      </div>
    </main>
  );
}
