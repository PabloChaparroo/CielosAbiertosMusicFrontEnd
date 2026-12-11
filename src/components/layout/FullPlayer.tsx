import { useEffect, useRef, useState, type RefObject } from "react";
import {
  ChevronDown,
  ListVideo,
  Music2,
  Pause,
  Play,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
} from "lucide-react";
import { Cover, FavButton, formatDuration, TagChip } from "@/components/common/ui-bits";
import { YoutubeIcon } from "@/components/common/YoutubeEmbed";
import type { QueueFilter } from "@/lib/queue";
import type { LoopRange } from "@/lib/time";
import type { Song } from "@/types";
import { RepeatControls } from "./RepeatControls";

/** Un audio del tema actual: el video principal, el audio subido, una pista o un video extra */
export interface AudioOption {
  key: string;
  label: string;
  kind: "youtube" | "audio";
  active: boolean;
}

const FILTERS: Array<{ value: QueueFilter; label: string }> = [
  { value: "todas", label: "Todas" },
  { value: "Alabanza", label: "Alabanzas" },
  { value: "Adoración", label: "Adoraciones" },
];

/**
 * Reproductor a pantalla completa (diseño tomado del mockup de Figma que eligió Pablo, con los
 * colores de la app): a la izquierda el tema (título grande, reproducir, favorito), las pestañas
 * Todas / Alabanzas / Adoraciones, la lista para seguir escuchando y los controles debajo; a la derecha "Reproduciendo" con el
 * video o la portada, las características del tema y la lista de sus audios. En celular, una sola columna.
 */
/** Partículas doradas del encabezado del reproductor: posición (%), tamaño (px) y ritmo fijos */
const PLAYER_PARTICLES = [
  { x: 6, y: 30, size: 2, delay: 0, duration: 7 },
  { x: 18, y: 75, size: 3, delay: 2, duration: 9 },
  { x: 34, y: 15, size: 2, delay: 4, duration: 8 },
  { x: 52, y: 60, size: 3, delay: 1, duration: 10 },
  { x: 68, y: 25, size: 2, delay: 3, duration: 8 },
  { x: 80, y: 70, size: 3, delay: 5, duration: 9 },
  { x: 92, y: 40, size: 2, delay: 1.5, duration: 7 },
];

