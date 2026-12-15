import React, { useEffect, useState } from 'react'
import { api } from './shared/api'
import { getLaunchInvite, getTelegramLaunch } from './shared/telegram'
import { Lobby } from './features/play/lobby'
import { Packs } from './features/packs/packs'
import { Tactics } from './features/tactics/tactics'
import { Team } from './features/team/team'
import { ConnectedUpgrade } from './features/upgrade/connected'

const menu = [
  ['home', 'Главная', 'home'],
  ['team', 'Команда', 'team'],
  ['play', 'Играть', 'play'],
  ['tactics', 'Тактики', 'tactics'],
  ['packs', 'Паки', 'packs'],
  ['profile', 'Профиль', 'profile'],
]

const iconPaths = {
  home: 'm3 11 9-8 9 8v9H3z M9 20v-6h6v6',
  team: 'M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M22 20v-2a4 4 0 0 0-3-4 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M17 3a4 4 0 0 1 0 8',
  play: 'M8 5v14l12-7z',
  tactics: 'M4 7h16 M4 12h16 M4 17h16 M8 4v6 M15 9v6 M11 14v6',
  packs: 'M3 8l9-5 9 5v8l-9 5-9-5z M3 8l9 5 9-5 M12 13v8',
  profile: 'M20 21v-2a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
}

function Icon({ name }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"
    strokeLinecap="round" strokeLinejoin="round"><path d={iconPaths[name]} /></svg>
}

function Navigation({ current, navigate }) {
  return <nav className="navigation" aria-label="Разделы приложения">
    {menu.map(([value, label, icon]) => <button key={value} type="button"
      aria-current={current === value ? 'page' : undefined} onClick={() => navigate(value)}>
      <Icon name={icon} />
      <span>{label}</span>
    </button>)}
  </nav>
}

function Home({ profile, lobbyId, navigate, openLastResult }) {
  return <>
    <section className="hero">
      <p className="eyebrow">{profile.displayName}</p>
      <h1>Играй с другом</h1>
      <p>Выбери тактику для своей пятёрки и позови друга в лобби.</p>
      <button className="primary" type="button" onClick={() => navigate('play')}>
        {lobbyId ? 'Вернуться в лобби' : 'Играть с другом'}
      </button>
      {profile.lastFinishedLobby && <button type="button" className="last-result" onClick={openLastResult}>Последний итог</button>}
    </section>
    <section className="home-links" aria-label="Команда и тактики">
      <button type="button" onClick={() => navigate('team')}>
        <Icon name="team" /><span><strong>Стартовая пятёрка</strong><small>Роли игроков</small></span>
      </button>
      <button type="button" onClick={() => navigate('tactics')}>
        <Icon name="tactics" /><span><strong>Тактики</strong><small>Пресеты для T и CT</small></span>
      </button>
    </section>
  </>
}

const rememberedLobby = 'dreamteam.current-lobby'

function readRememberedLobby() {
  try {
    return JSON.parse(window.sessionStorage.getItem(rememberedLobby))
  } catch {
    return null
  }
}

function rememberLobby(id, invite) {
  try {
    if (id) window.sessionStorage.setItem(rememberedLobby, JSON.stringify({ id, invite }))
    else window.sessionStorage.removeItem(rememberedLobby)
  } catch {}
}

const upgradeKey = 'dreamteam.card-upgrade'

function savedUpgrade() {
  try {
    return JSON.parse(window.sessionStorage.getItem(upgradeKey))
  } catch {
    return null
  }
}

function rememberUpgrade(selection) {
  try {
    if (selection) window.sessionStorage.setItem(upgradeKey, JSON.stringify(selection))
    else window.sessionStorage.removeItem(upgradeKey)
  } catch {}
}

function withTeamSnapshot(profile, snapshot) {
  if (!profile || snapshot.squadVersion < (profile.squadVersion ?? 0)) return profile
  return { ...profile, ...snapshot }
}

