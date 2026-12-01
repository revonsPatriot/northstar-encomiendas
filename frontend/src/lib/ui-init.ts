import { initCustomSelects } from './custom-select';
import { initLoadingIndicator } from './loading-indicator';

/** Inicializa los comportamientos globales de interfaz compartidos por ambos layouts. */
export function initUi() {
  initCustomSelects();
  initLoadingIndicator();
}
