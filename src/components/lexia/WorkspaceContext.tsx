import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { AssistantMode, ReasoningLevel } from "@/lib/lexia-workspace";
import { useLexiaAuth } from "./AuthProvider";

interface WorkspacePrefs {
  reasoningLevel: ReasoningLevel;
  assistantMode: AssistantMode;
  subject: string;
  activeCaseId: string;
}

interface WorkspaceContextValue extends WorkspacePrefs {
  setReasoningLevel: (level: ReasoningLevel) => void;
  setAssistantMode: (mode: AssistantMode) => void;
  setSubject: (subject: string) => void;
  setActiveCaseId: (caseId: string) => void;
}

const STORAGE_KEY = "lexia-workspace-prefs";
const DEFAULT_PREFS: WorkspacePrefs = {
  reasoningLevel: "medium",
  assistantMode: "juridico_py",
  subject: "Todas las materias",
  activeCaseId: "",
};

const WorkspaceContext = createContext<WorkspaceContextValue>({
  ...DEFAULT_PREFS,
  setReasoningLevel: () => {},
  setAssistantMode: () => {},
  setSubject: () => {},
  setActiveCaseId: () => {},
});

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user, ready } = useLexiaAuth();
  const [prefs, setPrefs] = useState<WorkspacePrefs>(DEFAULT_PREFS);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<WorkspacePrefs>;
      setPrefs({
        reasoningLevel:
          parsed.reasoningLevel === "low" ||
          parsed.reasoningLevel === "medium" ||
          parsed.reasoningLevel === "high"
            ? parsed.reasoningLevel
            : "medium",
        assistantMode:
          parsed.assistantMode === "general" || parsed.assistantMode === "juridico_py"
            ? parsed.assistantMode
            : "juridico_py",
        subject: typeof parsed.subject === "string" && parsed.subject ? parsed.subject : "Todas las materias",
        activeCaseId: typeof parsed.activeCaseId === "string" ? parsed.activeCaseId : "",
      });
    } catch {
      // ignore storage errors
    }
  }, []);

  const persist = useCallback((updater: (prev: WorkspacePrefs) => WorkspacePrefs) => {
    setPrefs((prev) => {
      const next = updater(prev);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, []);

  const setReasoningLevel = useCallback(
    (reasoningLevel: ReasoningLevel) => persist((p) => ({ ...p, reasoningLevel })),
    [persist],
  );
  const setAssistantMode = useCallback(
    (assistantMode: AssistantMode) => persist((p) => ({ ...p, assistantMode })),
    [persist],
  );
  const setSubject = useCallback(
    (subject: string) => persist((p) => ({ ...p, subject })),
    [persist],
  );
  const setActiveCaseId = useCallback(
    (activeCaseId: string) => persist((p) => ({ ...p, activeCaseId })),
    [persist],
  );

  useEffect(() => {
    if (ready && !user) {
      persist((p) => (p.activeCaseId ? { ...p, activeCaseId: "" } : p));
    }
  }, [ready, user, persist]);

  return (
    <WorkspaceContext.Provider
      value={{
        ...prefs,
        setReasoningLevel,
        setAssistantMode,
        setSubject,
        setActiveCaseId,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useLexiaWorkspace() {
  return useContext(WorkspaceContext);
}