import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import type { ImportStatus } from '../shared/api.ts'
import { request, send, showError } from './request.ts'

type JobStatus = { state: 'idle' | 'running' | 'failed' }

/** Follows work on the server that takes a while. `url` answers the status and starts the work with POST. */
export function useJob<Status extends JobStatus>(key: string, url: string, onEnd: (status: Status) => void) {
  const client = useQueryClient()
  const { data: status } = useQuery({
    queryKey: [key],
    queryFn: () => request<Status>(url),
    refetchInterval: ({ state }) => (state.data?.state === 'running' ? 500 : false),
  })
  const start = useMutation({
    mutationFn: () => send<Status>('POST', url),
    onSuccess: (data) => client.setQueryData([key], data),
    onError: showError,
  })

  const latest = useRef(onEnd)
  latest.current = onEnd
  const wasRunning = useRef(false)
  useEffect(() => {
    if (!status) return
    if (wasRunning.current && status.state !== 'running') latest.current(status)
    wasRunning.current = status.state === 'running'
  }, [status])

  return { status, start: () => start.mutate() }
}

export function useImport() {
  const client = useQueryClient()
  return useJob<ImportStatus>('import', '/api/import', () => {
    void client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== 'import' })
  })
}
