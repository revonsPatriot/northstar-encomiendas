/**
 * Indicador global de actividad: barra superior animada para cada petición a la
 * API o navegación, y una pastilla con spinner cuando la espera se prolonga.
 */

const BAR_DELAY_MS = 120;
const CHIP_DELAY_MS = 900;

export function initLoadingIndicator() {
  const flag = '__nsLoading';
  const scope = window as unknown as Record<string, boolean>;
  if (scope[flag]) return;
  scope[flag] = true;

  const bar = document.createElement('div');
  bar.className = 'ns-topbar';
  bar.setAttribute('aria-hidden', 'true');
  bar.innerHTML = '<span></span>';

  const chip = document.createElement('div');
  chip.className = 'ns-busy-chip';
  chip.setAttribute('role', 'status');
  chip.setAttribute('aria-live', 'polite');
  chip.innerHTML = '<span class="ns-spinner"></span><span>Procesando…</span>';

  document.body.append(bar, chip);

  let barTimer: number | undefined;
  let chipTimer: number | undefined;

  const start = () => {
    if (barTimer === undefined) {
      barTimer = window.setTimeout(() => bar.classList.add('is-active'), BAR_DELAY_MS);
    }
    if (chipTimer === undefined) {
      chipTimer = window.setTimeout(() => chip.classList.add('is-active'), CHIP_DELAY_MS);
    }
  };

  const stop = () => {
    window.clearTimeout(barTimer);
    window.clearTimeout(chipTimer);
    barTimer = undefined;
    chipTimer = undefined;
    bar.classList.remove('is-active');
    chip.classList.remove('is-active');
  };

  window.addEventListener('ns:request', (event) => {
    const pending = (event as CustomEvent<{ pending: number }>).detail?.pending ?? 0;
    if (pending > 0) start();
    else stop();
  });

  // Navegación entre páginas: la barra aparece al instante.
  document.addEventListener('click', (event) => {
    const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (
      !link ||
      link.target === '_blank' ||
      link.hasAttribute('download') ||
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      link.origin !== window.location.origin ||
      (link.pathname === window.location.pathname && link.hash)
    ) {
      return;
    }
    bar.classList.add('is-active');
  });

  window.addEventListener('beforeunload', () => bar.classList.add('is-active'));
  window.addEventListener('pageshow', stop);
}
