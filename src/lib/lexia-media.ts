import type { CSSProperties } from "react";
import palacioDia from "@/assets/foto-palacio-judicial-dia.jpg.asset.json";
import despachoMaderaDia from "@/assets/foto-despacho-madera-dia.jpg.asset.json";
import bibliotecaDia from "@/assets/foto-biblioteca-dia.jpg.asset.json";
import recepcionDia from "@/assets/foto-recepcion-dia.jpg.asset.json";
import estatuaJusticiaDia from "@/assets/foto-estatua-justicia-dia.jpg.asset.json";
import aereoNoche from "@/assets/foto-aereo-noche.jpg.asset.json";
import distritoNoche from "@/assets/foto-distrito-noche.jpg.asset.json";
import despachoEjecutivoNoche from "@/assets/foto-despacho-ejecutivo-noche.jpg.asset.json";
import salaJuntasNoche from "@/assets/foto-sala-juntas-noche.jpg.asset.json";
import distritoUrbanoNoche from "@/assets/foto-distrito-urbano-noche.jpg.asset.json";

export type PhotoKey =
  | "palacio"
  | "biblioteca"
  | "despacho"
  | "recepcion"
  | "justicia";

export interface PhotoPair {
  light: string;
  dark: string;
  position?: string;
}

export const LEXIA_PHOTOS: Record<PhotoKey, PhotoPair> = {
  palacio: {
    light: palacioDia.url,
    dark: aereoNoche.url,
    position: "center 38%",
  },
  biblioteca: {
    light: bibliotecaDia.url,
    dark: distritoNoche.url,
    position: "center",
  },
  despacho: {
    light: despachoMaderaDia.url,
    dark: despachoEjecutivoNoche.url,
    position: "center 45%",
  },
  recepcion: {
    light: recepcionDia.url,
    dark: salaJuntasNoche.url,
    position: "center",
  },
  justicia: {
    light: estatuaJusticiaDia.url,
    dark: distritoUrbanoNoche.url,
    position: "center 28%",
  },
};

const MODULE_PHOTO_CYCLE: PhotoKey[] = [
  "palacio",
  "biblioteca",
  "despacho",
  "recepcion",
  "justicia",
];

export function getModulePhotoKey(id: number): PhotoKey {
  return MODULE_PHOTO_CYCLE[(Math.max(1, id) - 1) % MODULE_PHOTO_CYCLE.length] ?? "palacio";
}

export function getServicePhotoKey(slug: string): PhotoKey {
  switch (slug) {
    case "documentos":
    case "expedientes":
      return "despacho";
    case "gestion":
    case "marketplace":
    case "contacto":
      return "recepcion";
    case "academia":
      return "biblioteca";
    case "avanzadas":
      return "justicia";
    case "lexia-live":
      return "palacio";
    default:
      return "palacio";
  }
}

export function photoSurfaceStyle(key: PhotoKey, positionOverride?: string): CSSProperties {
  const pair = LEXIA_PHOTOS[key];
  return {
    "--photo-light": `url("${pair.light}")`,
    "--photo-dark": `url("${pair.dark}")`,
    "--photo-pos": positionOverride ?? pair.position ?? "center",
  } as CSSProperties;
}