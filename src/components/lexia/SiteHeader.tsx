import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Menu,
  X,
  Home,
  MessageSquare,
  FileText,
  Calculator,
  Gavel,
  Eye,
  Folder,
  Users,
  Mic,
  Settings2,
  BookOpen,
  Store,
  CreditCard,
  Mail,
  ExternalLink,
  LogOut,
  Grid2X2,
  ShieldCheck,
  Sun,
  Moon,
  Monitor,
  Search,
  PenTool,
  Cpu,
  Plus,
  Database,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useLexiaAuth } from "./AuthProvider";
import { useLexiaTheme, type ThemePreference } from "./ThemeProvider";
import { supabase } from "@/integrations/supabase/client";
import { deleteThread, threadsOptions } from "@/lib/lexia-chat.functions";
import {
  publicLibraryStatsOptions,
  userWorkspaceStatsOptions,
} from "@/lib/lexia-workspace.functions";
import { MATERIAS_PY } from "@/lib/lexia-workspace";
import emblem from "@/assets/lexia-emblem.jpg";

export const WORKSPACE_TABS = [
  { to: "/asistente", label: "Asistente", icon: MessageSquare },
  { to: "/busqueda", label: "Búsqueda y RAG", icon: Search },
  { to: "/redaccion", label: "Redacción", icon: PenTool },
  { to: "/expedientes", label: "Expedientes", icon: Folder },
  { to: "/modelos", label: "Modelos", icon: Cpu },
] as const;

