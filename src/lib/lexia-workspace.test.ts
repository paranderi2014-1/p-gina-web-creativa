import { describe, expect, it } from "vitest";
import {
  cosineSimilarity,
  hybridScore,
  keywordOverlapScore,
  ragDocumentSchema,
  draftSaveSchema,
} from "./lexia-workspace";

describe("lexia-workspace hybrid RAG scoring & validation", () => {
  it("computes cosine similarity accurately for identical, orthogonal and mismatched vectors", () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1, 5);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0, 5);
    expect(cosineSimilarity([1, 2], [1])).toBe(0);
  });

  it("computes accent-insensitive keyword overlap for Paraguayan legal terms", () => {
    const score = keywordOverlapScore(
      "reposición apelación subsidio CPC",
      "El recurso de reposicion con apelacion en subsidio se rige por el CPC paraguayo.",
    );
    expect(score).toBe(1);
  });

  it("combines semantic and keyword scores with 65/35 weighting and falls back when semantic is null", () => {
    expect(hybridScore(0.8, null)).toBe(0.8);
    expect(hybridScore(1, 1)).toBe(1);
    expect(hybridScore(0, 0)).toBeCloseTo(0.325, 3);
  });

  it("rejects RAG documents with empty content and validates draft schemas", () => {
    expect(ragDocumentSchema.safeParse({ title: "Ley 1337/88", content: "corto" }).success).toBe(
      false,
    );
    expect(
      draftSaveSchema.safeParse({
        title: "Demanda de cobro de guaraníes",
        document_type: "Demanda",
        fuero: "Civil y Comercial",
        content: "OBJETO: Promover demanda ordinaria...",
      }).success,
    ).toBe(true);
  });
});