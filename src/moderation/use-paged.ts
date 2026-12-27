import { useEffect, useRef, useState } from "react"

import { ApiError, type Page } from "@/lib/api"

type State<T> = {
  query: string
  items: T[]
  cursor: string | null
  loading: boolean
  error: string | null
}

const initial = <T>(query: string): State<T> => ({
  query,
  items: [],
  cursor: null,
  loading: true,
  error: null,
})

/**
 * A cursor-paginated list. `key` identifies the query (e.g. the status filter):
 * changing it starts over from the first page.
 */
export function usePaged<T extends { id: string }>(
  key: string,
  fetchPage: (cursor?: string) => Promise<Page<T>>,
  onUnauthorized: () => void
) {
  const [reloads, setReloads] = useState(0)
  const query = `${key}#${reloads}`
  const [state, setState] = useState<State<T>>(() => initial(query))
  // Start over as soon as the query changes, without showing stale items.
  if (state.query !== query) setState(initial(query))

  const fetchRef = useRef(fetchPage)
  const unauthorizedRef = useRef(onUnauthorized)
  useEffect(() => {
    fetchRef.current = fetchPage
    unauthorizedRef.current = onUnauthorized
  })

  /** Fetches a page and applies it, unless the query changed meanwhile. */
  function load(cursor: string | undefined, forQuery: string) {
    const apply = (update: (s: State<T>) => State<T>) =>
      setState((s) => (s.query === forQuery ? update(s) : s))
    fetchRef.current(cursor).then(
      (page) =>
        apply((s) => ({
          ...s,
          items: cursor ? [...s.items, ...page.items] : page.items,
          cursor: page.next_cursor,
          loading: false,
        })),
      (err) => {
        if (err instanceof ApiError && err.status === 401)
          unauthorizedRef.current()
        const error = err instanceof Error ? err.message : String(err)
        apply((s) => ({ ...s, loading: false, error }))
      }
    )
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps -- load reads refs
  useEffect(() => load(undefined, query), [query])

  return {
    items: state.items,
    loading: state.loading,
    error: state.error,
    hasMore: state.cursor !== null,
    loadMore() {
      if (!state.cursor || state.loading) return
      setState((s) => ({ ...s, loading: true, error: null }))
      load(state.cursor, query)
    },
    reload: () => setReloads((n) => n + 1),
    /** Drops an item that no longer matches the filter, e.g. once handled. */
    remove: (id: string) =>
      setState((s) => ({ ...s, items: s.items.filter((i) => i.id !== id) })),
  }
}
