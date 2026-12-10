import type { RolUsuario } from "@prisma/client";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    /** Instante (ms) en que caduca la cookie de sesión. */
    caduca?: number;
    user: {
      id: string;
      rol: RolUsuario;
      /** Espacio de trabajo: «principal» (equipo existente) o el id de la cuenta propia. */
      espacio: string;
    } & DefaultSession["user"];
  }

  interface User {
    rol: RolUsuario;
    espacio?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    rol?: RolUsuario;
    espacio?: string;
  }
}