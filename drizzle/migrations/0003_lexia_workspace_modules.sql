ALTER TABLE public.legal_library
  ADD COLUMN IF NOT EXISTS hierarchy TEXT NOT NULL DEFAULT 'Ley',
  ADD COLUMN IF NOT EXISTS vigencia TEXT NOT NULL DEFAULT 'Vigente',
  ADD COLUMN IF NOT EXISTS embedding DOUBLE PRECISION[];

ALTER TABLE public.legal_cases
  ADD COLUMN IF NOT EXISTS pruebas TEXT NOT NULL DEFAULT '';

ALTER TABLE public.lexia_threads
  ADD COLUMN IF NOT EXISTS case_id UUID REFERENCES public.legal_cases(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS subject TEXT NOT NULL DEFAULT 'Todas las materias';

CREATE TABLE IF NOT EXISTS public.rag_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT 'Civil y Comercial',
  hierarchy TEXT NOT NULL DEFAULT 'Documento interno',
  vigencia TEXT NOT NULL DEFAULT 'Vigente',
  reference TEXT NOT NULL DEFAULT '',
  official_url TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  embedding DOUBLE PRECISION[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.rag_documents TO authenticated;
GRANT ALL ON public.rag_documents TO service_role;

ALTER TABLE public.rag_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY own_rag_documents
  ON public.rag_documents
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.legal_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  case_id UUID REFERENCES public.legal_cases(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  document_type TEXT NOT NULL DEFAULT 'Demanda',
  fuero TEXT NOT NULL DEFAULT 'Civil y Comercial',
  court TEXT NOT NULL DEFAULT '',
  facts TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  sources JSONB NOT NULL DEFAULT '[]'::jsonb,
  reasoning_level TEXT NOT NULL DEFAULT 'medium',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.legal_drafts TO authenticated;
GRANT ALL ON public.legal_drafts TO service_role;

ALTER TABLE public.legal_drafts ENABLE ROW LEVEL SECURITY;

CREATE POLICY own_legal_drafts
  ON public.legal_drafts
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.lexia_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  module TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'juridico_py',
  model TEXT NOT NULL DEFAULT 'openai/gpt-6-astra',
  reasoning_level TEXT NOT NULL DEFAULT 'medium',
  subject TEXT NOT NULL DEFAULT 'Todas las materias',
  case_id UUID REFERENCES public.legal_cases(id) ON DELETE SET NULL,
  query_preview TEXT NOT NULL DEFAULT '',
  sources_count INTEGER NOT NULL DEFAULT 0,
  rag_hits INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, DELETE ON public.lexia_audit_logs TO authenticated;
GRANT ALL ON public.lexia_audit_logs TO service_role;

ALTER TABLE public.lexia_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY own_audit_logs
  ON public.lexia_audit_logs
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());