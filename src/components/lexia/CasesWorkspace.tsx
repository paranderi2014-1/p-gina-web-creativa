import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  CalendarClock,
  CheckSquare,
  Download,
  ExternalLink,
  FileText,
  FileUp,
  Folder,
  MessageSquare,
  Plus,
  Save,
  Search,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  addCaseEntry,
  caseOptions,
  casesOptions,
  deleteCase,
  deleteCaseEntry,
  saveCase,
  toggleCaseTask,
} from "@/lib/lexia-cases.functions";
import { caseSchema, entrySchema } from "@/lib/lexia-legal";
import { photoSurfaceStyle } from "@/lib/lexia-media";
import { CIRCUNSCRIPCIONES_PY, MATERIAS_PY } from "@/lib/lexia-workspace";
import { useLexiaAuth } from "./AuthProvider";
import { useLexiaWorkspace } from "./WorkspaceContext";

const EMPTY_CASE = {
  id: undefined as string | undefined,
  title: "",
  number: "",
  jurisdiction: "Civil y Comercial",
  court: "",
  district: "Capital — Asunción",
  status: "Activo" as "Activo" | "Archivado" | "Finalizado",
  risk: "Sin evaluar" as "Sin evaluar" | "Bajo" | "Medio" | "Alto",
  summary: "",
  people: "",
  pruebas: "",
  official_url: "https://www.csj.gov.py/gestion/",
};

const EMPTY_ENTRY = {
  kind: "actuacion" as "actuacion" | "tarea" | "documento",
  title: "",
  body: "",
  due_date: null as string | null,
  official_url: "",
  file_path: null as string | null,
};

