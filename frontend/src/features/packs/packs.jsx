import React, { useRef, useState } from 'react'
import './packs.css'

const number = new Intl.NumberFormat('ru-RU')

export function Packs({ offer, balances, lastResult, onOpen, onCollection, onChooseUpgrade }) {
  const [command, setCommand] = useState(null)
  const [result, setResult] = useState(null)
  const [dismissed, setDismissed] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [animating, setAnimating] = useState(false)
  const inFlight = useRef(false)
  const outcome = dismissed ? null : result ?? lastResult
  const missing = offer && balances ? Math.max(0, offer.price - balances.coins) : 0

  async function openPack() {
    if (!command || inFlight.current || (!error && missing > 0)) return
    inFlight.current = true
    setPending(true)
    setError('')
    try {
      const next = await onOpen(command)
      setResult(next)
      setAnimating(true)
      setDismissed(false)
      setCommand(null)
    } catch (failure) {
      setError(failure.message || 'Не удалось получить результат. Повтори запрос.')
      if (failure.status >= 400 && failure.status < 500) setCommand(null)
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }

  function confirmOffer() {
    setError('')
    setCommand({ offerId: offer.id, operationId: globalThis.crypto.randomUUID(), expectedPrice: offer.price })
  }

  function finishReveal(action) {
    setAnimating(false)
    action()
  }

  return <section className="view packs">
    <h1>Паки</h1>
    {balances && <dl className="packs-balances" aria-label="Баланс">
      <div><dt>Монеты</dt><dd>{number.format(balances.coins)}</dd></div>
      <div><dt>Токены</dt><dd>{number.format(balances.tokens)}</dd></div>
    </dl>}
    {error && <p role="alert" className="alert">{error}</p>}
    {outcome ? <section className="panel packs-panel" aria-labelledby="pack-result">
      <h2 id="pack-result">Результат открытия</h2>
      <div className="pack-reward" data-rare={outcome.card?.rarity === 'Редкая' || undefined}
        data-revealing={animating || undefined} onAnimationEnd={(event) => {
          if (event.animationName === 'pack-card-reveal') setAnimating(false)
        }}>
        <div className="pack-reward-content">
          {outcome.kind === 'card' ? <>
            <p className="packs-outcome">Новая карта</p>
            <p className="pack-rarity">Редкость: {outcome.card.rarity || 'Не указана'}</p>
            <h3>{outcome.card.name}</h3>
            <dl className="packs-balances">
              <div><dt>Роль</dt><dd>{outcome.card.role}</dd></div>
              <div><dt>Сила</dt><dd>{outcome.card.power}</dd></div>
            </dl>
          </> : <>
            <p className="packs-outcome">Дубль карточки</p>
            <p>Начислено {number.format(outcome.tokens)} токенов.</p>
          </>}
        </div>
      </div>
      <div className="actions">
        {outcome.kind === 'duplicate' && onChooseUpgrade
          ? <button className="primary" type="button" onClick={() => finishReveal(onChooseUpgrade)}>Выбрать карту для улучшения</button>
          : <button className="primary" type="button" onClick={() => finishReveal(onCollection)}>К коллекции</button>}
        <button type="button" onClick={() => finishReveal(() => setDismissed(true))}>Вернуться к паку</button>
        {animating && <button type="button" className="packs-skip" onClick={() => setAnimating(false)}>Пропустить анимацию</button>}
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
          <details>
            <summary>Как получить токены</summary>
            <p>Если выпадет карта, которая у тебя уже есть, начисленные токены можно потратить на улучшение своей карточки.</p>
          </details>
          {missing > 0 && <p role="status">Не хватает {number.format(missing)} монет.</p>}
          {command ? <>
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