export function FullPlayer({
  current,
  isPlaying,
  closing,
  onClose,
  onToggle,
  onBack,
  onNext,
  onPlaySong,
  queue,
  filter,
  onFilterChange,
  shuffle,
  onShuffleChange,
  repeatOne,
  onRepeatOneChange,
  loop,
  onLoopChange,
  progress,
  seconds,
  duration,
  onSeek,
  volume,
  onVolumeChange,
  useYoutube,
  videoAnchorRef,
  audioOptions,
  onChooseAudio,
  onPlayAllYoutube,
  playingAllYoutube = false,
  titleLabel,
  subtitleLabel,
}: {
  current: Song;
  isPlaying: boolean;
  closing: boolean;
  onClose: () => void;
  onToggle: () => void;
  onBack: () => void;
  onNext: () => void;
  onPlaySong: (song: Song) => void;
  queue: Song[];
  filter: QueueFilter;
  onFilterChange: (filter: QueueFilter) => void;
  shuffle: boolean;
  onShuffleChange: (shuffle: boolean) => void;
  repeatOne: boolean;
  onRepeatOneChange: (on: boolean) => void;
  loop: LoopRange | null;
  onLoopChange: (loop: LoopRange | null) => void;
  progress: number;
  seconds: number;
  duration: number;
  onSeek: (value: number) => void;
  volume: number;
  onVolumeChange: (volume: number) => void;
  useYoutube: boolean;
  videoAnchorRef: RefObject<HTMLDivElement | null>;
  audioOptions: AudioOption[];
  onChooseAudio: (key: string) => void;
  /** reproducir todos los videos de YouTube del tema, uno tras otro (solo si hay más de uno) */
  onPlayAllYoutube?: (() => void) | undefined;
  playingAllYoutube?: boolean;
  titleLabel: string;
  subtitleLabel: string;
}) {
  // la lista se desplaza sola hasta el tema que suena (al abrir y al cambiar de tema o de pestaña)
  // (solo la lista por dentro: scrollIntoView movería toda la pantalla y en celular taparía el video)
  const listRef = useRef<HTMLOListElement | null>(null);
  const currentRowRef = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    const list = listRef.current;
    const row = currentRowRef.current;
    if (!list || !row) return;
    // la lista es "relative": offsetTop de la fila ya es relativo a ella
    const top = row.offsetTop;
    const bottom = top + row.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top - 8;
    else if (bottom > list.scrollTop + list.clientHeight)
      list.scrollTop = bottom - list.clientHeight + 8;
  }, [current.id, filter]);
  // en compu la columna derecha mide lo mismo que la tarjeta de la izquierda (que mide lo que su
  // lista): terminan a la misma altura y la lista de audios scrollea adentro de ese espacio
  const leftCardRef = useRef<HTMLElement | null>(null);
  const [leftHeight, setLeftHeight] = useState<number | null>(null);
  useEffect(() => {
    const el = leftCardRef.current;
    if (!el) return;
    const wide = window.matchMedia("(min-width: 1024px)");
    const update = () => setLeftHeight(wide.matches ? el.offsetHeight : null);
    const observer = new ResizeObserver(update);
    observer.observe(el);
    wide.addEventListener("change", update);
    update();
    return () => {
      observer.disconnect();
      wide.removeEventListener("change", update);
    };
  }, []);
  const currentInQueue = queue.some((song) => song.id === current.id);

  const shuffleButton = (
    <button
      type="button"
      onClick={() => onShuffleChange(!shuffle)}
      aria-pressed={shuffle}
      aria-label={shuffle ? "Desactivar modo aleatorio" : "Activar modo aleatorio"}
      title="Aleatorio"
      className={`rounded-full p-2 transition-colors ${
        shuffle ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      <Shuffle className="h-5 w-5" />
    </button>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Reproductor"
      // un click en el fondo negro (fuera de las tarjetas y de los botones) cierra el reproductor
      onClick={(event) => {
        if (!(event.target as HTMLElement).closest(".surface-card, button")) onClose();
      }}
      className={`fixed inset-0 z-50 overflow-y-auto bg-black p-2 md:p-4 ${
        closing
          ? "animate-out fill-mode-forwards duration-250 ease-in slide-out-to-bottom"
          : "animate-in duration-300 ease-out slide-in-from-bottom"
      }`}
    >
      <div className="mx-auto flex min-h-full max-w-7xl flex-col gap-3 lg:h-full lg:min-h-0">
        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar reproductor"
            className="rounded-full bg-background/40 p-2 text-muted-foreground backdrop-blur hover:text-foreground"
          >
            <ChevronDown className="h-6 w-6" />
          </button>
          <span className="text-xs font-semibold tracking-widest text-foreground/70 uppercase">
            Reproduciendo
          </span>
          <span className="w-10" />
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:grid-rows-[minmax(0,1fr)]">
          {/* ---------- derecha (arriba en celular): lo que suena ---------- */}
          <aside
            className="flex min-h-0 flex-col gap-3 lg:order-2 lg:self-start"
            // al menos el alto de la tarjeta de la izquierda (así "Audios de este tema" llena hasta
            // abajo), pero puede crecer: con una secuencia sonando va la portada cuadrada, más alta que
            // el video, y con un alto fijo la lista de audios quedaba aplastada y se salía de la tarjeta
            style={leftHeight ? { minHeight: leftHeight } : undefined}
          >
            <section className="surface-card overflow-hidden rounded-3xl">
              <p className="pt-4 text-center text-sm font-semibold text-foreground/90">
                Reproduciendo ahora
              </p>
              <div className="p-4">
                {useYoutube ? (
                  // acá se ubica el video (YoutubeStage): el mismo iframe que en la barra
                  <div ref={videoAnchorRef} className="aspect-video w-full rounded-2xl bg-black" />
                ) : (
                  <Cover
                    song={current}
                    size="none"
                    hd
                    className="aspect-square w-full rounded-2xl shadow-none"
                  />
                )}
              </div>
              <div className="flex items-center gap-3 border-t border-border/60 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xl font-semibold">{titleLabel}</p>
                  <p className="truncate text-sm text-muted-foreground">{subtitleLabel}</p>
                </div>
                <FavButton songId={current.id} />
              </div>
            </section>

            <section className="surface-card grid grid-cols-4 gap-2 rounded-3xl p-4 lg:grid-cols-2">
              {[
                ["Tono", current.key],
                ["Compás", current.compas],
                ["BPM", String(current.bpm)],
                ["Duración", formatDuration(duration)],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-2xl border border-border bg-background/40 px-2 py-2.5 text-center"
                >
                  <p className="text-[10px] tracking-widest text-muted-foreground uppercase">
                    {label}
                  </p>
                  <p className="mt-0.5 text-base font-semibold">{value}</p>
                </div>
              ))}
            </section>

            {/* audios del tema que suena: ocupa el resto de la columna, con scroll propio */}
            <section className="surface-card flex min-h-0 flex-col rounded-3xl lg:flex-1">
              <div className="flex items-center justify-between gap-2 px-5 pt-4 pb-2">
                <p className="text-sm font-semibold text-foreground/90">Audios de este tema</p>
                {onPlayAllYoutube ? (
                  // todos los videos de YouTube del tema, uno tras otro en el orden de los links
                  <button
                    type="button"
                    onClick={onPlayAllYoutube}
                    title="Reproducir todos los videos de YouTube, uno tras otro"
                    className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      playingAllYoutube
                        ? "border-primary/50 bg-primary/15 text-primary"
                        : "border-border text-muted-foreground hover:border-primary/50 hover:text-primary"
                    }`}
                  >
                    <ListVideo className="h-3.5 w-3.5" />
                    {playingAllYoutube ? "Reproduciendo todos" : "Reproducir todos"}
                  </button>
                ) : null}
              </div>
              {audioOptions.length === 0 ? (
                <p className="px-5 pb-5 text-sm text-muted-foreground">
                  Este tema no tiene otros audios.
                </p>
              ) : (
                <ul className="max-h-64 min-h-0 space-y-1 overflow-y-auto px-3 pb-3 lg:min-h-28 lg:flex-1">
                  {audioOptions.map((option) => (
                    <li key={option.key}>
                      <button
                        type="button"
                        onClick={() => onChooseAudio(option.key)}
                        className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm transition-colors ${
                          option.active
                            ? "bg-primary/15 text-primary"
                            : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                        }`}
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-background/60">
                          {option.kind === "youtube" ? (
                            <YoutubeIcon className="h-4 w-4" />
                          ) : (
                            <Music2 className="h-4 w-4" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1 truncate font-medium">{option.label}</span>
                        {option.active ? <span className="text-xs">Sonando</span> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>

          {/* ---------- izquierda: tema, lista para seguir escuchando y controles ---------- */}
          <section
            ref={leftCardRef}
            className="surface-card flex min-h-0 flex-col rounded-3xl lg:order-1 lg:max-h-full lg:min-h-[45rem] lg:self-start"
          >
            {/* encabezado del tema, con los círculos decorativos del mockup */}
            <div className="relative shrink-0 overflow-hidden rounded-t-3xl px-5 pt-6 pb-5 md:px-8 md:pt-8">
              {/* brillo dorado desde arriba y partículas que flotan, como la portada de Inicio */}
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_90%_80%_at_15%_-20%,color-mix(in_oklch,var(--primary)_22%,transparent),transparent_70%)]" />
              <div aria-hidden className="pointer-events-none absolute inset-0">
                {PLAYER_PARTICLES.map((p, i) => (
                  <span
                    key={i}
                    className="hero-particle absolute rounded-full bg-primary"
                    style={{
                      left: `${p.x}%`,
                      top: `${p.y}%`,
                      width: p.size,
                      height: p.size,
                      animationDelay: `${p.delay}s`,
                      animationDuration: `${p.duration}s`,
                    }}
                  />
                ))}
              </div>
              <div className="pointer-events-none absolute -top-40 right-[-6rem] h-96 w-96 rounded-full border border-primary/15 bg-primary/[0.03]" />
              <div className="pointer-events-none absolute -bottom-24 left-24 h-56 w-56 rounded-full border border-white/5" />
              <div className="relative flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
                <div className="min-w-0">
                  {current.tipo ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-primary uppercase">
                      <Music2 className="h-3 w-3" /> {current.tipo}
                    </span>
                  ) : null}
                  <div className="mt-2 flex items-center gap-2">
                    <h2 className="min-w-0 flex-1 truncate font-display text-3xl font-bold md:text-5xl">
                      {current.title}
                    </h2>
                    {/* celular: solo un ícono de play/pausa y el corazón al lado del nombre, sin ocupar
                        una fila entera (en pantallas más grandes va el botón con texto, abajo) */}
                    <div className="flex shrink-0 items-center gap-1 md:hidden">
                      <button
                        type="button"
                        onClick={onToggle}
                        aria-label={isPlaying ? "Pausar" : "Reproducir"}
                        className="flex h-10 w-10 items-center justify-center rounded-full gradient-gold text-primary-foreground"
                      >
                        {isPlaying ? (
                          <Pause className="h-4 w-4" />
                        ) : (
                          <Play className="ml-0.5 h-4 w-4" />
                        )}
                      </button>
                      <FavButton songId={current.id} />
                    </div>
                  </div>
                  <p className="mt-1 truncate text-muted-foreground">{current.artist}</p>
                  {current.tags.length ? (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {current.tags.map((tag) => (
                        <TagChip key={tag} tag={tag} />
                      ))}
                    </div>
                  ) : null}
                </div>
                <div className="hidden shrink-0 items-center gap-3 md:flex">
                  <button
                    type="button"
                    onClick={onToggle}
                    className="flex items-center gap-2 rounded-full gradient-gold px-7 py-3 font-semibold text-primary-foreground transition-transform hover:scale-105"
                  >
                    {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    {isPlaying ? "Pausar" : "Reproducir"}
                  </button>
                  <div className="rounded-full border border-border bg-background/40 px-2 py-1">
                    <FavButton songId={current.id} />
                  </div>
                </div>
              </div>
            </div>

            {/* pestañas: qué se sigue escuchando */}
            <div className="flex items-center gap-1 border-y border-border/60 bg-background/30 px-3 md:px-6">
              <div
                role="tablist"
                aria-label="Qué escuchar"
                className="flex flex-1 gap-1 overflow-x-auto"
              >
                {FILTERS.map((option) => {
                  const active = filter === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => onFilterChange(option.value)}
                      className={`relative px-3 py-3.5 text-sm whitespace-nowrap transition-colors ${
                        active
                          ? "font-semibold text-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {option.label}
                      {active ? (
                        <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-primary" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* lista para seguir escuchando */}
            <ol
              ref={listRef}
              className="relative max-h-[55vh] min-h-0 overflow-y-auto px-2 py-2 md:px-4 lg:max-h-none lg:flex-1"
            >
              {!currentInQueue ? (
                <li className="px-3 pt-1 pb-2 text-xs text-muted-foreground">
                  El tema que suena no es {filter === "Alabanza" ? "una alabanza" : "una adoración"}
                  : al pasar al siguiente, sigue con esta lista.
                </li>
              ) : null}
              {queue.length === 0 ? (
                <li className="p-8 text-center text-sm text-muted-foreground">
                  No hay canciones para reproducir en esta lista.
                </li>
              ) : null}
              {queue.map((song, index) => {
                const isCurrent = song.id === current.id;
                return (
                  <li
                    // la key incluye el filtro: al cambiar de pestaña las filas entran de nuevo,
                    // una tras otra
                    key={`${filter ?? "todas"}-${song.id}`}
                    ref={isCurrent ? currentRowRef : undefined}
                    className="animate-in fade-in slide-in-from-bottom-2 fill-mode-both border-b border-border/40 duration-300 ease-out last:border-0"
                    style={{ animationDelay: `${Math.min(index, 10) * 35}ms` }}
                  >
                    <div
                      className={`group flex items-center gap-3 rounded-2xl px-2 py-2.5 transition-colors md:gap-4 ${
                        isCurrent ? "bg-primary/10" : "hover:bg-elevated/60"
                      }`}
                    >
                      <span className="flex w-7 shrink-0 items-end justify-center text-sm text-muted-foreground">
                        {isCurrent && isPlaying ? (
                          <span className="flex h-4 items-end gap-0.5" aria-label="Sonando">
                            {[0, 0.2, 0.4, 0.1].map((delay) => (
                              <span
                                key={delay}
                                className="eq-bar h-4 w-0.5 rounded-full bg-primary"
                                style={{ animationDelay: `${delay}s` }}
                              />
                            ))}
                          </span>
                        ) : (
                          <span className={isCurrent ? "text-primary" : ""}>{index + 1}</span>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => (isCurrent ? onToggle() : onPlaySong(song))}
                        aria-label={
                          isCurrent
                            ? isPlaying
                              ? "Pausar"
                              : "Reproducir"
                            : `Reproducir ${song.title}`
                        }
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <Cover song={song} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block truncate font-medium ${isCurrent ? "text-primary" : ""}`}
                          >
                            {song.title}
                          </span>
                          <span className="block truncate text-sm text-muted-foreground">
                            {song.artist}
                          </span>
                        </span>
                      </button>
                      <span className="hidden w-28 shrink-0 text-sm text-muted-foreground md:block">
                        {song.key} · {song.bpm} BPM
                      </span>
                      <span className="hidden w-12 shrink-0 text-sm text-muted-foreground sm:block">
                        {formatDuration(song.duration)}
                      </span>
                      <FavButton songId={song.id} />
                    </div>
                  </li>
                );
              })}
            </ol>

            {/* controles: fijos abajo mientras se recorre la lista. shrink-0 (como el encabezado): con
                overflow-hidden el navegador los dejaría achicarse y se cortaban en pantallas bajas */}
            <div // controles en vidrio: translúcido con desenfoque fuerte y un brillo dorado tenue desde
              // abajo; la lista se ve pasar por detrás. Sin overflow-hidden: recortaba el panel de
              // "Repetir tramo", que se abre hacia arriba (el brillo va en su propia capa recortada).
              // En celular flota con esquinas redondeadas y es bien baja; desde md va pegada al borde.
              className="sticky bottom-0 mx-2 mb-2 shrink-0 rounded-2xl border border-white/10 bg-card/55 px-3 pt-2 pb-2.5 shadow-[0_-12px_30px_-18px_rgba(0,0,0,.8)] backdrop-blur-2xl backdrop-saturate-150 md:mx-0 md:mb-0 md:rounded-t-none md:rounded-b-3xl md:border-x-0 md:border-b-0 md:px-8 md:pt-3 md:pb-4"
            >
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-2xl bg-[radial-gradient(ellipse_70%_100%_at_50%_130%,color-mix(in_oklch,var(--primary)_16%,transparent),transparent_70%)] md:rounded-t-none md:rounded-b-3xl"
              />
              <div className="flex items-center justify-between gap-2">
                {/* celular: repetir y repetir tramo, solo íconos, a la izquierda (el panel del tramo
                    se abre pegado a ese borde); mismo ancho que aleatorio para centrar el play */}
                <div className="flex w-[4.5rem] md:hidden">
                  <RepeatControls
                    compact
                    hideRange
                    align="start"
                    seconds={seconds}
                    duration={duration}
                    repeatOne={repeatOne}
                    onRepeatOneChange={onRepeatOneChange}
                    loop={loop}
                    onLoopChange={onLoopChange}
                  />
                </div>
                <div className="hidden w-40 items-center gap-2 md:flex">
                  <Volume2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={volume * 100}
                    aria-label="Volumen"
                    onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                    className="h-1 w-full cursor-pointer appearance-none rounded-full bg-secondary accent-primary"
                  />
                </div>
                <div className="flex flex-1 items-center justify-center gap-3 md:gap-8">
                  <button
                    type="button"
                    onClick={onBack}
                    aria-label="Volver al principio (dos toques: canción anterior)"
                    className="rounded-full p-1.5 text-foreground md:p-2"
                  >
                    <SkipBack className="h-6 w-6 fill-current md:h-7 md:w-7" />
                  </button>
                  <button
                    type="button"
                    onClick={onToggle}
                    aria-label={isPlaying ? "Pausar" : "Reproducir"}
                    className="flex h-12 w-12 items-center justify-center rounded-full gradient-gold text-primary-foreground transition-transform hover:scale-105 md:h-16 md:w-16"
                  >
                    {isPlaying ? (
                      <Pause className="h-5 w-5 md:h-7 md:w-7" />
                    ) : (
                      <Play className="ml-0.5 h-5 w-5 md:ml-1 md:h-7 md:w-7" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onNext}
                    aria-label="Siguiente canción"
                    className="rounded-full p-1.5 text-foreground md:p-2"
                  >
                    <SkipForward className="h-6 w-6 fill-current md:h-7 md:w-7" />
                  </button>
                </div>
                <div className="flex w-[4.5rem] justify-end md:w-40">{shuffleButton}</div>
              </div>
              <div className="mt-1.5 flex items-center gap-3 text-xs text-muted-foreground md:mt-3">
                <span className="w-10 text-right">{formatDuration(seconds)}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={progress}
                  aria-label="Progreso"
                  onChange={(e) => onSeek(Number(e.target.value))}
                  className="h-1 flex-1 cursor-pointer appearance-none rounded-full bg-secondary accent-primary"
                />
                <span className="w-10">{formatDuration(duration)}</span>
              </div>
              {/* pantallas más grandes: abajo de la barra, así no descentran anterior / play / siguiente.
                  En celular están en la fila de arriba, a la izquierda */}
              <div className="mt-3 hidden justify-center md:flex">
                <RepeatControls
                  seconds={seconds}
                  duration={duration}
                  repeatOne={repeatOne}
                  onRepeatOneChange={onRepeatOneChange}
                  loop={loop}
                  onLoopChange={onLoopChange}
                />
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