export const NAV = [
  { to: "/", label: "Inicio", icon: Home, group: "ESPACIO DE TRABAJO" },
  { to: "/asistente", label: "Asistente Lexia · LEX IA", icon: MessageSquare },
  { to: "/busqueda", label: "Búsqueda y RAG · LEX IA", icon: Search },
  { to: "/redaccion", label: "Redacción jurídica", icon: PenTool },
  { to: "/expedientes", label: "Expedientes LEX IA", icon: Folder },
  { to: "/modelos", label: "Modelos y auditoría", icon: Cpu },
  { to: "/documentos", label: "Documentos LEX IA", icon: FileText, group: "HERRAMIENTAS" },
  { to: "/jurisprudencia", label: "Legislación y jurisprudencia", icon: Gavel },
  { to: "/calculadoras", label: "Calculadoras y PDF LEX IA", icon: Calculator },
  { to: "/modulos", label: "Los 12 módulos LEX IA", icon: Grid2X2 },
  { to: "/gestion", label: "Gestión profesional LEX IA", icon: Users, group: "ENTORNO PROFESIONAL" },
  { to: "/lexia-live", label: "Lexia Live · Voz LEX IA", icon: Mic },
  { to: "/avanzadas", label: "Herramientas avanzadas", icon: Settings2 },
  { to: "/vigilancia", label: "Vigilancia LEX IA", icon: Eye },
  { to: "/contratos", label: "Contratos LEX IA", icon: FileText },
  { to: "/academia", label: "Academia LEX IA", icon: BookOpen, group: "RECURSOS" },
  { to: "/marketplace", label: "Marketplace LEX IA", icon: Store },
  { to: "/precios", label: "Planes y precios", icon: CreditCard },
  { to: "/fuentes", label: "Fuentes oficiales", icon: ExternalLink },
  { to: "/contacto", label: "Contacto LEX IA", icon: Mail },
  { to: "/admin", label: "Administración LEX IA", icon: ShieldCheck },
] as const;

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [historySubject, setHistorySubject] = useState("Todas las materias");
  const { user, ready } = useLexiaAuth();
  const { theme, setTheme } = useLexiaTheme();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const removeThread = useServerFn(deleteThread);

  const { data: pubStats } = useQuery(publicLibraryStatsOptions());
  const { data: userStats } = useQuery({
    ...userWorkspaceStatsOptions(),
    enabled: ready && !!user,
  });
  const { data: threads = [] } = useQuery({
    ...threadsOptions(),
    enabled: ready && !!user,
  });

  const ragCount = userStats?.ragDocsCount ?? pubStats?.publishedLibraryCount ?? 0;
  const casesCount = userStats?.casesCount ?? 0;

  const filteredThreads = threads.filter((t) => {
    if (
      historySubject !== "Todas las materias" &&
      (t.subject ?? "Todas las materias") !== historySubject
    ) {
      return false;
    }
    if (!historySearch.trim()) return true;
    return t.title.toLowerCase().includes(historySearch.toLowerCase());
  });

  const themeOptions: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
    { value: "light", label: "Claro", icon: Sun },
    { value: "dark", label: "Oscuro", icon: Moon },
    { value: "system", label: "Auto", icon: Monitor },
  ];
  return (
    <>
      <header className="lexia-topbar">
        <Button
          variant="ghost"
          size="icon"
          className="h-10 w-10 shrink-0 lg:hidden"
          onClick={() => setOpen(!open)}
          aria-label={open ? "Cerrar menú" : "Abrir menú"}
          aria-expanded={open}
        >
          {open ? <X /> : <Menu />}
        </Button>
        <Link to="/" className="flex shrink-0 items-center gap-2 lg:hidden">
          <img
            src={emblem}
            alt=""
            width={32}
            height={32}
            className="h-8 w-8 rounded-md ring-1 ring-silver/40"
          />
          <span className="font-display whitespace-nowrap text-base font-bold text-navy">
            LEX IA PY
          </span>
        </Link>
        <nav
          aria-label="Módulos principales"
          className="hidden min-w-0 items-center gap-1 overflow-x-auto md:flex"
        >
          {WORKSPACE_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <Link
                key={tab.to}
                to={tab.to}
                className="lexia-tab"
                activeProps={{ className: "active" }}
              >
                <Icon size={14} className="shrink-0" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="lexia-theme-toggle" role="group" aria-label="Modo visual">
            {themeOptions.map((opt) => {
              const Icon = opt.icon;
              const active = theme === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  className="lexia-theme-btn"
                  data-active={active}
                  aria-pressed={active}
                  aria-label={`Modo ${opt.label.toLowerCase()}`}
                  title={`Modo ${opt.label}`}
                  onClick={() => setTheme(opt.value)}
                >
                  <Icon size={14} />
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>
          {user ? (
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 shrink-0"
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              onClick={async () => {
                await queryClient.cancelQueries();
                queryClient.clear();
                await supabase.auth.signOut();
                await navigate({ to: "/auth", replace: true });
              }}
            >
              <LogOut />
            </Button>
          ) : (
            <Button asChild size="sm" variant="outline" className="h-9 shrink-0 px-3">
              <Link to="/auth">Ingresar</Link>
            </Button>
          )}
        </div>
      </header>
      <nav
        aria-label="Acceso rápido a módulos"
        className="lexia-mobile-tabs md:hidden"
      >
        {WORKSPACE_TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className="lexia-tab shrink-0"
              activeProps={{ className: "active" }}
            >
              <Icon size={13} className="shrink-0" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>
      {open && (
        <Button
          className="lexia-menu-overlay"
          variant="ghost"
          aria-label="Cerrar menú lateral"
          onClick={() => setOpen(false)}
        />
      )}
      <aside className={`lexia-sidebar ${open ? "is-open" : ""}`}>
        <Link to="/" className="flex items-center gap-3 px-2 pb-4" onClick={() => setOpen(false)}>
          <img
            src={emblem}
            alt="LEX IA PY"
            width={44}
            height={44}
            className="h-11 w-11 rounded-md ring-1 ring-silver/40"
          />
          <span>
            <b className="font-display block text-xl">LEX IA PY</b>
            <span className="text-[10px] text-gold-soft">www.lexiapy.com · Paraguay</span>
          </span>
        </Link>

        <div className="mb-4 space-y-2.5">
          <Link
            to="/asistente"
            onClick={() => setOpen(false)}
            className="btn btn-gold w-full !rounded-lg !py-2.5 text-xs"
          >
            <Plus size={15} /> Nueva consulta
          </Link>
          <div className="grid grid-cols-2 gap-2">
            <Link
              to="/busqueda"
              onClick={() => setOpen(false)}
              className="rounded-lg border border-navy-foreground/20 bg-navy-foreground/5 p-2 text-center hover:bg-navy-foreground/10"
            >
              <span className="flex items-center justify-center gap-1 text-[10px] text-gold-soft">
                <Database size={11} /> Corpus RAG
              </span>
              <b className="mt-0.5 block text-sm">{ragCount}</b>
            </Link>
            <Link
              to="/expedientes"
              onClick={() => setOpen(false)}
              className="rounded-lg border border-navy-foreground/20 bg-navy-foreground/5 p-2 text-center hover:bg-navy-foreground/10"
            >
              <span className="flex items-center justify-center gap-1 text-[10px] text-gold-soft">
                <Folder size={11} /> Expedientes
              </span>
              <b className="mt-0.5 block text-sm">{casesCount}</b>
            </Link>
          </div>
        </div>

        {user && (
          <div className="mb-4 rounded-lg border border-navy-foreground/20 bg-navy-foreground/5 p-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gold-soft">
              Historial ({filteredThreads.length})
            </p>
            <input
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Buscar consulta…"
              aria-label="Buscar en historial de consultas"
              className="!mt-2 !h-8 !rounded-md !border-navy-foreground/25 !bg-navy !px-2.5 !py-1 !text-xs !text-navy-foreground placeholder:text-navy-foreground/50"
            />
            <select
              aria-label="Filtrar historial por materia"
              value={historySubject}
              onChange={(e) => setHistorySubject(e.target.value)}
              className="!mt-1.5 !h-8 !rounded-md !py-1 !text-[11px]"
            >
              {MATERIAS_PY.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
              {filteredThreads.length === 0 ? (
                <p className="px-1 py-1.5 text-[11px] text-navy-foreground/60">
                  Sin consultas para este filtro.
                </p>
              ) : (
                filteredThreads.slice(0, 12).map((t) => (
                  <div key={t.id} className="flex items-center gap-1">
                    <Link
                      to="/asistente/$threadId"
                      params={{ threadId: t.id }}
                      onClick={() => setOpen(false)}
                      className="flex min-w-0 flex-1 items-center gap-1.5 rounded px-1.5 py-1.5 text-[11px] text-navy-foreground/85 hover:bg-navy-foreground/10"
                    >
                      <MessageSquare size={12} className="shrink-0 text-gold" />
                      <span className="truncate">{t.title}</span>
                    </Link>
                    <button
                      type="button"
                      aria-label={`Borrar ${t.title}`}
                      className="rounded p-1 text-navy-foreground/60 hover:bg-navy-foreground/10 hover:text-navy-foreground"
                      onClick={async () => {
                        if (!window.confirm("¿Borrar esta conversación?")) return;
                        try {
                          await removeThread({ data: { id: t.id } });
                          await queryClient.invalidateQueries({ queryKey: ["lexia-threads"] });
                          toast.success("Conversación eliminada.");
                        } catch {
                          toast.error("No se pudo borrar.");
                        }
                      }}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <nav aria-label="Principal">
          {NAV.map((n) => (
            <div key={n.to}>
              {"group" in n && (
                <p className="mb-2 mt-4 px-3 text-[9px] font-semibold tracking-widest text-navy-foreground/55">
                  {n.group}
                </p>
              )}
              <Link
                to={n.to}
                activeOptions={{ exact: n.to === "/", includeSearch: false }}
                onClick={() => setOpen(false)}
                className="lexia-nav-link"
                activeProps={{ className: "active" }}
              >
                <n.icon size={17} className="shrink-0 text-gold" />
                <span>{n.label}</span>
              </Link>
            </div>
          ))}
        </nav>
        <div className="mt-6 border-t border-navy-foreground/20 px-3 pt-4 text-[10px] text-navy-foreground/70">
          <p className="text-gold-soft">Supervisión humana primero</p>
          <p className="mt-1">Legislación paraguaya · Fuentes oficiales</p>
          <Link
            to="/precios"
            className="mt-3 block font-semibold text-gold"
            onClick={() => setOpen(false)}
          >
            Probar gratis →
          </Link>
        </div>
      </aside>
    </>
  );
}
