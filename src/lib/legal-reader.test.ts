import { describe, expect, it } from "vitest";
import { normalizeLegalText, parseBacnIndex, parseBacnLaw, parseLegalArticles } from "./legal-reader";

const lawHtml = `
<html><body><article><h1 class="entry-title">Ley Nº 7.360/2024 / NORMA DE PRUEBA</h1>
<div class="entry-content"><div class="row"><strong>Fecha de Promulgación: </strong>07-11-2024
<strong>Fecha de Publicación: </strong>12-11-2024</div>
<p>LEY N° 7360</p><p>EL CONGRESO SANCIONA:</p>
<p><strong>Artículo 1</strong><strong>°.- </strong>Créase el órgano jurisdiccional.</p>
<p>Artículo 2°.- Las reglas serán:</p><p>a) Primera regla completa.</p><p>b) Segunda regla completa.</p>
<p>Artículo 3 bis.- Disposición adicional con vigencia propia.</p>
</div></article></body></html>`;

describe("lector jurídico oficial", () => {
  it("conserva artículos completos, incisos y numeración sin fragmentos arbitrarios", () => {
    const articles = parseLegalArticles("Artículo 1°.- Regla inicial.\nArtículo 2°.- Regla con:\na) primer inciso;\nb) segundo inciso.\nArtículo 3 bis.- Regla adicional.");
    expect(articles).toHaveLength(3);
    expect(articles[1]?.text).toContain("a) primer inciso");
    expect(articles[1]?.text).toContain("b) segundo inciso");
    expect(articles[2]?.key).toBe("3-bis");
  });

  it("lee identidad, fechas, URL oficial y artículos de una ficha BACN", () => {
    const law = parseBacnLaw(lawHtml, "https://www.bacn.gov.py/leyes-paraguayas/13386/ley-n-7360");
    expect(law.externalId).toBe("13386");
    expect(law.lawNumber).toBe("7360");
    expect(law.lawYear).toBe(2024);
    expect(law.promulgatedOn).toBe("2024-11-07");
    expect(law.publishedOn).toBe("2024-11-12");
    expect(law.articles).toHaveLength(3);
    expect(law.articles[1]?.text).toContain("Segunda regla completa");
  });

  it("extrae una sola vez cada novedad de la portada BACN", () => {
    const index = `<div class="blog-entry"><a class="blog-entry-title-link" href="/leyes-paraguayas/13386/ley-n-7360">Ley Nº 7360</a><span class="blog-entry-date">Viernes 04 de Diciembre de 2026</span></div><div class="blog-entry"><a class="blog-entry-title-link" href="https://www.bacn.gov.py/leyes-paraguayas/13386/ley-n-7360">Duplicada</a></div>`;
    expect(parseBacnIndex(index)).toEqual([{ externalId: "13386", title: "Ley Nº 7360", url: "https://www.bacn.gov.py/leyes-paraguayas/13386/ley-n-7360", listedAt: "Viernes 04 de Diciembre de 2026" }]);
  });

  it("rechaza URLs externas y fichas inexistentes", () => {
    expect(() => parseBacnLaw(lawHtml, "https://example.com/leyes-paraguayas/13386/x")).toThrow("BACN");
    expect(() => parseBacnLaw("<h1 class='entry-title'>Página no encontrada</h1>", "https://www.bacn.gov.py/leyes-paraguayas/1/x")).toThrow("no publicó");
  });

  it("normaliza espacios sin borrar la separación de párrafos", () => {
    expect(normalizeLegalText("Artículo\u00a0 1°.-   Texto.\r\n\r\n\r\nInciso a) Contenido.")).toBe("Artículo 1°.- Texto.\n\nInciso a) Contenido.");
  });
});
