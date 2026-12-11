import { useEffect, useState, useRef } from "react";
import { SongsService, youtubeVideoIdOf } from "@/features/canciones/services/songs.service";
import { readYoutubeDuration } from "@/lib/youtube-duration";
import { looksLikeYoutube, parseYoutubeVideoId } from "@/lib/youtube";
import { YoutubeIcon } from "@/components/common/YoutubeEmbed";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  Link2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useApp } from "@/hooks/useApp";
import { useAuth } from "@/core/auth/useAuth";
import { SONG_LINKS_CHANGED_EVENT } from "@/components/layout/MiniPlayer";
import {
  SongLinksService,
  type CreateSongLinkInput,
} from "@/features/canciones/services/song-links.service";
import type { SongLink } from "@/features/canciones/types/song-link";
import type { Song } from "@/types";

const inputCls =
  "w-full rounded-xl border border-border bg-secondary px-3 py-2.5 text-sm outline-none transition-colors focus:border-primary/60";

export function SongLinksModal({ song, onClose }: { song: Song; onClose: () => void }) {
  const { can, songs, updateSong } = useApp();
  const songsRef = useRef(songs);
  songsRef.current = songs;
  const [links, setLinks] = useState<SongLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [type, setType] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canEdit = can("editSongs");
  const canDelete = can("removeAudioTrack");
  // editar o reordenar un link es PATCH /links/:id, que pide cancion:update
  const { hasAnyPermission } = useAuth();
  const canUpdate = hasAnyPermission(["cancion:update"]);
  // link que se está editando (nombre, link y tipo) y sus valores
  const [editing, setEditing] = useState<{
    id: string;
    label: string;
    url: string;
    type: string;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    SongLinksService.listBySong(song.id)
      .then(setLinks)
      .catch(() => setError("No se pudieron cargar los links"))
      .finally(() => setLoading(false));
  }, [song.id]);

  // la portada de la canción es la miniatura de su primer link de YouTube
  const syncCover = (next: SongLink[]) => {
    // por ref: después de un await, la lista de canciones de este render puede estar vieja
    const latest = songsRef.current.find((s) => s.id === song.id) ?? song;
    const videoId = youtubeVideoIdOf(next);
    updateSong({ ...latest, youtubeVideoId: videoId });
    // el reproductor recarga los videos si este es el tema que suena
    window.dispatchEvent(new CustomEvent(SONG_LINKS_CHANGED_EVENT, { detail: song.id }));
    // cambió el video principal: la duración de la canción pasa a ser la del video
    if (videoId && videoId !== latest.youtubeVideoId) void syncYoutubeDuration(song.id, videoId);
  };

  const syncYoutubeDuration = async (songId: string, videoId: string) => {
    const seconds = await readYoutubeDuration(videoId);
    const latest = songsRef.current.find((s) => s.id === songId);
    if (!seconds || !latest || latest.youtubeVideoId !== videoId || latest.duration === seconds)
      return;
    try {
      await SongsService.updateSong(songId, { duration: seconds });
      updateSong({
        ...(songsRef.current.find((s) => s.id === songId) ?? latest),
        duration: seconds,
      });
    } catch {
      // queda la duración anterior
    }
  };

  const handleCreate = async () => {
    if (!label.trim() || !url.trim()) return;
    // un link de YouTube que no lleva a un video no se guarda: no se podría reproducir en la app
    const invalid = youtubeLinkError(url);
    if (invalid) {
      setError(invalid);
      return;
    }
    setSaving(true);
    setError(null);
    const input: CreateSongLinkInput = {
      label: label.trim(),
      url: url.trim(),
      ...(type.trim() ? { type: type.trim() } : {}),
      // al final de la lista: con links.length, después de borrar uno podía repetir el orden de otro
      order: links.reduce((max, link) => Math.max(max, (link.order ?? 0) + 1), 0),
    };
    try {
      const created = await SongLinksService.create(song.id, input);
      const next = [...links, created];
      setLinks(next);
      syncCover(next);
      setLabel("");
      setUrl("");
      setType("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo agregar el link");
    } finally {
      setSaving(false);
    }
  };

  // un link de YouTube tiene que llevar a un video, si no no se podría reproducir en la app
  const youtubeLinkError = (value: string) =>
    looksLikeYoutube(value) && !parseYoutubeVideoId(value)
      ? "No reconocemos ese link de YouTube — pegá el link del video (youtube.com/watch?v=… o youtu.be/…)."
      : null;

  const handleSaveEdit = async () => {
    if (!editing || !editing.label.trim() || !editing.url.trim()) return;
    const invalid = youtubeLinkError(editing.url);
    if (invalid) {
      setError(invalid);
      return;
    }
    setSavingEdit(true);
    setError(null);
    try {
      const updated = await SongLinksService.update(editing.id, {
        label: editing.label.trim(),
        url: editing.url.trim(),
        type: editing.type.trim(),
      });
      const next = links.map((link) => (link.id === updated.id ? updated : link));
      setLinks(next);
      syncCover(next);
      setEditing(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar el link");
    } finally {
      setSavingEdit(false);
    }
  };

  // subir o bajar un link: se guarda el orden de todos los que cambiaron (0, 1, 2…)
  const handleMove = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= links.length) return;
    const previous = links;
    const reordered = [...links];
    [reordered[index], reordered[target]] = [reordered[target]!, reordered[index]!];
    const next = reordered.map((link, order) => ({ ...link, order }));
    setLinks(next);
    setError(null);
    try {
      await Promise.all(
        next
          .filter((link) => previous.find((p) => p.id === link.id)?.order !== link.order)
          .map((link) => SongLinksService.update(link.id, { order: link.order })),
      );
      syncCover(next);
    } catch (e) {
      setLinks(previous);
      setError(e instanceof Error ? e.message : "No se pudo cambiar el orden");
    }
  };

  const handleRemove = async (id: string) => {
    try {
      await SongLinksService.remove(id);
      const next = links.filter((link) => link.id !== id);
      setLinks(next);
      syncCover(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo borrar el link");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      {/* con muchos links el contenido pasa el alto de la pantalla: scroll dentro del modal */}
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-border bg-card p-6 sm:rounded-2xl">
        <div className="mb-5 flex items-start justify-between">
          <div>
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
              <Link2 className="h-5 w-5 text-primary" /> Links relacionados
            </h2>
            <p className="text-sm text-muted-foreground">{song.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-full p-2 hover:bg-secondary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className="h-16 animate-pulse rounded-xl bg-secondary/60" />
        ) : links.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border py-6 text-center text-sm text-muted-foreground">
            Esta canción todavía no tiene links relacionados.
          </p>
        ) : (
          <ul className="space-y-2">
            {links.map((link, index) =>
              editing?.id === link.id ? (
                <li
                  key={link.id}
                  className="space-y-2 rounded-xl border border-primary/50 bg-secondary/60 p-3"
                >
                  <input
                    className={inputCls}
                    aria-label="Nombre del link"
                    placeholder="Nombre, ej. YouTube"
                    value={editing.label}
                    onChange={(e) => setEditing({ ...editing, label: e.target.value })}
                  />
                  <input
                    className={inputCls}
                    type="url"
                    aria-label="Link"
                    placeholder="https://..."
                    value={editing.url}
                    onChange={(e) => setEditing({ ...editing, url: e.target.value })}
                  />
                  <input
                    className={inputCls}
                    aria-label="Tipo del link"
                    placeholder="Tipo opcional, ej. Video o Drive"
                    value={editing.type}
                    onChange={(e) => setEditing({ ...editing, type: e.target.value })}
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(null);
                        setError(null);
                      }}
                      disabled={savingEdit}
                      className="rounded-full border border-border px-4 py-2 text-sm text-muted-foreground hover:text-foreground disabled:opacity-40"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveEdit()}
                      disabled={savingEdit || !editing.label.trim() || !editing.url.trim()}
                      className="flex items-center gap-1.5 rounded-full gradient-gold px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40"
                    >
                      <Check className="h-4 w-4" /> {savingEdit ? "Guardando…" : "Guardar"}
                    </button>
                  </div>
                </li>
              ) : (
                <li
                  key={link.id}
                  className="flex items-center gap-2 rounded-xl border border-border bg-secondary/60 px-3 py-2.5"
                >
                  {canUpdate ? (
                    // subir / bajar: el primer link de YouTube es el video que suena por defecto
                    <div className="flex shrink-0 flex-col">
                      <button
                        type="button"
                        onClick={() => void handleMove(index, -1)}
                        disabled={index === 0}
                        aria-label={`Subir ${link.label}`}
                        className="rounded p-0.5 text-muted-foreground hover:text-primary disabled:opacity-25"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleMove(index, 1)}
                        disabled={index === links.length - 1}
                        aria-label={`Bajar ${link.label}`}
                        className="rounded p-0.5 text-muted-foreground hover:text-primary disabled:opacity-25"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null}
                  {parseYoutubeVideoId(link.url) ? (
                    <YoutubeIcon className="h-4 w-4 shrink-0" />
                  ) : (
                    <Link2 className="h-4 w-4 shrink-0 text-primary" />
                  )}
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 flex-1 hover:text-primary"
                  >
                    <span className="block truncate text-sm font-medium">{link.label}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {link.type ? `${link.type} · ` : ""}
                      {link.url}
                    </span>
                  </a>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  {canUpdate ? (
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setEditing({
                          id: link.id,
                          label: link.label,
                          url: link.url,
                          type: link.type ?? "",
                        });
                      }}
                      aria-label={`Editar ${link.label}`}
                      className="rounded-full p-2 text-muted-foreground hover:text-primary"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                  {canDelete ? (
                    <button
                      type="button"
                      onClick={() => void handleRemove(link.id)}
                      aria-label={`Borrar ${link.label}`}
                      className="rounded-full p-2 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </li>
              ),
            )}
          </ul>
        )}

        {error ? (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        {canEdit ? (
          <div className="mt-5 space-y-3 border-t border-border pt-4">
            <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
              Agregar link
            </p>
            <input
              className={inputCls}
              placeholder="Nombre, ej. YouTube"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
            <input
              className={inputCls}
              type="url"
              placeholder="https://..."
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <input
              className={inputCls}
              placeholder="Tipo opcional, ej. Video o Drive"
              value={type}
              onChange={(e) => setType(e.target.value)}
            />
            <button
              type="button"
              onClick={() => void handleCreate()}
              disabled={saving || !label.trim() || !url.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-full gradient-gold px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-40"
            >
              <Plus className="h-4 w-4" /> {saving ? "Agregando…" : "Agregar link"}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
