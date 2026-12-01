/*
 * Corporate photography used as full-bleed surfaces behind LEX IA PY panels.
 * The originals come from the supplied photographic prototype; the palette is
 * neutralised in CSS (navy gradient + desaturated photo) so no warm tones leak.
 */
import aereo from "@/assets/backgrounds/hero-aereo.jpg";
import biblioteca from "@/assets/backgrounds/biblioteca.jpg";
import distrito from "@/assets/backgrounds/distrito-noche.jpg";
import estatua from "@/assets/backgrounds/estatua-justicia.jpg";
import palacio from "@/assets/backgrounds/palacio-judicial.jpg";
import rascacielos from "@/assets/backgrounds/rascacielos.jpg";
import recepcion from "@/assets/backgrounds/recepcion.jpg";
import salaJuntas from "@/assets/backgrounds/sala-juntas.jpg";
import salaJuntasNoche from "@/assets/backgrounds/sala-juntas-noche.jpg";
import salaReunion from "@/assets/backgrounds/sala-reunion.jpg";

export const PHOTOS = {
  aereo,
  biblioteca,
  distrito,
  estatua,
  palacio,
  rascacielos,
  recepcion,
  salaJuntas,
  salaJuntasNoche,
  salaReunion,
} as const;

/** One suitable photograph per section, so every page opens on its own scene. */
export const SECTION_PHOTOS: Record<string, string> = {
  inicio: PHOTOS.recepcion,
  asistente: PHOTOS.estatua,
  documentos: PHOTOS.biblioteca,
  jurisprudencia: PHOTOS.palacio,
  calculadoras: PHOTOS.salaReunion,
  modulos: PHOTOS.aereo,
  expedientes: PHOTOS.rascacielos,
  gestion: PHOTOS.salaJuntas,
  "lexia-live": PHOTOS.salaJuntasNoche,
  vigilancia: PHOTOS.distrito,
  avanzadas: PHOTOS.aereo,
  contratos: PHOTOS.salaReunion,
  academia: PHOTOS.biblioteca,
  marketplace: PHOTOS.recepcion,
  precios: PHOTOS.palacio,
  fuentes: PHOTOS.estatua,
  contacto: PHOTOS.salaJuntas,
  admin: PHOTOS.distrito,
};

export function sectionPhoto(slug?: string): string {
  return (slug && SECTION_PHOTOS[slug]) || PHOTOS.recepcion;
}

/** Twelve scenes for the twelve modules, in module order (1–12). */
export const MODULE_PHOTOS: string[] = [
  PHOTOS.salaReunion,
  PHOTOS.biblioteca,
  PHOTOS.distrito,
  PHOTOS.salaJuntas,
  PHOTOS.palacio,
  PHOTOS.estatua,
  PHOTOS.recepcion,
  PHOTOS.aereo,
  PHOTOS.salaJuntasNoche,
  PHOTOS.rascacielos,
  PHOTOS.biblioteca,
  PHOTOS.estatua,
];

export function modulePhoto(id: number): string {
  return MODULE_PHOTOS[(id - 1 + MODULE_PHOTOS.length) % MODULE_PHOTOS.length] ?? PHOTOS.recepcion;
}
