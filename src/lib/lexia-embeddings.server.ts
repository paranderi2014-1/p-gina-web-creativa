import { generateEmbeddings } from "@lovable.dev/ai-gateway";

export async function embedLegalText(text: string): Promise<number[] | null> {
  const clean = text.trim().slice(0, 8000);
  if (clean.length < 3) return null;
  try {
    const res = await generateEmbeddings({
      model: "google/gemini-embedding-2",
      input: clean,
    });
    const first = res.data[0]?.embedding;
    if (Array.isArray(first) && first.length > 0 && typeof first[0] === "number") {
      return first;
    }
    return null;
  } catch (err) {
    console.error("Lexia embedding error:", err instanceof Error ? err.message : "unknown");
    return null;
  }
}