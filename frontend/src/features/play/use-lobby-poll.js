import { useEffect, useRef } from 'react'
import { api } from '../../shared/api'

export function useLobbyPoll({ lobbyId, pending, closed, setLobby, setConnection, setCommandError }) {
  const poll = useRef(null)
  useEffect(() => {
    if (!lobbyId || pending || closed) return undefined
    const controller = new AbortController()
    poll.current = controller
    let timeout

    async function refresh() {
      try {
        const next = await api(`/lobbies/${lobbyId}`, { signal: controller.signal })
        if (controller.signal.aborted) return
        setLobby(next)
        setConnection('')
        setCommandError((current) => current?.confirmedBy?.(next) ? null : current)
      } catch (failure) {
        if (controller.signal.aborted) return
        setConnection(failure.message)
        if (failure.status === 401 || failure.status === 404) {
          setLobby(null)
          return
        }
      }

      if (!controller.signal.aborted) timeout = window.setTimeout(refresh, 2500)
    }

    refresh()
    return () => {
      controller.abort()
      window.clearTimeout(timeout)
    }
  }, [lobbyId, pending, closed, setLobby, setConnection, setCommandError])

  return poll
}
