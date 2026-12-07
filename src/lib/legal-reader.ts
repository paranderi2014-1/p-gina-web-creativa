import * as cheerio from "cheerio";

export type LegalArticle = {
  key: string;
  number: string;
  label: string;
  text: string;
  position: number;
};

export type BacnIndexEntry = {
  externalId: string;
  title: string;
  url: string;
  listedAt: string | null;
};

export type BacnLawDocument = {
  externalId: string;
  title: string;
  url: string;
  lawNumber: string;
  lawYear: number | null;
  promulgatedOn: string | null;
  publishedOn: string | null;
  text: string;
  articles: LegalArticle[];
};

export function normalizeLegalText(value: string): string {
  return value
    .replace(/\r/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/[\t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Keeps complete articles instead of splitting legal text into arbitrary chunks. */
export function parseLegalArticles(value: string): LegalArticle[] {
  const text = normalizeLegalText(value);
  const expression = /(?:^|\n)\s*(Art(?:ículo|iculo|to)\.?\s+([0-9]+(?:\s*(?:bis|ter|quater))|[A-Za-zÁÉÍÓÚÑáéíóúñ]+)(?:\s*[°ºª])?\s*(?:\.-|-|–|—|:|\.)?)\s*/giu;
  const matches = Array.from(text.matchAll(expression));
  const articles: LegalArticle[] = [];

  matches.forEach((match, index) => {
    const start = (match.index ?? 0) + match[0].length;
    const end = index + 1 < matches.length ? matches[index + 1]?.index ?? text.length : text.length;
    const body = text.slice(start, end).trim();
    const number = match[2]?.trim() ?? String(index + 1);
    const label = match[1]?.replace(/\s+/g, " ").trim() ?? `Artículo ${number}`;
    if (!body) return;
    articles.push({
      key: number.toLocaleLowerCase("es").replace(/\s+/g, "-"),
      number,
      label,
      text: `${label} ${body}`,
      position: index + 1,
    });
  });

  return articles;
}

function officialBacnUrl(value: string): string | null {
  try {
    const url = new URL(value, "https://www.bacn.gov.py");
    if (url.protocol !== "https:" || url.hostname !== "www.bacn.gov.py") return null;
    if (!/^\/leyes-paraguayas\/\d+\//.test(url.pathname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function isoDate(value: string | undefined): string | null {
  const match = value?.match(/(\d{2})-(\d{2})-(\d{4})/);
  if (!match) return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function parseBacnIndex(html: string): BacnIndexEntry[] {
  const $ = cheerio.load(html);
  const seen = new Set<string>();
  const entries: BacnIndexEntry[] = [];

  $(".blog-entry").each((_, element) => {
    const link = $(element).find("a.blog-entry-title-link").first();
    const url = officialBacnUrl(link.attr("href") ?? "");
    const title = normalizeLegalText(link.text());
    const externalId = url?.match(/\/leyes-paraguayas\/(\d+)\//)?.[1];
    if (!url || !externalId || !title || seen.has(externalId)) return;
    seen.add(externalId);
    entries.push({
      externalId,
      title,
      url,
      listedAt: normalizeLegalText($(element).find(".blog-entry-date").first().text()) || null,
    });
  });

  return entries;
}

export function parseBacnLaw(html: string, sourceUrl: string): BacnLawDocument {
  const url = officialBacnUrl(sourceUrl);
  if (!url) throw new Error("La URL no pertenece a una ley oficial de la BACN");
  const $ = cheerio.load(html);
  const title = normalizeLegalText($("h1.entry-title").first().text());
  if (!title || /página no encontrada|no existe/i.test(title)) {
    throw new Error("La BACN no publicó una ficha válida en esa dirección");
  }

  const content = $("article .entry-content").first();
  if (!content.length) throw new Error("La ficha oficial no contiene texto legal extraíble");
  const metadata = normalizeLegalText(content.find(".row").first().text());
  content.find("script, style, iframe, .row").remove();
  const text = normalizeLegalText(
    content
      .find("p, li, h1, h2, h3, h4, h5, h6")
      .map((_, element) => $(element).text())
      .get()
      .join("\n"),
  );
  if (text.length < 40) throw new Error("El texto oficial extraído es insuficiente");

  const externalId = url.match(/\/leyes-paraguayas\/(\d+)\//)?.[1];
  if (!externalId) throw new Error("No se pudo identificar la publicación oficial");
  const lawMatch = title.match(/Ley\s*(?:N[º°.]?\s*)?(\d[\d.]*)(?:\s*\/\s*(\d{4}))?/i);

  return {
    externalId,
    title,
    url,
    lawNumber: lawMatch?.[1]?.replace(/\./g, "") ?? externalId,
    lawYear: lawMatch?.[2] ? Number(lawMatch[2]) : null,
    promulgatedOn: isoDate(metadata.match(/Fecha de Promulgación:\s*([^\n]+)/i)?.[1]),
    publishedOn: isoDate(metadata.match(/Fecha de Publicación:\s*([^\n]+)/i)?.[1]),
    text,
    articles: parseLegalArticles(text),
  };
}
