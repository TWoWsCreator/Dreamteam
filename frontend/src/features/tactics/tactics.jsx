import React, { useEffect, useState } from 'react'
import { api } from '../../shared/api'

const maps = [
  ['ancient', 'Ancient'], ['anubis', 'Anubis'], ['dust2', 'Dust II'],
  ['inferno', 'Inferno'], ['mirage', 'Mirage'], ['nuke', 'Nuke'], ['train', 'Train'],
]
const presets = [
  ['balanced', 'Баланс', 'Подходит, когда у команды нет особых предпочтений.'],
  ['fast', 'Быстрый темп', 'Команда действует активнее с начала раунда.'],
  ['hold', 'Выжидание', 'Команда удерживает позиции и ждёт действия соперника.'],
]

const approaches = [
  ['standard', 'Без дополнений'],
  ['control', 'Контроль ключевой зоны'],
  ['flank', 'Обход'],
  ['stack', 'Засада'],
]
const mapTips = {
  ancient: 'На Ancient усиливается контроль попыток выхода через центр.',
  anubis: 'На Anubis усиливаются обходы и смена направления.',
  dust2: 'На Dust II усиливается контроль дальних направлений.',
  inferno: 'На Inferno усиливается засада на узких проходах.',
  mirage: 'На Mirage усиливается контроль середины карты.',
  nuke: 'На Nuke усиливается засада на переходах между этажами.',
  train: 'На Train усиливается обход между линиями вагонов.',
}

export function approachName(value) {
  return approaches.find(([id]) => id === value)?.[1] ?? approaches[0][1]
}

export function presetName(value) {
  return presets.find(([id]) => id === value)?.[1] ?? value
}

export function mapName(value) {
  return maps.find(([id]) => id === value)?.[1] ?? value
}

function TacticPreview({ map, selection }) {
  const [open, setOpen] = useState(false)
  const [opponentPreset, setOpponentPreset] = useState('balanced')
  const [opponentApproach, setOpponentApproach] = useState('standard')
  const [estimate, setEstimate] = useState(null)
  const query = new URLSearchParams({
    map, preset: selection.preset, approach: selection.approach, opponentPreset, opponentApproach,
  }).toString()

  useEffect(() => {
    if (!open) return undefined
    const controller = new AbortController()
    const { signal } = controller
    api(`/tactics/preview?${query}`, { signal }).then(({ chance }) => {
      if (!signal.aborted) setEstimate({ query, chance })
    }).catch((failure) => {
      if (!signal.aborted) setEstimate({ query, error: failure.message })
    })
    return () => controller.abort()
  }, [open, query])

  const current = estimate?.query === query ? estimate : null
  return <details onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>Проверить сочетание тактик</summary>
    <div className="form">
      <div className="field">
        <label htmlFor="opponent-preset">Пресет соперника</label>
        <select id="opponent-preset" value={opponentPreset} onChange={(event) => setOpponentPreset(event.target.value)}>
          {presets.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="opponent-approach">План соперника</label>
        <select id="opponent-approach" value={opponentApproach} onChange={(event) => setOpponentApproach(event.target.value)}>
          {approaches.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select>
      </div>
      {open && <p role={current?.error ? 'alert' : 'status'}>
        {current?.error || (current ? `Шанс выиграть раунд при равной силе: ${current.chance}%` : 'Рассчитываем шанс…')}
      </p>}
    </div>
  </details>
}

function TacticTips({ map, side, selection, guide }) {
  if (!guide) return <p className="muted">{mapTips[map]}</p>
  const preferred = guide.presetPairs[selection.preset]
  const opponent = guide.planCounters[selection.approach]
  const counter = Object.keys(guide.planCounters).find((plan) => guide.planCounters[plan] === selection.approach)
  return <section className="tactic-tips" aria-label="Подсказки по тактике">
    <strong>{mapName(map)} · {side}</strong>
    <ul>
      <li>{mapTips[map]} План «{approachName(guide.mapFocus[map])}» получает +{guide.bonuses.map} п. п.</li>
      <li>К пресету «{presetName(selection.preset)}» подходит «{approachName(preferred)}» (+{guide.bonuses.preset} п. п.). Сам пресет сильнее «{presetName(guide.presetCounters[selection.preset])}».</li>
      {opponent && <li>Выбранный план даёт +{guide.bonuses.counter} п. п. против «{approachName(opponent)}». Его сдерживает «{approachName(counter)}».</li>}
    </ul>
    <p className="muted">Шанс выиграть раунд ограничен {guide.chanceRange[0]}–{guide.chanceRange[1]}%.</p>
  </section>
}

export function Tactics() {
  const [map, setMap] = useState('mirage')
  const [side, setSide] = useState('T')
  const [saved, setSaved] = useState(null)
  const [guide, setGuide] = useState(null)
  const [drafts, setDrafts] = useState({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    api('/tactics/guide', { signal: controller.signal }).then(setGuide).catch(() => {})
    api('/tactics', { signal: controller.signal }).then((values) => {
      setSaved(Object.fromEntries(values.map(({ map, side, preset, approach }) => [`${map}:${side}`, { preset, approach: approach ?? 'standard' }])))
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message)
    })
    return () => controller.abort()
  }, [retry])

  const key = `${map}:${side}`
  const selection = { preset: 'balanced', approach: 'standard', ...saved?.[key], ...drafts[key] }

  function changeTactic(update) {
    setDrafts((previous) => ({ ...previous, [key]: { ...previous[key], ...update } }))
    setNotice('')
  }

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const next = await api('/tactics', { method: 'PUT', body: { map, side, ...selection } })
      setSaved((previous) => ({ ...previous, [key]: next }))
      setNotice('Тактика сохранена')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="view">
      <h1>Тактики</h1>
      <p className="lead">У каждой карты свои настройки для T и CT.</p>
      {!saved && error && <button type="button" onClick={() => setRetry(retry + 1)}>Повторить загрузку</button>}
      {!saved && !error && <p role="status">Загружаем тактики…</p>}
      {saved && <form className="panel form" onSubmit={save}>
        <label className="field">
          Карта
          <select value={map} disabled={saving} onChange={(event) => { setMap(event.target.value); setNotice('') }}>
            {maps.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <fieldset className="side-picker" disabled={saving}>
          <legend>Сторона</legend>
          {['T', 'CT'].map((value) => <label key={value}>
            <input type="radio" name="side" value={value} checked={side === value}
              onChange={() => { setSide(value); setNotice('') }} />
            <span>{value}</span>
          </label>)}
        </fieldset>
        <fieldset disabled={saving}>
          <legend>Пресет</legend>
          <div className="preset-list">
            {presets.map(([value, title, description]) => <label className="preset" key={value}>
              <input type="radio" name="preset" value={value} checked={selection.preset === value}
                onChange={() => changeTactic({ preset: value })} />
              <span><strong>{title}</strong><small>{description}</small></span>
            </label>)}
          </div>
        </fieldset>
        <label className="field">
          Дополнительный план
          <select value={selection.approach} disabled={saving} onChange={(event) => changeTactic({ approach: event.target.value })}>
            {approaches.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <TacticTips map={map} side={side} selection={selection} guide={guide} />
        <TacticPreview map={map} selection={selection} />
        <div className="actions">
          <button className="primary" type="submit" disabled={saving}>{saving ? 'Сохраняем…' : 'Сохранить тактику'}</button>
          {notice && <span role="status">{notice}</span>}
        </div>
      </form>}
      {error && <p role="alert" className="alert">{error}</p>}
    </section>
  )
}