export function App({ initialScreen = 'home' }) {
  const [profile, setProfile] = useState(null)
  const [screen, setScreen] = useState(initialScreen)
  const [upgrade, setUpgrade] = useState(savedUpgrade)
  const [upgradeHint, setUpgradeHint] = useState(false)
  const [tacticsOpened, setTacticsOpened] = useState(false)
  const [lobby, setLobby] = useState(null)
  const [lobbyId, setLobbyId] = useState(null)
  const [error, setError] = useState('')
  const [inviteError, setInviteError] = useState('')
  const [teamError, setTeamError] = useState('')
  const [collectionVisit, setCollectionVisit] = useState(0)
  const [packs, setPacks] = useState(null)
  const [packsError, setPacksError] = useState('')
  const [packsAttempt, setPacksAttempt] = useState(0)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const { initData, invite } = getTelegramLaunch()
    setError('')
    setInviteError('')
    const remembered = readRememberedLobby()

    async function boot() {
      let account
      try {
        account = initData
          ? await api('/session', { method: 'POST', body: { initData }, signal })
          : await api('/me', { signal })
      } catch (failure) {
        if (signal.aborted) return
        setError(failure.status === 401 && !initData
          ? 'Чтобы войти, открой Dreamteam из Telegram.'
          : failure.message)
        return
      }

      let room = null
      const restoreResult = Boolean(account.lastFinishedLobby
        && remembered?.id === account.lastFinishedLobby && remembered.invite === invite)
      if (invite && !account.activeSeries && !restoreResult) {
        try {
          room = await api('/lobbies/join', { method: 'POST', body: { code: invite }, signal })
        } catch (failure) {
          if (!signal.aborted) setInviteError(failure.message)
        }
      }
      if (signal.aborted) return

      const id = account.activeSeries
        ? account.activeLobby
        : (room?.id ?? (restoreResult ? account.lastFinishedLobby : account.activeLobby))
      setProfile(account)
      setLobby(room)
      setLobbyId(id)
      const saved = savedUpgrade()
      if (id || invite) setScreen('play')
      else if (account.collection?.some((card) => card.cardId === saved?.cardId)) {
        setUpgrade(saved)
        setScreen('upgrade')
      }
    }
    boot()
    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    if (!profile) return
    rememberLobby(lobbyId, getLaunchInvite())
  }, [profile, lobbyId])

  useEffect(() => {
    if (lobby?.status === 'finished') {
      setProfile((previous) => (
        previous.lastFinishedLobby === lobby.id ? previous : { ...previous, lastFinishedLobby: lobby.id }
      ))
    }
  }, [lobby])

  useEffect(() => {
    const back = window.Telegram?.WebApp?.BackButton
    if (!back) return undefined
    const goBack = () => {
      if (screen === 'upgrade') {
        rememberUpgrade(null)
        setUpgrade(null)
        setScreen(upgrade?.from ?? 'team')
      } else setScreen('home')
    }
    if (screen !== 'home') back.show()
    else back.hide()
    back.onClick(goBack)
    return () => back.offClick(goBack)
  }, [screen, upgrade])

  const signedIn = Boolean(profile)
  useEffect(() => {
    if (screen !== 'team' || !signedIn) return undefined
    const controller = new AbortController()
    const { signal } = controller
    setTeamError('')
    api('/team', { signal }).then((snapshot) => {
      if (!signal.aborted) setProfile((current) => withTeamSnapshot(current, snapshot))
    }).catch((failure) => {
      if (!signal.aborted) setTeamError(failure.message)
    })
    return () => controller.abort()
  }, [screen, signedIn])

  useEffect(() => {
    if (screen !== 'packs' || !signedIn) return undefined
    const controller = new AbortController()
    const { signal } = controller
    setPacksError('')
    api('/packs', { signal }).then((next) => {
      if (!signal.aborted) setPacks(next)
    }).catch((failure) => {
      if (!signal.aborted) setPacksError(failure.message)
    })
    return () => controller.abort()
  }, [screen, signedIn, packsAttempt])

  async function openPack(command) {
    try {
      const result = await api('/packs/open', { method: 'POST', body: command })
      const catalogue = await api('/packs').catch(() => null)
      setPacks((current) => catalogue ?? { ...current, balances: result.balances, lastResult: result })
      return result
    } catch (failure) {
      if (failure.status >= 400 && failure.status < 500) setPacksAttempt((previous) => previous + 1)
      throw failure
    }
  }

  function showCollection(forUpgrade = false) {
    setUpgradeHint(forUpgrade)
    setCollectionVisit((previous) => previous + 1)
    navigate('team')
  }

  function showUpgrade(cardId) {
    const selection = { cardId, from: screen }
    rememberUpgrade(selection)
    setUpgrade(selection)
    navigate('upgrade')
  }

  function refreshAfterUpgrade() {
    api('/team').then((snapshot) => setProfile((current) => withTeamSnapshot(current, snapshot))).catch(() => {})
    setPacks(null)
  }

  async function replacePlayer({ slot, cardId, expectedVersion }) {
    try {
      const snapshot = await api(`/team/slots/${slot}`, {
        method: 'PUT',
        body: { cardId, expectedVersion },
      })
      setProfile((current) => withTeamSnapshot(current, snapshot))
    } catch (failure) {
      if (failure.status === 409 || failure.status === 0 || failure.status >= 500) {
        const snapshot = await api('/team').catch(() => null)
        if (snapshot) {
          setProfile((current) => withTeamSnapshot(current, snapshot))
          if (snapshot.team.some((card) => card.slot === slot && card.cardId === cardId)) return
        }
      }
      throw failure
    }
  }

  function navigate(next) {
    setInviteError('')
    if (screen === 'upgrade' && next !== 'upgrade') {
      rememberUpgrade(null)
      setUpgrade(null)
    }
    if (next === 'tactics') setTacticsOpened(true)
    setScreen(next)
  }

  function clearLobby(nextScreen) {
    setLobby(null)
    setLobbyId(null)
    setInviteError('')
    setScreen(nextScreen)
  }

  function openLastResult() {
    setLobby(null)
    setLobbyId(profile.lastFinishedLobby)
    setScreen('play')
  }

  return <>
    <header><div className="brand"><span aria-hidden="true">D</span>Dreamteam</div></header>
    <main>
      {!profile && <section className="view welcome">
        <h1>Dreamteam</h1>
        {error
          ? <><p className="lead" role="alert">{error}</p><button type="button" onClick={() => setAttempt(attempt + 1)}>Попробовать снова</button></>
          : <p className="lead" role="status">Входим в игру…</p>}
      </section>}
      {profile && <>
        {error && <p className="alert" role="alert">{error}</p>}
        {screen === 'home' && <Home profile={profile} lobbyId={lobbyId} navigate={navigate} openLastResult={openLastResult} />}
        <div hidden={screen !== 'team'}>
          {teamError && <p className="alert" role="alert">{teamError}</p>}
          <Team key={collectionVisit} initialSection={collectionVisit ? 'collection' : 'lineup'}
            players={profile.team} collection={profile.collection} squadVersion={profile.squadVersion}
            replacePlayer={profile.squadVersion === undefined ? undefined : replacePlayer}
            openUpgrade={showUpgrade} showUpgradeHint={upgradeHint} upgradeHistory={profile.upgradeHistory} />
        </div>
        {screen === 'upgrade' && upgrade && <ConnectedUpgrade key={upgrade.cardId} cardId={upgrade.cardId}
          onBack={() => navigate(upgrade.from ?? 'team')} onChanged={refreshAfterUpgrade} />}
        {screen === 'play' && <>
          {inviteError && <p className="alert" role="alert">{inviteError}</p>}
          <Lobby lobbyId={lobbyId} lobby={lobby} setLobby={setLobby} enter={setLobbyId}
            leave={() => clearLobby('home')} newGame={() => clearLobby('play')} openTeam={() => navigate('team')} />
        </>}
        {tacticsOpened && <div hidden={screen !== 'tactics'}><Tactics /></div>}
        <div hidden={screen !== 'packs'}>
          {packsError && <div className="alert" role="alert">
            <p>{packsError}</p>
            <button type="button" onClick={() => setPacksAttempt((previous) => previous + 1)}>Повторить загрузку</button>
          </div>}
          <Packs offer={packs?.offer} balances={packs?.balances} lastResult={packs?.lastResult}
            onOpen={openPack} onCollection={() => showCollection()} onChooseUpgrade={() => showCollection(true)} />
        </div>
        {screen === 'profile' && <section className="view">
          <h1>Профиль</h1>
          <div className="panel profile"><div className="avatar" aria-hidden="true">{profile.displayName.slice(0, 1)}</div>
            <div><strong>{profile.displayName}</strong><p className="muted">Аккаунт Telegram</p></div>
          </div>
        </section>}
      </>}
    </main>
    {profile && <Navigation current={screen} navigate={navigate} />}
  </>
}
