import React, { useRef, useState } from 'react'
import './packs.css'

const number = new Intl.NumberFormat('ru-RU')

export function Packs({ offer, balances, onOpen, onCollection }) {
  const [command, setCommand] = useState(null)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const inFlight = useRef(false)
  const shownBalances = result ? result.balances : balances
  const missing = offer && balances ? Math.max(0, offer.price - balances.coins) : 0

  async function openPack() {
    if (!command || inFlight.current || (!error && missing > 0)) return
    inFlight.current = true
    setPending(true)
    setError('')
    try {
      const next = await onOpen(command)
      setResult(next)
      setCommand(null)
    } catch (failure) {
      setError(failure.message || 'Не удалось получить результат. Повтори запрос.')
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }

  function confirmOffer() {
    setCommand({ offerId: offer.id, operationId: globalThis.crypto.randomUUID() })
  }

  return <section className="view packs">
    <h1>Паки</h1>
    {shownBalances && <dl className="packs-balances" aria-label="Баланс">
      <div><dt>Монеты</dt><dd>{number.format(shownBalances.coins)}</dd></div>
      <div><dt>Токены</dt><dd>{number.format(shownBalances.tokens)}</dd></div>
    </dl>}
    {result ? <section className="panel packs-panel" aria-labelledby="pack-result">
      <h2 id="pack-result">Результат открытия</h2>
      {result.kind === 'card' ? <>
        <p className="packs-outcome">Новая карта</p>
        <h3>{result.card.name}</h3>
        <dl className="packs-balances">
          <div><dt>Роль</dt><dd>{result.card.role}</dd></div>
          <div><dt>Редкость</dt><dd>{result.card.rarity || 'Не указана'}</dd></div>
          <div><dt>Сила</dt><dd>{result.card.power}</dd></div>
        </dl>
      </> : <>
        <p className="packs-outcome">Дубль карточки</p>
        <p>Начислено {number.format(result.tokens)} токенов.</p>
      </>}
      <div className="actions">
        <button className="primary" type="button" onClick={onCollection}>К коллекции</button>
        <button type="button" onClick={() => setResult(null)}>Вернуться к паку</button>
      </div>
    </section> : offer === undefined || (offer && !balances) ? <p role="status">Загружаем условия…</p>
      : !offer ? <p className="panel">Пак сейчас недоступен.</p>
        : <section className="panel packs-panel" aria-labelledby="pack-name">
          <h2 id="pack-name">{offer.name}</h2>
          <p>Одна карточка за {number.format(offer.price)} монет.</p>
          <dl className="pack-odds" aria-label="Вероятности">
            {offer.odds.map(({ name, percent }) => <div key={name}>
              <dt>{name}</dt><dd>{number.format(percent)}%</dd>
            </div>)}
          </dl>
          <p className="muted">За повтор карточки начисляется {number.format(offer.duplicateTokens)} токенов.</p>
          {missing > 0 && <p role="status">Не хватает {number.format(missing)} монет.</p>}
          {command ? <>
            {error && <p role="alert" className="alert">{error}</p>}
            <div className="actions">
              <button className="primary" type="button" onClick={openPack} disabled={pending || (!error && missing > 0)}>
                {pending ? 'Открываем…' : error ? 'Повторить запрос' : 'Подтвердить открытие'}
              </button>
              {!error && <button type="button" disabled={pending} onClick={() => setCommand(null)}>Отмена</button>}
            </div>
          </> : <div className="actions">
            <button className="primary" type="button" onClick={confirmOffer} disabled={missing > 0}>Открыть пак</button>
          </div>}
        </section>}
  </section>
}
