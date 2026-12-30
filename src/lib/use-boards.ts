import { useCallback, useEffect, useState } from "react"

import { listBoards, type Board } from "@/lib/api"

export type Boards = {
  items: Board[]
  loading: boolean
  error: string | null
  reload: () => void
}

/** Boards from GET /boards, fetched once when the page opens. */
export function useBoards(): Boards {
  const [items, setItems] = useState<Board[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    listBoards()
      .then((boards) => {
        if (cancelled) return
        setItems(boards)
        setError(null)
      })
      .catch(() => !cancelled && setError("Impossible de charger les boards."))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [attempt])

  const reload = useCallback(() => {
    setLoading(true)
    setError(null)
    setAttempt((n) => n + 1)
  }, [])

  return { items, loading, error, reload }
}
