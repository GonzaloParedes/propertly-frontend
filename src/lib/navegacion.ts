/**
 * Sale de la app hacia otra página (el checkout de Mercado Pago). Aislado acá para que los tests lo reemplacen:
 * jsdom no navega y un `window.location.assign` real no se puede observar.
 */
export function irAUrl(url: string): void {
  window.location.assign(url);
}
