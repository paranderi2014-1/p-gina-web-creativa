import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/seo";
import { DraftingWorkspace } from "@/components/lexia/DraftingWorkspace";

export const Route = createFileRoute("/redaccion")({
  head: () =>
    pageHead(
      "Redacción jurídica paraguaya — LEX IA PY",
      "Redactá escritos judiciales y contratos paraguayos con fuentes oficiales citadas y exportación real a Word (.docx) y PDF en www.lexiapy.com.",
    ),
  component: DraftingWorkspace,
});