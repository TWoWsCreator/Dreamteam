import React, { useState } from 'react'
import { Team } from './team'

import { previewCollection, previewLineup, replacePreviewCard } from './preview-data'

export function CollectionPreview() {
  const [roster, setRoster] = useState(previewLineup)

  async function replacePlayer(command) {
    setRoster(replacePreviewCard(roster, previewCollection, command))
  }

  return <>
    <header><div className="brand"><span aria-hidden="true">D</span>Dreamteam</div></header>
    <main>
      <p className="lead">Предпросмотр. Используются тестовые карточки. Замена действует до обновления страницы.</p>
      <Team players={roster.players} collection={previewCollection} squadVersion={roster.version}
        replacePlayer={replacePlayer} initialSection="collection" />
    </main>
  </>
}
