import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Copy,
  Download,
  ExternalLink,
  FileDown,
  FileText,
  Plus,
  Save,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { isOfficialUrl, streamEventSchema } from "@/lib/lexia-chat";
import { casesOptions } from "@/lib/lexia-cases.functions";
import { exportDraftToDocx, exportDraftToPdf } from "@/lib/lexia-export";
import { photoSurfaceStyle } from "@/lib/lexia-media";
import {
  CIRCUNSCRIPCIONES_PY,
  MATERIAS_PY,
  TIPOS_ESCRITO_PY,
  draftSaveSchema,
} from "@/lib/lexia-workspace";
import { deleteDraft, draftsOptions, saveDraft } from "@/lib/lexia-workspace.functions";
import { useLexiaAuth } from "./AuthProvider";
import { useLexiaWorkspace } from "./WorkspaceContext";

interface Citation {
  url: string;
  title: string;
}

const EMPTY_DRAFT = {
  id: undefined as string | undefined,
  title: "",
  document_type: "Demanda",
  fuero: "Civil y Comercial",
  court: "Juzgado de Primera Instancia — Capital — Asunción",
  facts: "",
  content: "",
};

export function DraftingWorkspace() {
  const { user, ready } = useLexiaAuth();
  const { activeCaseId, setActiveCaseId, reasoningLevel } = useLexiaWorkspace();
  const qc = useQueryClient();
  const [form, setForm] = useState(EMPTY_DRAFT);
  const [sources, setSources] = useState<Citation[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<"docx" | "pdf" | null>(null);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const persistDraft = useServerFn(saveDraft);
  const removeDraft = useServerFn(deleteDraft);

  const { data: cases = [] } = useQuery({
    ...casesOptions(),
    enabled: ready && !!user,
  });
  const { data: drafts = [] } = useQuery({
    ...draftsOptions(),
    enabled: ready && !!user,
  });

  useEffect(() => () => abortRef.current?.abort(), []);

  const generateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || streaming) return;
    if (form.title.trim().length < 3 || form.facts.trim().length < 10) {
      setError("Ingresá un título y al menos 10 caracteres de hechos o pretensiones.");
      return;
    }
    setError("");
    setStreaming(true);
    setSources([]);
    setForm((old) => ({ ...old, content: "" }));
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const found = new Map<string, string>();

    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Iniciá sesión para redactar con Lexia.");
      const res = await fetch("/api/lexia-draft", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({
          documentType: form.document_type,
          fuero: form.fuero,
          court: form.court,
          title: form.title,
          facts: form.facts,
          caseId: activeCaseId || null,
          reasoningLevel,
        }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) throw new Error("No se pudo iniciar la redacción jurídica.");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let text = "";
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line) continue;
          const ev = streamEventSchema.parse(JSON.parse(line));
          if (ev.kind === "text") {
            text += ev.delta;
            setForm((old) => ({ ...old, content: text }));
          }
          if (ev.kind === "source" && isOfficialUrl(ev.url)) {
            found.set(ev.url, ev.title);
            setSources([...found].map(([url, title]) => ({ url, title })));
          }
          if (ev.kind === "error") throw new Error(ev.message);
        }
      }
      toast.success("Borrador generado con citas oficiales. Revisalo antes de presentar.");
      void qc.invalidateQueries({ queryKey: ["lexia-audit-logs"] });
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setError(err instanceof Error ? err.message : "No se pudo completar la redacción.");
      } else {
        toast.info("Generación detenida.");
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const handleSave = async () => {
    if (!user) return;
    const parsed = draftSaveSchema.safeParse({
      ...form,
      case_id: activeCaseId || null,
      sources,
      reasoning_level: reasoningLevel,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Revisá el título del borrador.");
      return;
    }
    setSaving(true);
    try {
      const saved = await persistDraft({ data: parsed.data });
      setForm((old) => ({ ...old, id: saved.id }));
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["legal-drafts"] }),
        qc.invalidateQueries({ queryKey: ["user-workspace-stats"] }),
      ]);
      toast.success("Borrador guardado en tu cuenta.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el borrador.");
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async (kind: "docx" | "pdf") => {
    if (!form.content.trim()) {
      toast.error("Generá o escribí contenido en el editor antes de exportar.");
      return;
    }
    setExporting(kind);
    try {
      const payload = {
        title: form.title.trim() || `${form.document_type} — LEX IA PY`,
        documentType: form.document_type,
        fuero: form.fuero,
        court: form.court,
        content: form.content,
        sources,
      };
      if (kind === "docx") await exportDraftToDocx(payload);
      else exportDraftToPdf(payload);
      toast.success(kind === "docx" ? "Archivo Word (.docx) descargado." : "Archivo PDF descargado.");
    } catch {
      toast.error("No se pudo exportar el documento.");
    } finally {
      setExporting(null);
    }
  };

  const wordCount = form.content.trim() ? form.content.trim().split(/\s+/).length : 0;

  return (
    <section className="space-y-5 py-5">
      <div className="lexia-photo-banner p-5 sm:p-6" style={photoSurfaceStyle("despacho")}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-extrabold uppercase tracking-[.16em] text-kicker">
              Redacción Jurídica Paraguaya · www.lexiapy.com
            </p>
            <h1 className="font-display mt-1.5 text-3xl font-bold text-navy sm:text-4xl">
              Escritos forenses con citas verificadas y exportación Word / PDF
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Generá borradores con estructura forense paraguaya, editalos en vivo, vinculalos a tus
              expedientes y exportalos en formato .docx o .pdf listos para revisión profesional.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setForm(EMPTY_DRAFT);
              setSources([]);
              setError("");
            }}
          >
            <Plus size={15} /> Nuevo borrador
          </Button>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.25fr)]">
        <div className="space-y-4">
          <form
            onSubmit={generateDraft}
            className="card lexia-photo-panel space-y-3.5 p-4 sm:p-5"
            style={photoSurfaceStyle("palacio")}
          >
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Sparkles size={16} className="text-link" /> Parámetros del escrito
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="field">
                Tipo de escrito
                <select
                  value={form.document_type}
                  onChange={(e) => setForm((f) => ({ ...f, document_type: e.target.value }))}
                >
                  {TIPOS_ESCRITO_PY.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Fuero / Materia
                <select
                  value={form.fuero}
                  onChange={(e) => setForm((f) => ({ ...f, fuero: e.target.value }))}
                >
                  {MATERIAS_PY.filter((m) => m !== "Todas las materias").map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="field">
                Circunscripción rápida
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) {
                      setForm((f) => ({
                        ...f,
                        court: `Juzgado de Primera Instancia — ${e.target.value}`,
                      }));
                    }
                  }}
                >
                  <option value="">Elegir circunscripción…</option>
                  {CIRCUNSCRIPCIONES_PY.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Expediente vinculado
                <select value={activeCaseId} onChange={(e) => setActiveCaseId(e.target.value)}>
                  <option value="">Sin expediente vinculado</option>
                  {cases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.number ? `${c.number} · ` : ""}
                      {c.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="field">
              Juzgado / Destinatario
              <input
                maxLength={250}
                value={form.court}
                onChange={(e) => setForm((f) => ({ ...f, court: e.target.value }))}
                placeholder="Ej.: Juzgado de Primera Instancia en lo Civil y Comercial del 4° Turno"
              />
            </label>
            <label className="field">
              Título o carátula del escrito
              <input
                required
                maxLength={300}
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Ej.: Demanda ordinaria por cobro de guaraníes y daños"
              />
            </label>
            <label className="field">
              Hechos, pretensiones y normativa a considerar
              <textarea
                required
                rows={6}
                maxLength={20000}
                value={form.facts}
                onChange={(e) => setForm((f) => ({ ...f, facts: e.target.value }))}
                placeholder="Describí los hechos cronológicos, monto reclamado, pruebas disponibles y pretensiones sin datos sensibles innecesarios…"
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {!user ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-card/80 p-3 text-xs">
                <span>Iniciá sesión para generar con IA y guardar borradores.</span>
                <Button asChild size="sm">
                  <Link to="/auth">Ingresar</Link>
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={streaming}>
                  <Sparkles size={15} />
                  {streaming ? "Redactando con fuentes oficiales…" : "Generar borrador con Lexia"}
                </Button>
                {streaming && (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => abortRef.current?.abort()}
                  >
                    <Square size={14} /> Detener
                  </Button>
                )}
              </div>
            )}
          </form>

          {user && (
            <div className="card lexia-photo-panel space-y-3 p-4" style={photoSurfaceStyle("biblioteca")}>
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <FileText size={15} className="text-link" /> Borradores guardados ({drafts.length})
              </h2>
              {drafts.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Todavía no guardaste borradores. Podés guardar y retomar cualquier escrito aquí.
                </p>
              ) : (
                <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                  {drafts.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-card/80 p-2.5 text-xs"
                    >
                      <button
                        type="button"
                        className="min-w-0 flex-1 text-left"
                        onClick={() => {
                          setForm({
                            id: d.id,
                            title: d.title,
                            document_type: d.document_type,
                            fuero: d.fuero,
                            court: d.court,
                            facts: d.facts,
                            content: d.content,
                          });
                          if (d.case_id) setActiveCaseId(d.case_id);
                          const parsedSources = Array.isArray(d.sources)
                            ? (d.sources as unknown[]).filter(
                                (s): s is Citation =>
                                  typeof s === "object" &&
                                  s !== null &&
                                  typeof (s as Citation).url === "string" &&
                                  typeof (s as Citation).title === "string",
                              )
                            : [];
                          setSources(parsedSources);
                        }}
                      >
                        <p className="truncate font-bold">{d.title}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {d.document_type} · {d.fuero} ·{" "}
                          {new Date(d.updated_at).toLocaleDateString("es-PY")}
                        </p>
                      </button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Eliminar ${d.title}`}
                        onClick={async () => {
                          if (!window.confirm("¿Eliminar este borrador?")) return;
                          try {
                            await removeDraft({ data: { id: d.id } });
                            await Promise.all([
                              qc.invalidateQueries({ queryKey: ["legal-drafts"] }),
                              qc.invalidateQueries({ queryKey: ["user-workspace-stats"] }),
                            ]);
                            if (form.id === d.id) setForm((old) => ({ ...old, id: undefined }));
                            toast.success("Borrador eliminado.");
                          } catch {
                            toast.error("No se pudo eliminar el borrador.");
                          }
                        }}
                      >
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="card lexia-photo-panel flex flex-col p-4 sm:p-5" style={photoSurfaceStyle("recepcion")}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
            <div>
              <h2 className="text-base font-bold">Editor jurídico editable</h2>
              <p className="text-[11px] text-muted-foreground">
                {wordCount} palabras · Revisión humana profesional obligatoria antes de presentar
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {user && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={saving || streaming}
                  onClick={() => void handleSave()}
                >
                  <Save size={14} />
                  {saving ? "Guardando…" : "Guardar"}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!form.content.trim()}
                onClick={() => {
                  void navigator.clipboard.writeText(form.content);
                  toast.success("Escrito copiado.");
                }}
              >
                <Copy size={14} /> Copiar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={exporting !== null || !form.content.trim()}
                onClick={() => void handleExport("docx")}
              >
                <FileDown size={14} /> {exporting === "docx" ? "Generando…" : "Word (.docx)"}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={exporting !== null || !form.content.trim()}
                onClick={() => void handleExport("pdf")}
              >
                <Download size={14} /> {exporting === "pdf" ? "Generando…" : "PDF"}
              </Button>
            </div>
          </div>

          <textarea
            aria-label="Contenido del escrito jurídico"
            value={form.content}
            onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
            placeholder="El borrador generado por Lexia aparecerá aquí listo para editar, guardar o exportar a Word (.docx) y PDF. También podés redactar o pegar tu propio borrador directamente…"
            className="!mt-3 min-h-[420px] flex-1 font-mono text-xs leading-relaxed"
          />

          {sources.length > 0 && (
            <div className="mt-3 rounded-xl border border-border/70 bg-card/80 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-kicker">
                Fuentes oficiales consultadas ({sources.length})
              </p>
              <div className="mt-2 space-y-1">
                {sources.map((s) => (
                  <a
                    key={s.url}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 break-words text-xs font-semibold text-link underline"
                  >
                    <ExternalLink size={12} className="shrink-0" />
                    <span>{s.title || s.url}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}