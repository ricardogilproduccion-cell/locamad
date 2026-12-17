import { compare } from "bcryptjs";
import CredentialsProvider from "next-auth/providers/credentials";
import type { NextAuthOptions } from "next-auth";
import { prisma } from "@/lib/prisma";
import { ESPACIO_PRINCIPAL, espacioDeSesion } from "@/lib/espacio";
import { accederConSupabase } from "@/lib/supabase-auth";
import { errorDeBloqueo, ipDeCabeceras } from "@/lib/limite-acceso";
import { abrirIntentoDeAcceso } from "@/lib/limite-acceso-servidor";
import { SERVICIO_NO_DISPONIBLE } from "@/lib/acceso-cuenta";

const secret = process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET;

if (process.env.NODE_ENV === "production" && !secret) {
  throw new Error("Configura NEXTAUTH_SECRET antes de iniciar LocaMad en producción.");
}

export const authOptions: NextAuthOptions = {
  secret,
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  providers: [
    CredentialsProvider({
      name: "Credenciales",
      credentials: {
        email: { label: "Correo electrónico", type: "email" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(credentials, peticion) {
        const email = String(credentials?.email ?? "").trim().toLowerCase().slice(0, 254);
        const password = String(credentials?.password ?? "");
        if (!email || !password) return null;

        // Freno a la fuerza bruta: durante un bloqueo no se llega a comprobar la contraseña, exista o no la cuenta.
        const intento = await abrirIntentoDeAcceso(email, ipDeCabeceras(peticion?.headers));
        if (intento.espera > 0) throw new Error(errorDeBloqueo(intento.espera));

        const user = await prisma.usuario.findUnique({ where: { email } }).catch(async (error: unknown) => {
          await intento.anular();
          // El mensaje de un error lanzado aquí llega al navegador: al formulario va un código, el detalle se queda en los logs.
          console.error("Acceso: no se pudo consultar la cuenta.", error instanceof Error ? error.message : error);
          throw new Error(SERVICIO_NO_DISPONIBLE);
        });
        if (user) {
          // Cuenta del equipo (creada por administración): contraseña con hash bcrypt, como siempre.
          // Un correo que ya existe aquí NUNCA se valida contra Supabase: nadie puede quedarse con una cuenta del equipo registrándola fuera.
          if (!user.password) return null;
          const validPassword = await compare(password, user.password);
          if (!validPassword) return null;
          await intento.acierto();
          return {
            id: user.id,
            email: user.email,
            name: user.nombre,
            rol: user.rol,
            espacio: ESPACIO_PRINCIPAL,
          };
        }

        // Cuenta propia: Supabase Auth (correo confirmado). Trabaja en su espacio, con rol de gestión solo sobre lo suyo.
        const acceso = await accederConSupabase(email, password);
        if (!acceso.ok) {
          // El texto llega al formulario: «sin confirmar» solo se dice a quien ya acertó con la contraseña.
          if (acceso.motivo === "sin-confirmar") {
            await intento.acierto();
            throw new Error("EMAIL_SIN_CONFIRMAR");
          }
          // Un 429 cuenta como intento: no debe servir para saltarse el freno.
          if (acceso.motivo === "limite") throw new Error(errorDeBloqueo(60));
          if (acceso.motivo === "no-disponible" || acceso.motivo === "caido") await intento.anular();
          if (acceso.motivo === "caido") throw new Error(SERVICIO_NO_DISPONIBLE);
          return null;
        }
        await intento.acierto();
        return { id: acceso.cuenta.id, email: acceso.cuenta.email, name: acceso.cuenta.nombre, rol: "LOCALIZACIONES", espacio: acceso.cuenta.espacio };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.rol = user.rol;
        token.espacio = user.espacio ?? ESPACIO_PRINCIPAL;
      }
      return token;
    },
    async session({ session, token }) {
      // Hora real de caducidad de la cookie: el navegador la usa para saber cuándo soltar su copia local.
      if (typeof token.exp === "number") session.caduca = token.exp * 1000;
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.rol = token.rol ?? "INVITADO";
        // Una sesión anterior a esta versión no trae espacio: es del equipo principal.
        session.user.espacio = espacioDeSesion(token);
      }
      return session;
    },
  },
};