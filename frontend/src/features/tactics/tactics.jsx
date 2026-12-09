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

export function Tactics() {
  const [map, setMap] = useState('mirage')
  const [side, setSide] = useState('T')
  const [saved, setSaved] = useState(null)
  const [drafts, setDrafts] = useState({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setError('')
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
        <p className="muted">{mapTips[map]}</p>
        <details>
          <summary>Как планы влияют на раунд</summary>
          <p>Контроль зоны сдерживает обход, обход раскрывает засаду, засада ловит игроков при попытке контроля.</p>
          <p>Контроль сочетается с «Балансом», обход — с «Быстрым темпом», засада — с «Выжиданием». Шанс победы в раунде остаётся в пределах 40–60%.</p>
        </details>
        <div className="actions">
          <button className="primary" type="submit" disabled={saving}>{saving ? 'Сохраняем…' : 'Сохранить тактику'}</button>
          {notice && <span role="status">{notice}</span>}
        </div>
      </form>}
      {error && <p role="alert" className="alert">{error}</p>}
    </section>
  )
}
