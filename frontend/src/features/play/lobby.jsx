import React, { useEffect, useRef, useState } from 'react'
import { api } from '../../shared/api'
import { browserInviteBase, getInviteUrl } from '../../shared/telegram'
import { approachName, presetName } from '../tactics/tactics'
import { MatchResult } from './result'
import { LiveSeries } from '../series/live-series'

const lobbyStatus = {
  waiting: 'Ожидание игроков',
  ready: 'Оба игрока готовы',
  cancelled: 'Лобби закрыто',
  expired: 'Срок приглашения истёк',
}

function seriesActionConfirmed(lobby, seriesId, action, body) {
  const series = lobby.series
  if (series?.id !== seriesId) return false
  if (action === 'veto') {
    return series.veto.history.some((move) =>
      move.number === body.turn && move.map === body.map && move.seat === series.seat)
  }
  const map = series.maps.find((entry) => entry.number === body.number)
  return series.seat === 'host' ? map?.hostReady === true : map?.guestReady === true
}

export function Lobby({ lobbyId, lobby, setLobby, enter, leave, newGame, openTeam }) {
  const [pending, setPending] = useState(false)
  const [commandError, setCommandError] = useState(null)
  const [connection, setConnection] = useState('')
  const [copyNote, setCopyNote] = useState('')
  const [confirmClose, setConfirmClose] = useState(false)
  const inviteField = useRef(null)
  const poll = useRef(null)
  const updating = useRef(false)

  const closed = ['cancelled', 'expired', 'finished'].includes(lobby?.status)
  const inviteUrl = getInviteUrl(lobby?.inviteUrl)
  const error = commandError?.message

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
  }, [lobbyId, pending, closed, setLobby])

  function applyLobby(next) {
    setLobby(next)
    enter(next.id)
  }

  async function update(path, method, body, { apply = applyLobby, confirmedBy } = {}) {
    if (updating.current) return false
    updating.current = true
    poll.current?.abort()
    setPending(true)
    setCommandError(null)
    try {
      const next = await api(path, { method, body })
      setConfirmClose(false)
      setConnection('')
      apply(next)
      return true
    } catch (failure) {
      setCommandError({ message: failure.message, confirmedBy })
      return false
    } finally {
      updating.current = false
      setPending(false)
    }
  }

  function updateSeries(action, method, body) {
    const seriesId = lobby.series.id
    return update(`/series/${seriesId}/${action}`, method, body, {
      confirmedBy: (next) => seriesActionConfirmed(next, seriesId, action, body),
      apply(next) {
        setLobby((previous) => {
          if (previous?.series?.id !== next.id) return previous
          return {
            ...previous,
            status: next.phase === 'finished' ? 'finished' : previous.status,
            series: next,
            preparation: next.preparation,
            canCancel: previous.canCancel && !next.maps.some((map) => map.result),
          }
        })
      },
    })
  }

  function setLobbyReady(ready) {
    return update(`/lobbies/${lobbyId}/ready`, 'PUT', { ready }, {
      confirmedBy: (next) => next.id === lobbyId
        && next.participants.some((participant) => participant.you && participant.ready === ready),
    })
  }

  function closeLobby() {
    return update(`/lobbies/${lobbyId}`, 'DELETE', undefined, {
      apply: leave,
      confirmedBy: (next) => next.id === lobbyId && next.status === 'cancelled',
    })
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopyNote('Ссылка скопирована')
    } catch {
      inviteField.current?.select()
      setCopyNote('Скопируй выделенную ссылку')
    }
  }

  if (!lobbyId) {
    return <section className="view">
      <h1>Играть с другом</h1>
      <p className="lead">{browserInviteBase
        ? 'Создай лобби и скопируй ссылку для второго игрока.'
        : 'Создай лобби для двоих и отправь другу ссылку в Telegram.'}</p>
      <div className="actions">
        <button type="button" className="primary" disabled={pending}
          onClick={() => update('/lobbies', 'POST', { format: 'bo3' })}>Начать BO3</button>
        <button type="button" disabled={pending}
          onClick={() => update('/lobbies', 'POST')}>Создать лобби Mirage</button>
      </div>
      {error && <p className="alert" role="alert">{error}</p>}
    </section>
  }

  if (!lobby) {
    return <section className="view">
      <h1>Лобби друга</h1>
      {connection
        ? <><p className="alert" role="alert">{connection}</p><button onClick={leave}>К игре с другом</button></>
        : <p role="status">Загружаем лобби…</p>}
    </section>
  }

  const closeControls = lobby.canCancel && (
    confirmClose
      ? <div className="confirmation">
        <p>Лобби закроется для обоих игроков.</p>
        <div className="actions">
          <button type="button" disabled={pending}
            onClick={closeLobby}>Подтвердить закрытие</button>
          <button type="button" disabled={pending} onClick={() => setConfirmClose(false)}>Оставить лобби</button>
        </div>
      </div>
      : <button type="button" disabled={pending} onClick={() => setConfirmClose(true)}>Закрыть лобби</button>
  )

  if (lobby.series?.format === 'bo3' && lobby.series.phase !== 'cancelled') {
    return <LiveSeries series={lobby.series} participants={lobby.participants} pending={pending}
      error={error || connection} onMove={(body) => updateSeries('veto', 'POST', body)}
      onReady={(body) => updateSeries('ready', 'PUT', body)} onRestart={newGame} onTeam={openTeam}
      closeControls={closeControls} />
  }

  if (lobby.status === 'finished' && lobby.series?.result) {
    return <MatchResult result={lobby.series.result} participants={lobby.participants} leave={leave} />
  }

  const legacySeries = lobby.series?.phase === 'awaiting_veto'
  const you = lobby.participants.find((participant) => participant.you)
  const participants = [...lobby.participants].sort((first, second) => Number(second.you) - Number(first.you))

  return <section className="view">
    <h1>Лобби друга</h1>
    <p className="lead" role="status">{lobby.format === 'bo3' && !closed
      ? (participants.length === 2 ? 'Ожидание готовности игроков · BO3' : 'Ожидание друга · BO3')
      : lobbyStatus[lobby.status]}</p>
    <div className="panel">
      <ul className="participants">
        {participants.map((participant) => <li key={participant.you ? 'you' : 'friend'}>
          <span><strong>{participant.name}</strong>{participant.you && <small>Ты</small>}</span>
          <span className={participant.ready ? 'ready' : 'muted'}>{participant.ready ? 'Готов' : 'Не готов'}</span>
        </li>)}
        {participants.length < 2 && <li><span className="muted">Место для друга</span></li>}
      </ul>
      {!closed && lobby.preparation && <dl className="preparation">
        <div><dt>Карта</dt><dd>Mirage</dd></div>
        <div><dt>Твоя сторона</dt><dd>{lobby.preparation.side}</dd></div>
        <div><dt>Тактика</dt><dd>{presetName(lobby.preparation.preset)}</dd></div>
        {lobby.preparation.approach && <div><dt>План</dt><dd>{approachName(lobby.preparation.approach)}</dd></div>}
      </dl>}
      {closed ? <button type="button" className="primary" onClick={leave}>К игре с другом</button> : <>
        {inviteUrl && <div className="invite">
          <label className="field">
            Ссылка для друга
            <input ref={inviteField} readOnly value={inviteUrl} />
          </label>
          <button type="button" onClick={copyInvite}>Копировать</button>
        </div>}
        {inviteUrl && copyNote && <p role="status">{copyNote}</p>}
        <div className="actions">
          {you && <button type="button" className="primary" disabled={pending}
            onClick={() => setLobbyReady(legacySeries || !you.ready)}>
            {legacySeries ? 'Продолжить' : you.ready ? 'Снять готовность' : 'Я готов'}
          </button>}
          {lobby.canCancel && !confirmClose && closeControls}
        </div>
        {confirmClose && closeControls}
      </>}
      {(error || connection) && <p role="alert" className="alert">{error || connection}</p>}
    </div>
  </section>
}
