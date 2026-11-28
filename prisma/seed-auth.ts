import { hash } from "bcryptjs";
import { PrismaClient, RolUsuario } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  // Sin valor por defecto: una contraseña escrita en el código acabaría publicada con el repositorio.
  const password = process.env.LOCAMAD_DEMO_PASSWORD ?? "";
  if (password.length < 12) {
    throw new Error("Define LOCAMAD_DEMO_PASSWORD (mínimo 12 caracteres). No se ha cambiado ningún usuario.");
  }

  const passwordHash = await hash(password, 12);
  await prisma.usuario.upsert({
    where: { email: "produccion@locamad.es" },
    update: {
      nombre: "Producción LocaMad",
      password: passwordHash,
      rol: RolUsuario.PRODUCCION,
    },
    create: {
      email: "produccion@locamad.es",
      nombre: "Producción LocaMad",
      password: passwordHash,
      rol: RolUsuario.PRODUCCION,
    },
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());