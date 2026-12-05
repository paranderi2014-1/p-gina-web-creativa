import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  buildOfficialSearchLinks,
  cosineSimilarity,
  draftSaveSchema,
  hybridScore,
  hybridSearchSchema,
  keywordOverlapScore,
  ragDocumentSchema,
} from "./lexia-workspace";

export interface HybridRagHit {
  id: string;
  sourceType: "biblioteca_oficial" | "repositorio_usuario";
  title: string;
  subject: string;
  hierarchy: string;
  vigencia: string;
  reference: string;
  officialUrl: string;
  excerpt: string;
  score: number;
  semanticScore: number | null;
  keywordScore: number;
  updatedAt: string;
}

export const getPublicLibraryStats = createServerFn({ method: "GET" }).handler(async () => {
  const { publicLegalClient } = await import("./lexia-library.server");
  const db = publicLegalClient();
  const { count } = await db
    .from("legal_library")
    .select("id", { count: "exact", head: true })
    .eq("published", true);
  return { publishedLibraryCount: count ?? 0 };
});

export const listPublicLibrary = createServerFn({ method: "GET" }).handler(async () => {
  const { publicLegalClient } = await import("./lexia-library.server");
  const db = publicLegalClient();
  const { data, error } = await db
    .from("legal_library")
    .select("id,kind,title,official_url,reference,chamber,subject,hierarchy,vigencia,decision_date,reviewed_at,content")
    .eq("published", true)
    .order("reviewed_at", { ascending: false })
    .limit(60);
  if (error) throw new Error("No se pudo leer la biblioteca oficial.");
  return data ?? [];
});

export const getUserWorkspaceStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [ragRes, caseRes, draftRes, auditRes, pubRes] = await Promise.all([
      context.supabase
        .from("rag_documents")
        .select("id", { count: "exact", head: true })
        .eq("user_id", context.userId),
      context.supabase
        .from("legal_cases")
        .select("id", { count: "exact", head: true })
        .eq("user_id", context.userId),
      context.supabase
        .from("legal_drafts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", context.userId),
      context.supabase
        .from("lexia_audit_logs")
        .select("id", { count: "exact", head: true })
        .eq("user_id", context.userId),
      context.supabase
        .from("legal_library")
        .select("id", { count: "exact", head: true })
        .eq("published", true),
    ]);
    return {
      ragDocsCount: (ragRes.count ?? 0) + (pubRes.count ?? 0),
      userRagCount: ragRes.count ?? 0,
      publishedLibraryCount: pubRes.count ?? 0,
      casesCount: caseRes.count ?? 0,
      draftsCount: draftRes.count ?? 0,
      auditsCount: auditRes.count ?? 0,
    };
  });

export const listRagDocuments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("rag_documents")
      .select("id,title,subject,hierarchy,vigencia,reference,official_url,file_name,content,created_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error("No se pudo leer tu repositorio RAG.");
    return data ?? [];
  });

export const saveRagDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => ragDocumentSchema.parse(v))
  .handler(async ({ context, data }) => {
    const { embedLegalText } = await import("./lexia-embeddings.server");
    const embedding = await embedLegalText(
      `${data.title}\n${data.subject}\n${data.hierarchy}\n${data.reference}\n${data.content}`,
    );
    const { id, ...fields } = data;
    const payload = {
      ...fields,
      embedding,
    };
    const res = id
      ? await context.supabase
          .from("rag_documents")
          .update(payload)
          .eq("id", id)
          .eq("user_id", context.userId)
          .select("id")
          .single()
      : await context.supabase
          .from("rag_documents")
          .insert({ ...payload, user_id: context.userId })
          .select("id")
          .single();
    if (res.error || !res.data) throw new Error("No se pudo indexar el documento en el corpus RAG.");
    return { id: res.data.id, vectorized: embedding !== null };
  });

export const deleteRagDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("rag_documents")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error("No se pudo eliminar el documento del corpus RAG.");
    return { ok: true };
  });

