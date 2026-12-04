// La fuente Helvetica de los PDF generados en el navegador solo cubre WinAnsi: se quitan símbolos ajenos (⚠, flechas…)
// para que no salgan cuadros.
export function textoParaPdf(valor: string): string {
  return valor
    .replace(/⚠\s*/g, "")
    .replace(/[^\u0009\u000A -~ -ÿ–—‘’“”•…€]/g, "");
}
