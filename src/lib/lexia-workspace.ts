import { z } from "zod";

export const MATERIAS_PY = [
  "Todas las materias",
  "Civil y Comercial",
  "Penal",
  "Laboral",
  "Niñez y Adolescencia",
  "Contencioso-Administrativo",
  "Constitucional",
  "Tributario",
  "Agrario y Ambiental",
] as const;

export const JERARQUIAS_PY = [
  "Todas",
  "Constitución Nacional",
  "Código",
  "Ley",
  "Acordada CSJ",
  "Decreto",
  "Jurisprudencia",
  "Documento interno",
] as const;

export const VIGENCIAS_PY = [
  "Todas",
  "Vigente",
  "Modificada",
  "Derogada",
  "En revisión",
] as const;

export const TIPOS_ESCRITO_PY = [
  "Demanda",
  "Contestación de demanda",
  "Recurso de reposición y apelación",
  "Acción de amparo constitucional",
  "Incidente procesal",
  "Contrato",
  "Dictamen jurídico",
  "Nota administrativa / SEDECO",
  "Intimación / Carta documento",
] as const;

export const CIRCUNSCRIPCIONES_PY = [
  "Capital — Asunción",
  "Central",
  "Alto Paraná",
  "Itapúa",
  "Cordillera",
  "Caaguazú",
  "Guairá",
  "Concepción",
  "San Pedro",
  "Amambay",
  "Misiones",
  "Ñeembucú",
  "Paraguarí",
  "Presidente Hayes",
  "Boquerón",
  "Canindeyú",
  "Caazapá",
  "Alto Paraguay",
] as const;

export type ReasoningLevel = "low" | "medium" | "high";
export type AssistantMode = "juridico_py" | "general";
export type AssistantAction = "normal" | "busqueda_oficial" | "investigacion_profunda";

export const REASONING_OPTIONS: Array<{
  value: ReasoningLevel;
  label: string;
  tag: string;
  description: string;
  latencyHint: string;
}> = [
  {
    value: "low",
    label: "Rápido",
    tag: "Baja latencia",
    description: "Consultas puntuales de artículos, plazos y verificación normativa directa.",
    latencyHint: "Respuesta ágil",
  },
  {
    value: "medium",
    label: "Equilibrado",
    tag: "Recomendado",
    description: "Balance entre profundidad jurídica, contraste con RAG y redacción fundamentada.",
    latencyHint: "Precisión estándar",
  },
  {
    value: "high",
    label: "Profundo",
    tag: "Investigación avanzada",
    description:
      "Análisis procesal complejo, estrategias de litigio, recursos y cruce multi-fuente.",
    latencyHint: "Razonamiento extendido",
  },
];

export const SUGGESTED_LEGAL_PROMPTS = [
  {
    title: "Requisitos de la demanda (Art. 215 CPC)",
    tag: "Procesal Civil",
    prompt:
      "Analizá los requisitos formales de la demanda conforme al Art. 215 del Código Procesal Civil (Ley N° 1337/88) y las consecuencias de defectos legales en Paraguay.",
  },
  {
    title: "Reposición y apelación en subsidio",
    tag: "Recursos CSJ",
    prompt:
      "Explicá los plazos, requisitos de procedencia y trámite del recurso de reposición con apelación en subsidio en el Código Procesal Civil paraguayo.",
  },
  {
    title: "Firma digital y servicios de confianza",
    tag: "Ley 6822/2021",
    prompt:
      "Detallá el marco legal vigente de la firma electrónica y firma digital cualificada en Paraguay (Ley N° 4017/2010 y Ley N° 6822/2021) y su validez probatoria en juicio.",
  },
] as const;

export const ragDocumentSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(3, "Ingresá un título de al menos 3 caracteres.").max(400),
  subject: z.string().trim().min(2).max(120).default("Civil y Comercial"),
  hierarchy: z.string().trim().min(2).max(120).default("Documento interno"),
  vigencia: z.string().trim().min(2).max(80).default("Vigente"),
  reference: z.string().trim().max(300).default(""),
  official_url: z.string().trim().max(2000).default(""),
  file_name: z.string().trim().max(300).default(""),
  content: z.string().trim().min(10, "El contenido debe tener al menos 10 caracteres.").max(180000),
});

export const hybridSearchSchema = z.object({
  query: z.string().trim().max(400).default(""),
  subject: z.string().max(120).default("Todas las materias"),
  vigencia: z.string().max(80).default("Todas"),
  hierarchy: z.string().max(120).default("Todas"),
  includeOfficial: z.boolean().default(true),
});

export const draftSaveSchema = z.object({
  id: z.string().uuid().optional(),
  case_id: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(3, "Ingresá un título para el borrador.").max(300),
  document_type: z.string().trim().min(2).max(120).default("Demanda"),
  fuero: z.string().trim().min(2).max(120).default("Civil y Comercial"),
  court: z.string().trim().max(250).default(""),
  facts: z.string().max(25000).default(""),
  content: z.string().max(200000).default(""),
  sources: z
    .array(z.object({ url: z.string(), title: z.string() }))
    .max(50)
    .default([]),
  reasoning_level: z.enum(["low", "medium", "high"]).default("medium"),
});

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return Math.max(-1, Math.min(1, dot / denom));
}

export function keywordOverlapScore(query: string, text: string): number {
  const terms = query
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .match(/[a-z0-9]{3,}/g);
  if (!terms || terms.length === 0) return 0;
  const unique = [...new Set(terms)];
  const hay = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  let hits = 0;
  for (const t of unique) {
    if (hay.includes(t)) hits++;
  }
  return hits / unique.length;
}

export function hybridScore(keyword: number, semantic: number | null): number {
  const k = Math.max(0, Math.min(1, keyword));
  if (semantic === null || Number.isNaN(semantic)) return k;
  const s = Math.max(0, Math.min(1, (semantic + 1) / 2));
  return Number((s * 0.65 + k * 0.35).toFixed(4));
}

export function buildOfficialSearchLinks(query: string) {
  const encoded = encodeURIComponent(query.trim() || "leyes paraguayas");
  return [
    {
      portal: "BACN — Leyes Paraguayas",
      url: `https://www.bacn.gov.py/leyes-paraguayas?q=${encoded}`,
      baseUrl: "https://www.bacn.gov.py/leyes-paraguayas",
      description: "Biblioteca y Archivo Central del Congreso Nacional",
    },
    {
      portal: "CSJ — Jurisprudencia Oficial",
      url: "https://www.csj.gov.py/jurisprudencia/",
      baseUrl: "https://www.csj.gov.py/jurisprudencia/",
      description: "Buscador de Acuerdos, Sentencias y Autos Interlocutorios",
    },
    {
      portal: "CSJ — Legislación y Acordadas",
      url: "https://www.csj.gov.py/legislacion/",
      baseUrl: "https://www.csj.gov.py/legislacion/",
      description: "Acordadas, resoluciones y normativa judicial vigente",
    },
    {
      portal: "Poder Judicial del Paraguay",
      url: "https://www.pj.gov.py/",
      baseUrl: "https://www.pj.gov.py/",
      description: "Portal institucional y servicios jurisdiccionales",
    },
  ];
}