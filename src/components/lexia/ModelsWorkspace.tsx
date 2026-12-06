import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Lock,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { photoSurfaceStyle } from "@/lib/lexia-media";
import { REASONING_OPTIONS } from "@/lib/lexia-workspace";
import { auditLogsOptions, userWorkspaceStatsOptions } from "@/lib/lexia-workspace.functions";
import { useLexiaAuth } from "./AuthProvider";
import { useLexiaWorkspace } from "./WorkspaceContext";

const CAPABILITIES = [
  {
    name: "Motor conversacional y redacción jurídica",
    detail: "Investigación restringida a dominios oficiales paraguayos (BACN, CSJ, Poder Judicial).",
    status: "Activo",
  },
  {
    name: "Vectorización semántica y RAG híbrido",
    detail: "Embeddings semánticos combinados con coincidencia léxica sobre biblioteca y corpus propio.",
    status: "Activo",
  },
  {
    name: "Aislamiento privado por cuenta (RLS)",
    detail: "Conversaciones, expedientes, borradores, documentos RAG y auditoría aislados por usuario.",
    status: "Activo",
  },
  {
    name: "Conexión automática CSJ con credenciales / Firma cualificada",
    detail: "Requiere credenciales oficiales o proveedor externo de firma digital (Ley N° 6822/2021).",
    status: "Externo pendiente",
  },
] as const;

