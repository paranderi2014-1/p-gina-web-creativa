import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import type { LexModule } from "@/lib/lexia-data";
import { MODULE_ICONS } from "./shared";

export function ModuleGrid({ modules }: { modules: LexModule[] }) {
  if (modules.length === 0) {
    return (
      <p className="small mt-6 rounded-xl border bg-card p-4 text-muted-foreground">
        Ningún módulo coincide con esa búsqueda.
      </p>
    );
  }
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {modules.map((m) => {
        const Icon = MODULE_ICONS[m.icon];
        return (
          <article key={m.id} className="card-interactive flex flex-col p-5">
            <div className="flex justify-between">
              <span
                className="grid h-11 w-11 place-items-center rounded-[11px] border border-silver-light/30 text-navy-foreground shadow-sm"
                style={{ background: `var(--module-${m.id})` }}
              >
                <Icon size={20} />
              </span>
              <span className="text-[11px] font-bold tracking-[0.14em] text-silver-dark">
                MÓDULO {String(m.id).padStart(2, "0")}/12
              </span>
            </div>
            <h3 className="font-display mt-3.5 text-xl font-semibold leading-tight text-navy">
              {m.code}
            </h3>
            <p className="small mt-1.5 flex-1 text-muted-foreground">{m.short}</p>
            <Link
              to="/modulos"
              search={{ m: m.id }}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-link transition-colors hover:text-navy"
            >
              Probar en vivo <ArrowRight size={15} />
            </Link>
          </article>
        );
      })}
    </div>
  );
}