function rankCorpusRows(
  rows: Array<{
    id: string;
    sourceType: "biblioteca_oficial" | "repositorio_usuario";
    title: string;
    subject: string;
    hierarchy: string;
    vigencia: string;
    reference: string;
    officialUrl: string;
    content: string;
    embedding: number[] | null;
    updatedAt: string;
  }>,
  query: string,
  queryVec: number[] | null,
  filters: { subject: string; vigencia: string; hierarchy: string },
): HybridRagHit[] {
  const filtered = rows.filter((r) => {
    if (
      filters.subject &&
      filters.subject !== "Todas las materias" &&
      !r.subject.toLowerCase().includes(filters.subject.toLowerCase())
    ) {
      return false;
    }
    if (
      filters.vigencia &&
      filters.vigencia !== "Todas" &&
      r.vigencia.toLowerCase() !== filters.vigencia.toLowerCase()
    ) {
      return false;
    }
    if (
      filters.hierarchy &&
      filters.hierarchy !== "Todas" &&
      r.hierarchy.toLowerCase() !== filters.hierarchy.toLowerCase()
    ) {
      return false;
    }
    return true;
  });

  const q = query.trim();
  return filtered
    .map((r) => {
      const searchable = `${r.title} ${r.reference} ${r.subject} ${r.hierarchy} ${r.content}`;
      const kw = q ? keywordOverlapScore(q, searchable) : 0.5;
      const sem = queryVec && r.embedding ? cosineSimilarity(queryVec, r.embedding) : null;
      const score = q ? hybridScore(kw, sem) : 0.5;
      const excerpt = r.content.replace(/\s+/g, " ").trim().slice(0, 280);
      return {
        id: r.id,
        sourceType: r.sourceType,
        title: r.title,
        subject: r.subject || "General",
        hierarchy: r.hierarchy || "Ley",
        vigencia: r.vigencia || "Vigente",
        reference: r.reference,
        officialUrl: r.officialUrl,
        excerpt,
        score,
        semanticScore: sem !== null ? Number(sem.toFixed(3)) : null,
        keywordScore: Number(kw.toFixed(3)),
        updatedAt: r.updatedAt,
      };
    })
    .filter((hit) => !q || hit.score > 0.12 || hit.keywordScore > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 30);
}

export const hybridSearchPublic = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => hybridSearchSchema.parse(v))
  .handler(async ({ data }) => {
    const { publicLegalClient } = await import("./lexia-library.server");
    const { embedLegalText } = await import("./lexia-embeddings.server");
    const db = publicLegalClient();

    const [libRes, queryVec] = await Promise.all([
      db
        .from("legal_library")
        .select("id,title,subject,hierarchy,vigencia,reference,official_url,content,embedding,reviewed_at")
        .eq("published", true)
        .order("reviewed_at", { ascending: false })
        .limit(80),
      data.query ? embedLegalText(data.query) : Promise.resolve(null),
    ]);

    const corpusRows = (libRes.data ?? []).map((r) => ({
      id: r.id,
      sourceType: "biblioteca_oficial" as const,
      title: r.title,
      subject: r.subject,
      hierarchy: r.hierarchy,
      vigencia: r.vigencia,
      reference: r.reference,
      officialUrl: r.official_url,
      content: r.content,
      embedding: r.embedding,
      updatedAt: r.reviewed_at,
    }));

    const hits = rankCorpusRows(corpusRows, data.query, queryVec, data);

    let officialCsj: {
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
    } | null = null;

    if (data.includeOfficial) {
      try {
        const { searchOfficialCases } = await import("./lexia-csj.server");
        const res = await searchOfficialCases({
          q: data.query,
          sala: "",
          materia: data.subject === "Todas las materias" ? "" : data.subject,
          year: "",
          number: "",
          page: 0,
        });
        officialCsj = { ...res, error: "" };
      } catch {
        officialCsj = {
          rows: [],
          total: 0,
          checkedAt: new Date().toISOString(),
          error: "El buscador de la CSJ no respondió en este intento. Usá los enlaces oficiales directos.",
        };
      }
    }

    return {
      hits,
      vectorizedQuery: queryVec !== null,
      officialCsj,
      portals: buildOfficialSearchLinks(data.query),
      checkedAt: new Date().toISOString(),
    };
  });

