import { HelpBubble } from "@/components/common/HelpBubble";
import { groupBySection } from "../lib/sections";
import { useEffect, useState } from "react";
import {
  BookmarkPlus,
  CalendarDays,
  CalendarPlus,
  ListMusic,
  ChevronDown,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { EmptyState, Skeletons } from "@/components/common/ui-bits";
import { useApp } from "@/hooks/useApp";
import type { Setlist } from "@/types";
import { NewSetlistModal } from "../components/NewSetlistModal";
import { SetlistCard } from "../components/SetlistCard";
import { SetlistDetail } from "../components/SetlistDetail";
import {
  SetlistTemplatesService,
  type SetlistTemplate,
} from "../services/setlist-templates.service";
import { matchesSearch } from "@/lib/search";
import { nextTemplateName } from "../lib/template-name";
import { isPlayed, localDay } from "../lib/setlist-status";
import { Pager, usePaged } from "@/components/common/Pager";

export function SetlistsPage() {
  const { setlists, setlistsLoadState, can, addSetlist, updateSetlist, removeSetlist, songs } =
    useApp();
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  // historial: desde / hasta qué fecha (vacío = sin límite)
  const [fromDay, setFromDay] = useState("");
  const [toDay, setToDay] = useState("");
  const [modal, setModal] = useState(false);
  // lista predefinida de la que se arma el setlist nuevo (null = desde cero)
  const [fromTemplate, setFromTemplate] = useState<SetlistTemplate | null>(null);
  const [templates, setTemplates] = useState<SetlistTemplate[]>([]);
  // armar listas y ver/usar las predefinidas: líderes y admins
  const canCreate = can("createSetlist");
  // lista predefinida abierta (se ven sus canciones, por sección)
  const [openTemplate, setOpenTemplate] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // guardar como predefinida: la lista a guardar y el nombre elegido
  const [naming, setNaming] = useState<Setlist | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);

  useEffect(() => {
    if (!canCreate) return;
    SetlistTemplatesService.listAll()
      .then(setTemplates)
      .catch(() => setTemplates([]));
  }, [canCreate]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 2500);
    return () => clearTimeout(id);
  }, [notice]);

  const createdTime = (setlist: (typeof setlists)[number]) =>
    new Date(setlist.createdAt ?? setlist.date).getTime();
  const sorted = [...setlists].sort((a, b) => createdTime(b) - createdTime(a));
  // pasan solas al historial cuando pasa su fecha (ya no se mandan a mano)
  const upcoming = sorted.filter((s) => !isPlayed(s.date));
  // historial: busca por nombre de la lista o por canción ("¿cuándo tocamos Santo Espíritu?")
  const songTitleOf = (id: string) => songs.find((so) => so.id === id)?.title ?? "";
  const playsSong = (s: (typeof setlists)[number]) =>
    query.trim() !== "" && s.items.some((it) => matchesSearch(query, songTitleOf(it.songId)));
  // filtro por fechas del servicio ("AAAA-MM-DD", hora local; vacío = sin límite)
  const inRange = (s: (typeof setlists)[number]) => {
    const day = localDay(new Date(s.date));
    return (!fromDay || day >= fromDay) && (!toDay || day <= toDay);
  };
  // el historial va por fecha del servicio, de la más reciente a la más vieja
  const past = setlists
    .filter((s) => isPlayed(s.date))
    .filter((s) => matchesSearch(query, s.title) || playsSong(s))
    .filter(inRange)
    .sort((a, b) => b.date.localeCompare(a.date));
  // buscando una canción: cuántas veces se tocó y cuándo fue la última (por fecha del servicio)
  const songHits = past.filter(playsSong);
  const lastPlayed = songHits.reduce<string | null>(
    (latest, s) => (latest === null || s.date > latest ? s.date : latest),
    null,
  );
  // de a 10 listas; vuelve a la página 1 al buscar o cambiar las fechas
  const pastPage = usePaged(past, 10, `${query}|${fromDay}|${toDay}`);

  if (setlistsLoadState === "loading") {
    return (
      <AppLayout title="Listas de canciones" subtitle="Servicios, ensayos y eventos especiales">
        <Skeletons rows={4} />
      </AppLayout>
    );
  }

  if (setlistsLoadState === "error") {
    return (
      <AppLayout title="Listas de canciones" subtitle="Servicios, ensayos y eventos especiales">
        <EmptyState
          icon={<CalendarDays className="h-6 w-6" />}
          title="No se pudieron cargar las listas de canciones"
          description="Revisá tu conexión con el servidor e intentá de nuevo recargando la página."
        />
      </AppLayout>
    );
  }

  // guardar como predefinida: primero se elige el nombre (viene uno automático, "Lista N")
  const askTemplateName = (target: (typeof setlists)[number]) => {
    setTemplateName(nextTemplateName(templates.map((t) => t.title)));
    setNaming(target);
  };
  const saveTemplate = async () => {
    const title = templateName.trim();
    if (!naming || !title) return;
    setSavingTemplate(true);
    try {
      const created = await SetlistTemplatesService.create({ title, items: naming.items });
      setTemplates((prev) => [...prev, created].sort((a, b) => a.title.localeCompare(b.title)));
      setNotice(`"${title}" se guardó en Listas predefinidas`);
      setNaming(null);
    } catch {
      setNotice("No se pudo guardar la lista predefinida");
    } finally {
      setSavingTemplate(false);
    }
  };
  const removeTemplate = async (template: SetlistTemplate) => {
    if (!window.confirm(`¿Eliminar la lista predefinida "${template.title}"?`)) return;
    try {
      await SetlistTemplatesService.remove(template.id);
      setTemplates((prev) => prev.filter((t) => t.id !== template.id));
    } catch {
      setNotice("No se pudo eliminar la lista predefinida");
    }
  };
  const songTitle = (id: string) => songs.find((so) => so.id === id)?.title;

  const setlist = setlists.find((s) => s.id === selected);

  if (setlist) {
    return (
      <SetlistDetail
        setlist={setlist}
        onBack={() => setSelected(null)}
        onChange={updateSetlist}
        // una lista que ya se tocó no se modifica ni se elimina; antes de su fecha sí
        canEdit={can("editSetlist") && !isPlayed(setlist.date)}
        canDelete={can("deleteSetlist") && !isPlayed(setlist.date)}
        locked={isPlayed(setlist.date) && (can("editSetlist") || can("deleteSetlist"))}
        onDelete={async () => {
          await removeSetlist(setlist.id);
          setSelected(null);
        }}
      />
    );
  }

  return (
    <AppLayout
      title="Listas de canciones"
      subtitle="Servicios, ensayos y eventos especiales"
      actions={
        canCreate ? (
          <button
            onClick={() => setModal(true)}
            className="flex items-center gap-2 rounded-full gradient-gold px-4 py-2 text-sm font-semibold text-primary-foreground transition-transform hover:scale-105"
          >
            <Plus className="h-4 w-4" /> <span className="hidden sm:inline">Nueva lista</span>
          </button>
        ) : null
      }
    >
      <section className="mb-10">
        <h2 className="mb-4 font-display text-xl font-semibold">Próximos</h2>
        {upcoming.length === 0 ? (
          <EmptyState
            icon={<CalendarDays className="h-6 w-6" />}
            title="No hay servicios agendados"
            description="Creá la próxima lista de canciones para que el equipo la tenga a mano."
          />
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
            {upcoming.map((s) => (
              <SetlistCard
                key={s.id}
                s={s}
                onClick={() => setSelected(s.id)}
                onSaveTemplate={canCreate ? () => askTemplateName(s) : undefined}
              />
            ))}
          </div>
        )}
      </section>

      {/* las predefinidas solo las ven líderes y admins (los que pueden armar listas) */}
      {canCreate ? (
        <section className="mb-10">
          {/* la explicación va en una burbuja con "?", así no ocupa lugar fijo */}
          <div className="mb-4 flex items-center gap-1">
            <h2 className="font-display text-xl font-semibold">Listas predefinidas</h2>
            <HelpBubble label="Listas predefinidas">
              Listas para reutilizar: elegí una y ponele fecha (y equipo, si querés). Para crear
              una, tocá <BookmarkPlus className="inline h-4 w-4 align-text-bottom text-primary" />{" "}
              en una lista de canciones.
            </HelpBubble>
          </div>
          {templates.length === 0 ? (
            <EmptyState
              icon={<ListMusic className="h-6 w-6" />}
              title="Todavía no hay listas predefinidas"
              description="Guardá una lista de Próximos o del Historial para reutilizarla."
            />
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
              {templates.map((t) => (
                <div key={t.id} className="surface-card min-w-0 p-5">
                  <div className="flex items-start justify-between gap-3">
                    {/* tocar el nombre abre la lista para verla (también quien no puede armar listas) */}
                    <button
                      type="button"
                      onClick={() => setOpenTemplate((open) => (open === t.id ? null : t.id))}
                      aria-expanded={openTemplate === t.id}
                      className="min-w-0 flex-1 text-left"
                    >
                      <h3 className="flex items-center gap-1.5 font-display text-lg font-semibold">
                        <span className="truncate">{t.title}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                            openTemplate === t.id ? "rotate-180 text-primary" : ""
                          }`}
                        />
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {t.items.length} {t.items.length === 1 ? "canción" : "canciones"}
                      </p>
                    </button>
                    {canCreate ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setFromTemplate(t);
                            setModal(true);
                          }}
                          className="flex items-center gap-1.5 rounded-full gradient-gold px-3 py-1.5 text-xs font-semibold text-primary-foreground"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" /> Ponerle fecha
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeTemplate(t)}
                          aria-label={`Eliminar ${t.title}`}
                          className="rounded-full p-2 text-muted-foreground hover:bg-secondary hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                  {openTemplate === t.id ? (
                    // abierta: las canciones por sección, con su tono
                    <div className="mt-4 animate-in space-y-3 fade-in-0 slide-in-from-top-1 duration-200">
                      {groupBySection(t.items, songs).map((group) => (
                        <div key={group.id}>
                          <p className="mb-1 text-sm font-semibold text-primary">{group.label}</p>
                          <ul className="space-y-1">
                            {group.items.map((item) => (
                              <li
                                key={item.songId}
                                className="flex items-center justify-between gap-3 text-sm"
                              >
                                <span className="min-w-0 truncate">· {songTitle(item.songId)}</span>
                                <span className="shrink-0 text-xs text-muted-foreground">
                                  {item.key}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 truncate text-sm text-muted-foreground">
                      {t.items
                        .map((i) => songTitle(i.songId))
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold">Historial</h2>
          <div className="relative w-full max-w-xs">
            <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar lista o canción…"
              className="w-full rounded-full border border-border bg-card py-2 pr-4 pl-10 text-sm outline-none focus:border-primary/60"
            />
          </div>
        </div>
        {/* filtro por fechas del servicio */}
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Desde
            <input
              type="date"
              value={fromDay}
              max={toDay || undefined}
              onChange={(e) => setFromDay(e.target.value)}
              className="rounded-full border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-primary/60"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Hasta
            <input
              type="date"
              value={toDay}
              min={fromDay || undefined}
              onChange={(e) => setToDay(e.target.value)}
              className="rounded-full border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-primary/60"
            />
          </label>
          {fromDay || toDay ? (
            <button
              type="button"
              onClick={() => {
                setFromDay("");
                setToDay("");
              }}
              className="flex items-center gap-1 rounded-full border border-border px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" /> Limpiar fechas
            </button>
          ) : null}
          <span className="ml-auto text-xs text-muted-foreground">
            {past.length} {past.length === 1 ? "lista" : "listas"}
          </span>
        </div>
        {songHits.length && lastPlayed ? (
          <p className="mb-4 text-sm text-muted-foreground">
            Se tocó en{" "}
            <span className="font-semibold text-primary">
              {songHits.length} {songHits.length === 1 ? "lista" : "listas"}
            </span>
            . La última vez:{" "}
            <span className="font-semibold text-foreground">
              {new Date(lastPlayed).toLocaleDateString("es-AR", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </span>
            .
          </p>
        ) : null}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          {pastPage.pageItems.map((s) => (
            <SetlistCard
              key={s.id}
              s={s}
              onClick={() => setSelected(s.id)}
              onSaveTemplate={canCreate ? () => askTemplateName(s) : undefined}
              highlightSong={query}
              muted
            />
          ))}
        </div>
        {past.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
            {query || fromDay || toDay
              ? "No hay listas que coincidan con la búsqueda o las fechas."
              : "Todavía no hay listas en el historial."}
          </p>
        ) : null}
        <Pager page={pastPage.page} pages={pastPage.pages} onChange={pastPage.setPage} />
      </section>

      {notice ? (
        <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 animate-in rounded-full border border-border bg-card px-4 py-2 text-sm shadow-lg fade-in">
          {notice}
        </div>
      ) : null}

      {modal ? (
        <NewSetlistModal
          initial={fromTemplate ?? undefined}
          onClose={() => {
            setModal(false);
            setFromTemplate(null);
          }}
          onSave={(s) => {
            addSetlist(s);
            setModal(false);
            setFromTemplate(null);
          }}
        />
      ) : null}
      {naming ? (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Guardar como lista predefinida"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingTemplate) setNaming(null);
          }}
        >
          <div className="w-full max-w-sm animate-in fade-in-0 zoom-in-95 rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <h2 className="font-display text-lg font-semibold">Guardar como lista predefinida</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {naming.items.length} canciones de “{naming.title}”. Ponele un nombre para
              reconocerla.
            </p>
            <input
              autoFocus
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
              onKeyDown={(e) => {
                if (e.key === "Enter") void saveTemplate();
                if (e.key === "Escape") setNaming(null);
              }}
              aria-label="Nombre de la lista predefinida"
              className="mt-4 w-full rounded-xl border border-border bg-secondary px-3 py-2.5 text-sm outline-none focus:border-primary/60"
            />
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNaming(null)}
                disabled={savingTemplate}
                className="rounded-full px-4 py-2 text-sm text-muted-foreground hover:bg-secondary disabled:opacity-40"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void saveTemplate()}
                disabled={!templateName.trim() || savingTemplate}
                className="rounded-full gradient-gold px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                {savingTemplate ? "Guardando…" : "Guardar"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </AppLayout>
  );
}
