import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  Package,
  Pause,
  Phone,
  Play,
  Route as RouteIcon,
  Scale,
  Sparkles,
  Truck,
  UserPlus,
} from 'lucide-react';
import type { Branch, PublicOverview } from '../../../../shared/types/shipment.types';
import {
  BOLIVIA_DEPARTMENTS,
  BOLIVIA_VIEWBOX,
  normalizeName,
  projectLonLat,
} from '../../lib/bolivia-map';
import { getBranchMedia } from '../../lib/media-catalog';
import { getPublicOverview } from '../../services/shipment.service';
import AnimatedNumber from '../ui/AnimatedNumber';
import DestinationsCarousel from './DestinationsCarousel';

const POLL_MS = 20_000;

/** Capitales departamentales [lon, lat]. */
const CAPITALS: Record<string, [number, number]> = {
  'la paz': [-68.1193, -16.4897],
  oruro: [-67.106, -17.9647],
  potosi: [-65.7531, -19.5836],
  cochabamba: [-66.157, -17.3935],
  chuquisaca: [-65.2627, -19.0333],
  tarija: [-64.7296, -21.5355],
  'santa cruz': [-63.1821, -17.7833],
  beni: [-64.9, -14.8333],
  pando: [-68.7692, -11.0267],
};
const EL_ALTO: [number, number] = [-68.19, -16.505];
const DEPT_HUES = [212, 252, 190, 270, 225, 200, 262, 238, 182];

interface MapNode {
  branch: Branch;
  x: number;
  y: number;
  side: 'top' | 'left' | 'right';
}

function baseCoord(branch: Branch): { x: number; y: number } {
  const key = normalizeName(branch.department);
  const isAlto = normalizeName(`${branch.name} ${branch.code}`).includes('alto');
  const geo = isAlto ? EL_ALTO : CAPITALS[key];
  if (geo) return projectLonLat(geo[0], geo[1]);
  const dept = BOLIVIA_DEPARTMENTS.find((d) => normalizeName(d.name) === key);
  if (dept) return { x: dept.cx, y: dept.cy };
  return { x: BOLIVIA_VIEWBOX.width / 2, y: BOLIVIA_VIEWBOX.height / 2 };
}

