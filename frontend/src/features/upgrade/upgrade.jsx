import React, { useRef, useState } from 'react'
import './upgrade.css'

export function Upgrade({ quote, onUpgrade, refreshing = false }) {
  const [command, setCommand] = useState(null)
  const [request, setRequest] = useState({ status: 'idle' })
  const pending = request.status === 'sending'
  const error = request.message
  const [notice, setNotice] = useState('')
  const submitting = useRef(false)
  const { card, terms, balances, unavailableReason, lastUpgrade } = quote
  const result = notice || (lastUpgrade && `Сила повышена до ${lastUpgrade.card.power}.`)

  function prepare() {
    setRequest({ status: 'idle' })
    setNotice('')
    setCommand({
      operationId: crypto.randomUUID(),
      expectedPower: terms.powerBefore,
      expectedCost: terms.cost,
    })
  }

  async function confirm() {
    if (!command || submitting.current) return
    submitting.current = true
    setRequest({ status: 'sending' })
    try {
      const result = await onUpgrade(command)
      setNotice(`Сила повышена до ${result.card.power}.`)
      setCommand(null)
      setRequest({ status: 'idle' })
    } catch (failure) {
      setRequest({ status: 'failed', message: failure.message || 'Не удалось получить результат. Повтори запрос.' })
      if (failure.status >= 400 && failure.status < 500) setCommand(null)
    } finally {
      submitting.current = false
    }
  }

  return <section className="view upgrade">
    <h1>Улучшение карточки</h1>
    <p className="lead">Новая сила повлияет на следующую серию BO3, если карта в пятёрке.</p>
    <section className="panel" aria-labelledby="upgrade-card">
      <h2 id="upgrade-card">{card.name}</h2>
      <p className="muted">{card.role}</p>
      <dl className="upgrade-values">
        <div><dt>Сила сейчас</dt><dd>{terms.powerBefore}</dd></div>
        <div><dt>После улучшения</dt><dd>{terms.powerAfter}</dd></div>
        <div><dt>Предел силы</dt><dd>{terms.cap}</dd></div>
        <div><dt>Цена в токенах</dt><dd>{terms.cost}</dd></div>
        <div><dt>Токены на счёте</dt><dd>{balances.tokens}</dd></div>
        <div><dt>Токены после покупки</dt><dd>{unavailableReason ? '—' : balances.tokens - terms.cost}</dd></div>
      </dl>
      {unavailableReason && <p className="muted">{unavailableReason}</p>}
      {result && <p role="status">{result}</p>}
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="actions">
        {command ? <>
          <button type="button" className="primary" onClick={confirm} disabled={pending || refreshing}>
            {pending ? 'Улучшаем…' : error ? 'Повторить запрос' : 'Подтвердить улучшение'}
          </button>
          {!error && <button type="button" disabled={pending} onClick={() => setCommand(null)}>Отмена</button>}
        </> : <button type="button" className="primary" disabled={refreshing || Boolean(unavailableReason)} onClick={prepare}>
          Улучшить
        </button>}
      </div>
    </section>
  </section>
}
