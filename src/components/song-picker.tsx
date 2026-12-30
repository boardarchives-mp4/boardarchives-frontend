import { useEffect, useState } from "react"
import { MusicIcon, PauseIcon, PlayIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ApiError, searchSongs, type Song, type SongRef } from "@/lib/api"
import { formatDuration } from "@/moderation/format"

const DEBOUNCE_MS = 400

type Results = { query: string; items: Song[]; error: string | null }

/**
 * Picks a song of Instagram's catalog. Renders nothing when the server has no
 * songs to offer, unless one is already chosen, so that it can be removed.
 */
export function SongPicker({
  value,
  onChange,
}: {
  value: SongRef | null
  onChange: (song: SongRef | null) => void
}) {
  const [text, setText] = useState("")
  const [open, setOpen] = useState(false)
  const [available, setAvailable] = useState(false)
  const [results, setResults] = useState<Results | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const query = text.trim()

  // The empty query returns the trending songs, and tells if there are any.
  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(
      () =>
        searchSongs(query).then(
          (items) => {
            if (cancelled) return
            setAvailable(true)
            setResults({ query, items, error: null })
          },
          (e: ApiError) => {
            if (cancelled) return
            setAvailable(e.type !== "/problems/songs-unavailable")
            setResults({ query, items: [], error: e.message })
          }
        ),
      query ? DEBOUNCE_MS : 0
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query])

  if (!available && !value) return null

  return (
    <div className="grid gap-1.5">
      <Label htmlFor="song">Chanson du Reel (facultatif)</Label>
      {value ? (
        <div className="flex items-center gap-2 rounded-lg border px-2.5 py-1">
          <MusicIcon className="size-4 shrink-0 text-muted-foreground" />
          <p className="min-w-0 flex-1 truncate text-sm">
            {value.title}
            {value.artist && (
              <span className="text-muted-foreground"> · {value.artist}</span>
            )}
          </p>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            onClick={() => onChange(null)}
            aria-label="Retirer la chanson"
          >
            <XIcon />
          </Button>
        </div>
      ) : (
        <>
          <Input
            id="song"
            type="search"
            value={text}
            maxLength={100}
            placeholder="Titre ou artiste"
            autoComplete="off"
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setText(e.target.value)
              setOpen(true)
            }}
            // Enter would send the form around the picker.
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          />
          {open && (
            <SongResults
              results={results?.query === query ? results : null}
              playing={playing}
              onPlay={setPlaying}
              onPick={({ id, title, artist }) => {
                onChange({ id, title, artist })
                setPlaying(null)
                setOpen(false)
                setText("")
              }}
            />
          )}
        </>
      )}
    </div>
  )
}

function SongResults({
  results,
  playing,
  onPlay,
  onPick,
}: {
  results: Results | null
  playing: string | null
  onPlay: (id: string | null) => void
  onPick: (song: Song) => void
}) {
  const note = "px-2.5 py-2 text-sm text-muted-foreground"
  if (!results) return <p className={note}>Recherche…</p>
  if (results.error)
    return (
      <p className="px-2.5 py-2 text-sm text-destructive">{results.error}</p>
    )
  if (results.items.length === 0)
    return <p className={note}>Aucune chanson trouvée.</p>

  const preview = results.items.find((s) => s.id === playing)?.preview_url
  return (
    <>
      <ul className="max-h-56 divide-y overflow-y-auto rounded-lg border">
        {results.items.map((s) => (
          <li key={s.id} className="flex items-center gap-1 pr-1">
            <button
              type="button"
              onClick={() => onPick(s)}
              className="min-w-0 flex-1 px-2.5 py-1.5 text-left text-sm outline-none hover:bg-muted/50 focus-visible:bg-muted/50"
            >
              <span className="block truncate font-medium">{s.title}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {s.artist} · {formatDuration(s.duration_seconds)}
              </span>
            </button>
            {s.preview_url && (
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                onClick={() => onPlay(playing === s.id ? null : s.id)}
                aria-label={
                  playing === s.id ? `Arrêter ${s.title}` : `Écouter ${s.title}`
                }
              >
                {playing === s.id ? <PauseIcon /> : <PlayIcon />}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {preview && (
        <audio
          key={preview}
          src={preview}
          autoPlay
          onEnded={() => onPlay(null)}
        />
      )}
    </>
  )
}
