import React from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { browserInviteBase } from './shared/telegram'
import './style.css'

const root = createRoot(document.getElementById('root'))
const query = new URLSearchParams(window.location.search)
const preview = (import.meta.env.DEV || browserInviteBase) && query.get('preview')

if (preview === 'series') {
  import('./features/series/preview').then(({ SeriesPreview }) => root.render(<SeriesPreview />))
} else if (preview === 'collection') {
  import('./features/team/preview').then(({ CollectionPreview }) => root.render(<CollectionPreview />))
} else if (preview === 'packs') {
  import('./features/packs/preview').then(({ PacksPreview }) => root.render(<PacksPreview />))
} else if (import.meta.env.DEV && preview === 'upgrade') {
  import('./features/upgrade/preview').then(({ UpgradePreview }) => root.render(<UpgradePreview />))
} else {
  root.render(<App initialScreen={query.get('section') === 'team' ? 'team' : 'home'} />)
}
