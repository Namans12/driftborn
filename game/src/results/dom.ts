type Child = Node | string | null | false | undefined

/** Builds an element. Text always goes in as text, never as HTML, since sessions can come from a file. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, attributes: Record<string, string> = {}, ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
  node.append(...children.filter((c): c is Node | string => !!c))
  return node
}

export function svg(tag: string, attributes: Record<string, string | number>, text?: string): SVGElement {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value))
  if (text !== undefined) node.textContent = text
  return node
}

/** Draws now and again whenever the available width changes. */
export function atWidth(box: HTMLElement, draw: (width: number) => void): void {
  let last = 0
  new ResizeObserver(([entry]) => {
    const width = Math.floor(entry.contentRect.width)
    if (width && width !== last) draw((last = width))
  }).observe(box)
}

export const signed = (v: number, digits = 2) => {
  const text = Math.abs(v).toFixed(digits)
  return Number(text) === 0 ? text : (v < 0 ? '−' : '+') + text
}
