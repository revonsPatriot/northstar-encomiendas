/**
 * Menús desplegables profesionales.
 *
 * El <select> nativo sigue siendo la fuente de verdad (React, FormData y los
 * formularios siguen funcionando igual); solo se reemplaza la lista emergente
 * por un panel con el diseño del sistema. En pantallas táctiles se conserva el
 * selector nativo del dispositivo, que es la mejor experiencia en móvil.
 */

interface OptionItem {
  value: string;
  label: string;
  disabled: boolean;
  group: string | null;
  placeholder: boolean;
}

const CHECK_ICON =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>';

let panel: HTMLDivElement | null = null;
let current: HTMLSelectElement | null = null;
let activeIndex = -1;
let items: OptionItem[] = [];
let visible: number[] = [];
let cleanup: Array<() => void> = [];

function readOptions(select: HTMLSelectElement): OptionItem[] {
  const result: OptionItem[] = [];
  Array.from(select.children).forEach((child) => {
    if (child instanceof HTMLOptGroupElement) {
      Array.from(child.children).forEach((option) => {
        if (option instanceof HTMLOptionElement) {
          result.push(toItem(option, child.label));
        }
      });
    } else if (child instanceof HTMLOptionElement) {
      result.push(toItem(child, null));
    }
  });
  return result;
}

function toItem(option: HTMLOptionElement, group: string | null): OptionItem {
  return {
    value: option.value,
    label: option.textContent?.trim() || option.value,
    disabled: Boolean(option.disabled || option.hidden),
    group,
    placeholder: option.value === '',
  };
}

