import { useMemo, useState } from 'react'

export function useTableState(initialPageSize = 10) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize] = useState(initialPageSize)
  const [sortKey, setSortKey] = useState<string>('created_at')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')

  function resetPage() {
    setPage(1)
  }

  return {
    search,
    setSearch: (v: string) => {
      setSearch(v)
      setPage(1)
    },
    page,
    setPage,
    pageSize,
    sortKey,
    sortDir,
    setSort: (key: string) => {
      if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
      else {
        setSortKey(key)
        setSortDir('desc')
      }
      resetPage()
    },
  }
}

export function paginate<T>(items: T[], page: number, pageSize: number) {
  const start = (page - 1) * pageSize
  return {
    rows: items.slice(start, start + pageSize),
    total: items.length,
  }
}

export function useFilteredSorted<T extends object>(
  items: T[],
  search: string,
  searchFn: (item: T, q: string) => boolean,
  sortKey: string,
  sortDir: 'asc' | 'desc',
) {
  return useMemo(() => {
    const q = search.trim().toLowerCase()
    let result = q ? items.filter((i) => searchFn(i, q)) : [...items]
    result.sort((a, b) => {
      const av = (a as Record<string, unknown>)[sortKey]
      const bv = (b as Record<string, unknown>)[sortKey]
      if (av == null && bv == null) return 0
      if (av == null) return 1
      if (bv == null) return -1
      if (av < bv) return sortDir === 'asc' ? -1 : 1
      if (av > bv) return sortDir === 'asc' ? 1 : -1
      return 0
    })
    return result
  }, [items, search, searchFn, sortKey, sortDir])
}
