import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/seo";
import { ModelsWorkspace } from "@/components/lexia/ModelsWorkspace";

export const Route = createFileRoute("/modelos")({
  head: () =>
    pageHead(
      "Modelos, razonamiento y auditoría — LEX IA PY",
      "Configurá el nivel de razonamiento de Lexia, el modo de investigación y auditá las consultas y fuentes verificadas en www.lexiapy.com.",
    ),
  component: ModelsWorkspace,
});