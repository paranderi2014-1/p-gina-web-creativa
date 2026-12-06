import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/seo";
import { CasesWorkspace } from "@/components/lexia/CasesWorkspace";

export const Route = createFileRoute("/expedientes")({
  head: () =>
    pageHead(
      "Expedientes LEX IA — Seguimiento judicial",
      "Casos, cronología, personas, documentos y tareas con acceso a las fuentes de la CSJ en www.lexiapy.com.",
    ),
  component: CasesWorkspace,
});
