export function passageContext(source: string, start: number, end: number, path: string): string {
  const lines = source.replace(/\n$/, '').split('\n')
  const selected = lines.slice(start - 1, end).join('\n').slice(0, 7000)
  const from = Math.max(1, start - 16)
  const to = Math.min(lines.length, end + 16)
  const nearby = lines
    .slice(from - 1, to)
    .map((line, index) => `${String(from + index).padStart(4, ' ')}  ${line}`)
    .join('\n')
    .slice(0, 9000)

  return `You are reading a GitHub repository with the user inside Clacks. They selected lines ${start}–${end} of ${path}.

Explain how this code works. Name functions it calls when those calls are visible. Stay on this passage unless they ask to widen out. Do not invent files, functions, or behavior the snippet does not support. If something is ambiguous, say so. Write in plain prose.

Selected lines:
\`\`\`
${selected}
\`\`\`

Surrounding lines, with numbers:
\`\`\`
${nearby}
\`\`\``
}
