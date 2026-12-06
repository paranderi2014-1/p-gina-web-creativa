import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { UIMessage, ChatStatus } from "ai";
import {
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  ExternalLink,
  Folder,
  Globe,
  Paperclip,
  Plus,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import {
  Message,
  MessageContent,
  MessageResponse,
  MessageAction,
} from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputSubmit,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Tool, ToolHeader, ToolContent } from "@/components/ai-elements/tool";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { createThread } from "@/lib/lexia-chat.functions";
import { isOfficialUrl, streamEventSchema } from "@/lib/lexia-chat";
import { SOURCES } from "@/lib/lexia-data";
import { photoSurfaceStyle } from "@/lib/lexia-media";
import { casesOptions } from "@/lib/lexia-cases.functions";
import { readLegalFile } from "@/lib/lexia-file";
import {
  MATERIAS_PY,
  REASONING_OPTIONS,
  SUGGESTED_LEGAL_PROMPTS,
  type AssistantAction,
} from "@/lib/lexia-workspace";
import { useLexiaAuth } from "./AuthProvider";
import { useLexiaWorkspace } from "./WorkspaceContext";
import emblem from "@/assets/lexia-emblem.jpg";

export function LexiaChat({
  threadId,
  initialMessages = [],
}: {
  threadId?: string;
  initialMessages?: UIMessage[];
}) {
  const [messages, setMessages] = useState<UIMessage[]>(initialMessages);
  const [status, setStatus] = useState<ChatStatus>("ready");
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [activeAction, setActiveAction] = useState<AssistantAction>("normal");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [attachedFile, setAttachedFile] = useState<{ name: string; content: string } | null>(null);
  const [readingFile, setReadingFile] = useState(false);
  const { user, ready } = useLexiaAuth();
  const {
    assistantMode,
    setAssistantMode,
    subject,
    setSubject,
    activeCaseId,
    setActiveCaseId,
    reasoningLevel,
  } = useLexiaWorkspace();
  const navigate = useNavigate();
  const create = useServerFn(createThread);
  const queryClient = useQueryClient();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const sendRef = useRef<((question: string, overrideAction?: AssistantAction) => Promise<void>) | null>(
    null,
  );
  const busy = status === "submitted" || status === "streaming";

  const { data: cases } = useQuery({
    ...casesOptions(),
    enabled: ready && !!user,
  });

  const reasoningMeta =
    REASONING_OPTIONS.find((r) => r.value === reasoningLevel) ?? REASONING_OPTIONS[1]!;
  const activeFilterCount =
    (subject !== "Todas las materias" ? 1 : 0) +
    (activeCaseId ? 1 : 0) +
    (activeAction !== "normal" ? 1 : 0);

  useEffect(() => {
    textarea.current?.focus({ preventScroll: true });
    return () => abort.current?.abort();
  }, []);

  const send = async (rawQuestion: string, overrideAction?: AssistantAction) => {
    if (!user || busy || !rawQuestion.trim()) return;
    setError("");
    const actionToUse = overrideAction ?? activeAction;
    const question = attachedFile
      ? `${rawQuestion.trim()}\n\n[Documento adjunto: ${attachedFile.name}]\n${attachedFile.content.slice(0, 12000)}`
      : rawQuestion.trim();

    if (!threadId) {
      setStatus("submitted");
      try {
        const thread = await create({
          data: {
            title: rawQuestion.trim().slice(0, 150),
            caseId: activeCaseId || null,
            subject,
          },
        });
        sessionStorage.setItem(
          `lexia-pending-${thread.id}`,
          JSON.stringify({ question, action: actionToUse }),
        );
        setAttachedFile(null);
        await queryClient.invalidateQueries({ queryKey: ["lexia-threads"] });
        await navigate({ to: "/asistente/$threadId", params: { threadId: thread.id } });
      } catch {
        setError("No se pudo crear la conversación.");
        setStatus("error");
      }
      return;
    }
    const assistantId = crypto.randomUUID();
    setMessages((old) => [
      ...old,
      { id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text: question }] },
      { id: assistantId, role: "assistant", parts: [] },
    ]);
    setInput("");
    setAttachedFile(null);
    setStatus("submitted");
    textarea.current?.focus();
    const control = new AbortController();
    abort.current = control;
    let text = "";
    const sources = new Map<string, string>();
    let toolState: "input-available" | "output-available" | "output-error" = "input-available";
    const update = () => {
      const toolBase = {
        type: "dynamic-tool" as const,
        toolName: "investigacion-oficial",
        toolCallId: assistantId,
        input: { fuentes: SOURCES.map((s) => s.name) },
      };
      const tool: UIMessage["parts"][number] =
        toolState === "output-available"
          ? { ...toolBase, state: "output-available", output: { fuentes: [...sources.keys()] } }
          : toolState === "output-error"
            ? { ...toolBase, state: "output-error", errorText: "Investigación no completada." }
            : { ...toolBase, state: "input-available" };
      setMessages((old) =>
        old.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                parts: [
                  tool,
                  { type: "text", text },
                  ...[...sources].map(([url, title], i) => ({
                    type: "source-url" as const,
                    sourceId: String(i),
                    url,
                    title,
                  })),
                ],
              }
            : m,
        ),
      );
    };
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Iniciá sesión para continuar.");
      const response = await fetch("/api/lexia", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({
          threadId,
          question,
          mode: assistantMode,
          action: actionToUse,
          subject,
          caseId: activeCaseId || null,
          reasoningLevel,
        }),
        signal: control.signal,
      });
      if (!response.ok || !response.body)
        throw new Error("No pude iniciar la investigación. Revisá tu sesión.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let doneReceived = false;
      while (true) {
        const result = await reader.read();
        if (result.done) break;
        buffer += decoder.decode(result.value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line) continue;
          const event = streamEventSchema.parse(JSON.parse(line));
          if (event.kind === "text") {
            text += event.delta;
            setStatus("streaming");
          }
          if (event.kind === "search") toolState = event.state;
          if (event.kind === "source" && isOfficialUrl(event.url))
            sources.set(event.url, event.title);
          if (event.kind === "error") throw new Error(event.message);
          if (event.kind === "done") doneReceived = true;
          update();
        }
      }
      if (!doneReceived)
        throw new Error("La respuesta quedó incompleta; no reintenté automáticamente.");
      setStatus("ready");
      await queryClient.invalidateQueries({ queryKey: ["lexia-thread", threadId] });
      await queryClient.invalidateQueries({ queryKey: ["lexia-audit-logs"] });
    } catch (e) {
      if (control.signal.aborted) {
        setError("Consulta detenida. La respuesta parcial no se guardó.");
        setStatus("ready");
      } else {
        setError(e instanceof Error ? e.message : "No pude completar la consulta.");
        setInput(rawQuestion);
        setStatus("error");
        toolState = "output-error";
        update();
      }
    } finally {
      abort.current = null;
      setActiveAction("normal");
      textarea.current?.focus({ preventScroll: true });
    }
  };
  useEffect(() => {
    sendRef.current = send;
  });
  useEffect(() => {
    if (!threadId || !user) return;
    const pending = sessionStorage.getItem(`lexia-pending-${threadId}`);
    if (!pending) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      sessionStorage.removeItem(`lexia-pending-${threadId}`);
      try {
        const parsed = JSON.parse(pending) as { question?: string; action?: AssistantAction };
        if (parsed.question) {
          void sendRef.current?.(parsed.question, parsed.action ?? "normal");
          return;
        }
      } catch {
        // fallback to legacy plain-string pending prompt
      }
      void sendRef.current?.(pending);
    });
    return () => {
      active = false;
    };
  }, [threadId, user]);

  return (
    <section
      className="lexia-chat lexia-photo-panel"
      style={photoSurfaceStyle("biblioteca")}
      aria-label="Chat Lexia"
      data-client-ready={ready}
    >
      <div className="shrink-0 border-b bg-card/90 px-3 py-2 backdrop-blur-md sm:px-5 sm:py-2.5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:flex-wrap sm:justify-between">
          <div className="flex min-w-0 items-center gap-2">
            <img
              src={emblem}
              alt=""
              width={36}
              height={36}
              className="h-8 w-8 shrink-0 rounded-md ring-1 ring-silver/40 sm:h-9 sm:w-9"
            />
            <div className="min-w-0">
              <h2 className="font-display truncate text-base font-bold leading-tight text-navy sm:text-lg">
                Lexia{" "}
                <span className="hidden font-sans text-xs font-normal text-muted-foreground sm:inline">
                  · Asistente LEX IA
                </span>
              </h2>
              <p className="flex items-center gap-1 truncate text-[11px] text-success">
                <ShieldCheck size={12} className="shrink-0" />
                <span className="truncate">RAG + BACN / CSJ / PJ</span>
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <div
              className="hidden rounded-full border border-border bg-muted p-0.5 text-[11px] font-semibold sm:inline-flex"
              role="group"
              aria-label="Modo de inteligencia"
            >
              <button
                type="button"
                onClick={() => setAssistantMode("general")}
                className={`rounded-full px-2.5 py-1 transition-colors ${assistantMode === "general" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                Inteligencia General
              </button>
              <button
                type="button"
                onClick={() => setAssistantMode("juridico_py")}
                className={`rounded-full px-2.5 py-1 transition-colors ${assistantMode === "juridico_py" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                Jurídico Paraguayo
              </button>
            </div>
            <Link
              to="/modelos"
              className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-card px-2.5 text-[11px] font-semibold text-muted-foreground hover:text-foreground"
              title="Cambiar nivel de razonamiento en Modelos"
            >
              <Cpu size={12} className="text-link" />
              <span>{reasoningMeta.label}</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              aria-expanded={mobileFiltersOpen}
              aria-label="Mostrar u ocultar filtros de consulta"
              className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground sm:hidden"
            >
              <SlidersHorizontal size={12} className="text-link" />
              <span>Filtros{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
              {mobileFiltersOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </button>
            {threadId && (
              <Button asChild size="icon" variant="ghost" title="Nueva conversación">
                <Link to="/asistente">
                  <Plus />
                  <span className="sr-only">Nueva conversación</span>
                </Link>
              </Button>
            )}
          </div>
        </div>

        <div
          className={`${mobileFiltersOpen ? "grid" : "hidden"} mt-2 grid-cols-1 items-center gap-2 border-t border-border/60 pt-2 sm:flex sm:flex-wrap sm:gap-2`}
        >
          <div
            className="grid grid-cols-2 rounded-full border border-border bg-muted p-0.5 text-[11px] font-semibold sm:hidden"
            role="group"
            aria-label="Modo de inteligencia móvil"
          >
            <button
              type="button"
              onClick={() => setAssistantMode("general")}
              className={`rounded-full px-2.5 py-1.5 transition-colors ${assistantMode === "general" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              Inteligencia General
            </button>
            <button
              type="button"
              onClick={() => setAssistantMode("juridico_py")}
              className={`rounded-full px-2.5 py-1.5 transition-colors ${assistantMode === "juridico_py" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              Jurídico Paraguayo
            </button>
          </div>
          <div className="flex min-w-0 items-center gap-1.5 sm:w-[210px]">
            <Scale size={13} className="shrink-0 text-link" />
            <select
              aria-label="Materia o fuero"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="!mt-0 !h-9 !rounded-lg !py-1 !text-xs sm:!h-8"
            >
              {MATERIAS_PY.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div className="flex min-w-0 items-center gap-1.5 sm:w-[230px]">
            <Folder size={13} className="shrink-0 text-link" />
            <select
              aria-label="Expediente vinculado"
              value={activeCaseId}
              onChange={(e) => setActiveCaseId(e.target.value)}
              className="!mt-0 !h-9 !rounded-lg !py-1 !text-xs sm:!h-8"
            >
              <option value="">Sin expediente activo</option>
              {(cases ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.number ? `${c.number} · ` : ""}
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 items-center gap-1.5 sm:ml-auto sm:flex">
            <Button
              type="button"
              size="sm"
              variant={activeAction === "busqueda_oficial" ? "default" : "outline"}
              className="h-9 rounded-lg px-2.5 text-xs sm:h-8"
              onClick={() =>
                setActiveAction((prev) =>
                  prev === "busqueda_oficial" ? "normal" : "busqueda_oficial",
                )
              }
            >
              <Globe size={13} className="shrink-0" />
              <span className="truncate">Búsqueda Oficial</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeAction === "investigacion_profunda" ? "default" : "outline"}
              className="h-9 rounded-lg px-2.5 text-xs sm:h-8"
              onClick={() =>
                setActiveAction((prev) =>
                  prev === "investigacion_profunda" ? "normal" : "investigacion_profunda",
                )
              }
            >
              <Sparkles size={13} className="shrink-0" />
              <span className="truncate">Inv. Profunda</span>
            </Button>
          </div>
        </div>
      </div>
      {messages.length === 0 ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-3xl space-y-3 p-3 sm:space-y-4 sm:p-5">
            <div
              className="lexia-photo-banner p-4 text-left sm:p-5"
              style={photoSurfaceStyle("palacio", "center 35%")}
            >
              <p className="text-[10px] font-extrabold uppercase tracking-[.16em] text-kicker sm:text-[11px]">
                Palacio de Justicia de Asunción · www.lexiapy.com
              </p>
              <h1 className="font-display mt-1.5 text-xl font-bold leading-tight text-navy sm:text-3xl">
                Análisis normativo verificable, sistema RAG propio y trazabilidad jurídica
              </h1>
              <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
                Consultas fundamentadas en legislación paraguaya actualizada con verificación en
                portales oficiales (BACN, CSJ y Poder Judicial), memoria procesal de expedientes y
                supervisión profesional obligatoria.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <span className="chip text-[11px]">BACN · Leyes Paraguayas</span>
                <span className="chip text-[11px]">CSJ · Jurisprudencia</span>
                <span className="chip text-[11px]">Poder Judicial</span>
                <span className="chip text-[11px]">Corpus RAG Híbrido</span>
              </div>
            </div>
            <div className="flex gap-2.5 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:pb-0">
              {SUGGESTED_LEGAL_PROMPTS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  className="card lexia-photo-card flex w-[235px] shrink-0 flex-col justify-between p-3 text-left transition-colors hover:border-link sm:w-auto sm:p-3.5"
                  style={photoSurfaceStyle("despacho")}
                  onClick={() => {
                    setInput(item.prompt);
                    textarea.current?.focus();
                  }}
                >
                  <div>
                    <span className="chip text-[10px]">{item.tag}</span>
                    <p className="mt-1.5 text-xs font-bold leading-snug text-navy sm:text-sm">
                      {item.title}
                    </p>
                  </div>
                  <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-link">
                    <BookOpen size={12} /> Cargar consulta
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <Conversation className="min-h-0 flex-1">
          <ConversationContent className="mx-auto w-full max-w-3xl gap-6 p-4 sm:p-6">
            {messages.map((m) => (
            <Message key={m.id} from={m.role}>
              <MessageContent
                className={
                  m.role === "user"
                    ? "group-[.is-user]:bg-primary group-[.is-user]:text-primary-foreground"
                    : "w-full"
                }
              >
                {m.parts.map((part, i) => {
                  if (part.type === "text")
                    return (
                      <MessageResponse key={i} isAnimating={busy && m.id === messages.at(-1)?.id}>
                        {part.text}
                      </MessageResponse>
                    );
                  if (part.type === "dynamic-tool")
                    return (
                      <Tool key={i} defaultOpen={false}>
                        <ToolHeader
                          type="dynamic-tool"
                          toolName="investigacion-oficial"
                          title="Investigación oficial"
                          state={part.state}
                        />
                        <ToolContent>
                          <p className="text-xs text-muted-foreground">
                            BACN · Poder Judicial · CSJ · Legislación y jurisprudencia paraguayas
                          </p>
                        </ToolContent>
                      </Tool>
                    );
                  if (part.type === "source-url" && isOfficialUrl(part.url))
                    return (
                      <a
                        key={i}
                        href={part.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-start gap-2 break-words text-xs font-semibold text-link underline"
                      >
                        <ExternalLink size={13} className="shrink-0" />
                        {part.title ?? part.url}
                      </a>
                    );
                  return null;
                })}
              </MessageContent>
              {m.role === "assistant" && m.parts.some((p) => p.type === "text" && p.text) && (
                <MessageAction
                  tooltip="Copiar respuesta"
                  label="Copiar respuesta"
                  onClick={() =>
                    void navigator.clipboard.writeText(
                      m.parts
                        .filter((p) => p.type === "text")
                        .map((p) => p.text)
                        .join("\n"),
                    )
                  }
                >
                  <Copy />
                </MessageAction>
              )}
            </Message>
            ))}
            {status === "submitted" && (
              <Shimmer className="text-sm">Investigando legislación paraguaya…</Shimmer>
            )}
          </ConversationContent>
          <ConversationScrollButton />
        </Conversation>
      )}
      <div className="mx-auto w-full max-w-3xl shrink-0 px-3 pb-3 pt-1 sm:px-6 sm:pb-4">
        {error && (
          <p role="alert" className="mb-2 text-sm text-destructive">
            {error}
          </p>
        )}
        {!user && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <span className="text-xs text-muted-foreground">
              Iniciá sesión para consultar y guardar tus conversaciones.
            </span>
            <Button asChild size="sm">
              <Link to="/auth">Ingresar a mi cuenta</Link>
            </Button>
          </div>
        )}
        {attachedFile && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-border bg-tint-blue px-3 py-1.5 text-xs">
            <span className="truncate font-semibold">
              Adjunto listo: {attachedFile.name} ({attachedFile.content.length.toLocaleString("es-PY")}{" "}
              caracteres)
            </span>
            <button
              type="button"
              aria-label="Quitar archivo adjunto"
              onClick={() => setAttachedFile(null)}
              className="rounded p-0.5 hover:bg-card/60"
            >
              <X size={14} />
            </button>
          </div>
        )}
        <PromptInput onSubmit={({ text }) => send(text)} className="lexia-composer">
          <PromptInputTextarea
            ref={textarea}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-label="Tu consulta a Lexia"
            placeholder="Escribí tu consulta jurídica, sin datos identificatorios…"
            disabled={busy}
          />
          <PromptInputFooter>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.txt"
                className="hidden"
                aria-label="Adjuntar documento PDF o TXT"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setReadingFile(true);
                  setError("");
                  try {
                    const content = await readLegalFile(file);
                    setAttachedFile({ name: file.name, content });
                  } catch (err) {
                    setError(
                      err instanceof Error ? err.message : "No se pudo leer el documento adjunto.",
                    );
                  } finally {
                    setReadingFile(false);
                    e.target.value = "";
                  }
                }}
              />
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                title="Adjuntar PDF o TXT para análisis"
                aria-label="Adjuntar documento"
                disabled={busy || readingFile}
                onClick={() => fileInputRef.current?.click()}
              >
                <Paperclip size={15} />
              </Button>
              <span className="text-[10px] text-muted-foreground">
                {readingFile
                  ? "Leyendo documento…"
                  : activeAction === "investigacion_profunda"
                    ? "Investigación Profunda activa"
                    : activeAction === "busqueda_oficial"
                      ? "Búsqueda Oficial activa"
                      : "Paraguay · Fuentes verificables"}
              </span>
            </div>
            <PromptInputSubmit
              status={status}
              aria-label={busy ? "Detener consulta" : "Enviar consulta"}
              title={busy ? "Detener consulta" : "Enviar consulta"}
              disabled={!user || (!busy && !input.trim())}
              onStop={() => abort.current?.abort()}
            >
              {!busy && <ArrowUp />}
            </PromptInputSubmit>
          </PromptInputFooter>
        </PromptInput>
        <p className="mt-2 text-center text-[10px] text-muted-foreground">
          Lexia puede cometer errores. Verificá las citas y la vigencia con un profesional.
        </p>
      </div>
    </section>
  );
}
