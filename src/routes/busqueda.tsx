import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/seo";
import { SearchRagWorkspace } from "@/components/lexia/SearchRagWorkspace";

export const Route = createFileRoute("/busqueda")({
  head: () =>
    pageHead(
      "Búsqueda Híbrida y RAG — LEX IA PY",
      "Búsqueda semántica y léxica sobre normativa paraguaya, repositorio documental privado y contraste en vivo con la CSJ en www.lexiapy.com.",
    ),
  component: SearchRagWorkspace,
});