import sede from "@/assets/maqueta-sede.jpg.asset.json";
import despacho from "@/assets/maqueta-despacho.jpg.asset.json";
import sala from "@/assets/maqueta-sala.jpg.asset.json";
import recepcion from "@/assets/maqueta-recepcion.jpg.asset.json";
import biblioteca from "@/assets/maqueta-biblioteca.jpg.asset.json";
import justicia from "@/assets/maqueta-justicia.jpg.asset.json";
import distrito from "@/assets/maqueta-distrito.jpg.asset.json";

export const MAQUETA_PHOTOS = {
  sede: sede.url,
  despacho: despacho.url,
  sala: sala.url,
  recepcion: recepcion.url,
  biblioteca: biblioteca.url,
  justicia: justicia.url,
  distrito: distrito.url,
} as const;

export type MaquetaPhotoKey = keyof typeof MAQUETA_PHOTOS;

export const SERVICE_PHOTO_MAP: Record<string, MaquetaPhotoKey> = {
  documentos: "biblioteca",
  expedientes: "sala",
  gestion: "despacho",
  "lexia-live": "recepcion",
  avanzadas: "justicia",
  academia: "biblioteca",
  marketplace: "distrito",
  contacto: "sede",
};