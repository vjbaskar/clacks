export type ChatTurn = {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export async function listModels(): Promise<string[]> {
  const response = await fetch('/ollama/api/tags')
  if (!response.ok) throw new Error('Ollama is not running on this machine.')
  const data = (await response.json()) as { models?: { name: string }[] }
  return (data.models ?? []).map((model) => model.name)
}

export async function streamChat(options: {
  model: string
  messages: ChatTurn[]
  signal?: AbortSignal
  onToken: (chunk: string) => void
}): Promise<void> {
  const response = await fetch('/ollama/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: options.model,
      messages: options.messages,
      stream: true,
      options: { temperature: 0.2 },
    }),
    signal: options.signal,
  })
  if (!response.ok || !response.body) {
    const text = await response.text().catch(() => '')
    throw new Error(text || `Ollama returned ${response.status}. Is the model ${options.model} installed?`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.trim()) continue
      const payload = JSON.parse(line) as { message?: { content?: string }; error?: string }
      if (payload.error) throw new Error(payload.error)
      const token = payload.message?.content ?? ''
      if (token) options.onToken(token)
    }
  }
}
