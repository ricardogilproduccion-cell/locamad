import { barraDeEscala, teselasDeSituacion, TAM_TESELA } from "@/lib/mapa-estatico";

// Zona que se pinta (px lógicos): holgada respecto al recuadro real para que no asome un borde vacío.
const ANCHO = 440;
const ALTO = 200;

/**
 * Mapa de situación estático: teselas de OpenStreetMap centradas en la localización, con un pin y una barra de escala.
 * Sin librerías ni interacción: se imprime tal cual en el PDF del dossier.
 */
export default function MapaSituacion({ latitud, longitud, etiqueta }: { latitud: number; longitud: number; etiqueta: string }) {
  const teselas = teselasDeSituacion({ latitud, longitud }, ANCHO, ALTO);
  const escala = barraDeEscala(latitud, 90);
  return (
    <div aria-label={etiqueta} className="dsl-mapa" role="img">
      {teselas.map((tesela) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          alt=""
          className="dsl-tesela"
          decoding="async"
          draggable={false}
          height={TAM_TESELA}
          key={tesela.url}
          loading="eager"
          src={tesela.url}
          style={{ left: `calc(50% + ${tesela.dx.toFixed(2)}px)`, top: `calc(50% + ${tesela.dy.toFixed(2)}px)` }}
          width={TAM_TESELA}
        />
      ))}
      <svg aria-hidden="true" className="dsl-pin" viewBox="0 0 24 32">
        <path d="M12 31C12 31 2 19.5 2 12a10 10 0 0 1 20 0c0 7.5-10 19-10 19Z" fill="currentColor" stroke="#fff" strokeWidth="1.8" />
        <circle cx="12" cy="12" fill="#fff" r="3.6" />
      </svg>
      <span className="dsl-escala" style={{ width: `${escala.px.toFixed(1)}px` }}>
        {escala.etiqueta}
      </span>
      <span className="dsl-atribucion">© OpenStreetMap</span>
    </div>
  );
}
