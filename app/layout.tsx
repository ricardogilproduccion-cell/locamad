import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Playfair_Display } from "next/font/google";
import "./globals.css";
import "./tema-oscuro.css";
import "./dossier-editorial.css";
import "./dossier-lujo.css";
import "./presentacion.css";
import "./jornada.css";
import "./lookbook.css";
import "./estudio.css";
import "./cinematic.css";
import "./direccion-arte.css";
import RegistroServiceWorker from "./components/RegistroServiceWorker";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Serif editorial de alto contraste para títulos y nombres (el cuerpo y los controles siguen en Geist).
const playfair = Playfair_Display({
  variable: "--font-editorial",
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "LocaMad | Localizaciones de rodaje",
  description: "Catálogo y mapa logístico de localizaciones para rodajes en Madrid.",
  applicationName: "LocaMAD",
  appleWebApp: { capable: true, title: "LocaMAD", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#14362B",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} ${playfair.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Aplica el tema guardado antes del primer pintado para evitar el parpadeo claro/oscuro. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("locamad-tema")==="dark")document.documentElement.setAttribute("data-theme","dark")}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
        <RegistroServiceWorker />
      </body>
    </html>
  );
}