/** Separa nodos que quedarían superpuestos (p. ej. La Paz y El Alto). */
function spreadNodes(
  points: Array<{ x: number; y: number }>,
  minDistance = 26,
): Array<{ x: number; y: number }> {
  const result = points.map((p) => ({ ...p }));
  for (let iteration = 0; iteration < 50; iteration += 1) {
    let moved = false;
    for (let i = 0; i < result.length; i += 1) {
      for (let j = i + 1; j < result.length; j += 1) {
        const a = result[i];
        const b = result[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist = Math.hypot(dx, dy);
        if (dist >= minDistance) continue;
        if (dist < 0.01) {
          dx = 1;
          dy = 0;
          dist = 1;
        }
        const push = (minDistance - dist) / 2;
        const ux = dx / dist;
        const uy = dy / dist;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return result;
}

function curvePath(a: { x: number; y: number }, b: { x: number; y: number }) {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(70, len * 0.3);
  const nx = -dy / len;
  const ny = dx / len;
  const sign = ny < 0 ? 1 : -1; // el arco siempre se curva hacia arriba
  return `M ${a.x} ${a.y} Q ${mx + nx * bend * sign} ${my + ny * bend * sign} ${b.x} ${b.y}`;
}

const money = (value: number | string) => Number(value).toFixed(0);

export default function BranchesIsland({
  mode = 'carousel',
}: {
  mode?: 'carousel' | 'grid';
}) {
  const [overview, setOverview] = useState<PublicOverview | null>(null);
  const [originId, setOriginId] = useState('');
  const [destId, setDestId] = useState('');
  const [selecting, setSelecting] = useState<'origin' | 'dest'>('dest');
  const [weightKg, setWeightKg] = useState(10);
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [failed, setFailed] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [autoTour, setAutoTour] = useState(true);
  const [hoveredDept, setHoveredDept] = useState<string | null>(null);
  const hasData = useRef(false);
  const mapSectionRef = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    try {
      const data = await getPublicOverview();
      hasData.current = true;
      setOverview(data);
      setUpdatedAt(new Date());
      setFailed(false);
      const first = data.routes[0];
      if (first) {
        setOriginId((current) => current || first.originBranchId);
        setDestId((current) => current || first.destinationBranchId);
      }
    } catch {
      if (!hasData.current) setFailed(true);
    }
  }, []);

  useEffect(() => {
    setHasSession(Boolean(localStorage.getItem('northstar_access_token')));
    void load();
    const timer = window.setInterval(() => void load(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  // Recorrido automático por rutas activas de Bolivia (se pausa al interactuar).
  useEffect(() => {
    if (!autoTour || !overview || overview.routes.length < 2) return;
    const routes = overview.routes;
    const timer = window.setInterval(() => {
      const idx = routes.findIndex(
        (r) => r.originBranchId === originId && r.destinationBranchId === destId,
      );
      const next = routes[(idx + 1 + routes.length) % routes.length];
      if (next) {
        setOriginId(next.originBranchId);
        setDestId(next.destinationBranchId);
      }
    }, 4200);
    return () => window.clearInterval(timer);
  }, [autoTour, overview, originId, destId]);

  const nodes = useMemo<MapNode[]>(() => {
    if (!overview) return [];
    const spread = spreadNodes(overview.branches.map(baseCoord));
    return overview.branches.map((branch, index) => {
      const me = spread[index];
      const nearest = spread
        .map((other, j) => ({ other, j, d: Math.hypot(other.x - me.x, other.y - me.y) }))
        .filter((entry) => entry.j !== index)
        .sort((a, b) => a.d - b.d)[0];
      let side: MapNode['side'] = 'top';
      if (normalizeName(branch.department) === 'cochabamba') {
        side = 'top';
      } else if (nearest && nearest.d < 50) {
        side = me.x <= nearest.other.x ? 'left' : 'right';
      }
      return { branch, x: me.x, y: me.y, side };
    });
  }, [overview]);

  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.branch.id, n])), [nodes]);
  const originNode = nodeById.get(originId);
  const destNode = nodeById.get(destId);
  const originBranch = originNode?.branch;
  const destBranch = destNode?.branch;

  const activeRoute = useMemo(
    () =>
      overview?.routes.find(
        (r) => r.originBranchId === originId && r.destinationBranchId === destId,
      ),
    [overview, originId, destId],
  );

  const totalPrice = activeRoute
    ? Math.round(
        (Number(activeRoute.basePrice) + weightKg * Number(activeRoute.pricePerKg)) * 100,
      ) / 100
    : null;

  const departments = useMemo(
    () => (overview ? Array.from(new Set(overview.branches.map((b) => b.department))) : []),
    [overview],
  );

  const filteredBranches = useMemo(() => {
    if (!overview) return [];
    return departmentFilter
      ? overview.branches.filter((b) => b.department === departmentFilter)
      : overview.branches;
  }, [overview, departmentFilter]);

  const deptHasBranch = useCallback(
    (name: string) =>
      Boolean(overview?.branches.some((b) => normalizeName(b.department) === normalizeName(name))),
    [overview],
  );

  function pickBranch(branchId: string) {
    setAutoTour(false);
    if (branchId === originId) return setSelecting('origin');
    if (branchId === destId) return setSelecting('dest');
    if (selecting === 'origin') {
      setOriginId(branchId);
      setSelecting('dest');
    } else {
      setDestId(branchId);
      setSelecting('origin');
    }
  }

  function pickDepartment(name: string) {
    setAutoTour(false);
    if (!overview) return;
    const inDept = overview.branches.filter(
      (b) => normalizeName(b.department) === normalizeName(name),
    );
    if (inDept.length === 0) return;
    // Si hay varias sucursales (p. ej. La Paz y El Alto) alterna entre ellas.
    const next = inDept.find((b) => b.id !== originId && b.id !== destId) ?? inDept[0];
    pickBranch(next.id);
  }

  function swap() {
    setAutoTour(false);
    setOriginId(destId);
    setDestId(originId);
  }

  if (failed) {
    return (
      <div className="ns-container py-10">
        <p className="border border-red-500/30 bg-red-950/20 p-4 text-sm font-semibold text-red-300">
          No se pudo conectar con el servidor. Verifica que el backend esté activo.
        </p>
      </div>
    );
  }

  const activePath = originNode && destNode ? curvePath(originNode, destNode) : null;
  const quickRoutes = overview?.routes.slice(0, 6) ?? [];
  const originMedia = getBranchMedia(originBranch);
  const destMedia = getBranchMedia(destBranch);

  const marqueeHighlights = [
    'Cochabamba · Sede Central',
    'Santa Cruz de la Sierra',
    'La Paz · Sede de Gobierno',
    'El Alto · Nodo Logístico',
    'Oruro · Corredor Altiplano',
    'Flota Propia Volvo FH',
    'Trazabilidad QR en Vivo',
    'Entrega Verificada con C.I.',
  ];

  return (
    <div className="space-y-12">
      {/* Franja institucional en movimiento (sin rutas ni tarifas) */}
      {mode === 'carousel' && (
        <div className="ticker border-y border-[var(--ns-border)] bg-[var(--ns-surface)] py-3">
          <div className="ticker-track">
            {[0, 1].map((copy) => (
              <div key={copy} className="flex shrink-0 items-center gap-10 pr-10" aria-hidden={copy === 1}>
                {marqueeHighlights.map((item) => (
                  <span
                    key={`${copy}-${item}`}
                    className="inline-flex items-center gap-2.5 whitespace-nowrap text-xs font-semibold uppercase tracking-[0.14em]"
                  >
                    <Truck className="h-3.5 w-3.5 text-[var(--ns-primary)]" />
                    <span className="text-[var(--ns-text)]">{item}</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Métricas animadas */}
      {mode === 'carousel' && (
        <section className="ns-container">
          <div className="grid grid-cols-2 gap-px border border-white/10 bg-white/10 lg:grid-cols-4">
            {[
              [Building2, 'Sucursales', overview?.metrics.activeBranches ?? 0, 'hex-badge'],
              [RouteIcon, 'Rutas activas', overview?.metrics.activeRoutes ?? 0, 'hex-badge hex-badge-violet'],
              [Package, 'Envíos gestionados', overview?.metrics.totalShipments ?? 0, 'hex-badge'],
              [CheckCircle2, 'Entregas', overview?.metrics.deliveredShipments ?? 0, 'hex-badge hex-badge-violet'],
            ].map(([Icon, label, value, badge], idx) => {
              const Comp = Icon as typeof Building2;
              return (
                <div
                  key={String(label)}
                  style={{ animationDelay: `${idx * 70}ms` }}
                  className="animate-fade-up card-interactive flex items-center justify-between bg-[#0b101e] px-6 py-6"
                >
                  <div>
                    <p className="eyebrow">{String(label)}</p>
                    {overview ? (
                      <AnimatedNumber value={Number(value)} className="display-heading mt-1 block text-4xl" />
                    ) : (
                      <div className="skeleton mt-2 h-9 w-16" />
                    )}
                  </div>
                  <span className={String(badge)}>
                    <Comp className="h-5 w-5" />
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Mapa interactivo + cotizador */}
      <section ref={mapSectionRef} className="ns-container scroll-mt-24">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Cobertura nacional en vivo</p>
            <h2 className="display-heading mt-1 text-3xl md:text-5xl">
              Red interactiva de <span className="text-gradient">Bolivia</span>
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {overview?.routes.slice(0, 4).map((r) => {
              const isSelected =
                r.originBranchId === originId && r.destinationBranchId === destId;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setAutoTour(false);
                    setOriginId(r.originBranchId);
                    setDestId(r.destinationBranchId);
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    isSelected
                      ? 'border-[var(--ns-primary)] bg-[var(--ns-primary)] text-[var(--ns-primary-fg)]'
                      : 'border-[var(--ns-border)] bg-[var(--ns-surface)] text-slate-400 hover:border-[var(--ns-primary)] hover:text-[var(--ns-text)]'
                  }`}
                >
                  {r.originBranch?.code ?? nodeById.get(r.originBranchId)?.branch.code ?? 'ORI'} →{' '}
                  {r.destinationBranch?.code ?? nodeById.get(r.destinationBranchId)?.branch.code ?? 'DEST'}
                </button>
              );
            })}
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--ns-border)] bg-[var(--ns-surface)] px-3 py-1.5 text-xs font-semibold text-slate-400">
              <span className="live-dot" />
              En vivo
              {updatedAt && ` · ${updatedAt.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}`}
            </span>
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-12">
          {/* MAPA DE BOLIVIA PROTAGONISTA */}
          <div className="ns-panel ns-map-stage relative overflow-hidden p-5 md:p-7 xl:col-span-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setAutoTour(false);
                    setSelecting('origin');
                  }}
                  className={`btn-tactile flex items-center gap-2 rounded-full border px-3.5 py-2 ${
                    selecting === 'origin'
                      ? 'border-[var(--ns-primary)] bg-[var(--ns-primary)] text-[var(--ns-primary-fg)]'
                      : 'border-[var(--ns-border)] bg-[var(--ns-surface-alt)] text-slate-400'
                  }`}
                >
                  <span className="h-2.5 w-2.5 rounded-full bg-[#0b1633] ring-2 ring-white/80" />
                  Origen · {originBranch?.code ?? '—'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAutoTour(false);
                    setSelecting('dest');
                  }}
                  className={`btn-tactile flex items-center gap-2 rounded-full border px-3.5 py-2 ${
                    selecting === 'dest'
                      ? 'border-[var(--ns-primary)] bg-[var(--ns-primary)] text-[var(--ns-primary-fg)]'
                      : 'border-[var(--ns-border)] bg-[var(--ns-surface-alt)] text-slate-400'
                  }`}
                >
                  <span className="h-2.5 w-2.5 rounded-full bg-[#3b82f6] ring-2 ring-white/80" />
                  Destino · {destBranch?.code ?? '—'}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAutoTour((value) => !value)}
                  className={`btn-tactile inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition ${
                    autoTour
                      ? 'border-[var(--ns-primary)] bg-[var(--ns-primary-soft)] text-[var(--ns-primary)]'
                      : 'border-[var(--ns-border)] bg-[var(--ns-surface-alt)] text-slate-400'
                  }`}
                  title={autoTour ? 'Pausar recorrido automático de rutas' : 'Iniciar recorrido automático'}
                >
                  {autoTour ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{autoTour ? 'Auto' : 'Recorrer'}</span>
                </button>
                <button type="button" onClick={swap} className="ns-btn-outline rounded-full px-3.5 py-2 text-xs" title="Invertir origen y destino">
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  <span>Invertir</span>
                </button>
              </div>
            </div>

            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-2 text-xs font-medium text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-[var(--ns-primary)]" />
                {hoveredDept
                  ? `Departamento: ${hoveredDept} — haz clic para seleccionar`
                  : selecting === 'origin'
                    ? 'Haz clic en un departamento con cobertura para elegir el origen'
                    : 'Haz clic en un departamento con cobertura para elegir el destino'}
              </p>
              {activeRoute && originBranch && destBranch && (
                <span className="animate-fade-in inline-flex items-center gap-1.5 rounded-full border border-[var(--ns-border-strong)] bg-[var(--ns-primary-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--ns-text)]">
                  <Truck className="h-3.5 w-3.5 text-[var(--ns-primary)]" />
                  {originBranch.code} → {destBranch.code}
                  {activeRoute.estimatedHours ? ` · ~${activeRoute.estimatedHours} h` : ''}
                  {' · '}Bs {money(activeRoute.basePrice)} base
                </span>
              )}
            </div>

            <div className="flex justify-center">
              <svg
                viewBox={`0 0 ${BOLIVIA_VIEWBOX.width} ${BOLIVIA_VIEWBOX.height}`}
                className="h-auto max-h-[610px] w-full max-w-[600px] select-none drop-shadow-xl"
                role="img"
                aria-label="Mapa interactivo de Bolivia con sus departamentos y sucursales"
              >
                <defs>
                  {originNode && destNode && (
                    <linearGradient
                      id="routeGradient"
                      gradientUnits="userSpaceOnUse"
                      x1={originNode.x}
                      y1={originNode.y}
                      x2={destNode.x}
                      y2={destNode.y}
                    >
                      <stop offset="0%" stopColor="#1d4ed8" />
                      <stop offset="50%" stopColor="#38bdf8" />
                      <stop offset="100%" stopColor="#60a5fa" />
                    </linearGradient>
                  )}
                  <filter id="mapGlow" x="-35%" y="-35%" width="170%" height="170%">
                    <feGaussianBlur stdDeviation="5.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {BOLIVIA_DEPARTMENTS.map((dept, index) => {
                  const has = deptHasBranch(dept.name);
                  const isOrigin = originBranch && normalizeName(originBranch.department) === normalizeName(dept.name);
                  const isDest = destBranch && normalizeName(destBranch.department) === normalizeName(dept.name);
                  const isCbba = normalizeName(dept.name) === 'cochabamba';
                  return (
                    <g key={dept.name}>
                      <path
                        d={dept.path}
                        fillRule="evenodd"
                        className={`dept-shape ${has ? 'has-branch' : ''} ${isOrigin ? 'is-origin' : ''} ${isDest ? 'is-dest' : ''}`}
                        style={{ '--h': DEPT_HUES[index % DEPT_HUES.length] } as CSSProperties}
                        onClick={() => pickDepartment(dept.name)}
                        onMouseEnter={() => setHoveredDept(has ? dept.name : null)}
                        onMouseLeave={() => setHoveredDept(null)}
                      >
                        <title>{has ? `${dept.name} · con sucursal` : `${dept.name} · sin sucursal`}</title>
                      </path>
                      <text
                        x={dept.cx}
                        y={dept.cy + (isCbba ? 35 : has ? 26 : 4)}
                        textAnchor="middle"
                        className="pointer-events-none"
                        style={{
                          fill: isOrigin || isDest ? '#f5f6f8' : 'var(--ns-text-muted)',
                          fontSize: has ? 11 : 10,
                          fontWeight: has ? 700 : 600,
                          letterSpacing: '0.09em',
                          textTransform: 'uppercase',
                          opacity: isOrigin || isDest ? 1 : has ? 0.92 : 0.5,
                        }}
                      >
                        {dept.name}
                      </text>
                    </g>
                  );
                })}

                {/* Rutas de fondo */}
                {overview?.routes.map((route) => {
                  const a = nodeById.get(route.originBranchId);
                  const b = nodeById.get(route.destinationBranchId);
                  if (!a || !b) return null;
                  return (
                    <path key={route.id} d={curvePath(a, b)} fill="none" stroke="rgba(148,163,184,0.34)" strokeWidth="1.5" strokeDasharray="3 5" />
                  );
                })}

                {/* Ruta activa con brillo respiratorio y doble señal móvil */}
                {activePath && (
                  <g key={`${originId}-${destId}`}>
                    <path d={activePath} fill="none" stroke="#38bdf8" strokeWidth="10" opacity="0.22" filter="url(#mapGlow)" className="ns-route-halo" />
                    <path d={activePath} fill="none" stroke="url(#routeGradient)" strokeWidth="3.8" strokeLinecap="round" className="animate-route-flow" />
                    <circle r="6.5" fill="#ffffff" stroke="#1d4ed8" strokeWidth="2.5" filter="url(#mapGlow)">
                      <animateMotion dur="2s" repeatCount="indefinite" path={activePath} />
                    </circle>
                    <circle r="3.5" fill="#38bdf8" opacity="0.9">
                      <animateMotion dur="2s" begin="1s" repeatCount="indefinite" path={activePath} />
                    </circle>
                  </g>
                )}

                {/* Sucursales */}
                {nodes.map(({ branch, x, y, side }) => {
                  const isOrigin = branch.id === originId;
                  const isDest = branch.id === destId;
                  const active = isOrigin || isDest;
                  const color = isOrigin ? '#0b1633' : isDest ? '#2563eb' : '#64748b';
                  const label =
                    side === 'top'
                      ? { x, y: y - 16, anchor: 'middle' as const }
                      : side === 'left'
                        ? { x: x - 15, y: y + 4, anchor: 'end' as const }
                        : { x: x + 15, y: y + 4, anchor: 'start' as const };
                  return (
                    <g
                      key={branch.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`${branch.name}, ${branch.department}`}
                      className="cursor-pointer outline-none"
                      onMouseEnter={() => setHoveredDept(`${branch.name} (${branch.department})`)}
                      onMouseLeave={() => setHoveredDept(null)}
                      onClick={(event) => {
                        event.stopPropagation();
                        pickBranch(branch.id);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          pickBranch(branch.id);
                        }
                      }}
                    >
                      {active && <circle cx={x} cy={y} r="14" fill={isOrigin ? '#2563eb' : '#38bdf8'} opacity="0.55" className="map-ripple" />}
                      <circle cx={x} cy={y} r={active ? 9.5 : 7} fill={color} stroke="#ffffff" strokeWidth="2.5" />
                      <text
                        x={label.x}
                        y={label.y}
                        textAnchor={label.anchor}
                        style={{
                          fill: 'var(--ns-text)',
                          fontSize: active ? 13 : 11.5,
                          fontWeight: 800,
                          letterSpacing: '0.06em',
                          stroke: 'var(--ns-surface)',
                          strokeWidth: 4,
                          paintOrder: 'stroke',
                        }}
                        className="pointer-events-none"
                      >
                        {branch.code}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 border-t border-[var(--ns-border)] pt-3.5 text-xs font-medium text-slate-400">
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#0b1633] ring-1 ring-white/50" />Origen</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2563eb] ring-1 ring-white/50" />Destino</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#64748b]" />Sucursal activa</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#d5d8dd]" />Sin cobertura</span>
            </div>
          </div>

          {/* COTIZACIÓN */}
          <div className="ns-panel flex flex-col gap-5 p-6 xl:col-span-5">
            <div className="flex items-center justify-between border-b border-[var(--ns-border)] pb-4">
              <div>
                <span className="eyebrow">Tarifa en vivo</span>
                <h3 className="display-heading mt-1 text-2xl sm:text-3xl">Calcula tu envío</h3>
              </div>
              <span className="hex-badge">
                <Navigation className="h-5 w-5" />
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-bold uppercase text-slate-400">
                Desde
                <select value={originId} onChange={(e) => setOriginId(e.target.value)} className="ns-input mt-1.5">
                  {overview?.branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.code} · {b.department}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-bold uppercase text-slate-400">
                Hasta
                <select value={destId} onChange={(e) => setDestId(e.target.value)} className="ns-input mt-1.5">
                  {overview?.branches.filter((b) => b.id !== originId).map((b) => (
                    <option key={b.id} value={b.id}>{b.code} · {b.department}</option>
                  ))}
                </select>
              </label>
            </div>

            {originBranch && destBranch && (
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { tag: 'ORIGEN', branch: originBranch, media: originMedia, accent: 'border-[#0077ff]/60' },
                  { tag: 'DESTINO', branch: destBranch, media: destMedia, accent: 'border-[#94a3b8]/70' },
                ].map(({ tag, branch, media, accent }) => (
                  <div key={`${tag}-${branch.id}`} className={`ns-media-card relative h-24 overflow-hidden border ${accent}`}>
                    <img src={media.src} alt={media.alt} className="h-full w-full object-cover" />
                    <div className="ns-photo-scrim absolute inset-0" />
                    <div className="ns-photo-caption absolute inset-x-0 bottom-0 p-2.5">
                      <span className="block text-[9px] font-extrabold uppercase tracking-wider text-[#00e5ff]">
                        {tag} · {branch.code}
                      </span>
                      <p className="truncate text-xs font-extrabold uppercase">{branch.name}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="border border-white/10 bg-[#050811] p-4">
              <div className="flex items-center justify-between text-xs font-bold uppercase">
                <span className="inline-flex items-center gap-1.5 text-slate-400">
                  <Scale className="h-4 w-4 text-[#0077ff]" />
                  Peso
                </span>
                <span className="display-heading text-2xl text-[#0077ff]">{weightKg} kg</span>
              </div>
              <input
                type="range"
                min="1"
                max="100"
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                aria-label="Peso en kilogramos"
                className="mt-3 w-full accent-[#0077ff]"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[1, 5, 10, 25, 50, 100].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setWeightKg(preset)}
                    className={`btn-tactile px-2.5 py-1 text-[11px] font-bold uppercase ${
                      weightKg === preset ? 'bg-[#0077ff] text-white' : 'border border-white/15 text-slate-400 hover:text-white'
                    }`}
                  >
                    {preset} kg
                  </button>
                ))}
              </div>
            </div>

            {activeRoute && totalPrice !== null ? (
              <div className="animate-fade-in border border-[#0077ff]/40 bg-[#050811] p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="eyebrow">Precio estimado</span>
                    <AnimatedNumber value={totalPrice} decimals={2} prefix="Bs " className="display-heading mt-1 block text-5xl text-gradient" />
                  </div>
                  <div className="border border-white/15 px-3.5 py-2 text-right">
                    <span className="block text-[10px] font-bold uppercase text-slate-500">Tránsito</span>
                    <strong className="display-heading inline-flex items-center gap-1 text-2xl">
                      <Clock className="h-4 w-4 text-[#94a3b8]" />
                      {activeRoute.estimatedHours == null
                        ? 'Por confirmar'
                        : `~${activeRoute.estimatedHours} h`}
                    </strong>
                  </div>
                </div>
                <p className="mt-3 border-t border-white/10 pt-3 text-xs font-semibold text-slate-400">
                  Base Bs {Number(activeRoute.basePrice).toFixed(2)} + Bs {Number(activeRoute.pricePerKg).toFixed(2)} por kg
                </p>
              </div>
            ) : (
              <div className="border border-white/10 bg-[#050811] p-5 text-sm font-semibold text-slate-400">
                No hay tarifa directa entre estas sucursales. Prueba con otra combinación.
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <a href={hasSession ? '/sucursal/registrar' : '/registro'} className="ns-btn-primary flex-1">
                <UserPlus className="h-4 w-4" />
                <span>{hasSession ? 'Emitir este envío' : 'Crear cuenta y enviar'}</span>
              </a>
              <a href="/#rastreo" className="ns-btn-outline">
                <span>Rastrear</span>
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>

            {quickRoutes.length > 0 && (
              <div>
                <p className="eyebrow mb-2">Rutas frecuentes</p>
                <div className="flex flex-wrap gap-2">
                  {quickRoutes.map((route) => {
                    const selected = route.originBranchId === originId && route.destinationBranchId === destId;
                    return (
                      <button
                        key={route.id}
                        type="button"
                        onClick={() => {
                          setOriginId(route.originBranchId);
                          setDestId(route.destinationBranchId);
                        }}
                        className={`btn-tactile border px-3 py-1.5 text-xs font-bold uppercase ${
                          selected ? 'chip-violet' : 'border-white/15 text-slate-400 hover:border-[#94a3b8] hover:text-[#cbd5e1]'
                        }`}
                      >
                        {route.originBranch?.code} → {route.destinationBranch?.code}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Carrusel dinámico de departamentos de Bolivia */}
      <DestinationsCarousel
        branches={overview?.branches}
        onSelectBranch={(branchId) => {
          pickBranch(branchId);
          mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
      />

      {/* Vista completa: tarifario y sucursales */}
      {mode === 'grid' && (
        <>
          <section className="ns-container">
            <div className="mb-5 border-b border-white/10 pb-4">
              <p className="eyebrow">Tarifario oficial</p>
              <h2 className="display-heading mt-1 text-3xl md:text-4xl">Todas las rutas</h2>
            </div>
            <div className="overflow-x-auto border border-white/10 bg-[#0b101e]">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Ruta</th>
                    <th className="px-4 py-3">Tarifa base</th>
                    <th className="px-4 py-3">Por kg</th>
                    <th className="px-4 py-3">Tiempo</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {overview?.routes.map((route) => {
                    const selected = route.originBranchId === originId && route.destinationBranchId === destId;
                    return (
                      <tr
                        key={route.id}
                        className={`border-b border-white/5 transition-colors hover:bg-[#0077ff]/10 ${selected ? 'bg-[#94a3b8]/10' : ''}`}
                      >
                        <td className="px-4 py-3 font-bold uppercase">
                          {route.originBranch?.name} → {route.destinationBranch?.name}
                        </td>
                        <td className="px-4 py-3 font-bold text-[#0077ff]">Bs {Number(route.basePrice).toFixed(2)}</td>
                        <td className="px-4 py-3">+Bs {Number(route.pricePerKg).toFixed(2)}</td>
                        <td className="px-4 py-3">
                          {route.estimatedHours == null
                            ? 'Por confirmar'
                            : `~${route.estimatedHours} h`}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setOriginId(route.originBranchId);
                              setDestId(route.destinationBranchId);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="text-xs font-bold uppercase text-[#0077ff] hover:underline"
                          >
                            Ver en mapa
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section id="oficinas" className="ns-container pb-10">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
              <div>
                <p className="eyebrow">Red propia</p>
                <h2 className="display-heading mt-1 text-3xl md:text-4xl">Sucursales por departamento</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {['', ...departments].map((dept) => (
                  <button
                    key={dept || 'all'}
                    type="button"
                    onClick={() => setDepartmentFilter(dept)}
                    className={`btn-tactile border px-3.5 py-2 text-xs font-bold uppercase ${
                      departmentFilter === dept
                        ? 'border-[#0077ff] bg-[#0077ff] text-white'
                        : 'border-white/15 text-slate-400 hover:border-[#0077ff]'
                    }`}
                  >
                    {dept || `Todos (${overview?.branches.length ?? 0})`}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {filteredBranches.map((branch, idx) => {
                const media = getBranchMedia(branch);
                return (
                  <button
                    type="button"
                    key={branch.id}
                    style={{ animationDelay: `${idx * 50}ms` }}
                    onClick={() => {
                      pickBranch(branch.id);
                      mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="animate-fade-up ns-media-card card-interactive flex flex-col justify-between overflow-hidden border border-white/10 bg-[#0b101e] text-left"
                  >
                    <div>
                      <div className="relative h-36 w-full overflow-hidden">
                        <img
                          src={media.src}
                          alt={media.alt}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                        <div className="ns-photo-scrim absolute inset-0" />
                        <div className="absolute inset-x-0 top-0 flex items-center justify-between p-3">
                          <span className="border border-[#0077ff] bg-[#050811]/85 px-2.5 py-0.5 text-xs font-extrabold text-[#00e5ff] backdrop-blur-sm">
                            {branch.code}
                          </span>
                          <Truck className="h-4 w-4 text-white drop-shadow" />
                        </div>
                        <p className="ns-photo-caption absolute inset-x-0 bottom-0 truncate px-3 pb-2 text-[10px] font-bold uppercase tracking-wider">
                          {media.landmark}
                        </p>
                      </div>

                      <div className="p-4">
                        <h3 className="display-heading text-2xl">{branch.name}</h3>
                        <p className="text-xs font-bold uppercase text-[#94a3b8]">{branch.department}</p>
                        <p className="mt-2.5 flex items-start gap-2 text-xs text-slate-300">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0077ff]" />
                          <span>{branch.address}</span>
                        </p>
                      </div>
                    </div>
                    {branch.phones && (
                      <p className="mx-4 mb-4 flex items-center gap-2 border-t border-white/10 pt-3 text-xs font-bold text-slate-400">
                        <Phone className="h-3.5 w-3.5 text-[#0077ff]" />
                        <span>{branch.phones}</span>
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
