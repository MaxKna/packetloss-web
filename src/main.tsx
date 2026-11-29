import { render } from 'preact'
import './ui/theme.css'
import { loadContent, NoContent } from './kernel/content'
import { Engine } from './kernel/engine'
import { browserKV } from './kernel/store'
import { appVersion } from './kernel/version'
import { App } from './ui/App'
import { Wordmark } from './ui/bits'

const root = document.getElementById('app')!

function Splash({ title, text }: { title?: string; text?: string }) {
  return (
    <div class="splash">
      <Wordmark size={22} />
      {title && <h1 class="h2">{title}</h1>}
      {text && <p class="note" style={{ maxWidth: '360px' }}>{text}</p>}
    </div>
  )
}

async function start() {
  render(<Splash />, root)
  try {
    const content = await loadContent(new URL('content', document.baseURI).href.replace(/\/$/, ''), appVersion)
    const engine = new Engine(content, browserKV())
    render(<App engine={engine} />, root)
  } catch (e) {
    console.error(e)
    render(
      <Splash
        title={e instanceof NoContent ? 'Keine Inhalte' : 'Laden fehlgeschlagen'}
        text={e instanceof NoContent
          ? 'Es wurde kein lesbarer Inhalt gefunden, auch kein Beispielinhalt.'
          : 'Die Inhalte konnten nicht geladen werden. Prüfe die Verbindung und lade die Seite neu.'}
      />,
      root,
    )
  }
}

void start()
