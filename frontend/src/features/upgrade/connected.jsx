import React, { useEffect, useState } from 'react'
import { api } from '../../shared/api'
import { Upgrade } from './upgrade'

export function ConnectedUpgrade({ cardId, onBack, onChanged }) {
  const [quote, setQuote] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [refreshing, setRefreshing] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const path = `/team/cards/${cardId}/upgrade`

  function reload() {
    setRefreshing(true)
    setAttempt((previous) => previous + 1)
  }

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setLoadError('')
    api(path, { signal }).then((next) => {
      if (!signal.aborted) setQuote(next)
    }).catch((failure) => {
      if (!signal.aborted) setLoadError(failure.message)
    }).finally(() => {
      if (!signal.aborted) setRefreshing(false)
    })
    return () => controller.abort()
  }, [path, attempt])

  async function submit(_, command) {
    try {
      const result = await api(path, { method: 'POST', body: command })
      reload()
      onChanged()
      return result
    } catch (failure) {
      if (failure.status === 409) reload()
      throw failure
    }
  }

  return <>
    <button type="button" onClick={onBack}>Назад</button>
    {loadError && <div role="alert" className="alert">
      <p>{loadError}</p><button type="button" onClick={reload}>Повторить загрузку</button>
    </div>}
    {!quote && refreshing && <p role="status">Загружаем условия улучшения…</p>}
    {quote && <Upgrade quote={quote} onUpgrade={submit} refreshing={refreshing || Boolean(loadError)} />}
  </>
}