export function ModelsWorkspace() {
  const { user, ready } = useLexiaAuth();
  const { reasoningLevel, setReasoningLevel, assistantMode, setAssistantMode } = useLexiaWorkspace();
  const [moduleFilter, setModuleFilter] = useState("todos");

  const { data: logs = [], isFetching, refetch } = useQuery({
    ...auditLogsOptions(),
    enabled: ready && !!user,
  });
  const { data: stats } = useQuery({
    ...userWorkspaceStatsOptions(),
    enabled: ready && !!user,
  });

  const filteredLogs = logs.filter((l) => moduleFilter === "todos" || l.module === moduleFilter);

  return (
    <section className="space-y-6 py-5">
      <div className="lexia-photo-banner p-5 sm:p-6" style={photoSurfaceStyle("recepcion")}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-extrabold uppercase tracking-[.16em] text-kicker">
              Modelos, Razonamiento y Auditoría · www.lexiapy.com
            </p>
            <h1 className="font-display mt-1.5 text-3xl font-bold text-navy sm:text-4xl">
              Control de razonamiento, privacidad y trazabilidad
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Ajustá el nivel de profundidad de Lexia y auditá cada consulta, fuente oficial
              verificada y documento RAG recuperado en tu cuenta.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline">
              <Link to="/asistente">Ir al Asistente</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/redaccion">Ir a Redacción</Link>
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {REASONING_OPTIONS.map((opt) => {
          const active = reasoningLevel === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setReasoningLevel(opt.value)}
              className={`card lexia-photo-card flex flex-col justify-between p-5 text-left transition-colors ${active ? "ring-2 ring-ring" : "hover:border-link"}`}
              style={photoSurfaceStyle("despacho")}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="chip">{opt.tag}</span>
                  <Cpu size={16} className={active ? "text-link" : "text-muted-foreground"} />
                </div>
                <h2 className="font-display mt-3 text-2xl font-bold text-navy">{opt.label}</h2>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {opt.description}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3 text-xs">
                <span className="text-muted-foreground">{opt.latencyHint}</span>
                <span className={active ? "font-bold text-link" : "text-muted-foreground"}>
                  {active ? "Seleccionado" : "Activar"}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="card lexia-photo-panel space-y-4 p-5" style={photoSurfaceStyle("justicia")}>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <ShieldCheck size={18} className="text-link" /> Modo predeterminado y seguridad
          </h2>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant={assistantMode === "juridico_py" ? "default" : "outline"}
              onClick={() => setAssistantMode("juridico_py")}
            >
              Jurídico Paraguayo (búsqueda oficial obligatoria)
            </Button>
            <Button
              type="button"
              size="sm"
              variant={assistantMode === "general" ? "default" : "outline"}
              onClick={() => setAssistantMode("general")}
            >
              Inteligencia General
            </Button>
          </div>
          <div className="space-y-2.5 pt-2">
            {CAPABILITIES.map((cap) => (
              <div
                key={cap.name}
                className="flex items-start justify-between gap-3 rounded-xl border border-border/70 bg-card/75 p-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold">{cap.name}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{cap.detail}</p>
                </div>
                <span
                  className={`chip shrink-0 text-[10px] ${cap.status === "Activo" ? "text-success" : "text-muted-foreground"}`}
                >
                  {cap.status === "Activo" ? <CheckCircle2 size={11} /> : <AlertCircle size={11} />}
                  {cap.status}
                </span>
              </div>
            ))}
          </div>
          <p className="flex items-start gap-2 rounded-lg border border-border/70 bg-tint-blue p-3 text-xs text-muted-foreground">
            <Lock size={14} className="mt-0.5 shrink-0 text-link" />
            Cumplimiento Ley N° 7593/2025 (Protección de Datos Personales): evitá incluir datos
            sensibles o identificatorios innecesarios en tus consultas.
          </p>
        </div>

        <div className="card lexia-photo-panel p-5" style={photoSurfaceStyle("biblioteca")}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Activity size={18} className="text-link" /> Registro de auditoría en vivo
            </h2>
            <div className="flex items-center gap-2">
              <select
                aria-label="Filtrar auditoría por módulo"
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="!mt-0 !h-8 !w-auto !rounded-lg !py-1 !text-xs"
              >
                <option value="todos">Todos los módulos</option>
                <option value="asistente">Asistente</option>
                <option value="busqueda_rag">Búsqueda y RAG</option>
                <option value="redaccion">Redacción</option>
              </select>
              {user && (
                <Button
                  type="button"
                  size="icon-sm"
                  variant="outline"
                  aria-label="Actualizar auditoría"
                  onClick={() => void refetch()}
                >
                  <RefreshCw size={14} className={isFetching ? "animate-spin" : ""} />
                </Button>
              )}
            </div>
          </div>

          {stats && (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg border border-border/70 bg-card/80 p-2.5 text-center">
                <p className="text-lg font-extrabold">{stats.auditsCount}</p>
                <p className="text-[10px] text-muted-foreground">Auditorías</p>
              </div>
              <div className="rounded-lg border border-border/70 bg-card/80 p-2.5 text-center">
                <p className="text-lg font-extrabold">{stats.ragDocsCount}</p>
                <p className="text-[10px] text-muted-foreground">Docs RAG</p>
              </div>
              <div className="rounded-lg border border-border/70 bg-card/80 p-2.5 text-center">
                <p className="text-lg font-extrabold">{stats.casesCount}</p>
                <p className="text-[10px] text-muted-foreground">Expedientes</p>
              </div>
              <div className="rounded-lg border border-border/70 bg-card/80 p-2.5 text-center">
                <p className="text-lg font-extrabold">{stats.draftsCount}</p>
                <p className="text-[10px] text-muted-foreground">Borradores</p>
              </div>
            </div>
          )}

          {!user ? (
            <div className="mt-5 rounded-xl border border-border/70 bg-card/80 p-5 text-center">
              <Database size={22} className="mx-auto text-link" />
              <p className="mt-2 text-sm font-semibold">
                Iniciá sesión para ver el historial de auditoría de tu cuenta
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Cada consulta en Asistente, Búsqueda RAG y Redacción queda trazada en tu panel
                privado.
              </p>
              <Button asChild size="sm" className="mt-3">
                <Link to="/auth">Ingresar a mi cuenta</Link>
              </Button>
            </div>
          ) : filteredLogs.length === 0 ? (
            <p className="mt-5 text-sm text-muted-foreground">
              Todavía no hay registros para este filtro. Realizá una consulta en Asistente,
              Búsqueda RAG o Redacción para ver la trazabilidad en vivo.
            </p>
          ) : (
            <div className="mt-4 max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
              {filteredLogs.map((log) => (
                <article
                  key={log.id}
                  className="rounded-xl border border-border/70 bg-card/80 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="chip text-[10px]">{log.module}</span>
                      <span className="chip text-[10px]">{log.mode}</span>
                      <span className="text-[10px] font-semibold text-muted-foreground">
                        {log.reasoning_level} · {log.model}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                      <Clock size={11} />
                      {new Date(log.created_at).toLocaleString("es-PY")}
                    </span>
                  </div>
                  <p className="mt-2 break-words font-semibold">{log.query_preview || "Sin detalle"}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Materia: {log.subject} · Fuentes oficiales: {log.sources_count} · Impactos RAG:{" "}
                    {log.rag_hits} · {(log.duration_ms / 1000).toFixed(1)}s
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}