export function CasesWorkspace() {
  const { user, ready } = useLexiaAuth();
  const { setActiveCaseId } = useLexiaWorkspace();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [selectedId, setSelectedId] = useState<string>("");
  const [editingNew, setEditingNew] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("Todos");
  const [form, setForm] = useState(EMPTY_CASE);
  const [entryForm, setEntryForm] = useState(EMPTY_ENTRY);
  const [previewFile, setPreviewFile] = useState<{
    name: string;
    url: string;
    mimeType: string;
    text?: string;
  } | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);

  useEffect(() => {
    if (!user && previewFile) {
      URL.revokeObjectURL(previewFile.url);
      setPreviewFile(null);
    }
  }, [user, previewFile]);

  useEffect(() => {
    return () => {
      if (previewFile) URL.revokeObjectURL(previewFile.url);
    };
  }, [previewFile]);
  const [savingCase, setSavingCase] = useState(false);
  const [savingEntry, setSavingEntry] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);

  const persistCase = useServerFn(saveCase);
  const removeCase = useServerFn(deleteCase);
  const createEntry = useServerFn(addCaseEntry);
  const flipTask = useServerFn(toggleCaseTask);
  const removeEntry = useServerFn(deleteCaseEntry);

  const { data: cases = [] } = useQuery({
    ...casesOptions(),
    enabled: ready && !!user,
  });
  const activeId = editingNew ? "" : selectedId || cases[0]?.id || "";
  const { data: detail } = useQuery({
    ...caseOptions(activeId),
    enabled: ready && !!user && !!activeId,
  });

  const filteredCases = cases.filter((c) => {
    if (statusFilter !== "Todos" && c.status !== statusFilter) return false;
    if (!searchTerm.trim()) return true;
    const hay = `${c.title} ${c.number} ${c.jurisdiction} ${c.court} ${c.people}`.toLowerCase();
    return hay.includes(searchTerm.toLowerCase());
  });

  const loadCaseIntoForm = (c: (typeof cases)[number]) => {
    setEditingNew(false);
    setSelectedId(c.id);
    setForm({
      id: c.id,
      title: c.title,
      number: c.number,
      jurisdiction: c.jurisdiction,
      court: c.court,
      district: c.district,
      status: c.status as "Activo" | "Archivado" | "Finalizado",
      risk: c.risk as "Sin evaluar" | "Bajo" | "Medio" | "Alto",
      summary: c.summary,
      people: c.people,
      pruebas: c.pruebas ?? "",
      official_url: c.official_url,
    });
  };

  const currentForm =
    !editingNew && detail?.record && form.id !== detail.record.id
      ? {
          id: detail.record.id,
          title: detail.record.title,
          number: detail.record.number,
          jurisdiction: detail.record.jurisdiction,
          court: detail.record.court,
          district: detail.record.district,
          status: detail.record.status as "Activo" | "Archivado" | "Finalizado",
          risk: detail.record.risk as "Sin evaluar" | "Bajo" | "Medio" | "Alto",
          summary: detail.record.summary,
          people: detail.record.people,
          pruebas: detail.record.pruebas ?? "",
          official_url: detail.record.official_url,
        }
      : form;

  const handleSaveCase = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = caseSchema.safeParse(currentForm);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Revisá los campos del expediente.");
      return;
    }
    setSavingCase(true);
    try {
      const saved = await persistCase({ data: parsed.data });
      setEditingNew(false);
      setSelectedId(saved.id);
      setForm({ ...currentForm, id: saved.id });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["legal-cases"] }),
        qc.invalidateQueries({ queryKey: ["legal-case", saved.id] }),
        qc.invalidateQueries({ queryKey: ["user-workspace-stats"] }),
      ]);
      toast.success("Expediente guardado correctamente.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el expediente.");
    } finally {
      setSavingCase(false);
    }
  };

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId) return;
    const parsed = entrySchema.safeParse({ ...entryForm, case_id: activeId });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Revisá los datos de la actuación.");
      return;
    }
    setSavingEntry(true);
    try {
      await createEntry({ data: parsed.data });
      setEntryForm(EMPTY_ENTRY);
      await qc.invalidateQueries({ queryKey: ["legal-case", activeId] });
      toast.success("Registro agregado al expediente.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar la actuación.");
    } finally {
      setSavingEntry(false);
    }
  };

  const handleFileUpload = async (file: File) => {
    if (!user || !activeId) return;
    setUploadingFile(true);
    try {
      const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${user.id}/${activeId}/${Date.now()}-${cleanName}`;
      const { error } = await supabase.storage.from("case-files").upload(path, file, { upsert: false });
      if (error) throw new Error(error.message);
      setEntryForm((old) => ({
        ...old,
        kind: "documento",
        title: old.title || file.name,
        file_path: path,
      }));
      toast.success("Archivo subido al almacenamiento privado del expediente.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo subir el archivo.");
    } finally {
      setUploadingFile(false);
    }
  };

  const openPrivateFile = async (filePath: string) => {
    if (!user) return;
    setLoadingFile(true);
    try {
      const { data: blob, error } = await supabase.storage.from("case-files").download(filePath);
      if (error || !blob) {
        toast.error("No se pudo abrir el archivo adjunto.");
        return;
      }
      const fileName = filePath.split("/").pop()?.replace(/^\d+-/, "") || "documento";
      const url = URL.createObjectURL(blob);
      const mimeType = blob.type || "application/octet-stream";
      const text = mimeType.startsWith("text/") ? await blob.text() : undefined;
      setPreviewFile((previous) => {
        if (previous) URL.revokeObjectURL(previous.url);
        return text !== undefined
          ? { name: fileName, url, mimeType, text }
          : { name: fileName, url, mimeType };
      });
    } finally {
      setLoadingFile(false);
    }
  };

  return (
    <section className="space-y-5 py-5">
      <div className="lexia-photo-banner p-5 sm:p-6" style={photoSurfaceStyle("justicia")}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-extrabold uppercase tracking-[.16em] text-kicker">
              Expedientes, Causas y Plazos · www.lexiapy.com
            </p>
            <h1 className="font-display mt-1.5 text-3xl font-bold text-navy sm:text-4xl">
              Gestión privada de expedientes judiciales paraguayos
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Administrá causas, partes, pruebas, actuaciones, plazos y archivos privados. Vinculá
              cualquier expediente directamente al Asistente Lexia y a Redacción.
            </p>
          </div>
          {user && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingNew(true);
                setSelectedId("");
                setForm(EMPTY_CASE);
              }}
            >
              <Plus size={15} /> Nuevo expediente
            </Button>
          )}
        </div>
      </div>

      {!user ? (
        <div
          className="card lexia-photo-panel space-y-4 p-6 text-center"
          style={photoSurfaceStyle("palacio")}
        >
          <Folder size={28} className="mx-auto text-link" />
          <h2 className="font-display text-2xl font-bold text-navy">
            Panel privado de expedientes protegido por cuenta
          </h2>
          <p className="mx-auto max-w-xl text-sm text-muted-foreground">
            Tus causas, partes, pruebas, plazos y documentos se guardan cifrados y aislados por
            cuenta. Nunca solicitamos ni almacenamos tus contraseñas del portal de la CSJ.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link to="/auth">Ingresar a mis expedientes</Link>
            </Button>
            <Button asChild variant="outline">
              <a href="https://www.csj.gov.py/gestion/" target="_blank" rel="noopener noreferrer">
                Portal Gestión CSJ <ExternalLink size={14} />
              </a>
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[310px_minmax(0,1fr)]">
          <aside
            className="card lexia-photo-panel space-y-3 p-4"
            style={photoSurfaceStyle("biblioteca")}
            aria-label="Lista de expedientes"
          >
            <div className="relative">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-3 text-muted-foreground"
              />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar causa, N° o partes…"
                aria-label="Buscar expedientes"
                className="!mt-0 !h-9 !pl-9 !text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {["Todos", "Activo", "Archivado", "Finalizado"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${statusFilter === st ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}
                >
                  {st}
                </button>
              ))}
            </div>
            <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
              {filteredCases.length === 0 ? (
                <p className="py-4 text-xs text-muted-foreground">
                  No hay expedientes cargados. Hacé clic en <b>Nuevo expediente</b> para registrar
                  tu primera causa.
                </p>
              ) : (
                filteredCases.map((c) => {
                  const selected = !editingNew && activeId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => loadCaseIntoForm(c)}
                      className={`w-full rounded-xl border p-3 text-left transition-colors ${selected ? "border-link bg-tint-blue" : "border-border/70 bg-card/80 hover:border-link"}`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-bold">
                        <span className="truncate text-kicker">{c.number || "Sin número"}</span>
                        <span className="chip text-[9px]">{c.status}</span>
                      </div>
                      <p className="mt-1 truncate text-xs font-bold">{c.title}</p>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {c.jurisdiction} · Riesgo {c.risk}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          <div className="space-y-5">
            <form
              onSubmit={handleSaveCase}
              className="card lexia-photo-panel space-y-4 p-4 sm:p-5"
              style={photoSurfaceStyle("despacho")}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
                <h2 className="text-lg font-bold">
                  {currentForm.id ? "Ficha del expediente" : "Registrar nuevo expediente"}
                </h2>
                {currentForm.id && (
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setActiveCaseId(currentForm.id!);
                        void navigate({ to: "/asistente" });
                      }}
                    >
                      <MessageSquare size={14} /> Consultar en Lexia
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setActiveCaseId(currentForm.id!);
                        void navigate({ to: "/redaccion" });
                      }}
                    >
                      <FileText size={14} /> Redactar escrito
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Eliminar expediente"
                      onClick={async () => {
                        if (
                          !window.confirm(
                            "¿Eliminar este expediente y todas sus actuaciones y tareas?",
                          )
                        )
                          return;
                        try {
                          await removeCase({ data: { id: currentForm.id! } });
                          setSelectedId("");
                          setForm(EMPTY_CASE);
                          await Promise.all([
                            qc.invalidateQueries({ queryKey: ["legal-cases"] }),
                            qc.invalidateQueries({ queryKey: ["user-workspace-stats"] }),
                          ]);
                          toast.success("Expediente eliminado.");
                        } catch {
                          toast.error("No se pudo eliminar el expediente.");
                        }
                      }}
                    >
                      <Trash2 size={15} />
                    </Button>
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="field">
                  Carátula / Título del caso
                  <input
                    required
                    maxLength={300}
                    value={currentForm.title}
                    onChange={(e) => setForm({ ...currentForm, title: e.target.value })}
                    placeholder="Ej.: Pérez c/ Empresa S.A. s/ Cobro de Guaraníes"
                  />
                </label>
                <label className="field">
                  Número de expediente / Año
                  <input
                    maxLength={100}
                    value={currentForm.number}
                    onChange={(e) => setForm({ ...currentForm, number: e.target.value })}
                    placeholder="Ej.: Exp. N° 412/2026"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="field">
                  Fuero / Jurisdicción
                  <select
                    value={currentForm.jurisdiction}
                    onChange={(e) => setForm({ ...currentForm, jurisdiction: e.target.value })}
                  >
                    {MATERIAS_PY.filter((m) => m !== "Todas las materias").map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Estado procesal
                  <select
                    value={currentForm.status}
                    onChange={(e) =>
                      setForm({
                        ...currentForm,
                        status: e.target.value as "Activo" | "Archivado" | "Finalizado",
                      })
                    }
                  >
                    <option value="Activo">Activo</option>
                    <option value="Archivado">Archivado</option>
                    <option value="Finalizado">Finalizado</option>
                  </select>
                </label>
                <label className="field">
                  Evaluación de riesgo
                  <select
                    value={currentForm.risk}
                    onChange={(e) =>
                      setForm({
                        ...currentForm,
                        risk: e.target.value as "Sin evaluar" | "Bajo" | "Medio" | "Alto",
                      })
                    }
                  >
                    <option value="Sin evaluar">Sin evaluar</option>
                    <option value="Bajo">Bajo</option>
                    <option value="Medio">Medio</option>
                    <option value="Alto">Alto</option>
                  </select>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="field">
                  Juzgado / Tribunal / Fiscalía
                  <input
                    maxLength={250}
                    value={currentForm.court}
                    onChange={(e) => setForm({ ...currentForm, court: e.target.value })}
                    placeholder="Ej.: Juzgado Civil y Comercial 6° Turno"
                  />
                </label>
                <label className="field">
                  Circunscripción
                  <select
                    value={currentForm.district}
                    onChange={(e) => setForm({ ...currentForm, district: e.target.value })}
                  >
                    {CIRCUNSCRIPCIONES_PY.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="field">
                Enlace oficial CSJ / Poder Judicial / BACN
                <input
                  type="url"
                  required
                  maxLength={2000}
                  value={currentForm.official_url}
                  onChange={(e) => setForm({ ...currentForm, official_url: e.target.value })}
                  placeholder="https://www.csj.gov.py/gestion/"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="field">
                  Partes e intervinientes (evitá datos sensibles innecesarios)
                  <textarea
                    rows={3}
                    maxLength={10000}
                    value={currentForm.people}
                    onChange={(e) => setForm({ ...currentForm, people: e.target.value })}
                    placeholder="Actor, demandado, abogados patrocinantes, peritos…"
                  />
                </label>
                <label className="field">
                  Pruebas ofrecidas y diligenciadas
                  <textarea
                    rows={3}
                    maxLength={20000}
                    value={currentForm.pruebas}
                    onChange={(e) => setForm({ ...currentForm, pruebas: e.target.value })}
                    placeholder="Documentales, testimoniales, periciales, oficios pendientes…"
                  />
                </label>
              </div>

              <label className="field">
                Resumen estratégico y estado actual
                <textarea
                  rows={3}
                  maxLength={20000}
                  value={currentForm.summary}
                  onChange={(e) => setForm({ ...currentForm, summary: e.target.value })}
                  placeholder="Síntesis de hechos, estrategia procesal y próximos pasos…"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <a
                  href={currentForm.official_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-link underline"
                >
                  Abrir portal oficial del caso <ExternalLink size={12} />
                </a>
                <Button type="submit" disabled={savingCase}>
                  <Save size={15} />
                  {savingCase ? "Guardando…" : "Guardar expediente"}
                </Button>
              </div>
            </form>

            {activeId && detail && (
              <div
                className="card lexia-photo-panel space-y-4 p-4 sm:p-5"
                style={photoSurfaceStyle("recepcion")}
              >
                <h3 className="flex items-center gap-2 text-base font-bold">
                  <CalendarClock size={17} className="text-link" /> Actuaciones, plazos y archivos (
                  {detail.entries.length})
                </h3>
                <form
                  onSubmit={handleAddEntry}
                  className="grid gap-3 rounded-xl border border-border/70 bg-card/80 p-3.5"
                >
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="field">
                      Tipo
                      <select
                        value={entryForm.kind}
                        onChange={(e) =>
                          setEntryForm((old) => ({
                            ...old,
                            kind: e.target.value as "actuacion" | "tarea" | "documento",
                          }))
                        }
                      >
                        <option value="actuacion">Actuación / Providencia</option>
                        <option value="tarea">Plazo / Tarea</option>
                        <option value="documento">Documento adjunto</option>
                      </select>
                    </label>
                    <label className="field sm:col-span-2">
                      Título
                      <input
                        required
                        maxLength={300}
                        value={entryForm.title}
                        onChange={(e) => setEntryForm((old) => ({ ...old, title: e.target.value }))}
                        placeholder="Ej.: Vencimiento contestación de traslado / Providencia A.I."
                      />
                    </label>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="field">
                      Fecha de vencimiento / audiencia (opcional)
                      <input
                        type="date"
                        value={entryForm.due_date ?? ""}
                        onChange={(e) =>
                          setEntryForm((old) => ({ ...old, due_date: e.target.value || null }))
                        }
                      />
                    </label>
                    <label className="field">
                      <span className="flex items-center gap-1.5">
                        <FileUp size={13} /> Adjuntar archivo privado (PDF/IMG/DOC)
                      </span>
                      <input
                        type="file"
                        disabled={uploadingFile}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleFileUpload(f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                  <label className="field">
                    Detalle o notas
                    <textarea
                      rows={2}
                      maxLength={20000}
                      value={entryForm.body}
                      onChange={(e) => setEntryForm((old) => ({ ...old, body: e.target.value }))}
                    />
                  </label>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">
                      {uploadingFile
                        ? "Subiendo archivo…"
                        : entryForm.file_path
                          ? "Archivo listo para vincular"
                          : "Guardado privado en tu expediente"}
                    </span>
                    <Button type="submit" size="sm" disabled={savingEntry || uploadingFile}>
                      <Plus size={14} /> Agregar registro
                    </Button>
                  </div>
                </form>

                <div className="space-y-2">
                  {detail.entries.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Aún no registraste actuaciones, plazos ni archivos para este expediente.
                    </p>
                  ) : (
                    detail.entries.map((entry) => (
                      <article
                        key={entry.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-border/70 bg-card/80 p-3 text-xs"
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          {entry.kind === "tarea" && (
                            <button
                              type="button"
                              aria-label={entry.done ? "Marcar pendiente" : "Marcar completada"}
                              className="mt-0.5 text-link"
                              onClick={async () => {
                                try {
                                  await flipTask({ data: { id: entry.id, done: !entry.done } });
                                  await qc.invalidateQueries({ queryKey: ["legal-case", activeId] });
                                } catch {
                                  toast.error("No se pudo actualizar la tarea.");
                                }
                              }}
                            >
                              {entry.done ? <CheckSquare size={16} /> : <Square size={16} />}
                            </button>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="chip text-[10px]">{entry.kind}</span>
                              {entry.due_date && (
                                <span className="text-[11px] font-semibold text-kicker">
                                  Vence: {entry.due_date}
                                </span>
                              )}
                            </div>
                            <p
                              className={`mt-1 break-words font-bold ${entry.done ? "line-through opacity-60" : ""}`}
                            >
                              {entry.title}
                            </p>
                            {entry.body && (
                              <p className="mt-0.5 whitespace-pre-wrap text-muted-foreground">
                                {entry.body}
                              </p>
                            )}
                            {entry.file_path && (
                              <button
                                type="button"
                                disabled={loadingFile}
                                onClick={() => void openPrivateFile(entry.file_path!)}
                                className="mt-1 inline-flex items-center gap-1 font-semibold text-link underline"
                              >
                                {loadingFile ? "Cargando archivo…" : "Ver archivo adjunto"} <FileText size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Eliminar ${entry.title}`}
                          onClick={async () => {
                            try {
                              await removeEntry({ data: { id: entry.id } });
                              await qc.invalidateQueries({ queryKey: ["legal-case", activeId] });
                            } catch {
                              toast.error("No se pudo eliminar.");
                            }
                          }}
                        >
                          <Trash2 size={14} />
                        </Button>
                      </article>
                    ))
                  )}
                </div>
                {previewFile && (
                  <div
                    className="space-y-3 rounded-xl border border-link/40 bg-card p-4"
                    role="region"
                    aria-label="Visor privado de documento"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2">
                      <p className="truncate text-xs font-bold">{previewFile.name}</p>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={previewFile.url}
                          download={previewFile.name}
                          className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold hover:bg-muted"
                        >
                          <Download size={13} /> Descargar
                        </a>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          aria-label="Cerrar visor"
                          onClick={() => {
                            URL.revokeObjectURL(previewFile.url);
                            setPreviewFile(null);
                          }}
                        >
                          <X size={14} />
                        </Button>
                      </div>
                    </div>
                    {previewFile.mimeType.startsWith("image/") ? (
                      <img
                        src={previewFile.url}
                        alt={previewFile.name}
                        className="max-h-[480px] w-full rounded-lg object-contain"
                      />
                    ) : previewFile.mimeType === "application/pdf" ? (
                      <iframe
                        src={previewFile.url}
                        title={previewFile.name}
                        className="h-[480px] w-full rounded-lg border"
                      />
                    ) : previewFile.text !== undefined ? (
                      <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap rounded-lg bg-muted/50 p-3 text-xs">
                        {previewFile.text}
                      </pre>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Este formato no tiene vista previa directa. Usá el botón Descargar para
                        abrirlo en tu dispositivo; el acceso se revoca inmediatamente al cerrar
                        sesión.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}