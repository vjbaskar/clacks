import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import c from 'highlight.js/lib/languages/c'
import cpp from 'highlight.js/lib/languages/cpp'
import css from 'highlight.js/lib/languages/css'
import go from 'highlight.js/lib/languages/go'
import groovy from 'highlight.js/lib/languages/groovy'
import java from 'highlight.js/lib/languages/java'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import kotlin from 'highlight.js/lib/languages/kotlin'
import markdown from 'highlight.js/lib/languages/markdown'
import php from 'highlight.js/lib/languages/php'
import python from 'highlight.js/lib/languages/python'
import ruby from 'highlight.js/lib/languages/ruby'
import rust from 'highlight.js/lib/languages/rust'
import sql from 'highlight.js/lib/languages/sql'
import swift from 'highlight.js/lib/languages/swift'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'

hljs.registerLanguage('javascript', javascript)
hljs.registerLanguage('typescript', typescript)
hljs.registerLanguage('python', python)
hljs.registerLanguage('go', go)
hljs.registerLanguage('groovy', groovy)
hljs.registerLanguage('rust', rust)
hljs.registerLanguage('java', java)
hljs.registerLanguage('json', json)
hljs.registerLanguage('markdown', markdown)
hljs.registerLanguage('bash', bash)
hljs.registerLanguage('xml', xml)
hljs.registerLanguage('css', css)
hljs.registerLanguage('yaml', yaml)
hljs.registerLanguage('c', c)
hljs.registerLanguage('cpp', cpp)
hljs.registerLanguage('ruby', ruby)
hljs.registerLanguage('sql', sql)
hljs.registerLanguage('php', php)
hljs.registerLanguage('kotlin', kotlin)
hljs.registerLanguage('swift', swift)

export function highlightLines(source: string, language: string | null): string[] {
  const text = source.replace(/\n$/, '')
  const html = language && hljs.getLanguage(language) ? safeHighlight(text, language) : escapeHtml(text)
  return splitHtmlLines(html)
}

function safeHighlight(source: string, language: string): string {
  try {
    return hljs.highlight(source, { language, ignoreIllegals: true }).value
  } catch {
    return escapeHtml(source)
  }
}

export function escapeHtml(source: string): string {
  return source
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function splitHtmlLines(html: string): string[] {
  const lines: string[] = []
  const stack: string[] = []
  let current = ''
  const pushLine = () => {
    current += [...stack].reverse().map(() => '</span>').join('')
    lines.push(current)
    current = stack.join('')
  }
  for (const part of html.split(/(<\/?span[^>]*>)/)) {
    if (!part) continue
    if (/^<span\b/.test(part)) {
      stack.push(part)
      current += part
    } else if (part.startsWith('</span')) {
      stack.pop()
      current += part
    } else if (part.startsWith('<')) {
      current += part
    } else {
      const chunks = part.split('\n')
      chunks.forEach((chunk, index) => {
        if (index > 0) pushLine()
        current += chunk
      })
    }
  }
  lines.push(current)
  return lines
}
