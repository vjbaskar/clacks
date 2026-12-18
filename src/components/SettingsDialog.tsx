import { useEffect, useState } from 'react'
import { listModels } from '../lib/ollama'
import type { Settings } from '../types'

type SettingsDialogProps = {
  settings: Settings
  onSave: (settings: Settings) => void
  onClose: () => void
}

export function SettingsDialog({ settings, onSave, onClose }: SettingsDialogProps) {
  const [token, setToken] = useState(settings.githubToken)
  const [model, setModel] = useState(settings.model)
  const [models, setModels] = useState<string[]>([])
  const [status, setStatus] = useState('Checking local Ollama…')

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    let cancelled = false
    listModels()
      .then((found) => {
        if (cancelled) return
        setModels(found)
        setStatus(found.length ? 'Ollama is running on this machine.' : 'Ollama is running, but no models are installed.')
        setModel((current) => (found.includes(current) || found.length === 0 ? current : found[0]))
      })
      .catch(() => {
        if (!cancelled) setStatus('Ollama is not reachable. Start it, then reopen Settings. Notes still save without it.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="scrim" onMouseDown={onClose}>
      <div className="dialog" role="dialog" aria-labelledby="settings-title" onMouseDown={(event) => event.stopPropagation()}>
        <header>
          <h2 id="settings-title">Settings</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close settings">×</button>
        </header>
        <label htmlFor="gh-token">GitHub token</label>
        <input
          id="gh-token"
          type="password"
          value={token}
          autoComplete="off"
          placeholder="Paste a token for private repositories"
          onChange={(event) => setToken(event.target.value)}
        />
        <p className="hint">Create one at github.com/settings/tokens with access to read repositories. It stays in this browser.</p>
        <label htmlFor="model">Local model</label>
        <select id="model" value={model} onChange={(event) => setModel(event.target.value)}>
          {!models.includes(model) && <option value={model}>{model}</option>}
          {models.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>
        <p className="hint">{status} Ask AI sends the selected lines to {model} through your local Ollama. Nothing is sent to a hosted chat API.</p>
        <div className="dialog-actions">
          <button type="button" className="text-button" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="primary"
            onClick={() => {
              onSave({ githubToken: token.trim(), model })
              onClose()
            }}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  )
}
