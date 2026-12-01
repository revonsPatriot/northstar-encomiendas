interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function Spinner({ size = 'md', className = '' }: SpinnerProps) {
  const dimension = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-9 w-9' : 'h-6 w-6';
  return <span className={`ns-spinner ${dimension} ${className}`} role="presentation" />;
}

interface LoadingBlockProps {
  label?: string;
  className?: string;
}

/** Bloque de carga para listas y paneles mientras llega la respuesta del servidor. */
export function LoadingBlock({ label = 'Cargando información…', className = '' }: LoadingBlockProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`animate-fade-in flex flex-col items-center justify-center gap-3 px-4 py-12 ${className}`}
    >
      <Spinner size="lg" />
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500">{label}</p>
    </div>
  );
}

export default Spinner;
