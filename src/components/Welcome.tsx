type WelcomeProps = {
  value: string
  loading: boolean
  error: string | null
  onChange: (value: string) => void
  onSubmit: (value: string) => void
  onLibrary: () => void
  onSettings: () => void
}

const SAMPLES = [
  { label: 'motdotla/dotenv', value: 'https://github.com/motdotla/dotenv' },
  { label: 'pallets/markupsafe', value: 'https://github.com/pallets/markupsafe' },
]

export function Welcome({ value, loading, error, onChange, onSubmit, onLibrary, onSettings }: WelcomeProps) {
  return (
    <main className="welcome">
      <section className="welcome-copy">
        <div className="welcome-mark">
          <img src="/clack.png" alt="A clacks tower on a hill at dusk" />
          <div>
            <p className="eyebrow">Repository reader</p>
            <h1>Clacks</h1>
          </div>
        </div>
        <p className="clacks-line">
          Open a GitHub repository, follow how its functions call each other, and write in the margin
          the way you would in a shared document. Each note can stay a comment, or become a chat with
          a local model about that exact passage.
        </p>
        <p className="lede">
          Clacks is a high-speed semaphore communications network in the Discworld, a set of towers in tandem to relay messages. The notes column takes that name: a comment is a message relayed beside the code.
        </p>
        <p className="hint">Public repositories open as they are. For a private one, paste a token in Settings.</p>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            onSubmit(value)
          }}
        >
          <label htmlFor="repo-url">GitHub repository</label>
          <div className="url-row">
            <input
              id="repo-url"
              value={value}
              placeholder="https://github.com/owner/repository"
              spellCheck={false}
              autoFocus
              onChange={(event) => onChange(event.target.value)}
            />
            <button className="primary" type="submit" disabled={loading || !value.trim()}>
              {loading ? 'Opening…' : 'Open'}
            </button>
          </div>
          {error && <p className="form-error">{error}</p>}
        </form>
        <div className="samples">
          <button type="button" onClick={onSettings}>Settings</button>
          <button type="button" onClick={onLibrary}>Load existing</button>
          <span>Try</span>
          {SAMPLES.map((sample) => (
            <button key={sample.value} type="button" onClick={() => onSubmit(sample.value)} disabled={loading}>
              {sample.label}
            </button>
          ))}
        </div>
        <p className="copyright">© 2026 Vijaya Baskar</p>
      </section>
      <section className="welcome-preview" aria-hidden="true">
        <div className="preview-top">
          <span>dotenv</span>
          <em>Flowchart</em>
          <em className="is-on">Code</em>
        </div>
        <div className="preview-body">
          <div className="preview-code">
            <p><i>12</i>function parse(src) {'{'}</p>
            <p><i>13</i>  const parsed = parseLine(src)</p>
            <p className="is-hot"><i>14</i>  return expand(parsed)</p>
            <p><i>15</i>{'}'}</p>
          </div>
          <div className="preview-rail">
            <div className="preview-card">
              <strong>Lines 14–14</strong>
              <div>
                <b>Comment</b>
                <b className="ghost">Ask AI</b>
              </div>
              <span>expand walks the parsed pairs and fills in the referenced values.</span>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
