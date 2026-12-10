// Utilidades de imagen de las fichas. Viven aparte para que usarlas no arrastre el formulario completo al arranque.
import { tipologiaDe } from "@/lib/tipologias";

export function placeholderCategoria(tipoEspacio: string) {
  const tipologia = tipologiaDe(tipoEspacio);
  const color = tipologia?.color ?? "#5d6b5b";
  const texto = (tipologia?.etiqueta ?? (tipoEspacio || "Localización")).replace(/[<>&"]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="#1f2a22"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><g fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-width="2">${Array.from({ length: 12 }, (_, i) => `<line x1="${i * 110}" y1="800" x2="${i * 110 + 400}" y2="0"/>`).join("")}</g><text x="80" y="640" font-family="Arial, Helvetica, sans-serif" font-size="30" letter-spacing="8" fill="#ffffff" fill-opacity="0.7">LOCAMAD · SIN FOTOGRAFÍA</text><text x="80" y="710" font-family="Arial, Helvetica, sans-serif" font-size="56" font-weight="700" fill="#ffffff">${texto}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const esPlaceholder = (foto: string) => foto.startsWith("data:image/svg+xml");

// Reduce la imagen (máx. 1280 px, JPEG) para que quepa en localStorage.
export function comprimirImagen(archivo: File, ladoMaximo = 1280, calidad = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const imagen = new window.Image();
    imagen.onload = () => {
      const escala = Math.min(1, ladoMaximo / Math.max(imagen.naturalWidth, imagen.naturalHeight));
      const lienzo = document.createElement("canvas");
      lienzo.width = Math.round(imagen.naturalWidth * escala);
      lienzo.height = Math.round(imagen.naturalHeight * escala);
      const contexto = lienzo.getContext("2d");
      URL.revokeObjectURL(url);
      if (!contexto) return reject(new Error("Sin canvas"));
      contexto.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
      resolve(lienzo.toDataURL("image/jpeg", calidad));
    };
    imagen.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Imagen no válida"));
    };
    imagen.src = url;
  });
}
