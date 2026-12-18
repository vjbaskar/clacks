export const LINE_H = 24
export const RAIL_PAD = 18

export type CardSeed = {
  id: string
  startLine: number
  height: number
}

export type PlacedCard = {
  id: string
  top: number
  ideal: number
}

export function placeCards(cards: CardSeed[], pad: number, lineHeight: number, gap: number): PlacedCard[] {
  const sorted = [...cards].sort((a, b) => a.startLine - b.startLine || (a.id < b.id ? -1 : 1))
  let cursor = pad
  return sorted.map((card) => {
    const ideal = pad + (card.startLine - 1) * lineHeight
    const top = Math.max(ideal, cursor)
    cursor = top + card.height + gap
    return { id: card.id, top, ideal }
  })
}
