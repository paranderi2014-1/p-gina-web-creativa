import { Document, HeadingLevel, Packer, Paragraph, TextRun, AlignmentType } from "docx";
import { jsPDF } from "jspdf";

export interface ExportDraftInput {
  title: string;
  documentType: string;
  fuero: string;
  court: string;
  content: string;
  sources?: Array<{ url: string; title: string }>;
}

function safeFilename(title: string, ext: string): string {
  const slug = title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return `${slug || "escrito-lexia-py"}.${ext}`;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function exportDraftToDocx(draft: ExportDraftInput): Promise<void> {
  const lines = draft.content.replace(/\r\n/g, "\n").split("\n");
  const paragraphs: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      children: [
        new TextRun({
          text: "LEX IA PY · www.lexiapy.com · Borrador sujeto a supervisión profesional",
          size: 18,
          color: "64748B",
          italics: true,
        }),
      ],
      spacing: { after: 200 },
    }),
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [
        new TextRun({
          text: draft.title.toUpperCase(),
          bold: true,
          size: 28,
          color: "081221",
        }),
      ],
      spacing: { after: 120 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `${draft.documentType} · Fuero: ${draft.fuero}${draft.court ? ` · ${draft.court}` : ""}`,
          size: 20,
          color: "334155",
        }),
      ],
      spacing: { after: 280 },
    }),
  ];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      paragraphs.push(new Paragraph({ text: "", spacing: { after: 100 } }));
      continue;
    }
    const isHeading = /^#{1,3}\s+/.test(line) || /^[IVX]+\.\s+[A-ZÁÉÍÓÚÑ\s]{3,}$/.test(line);
    const clean = line.replace(/^#{1,3}\s+/, "").replace(/\*\*/g, "");
    paragraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: clean,
            bold: isHeading,
            size: isHeading ? 24 : 22,
            color: "0B1426",
          }),
        ],
        spacing: { before: isHeading ? 180 : 40, after: 120 },
      }),
    );
  }

  if (draft.sources && draft.sources.length > 0) {
    paragraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: "FUENTES OFICIALES CONSULTADAS",
            bold: true,
            size: 22,
            color: "081221",
          }),
        ],
        spacing: { before: 280, after: 100 },
      }),
    );
    for (const s of draft.sources) {
      paragraphs.push(
        new Paragraph({
          children: [
            new TextRun({
              text: `• ${s.title} — ${s.url}`,
              size: 18,
              color: "1E3A8A",
            }),
          ],
          spacing: { after: 60 },
        }),
      );
    }
  }

  const doc = new Document({
    creator: "LEX IA PY",
    title: draft.title,
    sections: [{ properties: {}, children: paragraphs }],
  });
  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, safeFilename(draft.title, "docx"));
}

export function exportDraftToPdf(draft: ExportDraftInput): void {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 20;
  const maxWidth = pageWidth - marginX * 2;
  let y = 20;

  const addFooter = () => {
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        "LEX IA PY · www.lexiapy.com · Documento borrador sujeto a revisión profesional",
        marginX,
        pageHeight - 10,
      );
      doc.text(`Página ${i} de ${pageCount}`, pageWidth - marginX, pageHeight - 10, {
        align: "right",
      });
    }
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 20) {
      doc.addPage();
      y = 20;
    }
  };

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(8, 18, 33);
  doc.text("LEX IA PY — REDACCIÓN JURÍDICA PARAGUAYA", marginX, y);
  y += 6;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  const titleLines = doc.splitTextToSize(draft.title.toUpperCase(), maxWidth) as string[];
  doc.text(titleLines, marginX, y);
  y += titleLines.length * 6.5 + 2;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const meta = `${draft.documentType} · Fuero: ${draft.fuero}${draft.court ? ` · ${draft.court}` : ""}`;
  const metaLines = doc.splitTextToSize(meta, maxWidth) as string[];
  doc.text(metaLines, marginX, y);
  y += metaLines.length * 5 + 3;

  doc.setDrawColor(192, 192, 192);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 7;

  doc.setTextColor(11, 20, 38);
  const rawLines = draft.content.replace(/\r\n/g, "\n").split("\n");
  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      y += 3.5;
      continue;
    }
    const isHeading = /^#{1,3}\s+/.test(trimmed) || /^[IVX]+\.\s+[A-ZÁÉÍÓÚÑ\s]{3,}$/.test(trimmed);
    const clean = trimmed.replace(/^#{1,3}\s+/, "").replace(/\*\*/g, "");
    doc.setFont("helvetica", isHeading ? "bold" : "normal");
    doc.setFontSize(isHeading ? 11 : 10);
    const wrapped = doc.splitTextToSize(clean, maxWidth) as string[];
    ensureSpace(wrapped.length * 5.2 + 2);
    doc.text(wrapped, marginX, y);
    y += wrapped.length * 5.2 + (isHeading ? 2 : 1.2);
  }

  if (draft.sources && draft.sources.length > 0) {
    ensureSpace(16);
    y += 5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text("FUENTES OFICIALES CONSULTADAS", marginX, y);
    y += 5.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    for (const s of draft.sources) {
      const line = `• ${s.title} (${s.url})`;
      const wrapped = doc.splitTextToSize(line, maxWidth) as string[];
      ensureSpace(wrapped.length * 4.5);
      doc.text(wrapped, marginX, y);
      y += wrapped.length * 4.5 + 1;
    }
  }

  addFooter();
  doc.save(safeFilename(draft.title, "pdf"));
}