function setNativeValue(select: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
  if (setter) setter.call(select, value);
  else select.value = value;
  // `input` + `change` con burbujeo: React y los listeners nativos reaccionan igual.
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

function closePanel(restoreFocus = false) {
  cleanup.forEach((fn) => fn());
  cleanup = [];
  panel?.remove();
  if (current) {
    current.removeAttribute('aria-expanded');
    if (restoreFocus) current.focus({ preventScroll: true });
  }
  panel = null;
  current = null;
  activeIndex = -1;
}

function position(select: HTMLSelectElement, element: HTMLDivElement) {
  const rect = select.getBoundingClientRect();
  const margin = 8;
  const width = Math.max(rect.width, 200);
  const left = Math.min(Math.max(margin, rect.left), window.innerWidth - width - margin);
  element.style.width = `${width}px`;
  element.style.left = `${left}px`;

  const below = window.innerHeight - rect.bottom - margin * 2;
  const above = rect.top - margin * 2;
  const desired = element.scrollHeight + 4;
  const openUp = below < Math.min(desired, 220) && above > below;
  const space = Math.max(120, openUp ? above : below);
  element.style.maxHeight = `${Math.min(340, space)}px`;
  if (openUp) {
    element.style.top = 'auto';
    element.style.bottom = `${window.innerHeight - rect.top + 6}px`;
    element.classList.add('is-up');
  } else {
    element.style.bottom = 'auto';
    element.style.top = `${rect.bottom + 6}px`;
    element.classList.remove('is-up');
  }
}

function render(list: HTMLElement, select: HTMLSelectElement, filter: string) {
  const query = filter.trim().toLowerCase();
  list.innerHTML = '';
  visible = [];
  let lastGroup: string | null = null;

  items.forEach((item, index) => {
    if (query && !item.label.toLowerCase().includes(query)) return;
    if (item.group && item.group !== lastGroup) {
      const heading = document.createElement('div');
      heading.className = 'ns-select-group';
      heading.textContent = item.group;
      list.appendChild(heading);
    }
    lastGroup = item.group;

    const selected = item.value === select.value;
    const row = document.createElement('div');
    row.className = 'ns-select-option';
    if (item.placeholder) row.classList.add('is-placeholder');
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', String(selected));
    if (item.disabled) row.setAttribute('aria-disabled', 'true');
    row.dataset.index = String(index);
    row.innerHTML = `<span class="ns-select-label"></span>${selected ? CHECK_ICON : ''}`;
    (row.firstElementChild as HTMLElement).textContent = item.label;
    visible.push(index);

    row.addEventListener('mousemove', () => highlight(visible.indexOf(index)));
    row.addEventListener('click', () => {
      if (item.disabled) return;
      const target = select;
      closePanel(true);
      setNativeValue(target, item.value);
    });
    list.appendChild(row);
  });

  if (visible.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'ns-select-empty';
    empty.textContent = 'Sin resultados';
    list.appendChild(empty);
  }

  const selectedPos = visible.findIndex((index) => items[index].value === select.value);
  highlight(selectedPos >= 0 ? selectedPos : visible.findIndex((i) => !items[i].disabled), true);
}

function highlight(position: number, scroll = false) {
  if (!panel) return;
  activeIndex = position;
  panel.querySelectorAll<HTMLElement>('.ns-select-option').forEach((row) => {
    const isActive = visible[position] !== undefined && row.dataset.index === String(visible[position]);
    row.classList.toggle('is-active', isActive);
    if (isActive && scroll) row.scrollIntoView({ block: 'nearest' });
  });
}

function move(delta: 1 | -1) {
  if (visible.length === 0) return;
  let next = activeIndex;
  for (let i = 0; i < visible.length; i += 1) {
    next = (next + delta + visible.length) % visible.length;
    if (!items[visible[next]].disabled) break;
  }
  highlight(next, true);
}

function openPanel(select: HTMLSelectElement) {
  closePanel();
  items = readOptions(select);
  if (items.length === 0) return;

  current = select;
  select.setAttribute('aria-expanded', 'true');

  const element = document.createElement('div');
  element.className = 'ns-select-panel';
  element.setAttribute('role', 'listbox');

  let search: HTMLInputElement | null = null;
  if (items.length > 8) {
    search = document.createElement('input');
    search.type = 'search';
    search.className = 'ns-select-search';
    search.placeholder = 'Buscar…';
    search.setAttribute('aria-label', 'Buscar en la lista');
    element.appendChild(search);
  }

  const list = document.createElement('div');
  list.className = 'ns-select-list';
  element.appendChild(list);

  document.body.appendChild(element);
  panel = element;
  render(list, select, '');
  position(select, element);

  const onKey = (event: KeyboardEvent) => {
    if (!panel) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closePanel(true);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      move(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      move(-1);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      highlight(event.key === 'Home' ? 0 : visible.length - 1, true);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const index = visible[activeIndex];
      if (index !== undefined && !items[index].disabled) {
        const target = select;
        const value = items[index].value;
        closePanel(true);
        setNativeValue(target, value);
      }
    } else if (event.key === 'Tab') {
      closePanel();
    }
  };
  document.addEventListener('keydown', onKey, true);
  cleanup.push(() => document.removeEventListener('keydown', onKey, true));

  const onOutside = (event: Event) => {
    const target = event.target as Node;
    if (panel && !panel.contains(target) && target !== select) closePanel();
  };
  document.addEventListener('mousedown', onOutside, true);
  cleanup.push(() => document.removeEventListener('mousedown', onOutside, true));

  const onScroll = (event: Event) => {
    if (panel && event.target instanceof Node && panel.contains(event.target)) return;
    closePanel();
  };
  window.addEventListener('scroll', onScroll, true);
  window.addEventListener('resize', onScroll);
  cleanup.push(() => {
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', onScroll);
  });

  if (search) {
    search.addEventListener('input', () => render(list, select, search?.value ?? ''));
    search.focus({ preventScroll: true });
  }
}

export function initCustomSelects() {
  const flag = '__nsCustomSelects';
  const scope = window as unknown as Record<string, boolean>;
  if (scope[flag]) return;
  scope[flag] = true;

  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const eligible = (target: EventTarget | null): HTMLSelectElement | null => {
    if (!(target instanceof Element)) return null;
    const select = target.closest('select');
    if (
      !select ||
      select.disabled ||
      select.multiple ||
      select.size > 1 ||
      select.hasAttribute('data-native') ||
      !finePointer.matches
    ) {
      return null;
    }
    return select;
  };

  document.addEventListener(
    'mousedown',
    (event) => {
      if (event.button !== 0) return;
      const select = eligible(event.target);
      if (!select) return;
      event.preventDefault();
      select.focus({ preventScroll: true });
      if (current === select) closePanel();
      else openPanel(select);
    },
    true,
  );

  document.addEventListener(
    'keydown',
    (event) => {
      if (panel) return;
      const select = eligible(event.target);
      if (!select) return;
      const opens =
        event.key === 'Enter' ||
        event.key === ' ' ||
        event.key === 'F4' ||
        (event.altKey && event.key === 'ArrowDown');
      if (opens) {
        event.preventDefault();
        openPanel(select);
      }
    },
    true,
  );
}
