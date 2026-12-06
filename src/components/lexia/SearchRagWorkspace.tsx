import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  BookOpen,
  Database,
  ExternalLink,
  FileUp,
  Globe,
  Scale,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { photoSurfaceStyle } from "@/lib/lexia-media";
import { readLegalFile } from "@/lib/lexia-file";
import {
  JERARQUIAS_PY,
  MATERIAS_PY,
  VIGENCIAS_PY,
  buildOfficialSearchLinks,
  ragDocumentSchema,
} from "@/lib/lexia-workspace";
import {
  deleteRagDocument,
  hybridSearchAuthenticated,
  hybridSearchPublic,
  publicLibraryOptions,
  ragDocumentsOptions,
  saveRagDocument,
  type HybridRagHit,
} from "@/lib/lexia-workspace.functions";
import { useLexiaAuth } from "./AuthProvider";

type TabKey = "hibrida" | "repositorio" | "oficiales";

const EMPTY_DOC = {
  title: "",
  subject: "Civil y Comercial",
  hierarchy: "Documento interno",
  vigencia: "Vigente",
  reference: "",
  official_url: "",
  file_name: "",
  content: "",
};

export function SearchRagWorkspace() {
  const { user, ready } = useLexiaAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<TabKey>("hibrida");
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState<string>("Todas las materias");
  const [vigencia, setVigencia] = useState<string>("Todas");
  const [hierarchy, setHierarchy] = useState<string>("Todas");
  const [includeOfficial, setIncludeOfficial] = useState(true);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [result, setResult] = useState<{
    hits: HybridRagHit[];
    vectorizedQuery: boolean;
    officialCsj: {
      rows: Array<{
        id: number;
        title: string;
        reference: string;
        date: string;
        chamber: string;
        subject: string;
        legal: string;
        url: string;
        pdf: string | null;
      }>;
      total: number;
      checkedAt: string;
      error: string;
    } | null;
    portals: ReturnType<typeof buildOfficialSearchLinks>;
    checkedAt: string;
  } | null>(null);

  const [docForm, setDocForm] = useState(EMPTY_DOC);
  const [savingDoc, setSavingDoc] = useState(false);
  const [readingFile, setReadingFile] = useState(false);

  const runPublicSearch = useServerFn(hybridSearchPublic);
  const runAuthSearch = useServerFn(hybridSearchAuthenticated);
  const saveDoc = useServerFn(saveRagDocument);
  const removeDoc = useServerFn(deleteRagDocument);

  const { data: userDocs = [] } = useQuery({
    ...ragDocumentsOptions(),
    enabled: ready && !!user,
  });
  const { data: pubLibrary = [] } = useQuery(publicLibraryOptions());

  const executeSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSearching(true);
    setSearchError("");
    try {
      const payload = { query, subject, vigencia, hierarchy, includeOfficial };
      const res = user
        ? await runAuthSearch({ data: payload })
        : await runPublicSearch({ data: payload });
      setResult(res);
      if (user) {
        void qc.invalidateQueries({ queryKey: ["lexia-audit-logs"] });
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "No se pudo ejecutar la búsqueda.");
    } finally {
      setSearching(false);
    }
  };

  const handleSaveDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = ragDocumentSchema.safeParse(docForm);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Revisá los campos del documento.");
      return;
    }
    setSavingDoc(true);
    try {
      const res = await saveDoc({ data: parsed.data });
      setDocForm(EMPTY_DOC);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["rag-documents"] }),
        qc.invalidateQueries({ queryKey: ["user-workspace-stats"] }),
      ]);
      toast.success(
        res.vectorized
          ? "Documento indexado y vectorizado en tu corpus RAG."
          : "Documento guardado en tu corpus RAG (búsqueda léxica).",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el documento.");
    } finally {
      setSavingDoc(false);
    }
  };

  const portals = result?.portals ?? buildOfficialSearchLinks(query);

  return (
    <section className="space-y-5 py-5">
      <div className="lexia-photo-banner p-5 sm:p-6" style={photoSurfaceStyle("biblioteca")}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-extrabold uppercase tracking-[.16em] text-kicker">
              Búsqueda Híbrida y Corpus RAG · www.lexiapy.com
            </p>
            <h1 className="font-display mt-1.5 text-3xl font-bold text-navy sm:text-4xl">
              Búsqueda normativa híbrida, repositorio propio y contraste CSJ
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Consultá simultáneamente la biblioteca verificada, tu repositorio RAG vectorizado y la
              jurisprudencia oficial en vivo de la Corte Suprema de Justicia.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Vistas de Búsqueda y RAG">
            {(
              [
                ["hibrida", "Búsqueda Híbrida", Search],
                ["repositorio", `Mi Repositorio (${userDocs.length})`, Database],
                ["oficiales", `Fuentes Oficiales (${pubLibrary.length})`, Globe],
              ] as const
            ).map(([key, label, Icon]) => (
              <Button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                size="sm"
                variant={tab === key ? "default" : "outline"}
                onClick={() => setTab(key)}
              >
                <Icon size={14} />
                <span>{label}</span>
              </Button>
            ))}
          </div>
        </div>
      </div>

      {tab === "hibrida" && (
        <div className="space-y-5">
          <form
            onSubmit={executeSearch}
            className="card lexia-photo-panel space-y-4 p-4 sm:p-5"
            style={photoSurfaceStyle("palacio")}
          >
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ej.: prescripción adquisitiva, despido injustificado, Art. 215 CPC, Ley 1337/88…"
                aria-label="Consulta de búsqueda jurídica"
                className="!mt-0 flex-1"
              />
              <Button type="submit" disabled={searching} className="shrink-0 sm:px-6">
                <Search size={15} />
                {searching ? "Buscando…" : "Buscar ahora"}
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="field">
                Materia / Fuero
                <select value={subject} onChange={(e) => setSubject(e.target.value)}>
                  {MATERIAS_PY.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Vigencia normativa
                <select value={vigencia} onChange={(e) => setVigencia(e.target.value)}>
                  {VIGENCIAS_PY.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Jerarquía normativa
                <select value={hierarchy} onChange={(e) => setHierarchy(e.target.value)}>
                  {JERARQUIAS_PY.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={includeOfficial}
                  onChange={(e) => setIncludeOfficial(e.target.checked)}
                />
                Contrastar en vivo con el buscador oficial de Jurisprudencia CSJ
              </label>
              <Link to="/jurisprudencia" className="text-xs font-semibold text-link underline">
                Abrir buscador avanzado CSJ →
              </Link>
            </div>
            {searchError && (
              <p role="alert" className="text-sm text-destructive">
                {searchError}
              </p>
            )}
          </form>

          {result && (
            <div className="grid gap-5 xl:grid-cols-2">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-bold">
                    <Database size={16} className="text-link" /> Resultados RAG ({result.hits.length})
                  </h2>
                  <span className="chip text-[10px]">
                    {result.vectorizedQuery ? "Vectorial + Léxico" : "Coincidencia léxica"}
                  </span>
                </div>
                {result.hits.length === 0 ? (
                  <div className="card p-4 text-sm text-muted-foreground">
                    No hubo coincidencias en el corpus indexado para esos filtros. Cargá normas o
                    escritos propios en <b>Mi Repositorio</b> o revisá el contraste oficial CSJ.
                  </div>
                ) : (
                  result.hits.map((hit) => (
                    <article
                      key={hit.id}
                      className="card lexia-photo-card space-y-2 p-4"
                      style={photoSurfaceStyle("despacho")}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          <span className="chip text-[10px]">
                            {hit.sourceType === "repositorio_usuario"
                              ? "Mi Repositorio"
                              : "Biblioteca Oficial"}
                          </span>
                          <span className="chip text-[10px]">{hit.hierarchy}</span>
                          <span className="chip text-[10px]">{hit.vigencia}</span>
                        </div>
                        <span className="text-[11px] font-bold text-link">
                          Relevancia {Math.round(hit.score * 100)}%
                        </span>
                      </div>
                      <h3 className="break-words font-bold">{hit.title}</h3>
                      <p className="text-xs text-muted-foreground">
                        {hit.subject}
                        {hit.reference ? ` · ${hit.reference}` : ""}
                      </p>
                      <p className="text-xs leading-relaxed">{hit.excerpt}…</p>
                      {hit.officialUrl && (
                        <a
                          href={hit.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-link underline"
                        >
                          Verificar fuente oficial <ExternalLink size={12} />
                        </a>
                      )}
                    </article>
                  ))
                )}
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-bold">
                    <Scale size={16} className="text-link" /> Contraste Jurisprudencia CSJ
                  </h2>
                  {result.officialCsj && (
                    <span className="text-xs text-muted-foreground">
                      {result.officialCsj.total} resultados oficiales
                    </span>
                  )}
                </div>
                {!result.officialCsj ? (
                  <div className="card p-4 text-sm text-muted-foreground">
                    Activá la casilla de contraste CSJ para consultar fallos oficiales en paralelo.
                  </div>
                ) : result.officialCsj.error ? (
                  <div className="card p-4 text-sm text-destructive">
                    {result.officialCsj.error}
                  </div>
                ) : result.officialCsj.rows.length === 0 ? (
                  <div className="card p-4 text-sm text-muted-foreground">
                    La CSJ no devolvió fallos para esa búsqueda. Probá términos más breves o abrí el
                    portal directo abajo.
                  </div>
                ) : (
                  result.officialCsj.rows.slice(0, 8).map((row) => (
                    <article
                      key={row.id}
                      className="card lexia-photo-card space-y-1.5 p-4"
                      style={photoSurfaceStyle("justicia")}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-kicker">
                        <span>{row.chamber || "CSJ Paraguay"}</span>
                        <span>{row.date}</span>
                      </div>
                      <h3 className="break-words text-sm font-bold">{row.title}</h3>
                      <p className="text-xs text-muted-foreground">
                        {row.reference} · {row.subject}
                      </p>
                      <div className="flex flex-wrap gap-3 pt-1">
                        <a
                          href={row.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-link underline"
                        >
                          Ficha oficial CSJ <ExternalLink size={12} />
                        </a>
                        {row.pdf && (
                          <a
                            href={row.pdf}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-link underline"
                          >
                            Documento original <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "repositorio" && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          {!user ? (
            <div className="card lexia-photo-panel p-6 text-center xl:col-span-2" style={photoSurfaceStyle("despacho")}>
              <Database size={24} className="mx-auto text-link" />
              <h2 className="font-display mt-2 text-2xl font-bold text-navy">
                Tu repositorio documental RAG es privado
              </h2>
              <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
                Iniciá sesión para cargar PDFs o textos legales propios, vectorizarlos con
                embeddings y usarlos automáticamente en Lexia y Búsqueda Híbrida.
              </p>
              <Button asChild className="mt-4">
                <Link to="/auth">Ingresar a mi cuenta</Link>
              </Button>
            </div>
          ) : (
            <>
              <form
                onSubmit={handleSaveDoc}
                className="card lexia-photo-panel space-y-4 p-5"
                style={photoSurfaceStyle("despacho")}
              >
                <h2 className="flex items-center gap-2 text-lg font-bold">
                  <Upload size={18} className="text-link" /> Indexar documento en tu RAG
                </h2>
                <label className="field">
                  Título del documento o norma
                  <input
                    required
                    maxLength={400}
                    value={docForm.title}
                    onChange={(e) => setDocForm((d) => ({ ...d, title: e.target.value }))}
                    placeholder="Ej.: Sentencia modelo sobre cobro de guaraníes / Contrato marco"
                  />
                </label>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="field">
                    Materia
                    <select
                      value={docForm.subject}
                      onChange={(e) => setDocForm((d) => ({ ...d, subject: e.target.value }))}
                    >
                      {MATERIAS_PY.filter((m) => m !== "Todas las materias").map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    Jerarquía
                    <select
                      value={docForm.hierarchy}
                      onChange={(e) => setDocForm((d) => ({ ...d, hierarchy: e.target.value }))}
                    >
                      {JERARQUIAS_PY.filter((h) => h !== "Todas").map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    Vigencia
                    <select
                      value={docForm.vigencia}
                      onChange={(e) => setDocForm((d) => ({ ...d, vigencia: e.target.value }))}
                    >
                      {VIGENCIAS_PY.filter((v) => v !== "Todas").map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="field">
                    Referencia / Artículos
                    <input
                      maxLength={300}
                      value={docForm.reference}
                      onChange={(e) => setDocForm((d) => ({ ...d, reference: e.target.value }))}
                      placeholder="Ej.: Ley N° 1337/88 Art. 215"
                    />
                  </label>
                  <label className="field">
                    Enlace oficial (opcional)
                    <input
                      type="url"
                      maxLength={2000}
                      value={docForm.official_url}
                      onChange={(e) => setDocForm((d) => ({ ...d, official_url: e.target.value }))}
                      placeholder="https://www.bacn.gov.py/…"
                    />
                  </label>
                </div>
                <label className="field">
                  <span className="flex items-center gap-2">
                    <FileUp size={15} /> Extraer texto desde PDF o TXT
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.txt"
                    disabled={readingFile || savingDoc}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setReadingFile(true);
                      try {
                        const content = await readLegalFile(file);
                        setDocForm((d) => ({
                          ...d,
                          file_name: file.name,
                          title: d.title || file.name.replace(/\.(pdf|txt)$/i, ""),
                          content,
                        }));
                        toast.success("Texto extraído correctamente.");
                      } catch (err) {
                        toast.error(
                          err instanceof Error ? err.message : "No se pudo leer el archivo.",
                        );
                      } finally {
                        setReadingFile(false);
                        e.target.value = "";
                      }
                    }}
                  />
                </label>
                <label className="field">
                  Contenido jurídico a vectorizar
                  <textarea
                    required
                    rows={7}
                    maxLength={180000}
                    value={docForm.content}
                    onChange={(e) => setDocForm((d) => ({ ...d, content: e.target.value }))}
                    placeholder="Pegá el texto de la ley, doctrina, fallo o cláusula para indexarlo…"
                  />
                </label>
                <Button type="submit" disabled={savingDoc || readingFile}>
                  <Database size={15} />
                  {savingDoc ? "Indexando y vectorizando…" : "Indexar en corpus RAG"}
                </Button>
              </form>

              <div className="space-y-3">
                <h2 className="text-base font-bold">
                  Documentos indexados ({userDocs.length})
                </h2>
                {userDocs.length === 0 ? (
                  <div className="card p-5 text-sm text-muted-foreground">
                    Aún no subiste documentos a tu repositorio RAG. Todo lo que indexes aquí será
                    consultado por Lexia exclusivamente dentro de tu cuenta.
                  </div>
                ) : (
                  userDocs.map((doc) => (
                    <article
                      key={doc.id}
                      className="card lexia-photo-card flex items-start justify-between gap-3 p-4"
                      style={photoSurfaceStyle("biblioteca")}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap gap-1.5">
                          <span className="chip text-[10px]">{doc.hierarchy}</span>
                          <span className="chip text-[10px]">{doc.vigencia}</span>
                          <span className="chip text-[10px]">{doc.subject}</span>
                        </div>
                        <h3 className="mt-2 break-words font-bold">{doc.title}</h3>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {doc.reference || doc.file_name || "Documento propio"} ·{" "}
                          {new Date(doc.created_at).toLocaleDateString("es-PY")}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Eliminar ${doc.title}`}
                        onClick={async () => {
                          if (!window.confirm("¿Eliminar este documento de tu repositorio RAG?"))
                            return;
                          try {
                            await removeDoc({ data: { id: doc.id } });
                            await Promise.all([
                              qc.invalidateQueries({ queryKey: ["rag-documents"] }),
                              qc.invalidateQueries({ queryKey: ["user-workspace-stats"] }),
                            ]);
                            toast.success("Documento eliminado.");
                          } catch {
                            toast.error("No se pudo eliminar.");
                          }
                        }}
                      >
                        <Trash2 size={15} />
                      </Button>
                    </article>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}

      {tab === "oficiales" && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            {portals.map((p) => (
              <a
                key={p.portal}
                href={p.url}
                target="_blank"
                rel="noopener noreferrer"
                className="card lexia-photo-card flex items-start justify-between gap-3 p-4 transition-colors hover:border-link"
                style={photoSurfaceStyle("palacio")}
              >
                <div>
                  <h2 className="font-bold">{p.portal}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>
                </div>
                <ExternalLink size={16} className="shrink-0 text-link" />
              </a>
            ))}
          </div>
          <div className="space-y-3">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <BookOpen size={16} className="text-link" /> Biblioteca jurídica publicada (
              {pubLibrary.length})
            </h2>
            {pubLibrary.length === 0 ? (
              <div className="card p-4 text-sm text-muted-foreground">
                Todavía no hay publicaciones cargadas por administración en la biblioteca global.
                Los administradores pueden publicar leyes y fallos desde{" "}
                <Link to="/admin" className="font-semibold text-link underline">
                  Administración LEX IA
                </Link>
                .
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {pubLibrary.map((item) => (
                  <article
                    key={item.id}
                    className="card lexia-photo-card space-y-2 p-4"
                    style={photoSurfaceStyle("biblioteca")}
                  >
                    <div className="flex flex-wrap gap-1.5">
                      <span className="chip text-[10px]">{item.kind}</span>
                      <span className="chip text-[10px]">{item.hierarchy}</span>
                      <span className="chip text-[10px]">{item.vigencia}</span>
                    </div>
                    <h3 className="font-bold">{item.title}</h3>
                    <p className="text-xs text-muted-foreground">
                      {item.reference} · {item.subject}
                    </p>
                    <a
                      href={item.official_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-link underline"
                    >
                      Fuente oficial <ExternalLink size={12} />
                    </a>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}