export const hybridSearchAuthenticated = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => hybridSearchSchema.parse(v))
  .handler(async ({ context, data }) => {
    const started = Date.now();
    const { embedLegalText } = await import("./lexia-embeddings.server");

    const [libRes, ragRes, queryVec] = await Promise.all([
      context.supabase
        .from("legal_library")
        .select("id,title,subject,hierarchy,vigencia,reference,official_url,content,embedding,reviewed_at")
        .eq("published", true)
        .order("reviewed_at", { ascending: false })
        .limit(80),
      context.supabase
        .from("rag_documents")
        .select("id,title,subject,hierarchy,vigencia,reference,official_url,content,embedding,created_at")
        .eq("user_id", context.userId)
        .order("created_at", { ascending: false })
        .limit(100),
      data.query ? embedLegalText(data.query) : Promise.resolve(null),
    ]);

    const corpusRows = [
      ...(ragRes.data ?? []).map((r) => ({
        id: r.id,
        sourceType: "repositorio_usuario" as const,
        title: r.title,
        subject: r.subject,
        hierarchy: r.hierarchy,
        vigencia: r.vigencia,
        reference: r.reference,
        officialUrl: r.official_url,
        content: r.content,
        embedding: r.embedding,
        updatedAt: r.created_at,
      })),
      ...(libRes.data ?? []).map((r) => ({
        id: r.id,
        sourceType: "biblioteca_oficial" as const,
        title: r.title,
        subject: r.subject,
        hierarchy: r.hierarchy,
        vigencia: r.vigencia,
        reference: r.reference,
        officialUrl: r.official_url,
        content: r.content,
        embedding: r.embedding,
        updatedAt: r.reviewed_at,
      })),
    ];

    const hits = rankCorpusRows(corpusRows, data.query, queryVec, data);

    let officialCsj: {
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
    } | null = null;

    if (data.includeOfficial) {
      try {
        const { searchOfficialCases } = await import("./lexia-csj.server");
        const res = await searchOfficialCases({
          q: data.query,
          sala: "",
          materia: data.subject === "Todas las materias" ? "" : data.subject,
          year: "",
          number: "",
          page: 0,
        });
        officialCsj = { ...res, error: "" };
      } catch {
        officialCsj = {
          rows: [],
          total: 0,
          checkedAt: new Date().toISOString(),
          error: "El buscador de la CSJ no respondió en este intento. Usá los enlaces oficiales directos.",
        };
      }
    }

    if (data.query.trim()) {
      await context.supabase.from("lexia_audit_logs").insert({
        user_id: context.userId,
        module: "busqueda_rag",
        mode: data.includeOfficial ? "busqueda_oficial" : "juridico_py",
        model: queryVec ? "google/gemini-embedding-2" : "lexical-rag",
        reasoning_level: "low",
        subject: data.subject,
        query_preview: data.query.slice(0, 180),
        sources_count: officialCsj?.rows.length ?? 0,
        rag_hits: hits.length,
        duration_ms: Date.now() - started,
      });
    }

    return {
      hits,
      vectorizedQuery: queryVec !== null,
      officialCsj,
      portals: buildOfficialSearchLinks(data.query),
      checkedAt: new Date().toISOString(),
    };
  });

export const listDrafts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("legal_drafts")
      .select("*")
      .eq("user_id", context.userId)
      .order("updated_at", { ascending: false })
      .limit(50);
    if (error) throw new Error("No se pudieron cargar los borradores.");
    return data ?? [];
  });

export const saveDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => draftSaveSchema.parse(v))
  .handler(async ({ context, data }) => {
    const { id, ...fields } = data;
    const values = {
      ...fields,
      case_id: fields.case_id ?? null,
      updated_at: new Date().toISOString(),
    };
    const res = id
      ? await context.supabase
          .from("legal_drafts")
          .update(values)
          .eq("id", id)
          .eq("user_id", context.userId)
          .select("*")
          .single()
      : await context.supabase
          .from("legal_drafts")
          .insert({ ...values, user_id: context.userId })
          .select("*")
          .single();
    if (res.error || !res.data) throw new Error("No se pudo guardar el borrador.");
    return res.data;
  });

export const deleteDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("legal_drafts")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error("No se pudo eliminar el borrador.");
    return { ok: true };
  });

export const listAuditLogs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("lexia_audit_logs")
      .select("*")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error("No se pudo leer el registro de auditoría.");
    return data ?? [];
  });

export const publicLibraryStatsOptions = () =>
  queryOptions({ queryKey: ["public-library-stats"], queryFn: () => getPublicLibraryStats() });
export const publicLibraryOptions = () =>
  queryOptions({ queryKey: ["public-library-list"], queryFn: () => listPublicLibrary() });
export const userWorkspaceStatsOptions = () =>
  queryOptions({ queryKey: ["user-workspace-stats"], queryFn: () => getUserWorkspaceStats() });
export const ragDocumentsOptions = () =>
  queryOptions({ queryKey: ["rag-documents"], queryFn: () => listRagDocuments() });
export const draftsOptions = () =>
  queryOptions({ queryKey: ["legal-drafts"], queryFn: () => listDrafts() });
export const auditLogsOptions = () =>
  queryOptions({ queryKey: ["lexia-audit-logs"], queryFn: () => listAuditLogs() });