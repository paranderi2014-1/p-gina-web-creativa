import { Link } from "@tanstack/react-router";
import { MODULES, SOURCES } from "@/lib/lexia-data";
import { MAQUETA_PHOTOS } from "@/lib/lexia-media";

const SITES = [
  "www.lexiapy.com",
  "docs.lexiapy.com",
  "honorarios.lexiapy.com",
  "vigilancia.lexiapy.com",
];

export function SiteFooter() {
  return (
    <div className="mx-auto max-w-7xl px-4 pb-10 sm:px-6">
      <footer className="lexia-footer mt-12 p-6 text-navy-foreground sm:p-9">
        <img src={MAQUETA_PHOTOS.distrito} alt="" aria-hidden className="lexia-footer-bg" />
        <div className="relative z-10 grid gap-6 md:grid-cols-4">
          <div>
            <p className="font-display text-3xl font-semibold tracking-tight text-navy-foreground">
              LEX IA PY
            </p>
            <p className="small mt-2 text-silver-light/80">
              Tecnología justa para el derecho paraguayo.
              <br />
              Asunción, Paraguay.
            </p>
            <ul className="small mt-3 space-y-1 text-silver">
              {SITES.map((s) => (
                <li key={s}>
                  <a
                    className="underline underline-offset-2 transition-colors hover:text-navy-foreground"
                    href={`https://${s}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {s}
                  </a>
                </li>
              ))}
            </ul>
          </div>
          {[MODULES.slice(0, 6), MODULES.slice(6)].map((group, gi) => (
            <div key={gi}>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-silver">
                Módulos
              </p>
              <ul className="small mt-3 space-y-1.5 text-silver-light/85">
                {group.map((m) => (
                  <li key={m.id}>
                    <Link
                      to="/modulos"
                      search={{ m: m.id }}
                      className="transition-colors hover:text-navy-foreground hover:underline"
                    >
                      {m.code}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-silver">
              Fuentes Oficiales
            </p>
            <ul className="small mt-3 space-y-1.5 text-silver-light/85">
              {SOURCES.map((s) => (
                <li key={s.url}>
                  <a
                    className="transition-colors hover:text-navy-foreground hover:underline"
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {s.name} ↗
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="relative z-10 mt-7 flex flex-col justify-between gap-2 border-t border-silver-light/15 pt-4 text-silver-dark sm:flex-row">
          <p className="small">© LEX IA PY — Supervisión humana primero.</p>
          <p className="small">
            Ley N° 7593/2025 • Ley N° 1376/88 • Ley N° 213/93 • Ley N° 1183/85 • Ley N° 6380/19
          </p>
        </div>
      </footer>
    </div>
  );
}
