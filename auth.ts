import { compare } from "bcryptjs";
import CredentialsProvider from "next-auth/providers/credentials";
import type { NextAuthOptions } from "next-auth";
import { prisma } from "@/lib/prisma";
import { ESPACIO_PRINCIPAL, espacioDeSesion } from "@/lib/espacio";
import { accederConSupabase } from "@/lib/supabase-auth";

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
      async authorize(credentials) {
        const email = String(credentials?.email ?? "").trim().toLowerCase();
        const password = String(credentials?.password ?? "");
        if (!email || !password) return null;

        const user = await prisma.usuario.findUnique({ where: { email } });
        if (user) {
          // Cuenta del equipo (creada por administración): contraseña con hash bcrypt, como siempre.
          // Un correo que ya existe aquí NUNCA se valida contra Supabase: nadie puede quedarse con una cuenta del equipo registrándola fuera.
          if (!user.password) return null;
          const validPassword = await compare(password, user.password);
          if (!validPassword) return null;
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
          if (acceso.motivo === "sin-confirmar") throw new Error("EMAIL_SIN_CONFIRMAR");
          return null;
        }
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