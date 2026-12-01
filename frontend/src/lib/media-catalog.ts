import type { Branch } from '../../../shared/types/shipment.types';

export interface DestinationMedia {
  id: string;
  city: string;
  department: string;
  landmark: string;
  tagline: string;
  src: string;
  alt: string;
  matchTokens: string[];
}

export interface FleetMedia {
  id: string;
  model: string;
  title: string;
  spec: string;
  src: string;
  alt: string;
}

export const DESTINATION_SHOWCASE: DestinationMedia[] = [
  {
    id: 'cochabamba',
    city: 'Cochabamba',
    department: 'Cochabamba',
    landmark: 'Cristo de la Concordia y Letras Monumentales',
    tagline: 'Corazón geográfico del país y centro articulador de rutas hacia oriente y occidente.',
    src: '/media/CBB2-APG.webp',
    alt: 'Letras monumentales de Cochabamba y Cristo de la Concordia',
    matchTokens: ['cbb', 'cbba', 'cochabamba'],
  },
  {
    id: 'la-paz',
    city: 'La Paz',
    department: 'La Paz',
    landmark: 'Panorama Nocturno e Illimani',
    tagline: 'Conexión diaria directa desde la sede de gobierno hacia el eje troncal.',
    src: '/media/La Paz, Bolivia.jpg',
    alt: 'Vista panorámica de La Paz, Bolivia con el nevado Illimani',
    matchTokens: ['lpz', 'la paz'],
  },
  {
    id: 'el-alto',
    city: 'El Alto',
    department: 'La Paz',
    landmark: 'Teleférico Azul y Nodo Logístico',
    tagline: 'Recepción y despacho estratégico en la puerta logística del altiplano.',
    src: '/media/El-Alto.jpg',
    alt: 'Ciudad de El Alto y estación de teleférico en Bolivia',
    matchTokens: ['alt', 'alto', 'el alto'],
  },
  {
    id: 'oruro',
    city: 'Oruro',
    department: 'Oruro',
    landmark: 'Mirador Virgen del Socavón',
    tagline: 'Corredor central altiplánico con entregas verificadas y retiro ágil.',
    src: '/media/oruro.jpg',
    alt: 'Vista panorámica de Oruro desde el monumento Virgen del Socavón',
    matchTokens: ['oru', 'oruro'],
  },
  {
    id: 'santa-cruz',
    city: 'Santa Cruz de la Sierra',
    department: 'Santa Cruz',
    landmark: 'Catedral Metropolitana · Plaza 24 de Septiembre',
    tagline: 'Centro de distribución en el oriente boliviano con entregas rápidas y seguras.',
    src: '/media/Catedral Santa Cruz de la sierra.jpg',
    alt: 'Catedral Metropolitana de Santa Cruz de la Sierra, Bolivia',
    matchTokens: ['scz', 'santa cruz'],
  },
];

export const FLEET_SHOWCASE: FleetMedia[] = [
  {
    id: 'volvo-fh-globetrotter',
    model: 'VOLVO FH GLOBETROTTER',
    title: 'Tráiler interdepartamental de alta capacidad',
    spec: 'Rutas troncales · Carga consolidada · Cabina de largo alcance',
    src: '/media/volvo.jpg',
    alt: 'Camión Volvo FH Globetrotter blanco de flota interdepartamental',
  },
  {
    id: 'volvo-fh-box',
    model: 'VOLVO FH 540 FURGÓN',
    title: 'Unidad térmica y carga seca protegida',
    spec: 'Encomiendas prioritarias · Sellado de seguridad · Despacho diario',
    src: '/media/volvo2.jpg',
    alt: 'Camión furgón Volvo FH blanco de carga protegida',
  },
];

function cleanText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** Devuelve la fotografía y descripción visual asociada a una sucursal o departamento. */
export function getBranchMedia(branch?: Pick<Branch, 'code' | 'name' | 'department'>): {
  src: string;
  alt: string;
  landmark: string;
  city: string;
} {
  if (!branch) {
    return {
      src: '/media/volvo.jpg',
      alt: 'Unidad de transporte NORTHSTAR',
      landmark: 'Red Operativa Nacional',
      city: 'Bolivia',
    };
  }

  const haystack = cleanText(`${branch.code} ${branch.name} ${branch.department}`);

  // Comprobar El Alto antes que La Paz para evitar coincidencia con departamento "La Paz".
  if (haystack.includes('alto')) {
    const item = DESTINATION_SHOWCASE.find((d) => d.id === 'el-alto') ?? DESTINATION_SHOWCASE[2];
    return { src: item.src, alt: item.alt, landmark: item.landmark, city: item.city };
  }

  for (const item of DESTINATION_SHOWCASE) {
    if (item.id === 'el-alto') continue;
    if (item.matchTokens.some((token) => haystack.includes(token))) {
      return { src: item.src, alt: item.alt, landmark: item.landmark, city: item.city };
    }
  }

  return {
    src: '/media/volvo2.jpg',
    alt: `Sucursal ${branch.name} en ${branch.department}`,
    landmark: `Corredor ${branch.department}`,
    city: branch.department,
  };
}
