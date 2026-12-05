import {Text} from '@sanity/ui'
import {Tooltip} from '@sanity/ui/tooltip'
import type React from 'react'
import {useEffect, useState} from 'react'

/** Whether the element, or any part inside it, is cut off (`text-overflow: ellipsis`). */
function isTruncated(element: HTMLElement): boolean {
  return [element, ...element.querySelectorAll<HTMLElement>('*')].some(
    (node) => node.scrollWidth > node.clientWidth + 1,
  )
}

/**
 * One line of text that shows its full text in a Studio tooltip, only when it's cut off. The
 * tooltip renders in a portal, so a card or dropdown around it can't clip it.
 */
export function TruncatedText({
  children,
  style,
  tooltip,
}: {
  children: React.ReactNode
  style?: React.CSSProperties
  /** The full text */
  tooltip: React.ReactNode
}) {
  const [element, setElement] = useState<HTMLSpanElement | null>(null)
  const [truncated, setTruncated] = useState(false)

  useEffect(() => {
    if (!element) return undefined
    const measure = () => setTruncated(isTruncated(element))
    measure()
    // Re-measure when the field resizes or the text loads in (titles arrive after first render)
    const resizeObserver = new ResizeObserver(measure)
    resizeObserver.observe(element)
    const mutationObserver = new MutationObserver(measure)
    mutationObserver.observe(element, {characterData: true, childList: true, subtree: true})
    return () => {
      resizeObserver.disconnect()
      mutationObserver.disconnect()
    }
  }, [element])

  return (
    <Tooltip
      animate
      content={
        <Text size={1} weight="medium">
          {tooltip}
        </Text>
      }
      disabled={!truncated}
      placement="bottom-start"
      portal
    >
      <span ref={setElement} style={style}>
        {children}
      </span>
    </Tooltip>
  )
}

const NO_WRAP: React.CSSProperties = {whiteSpace: 'nowrap'}

/** A path such as `Page › Section › #slug` for a tooltip: it wraps between parts, not inside them. */
export function TooltipPath({parts}: {parts: (string | null | undefined)[]}) {
  const shown = parts.filter((part): part is string => Boolean(part))
  return (
    <>
      {shown.map((part, index) => (
        // A fixed, positional path whose parts can repeat (a page and its section named the same)
        // oxlint-disable-next-line react/no-array-index-key
        <span key={index}>
          {index > 0 ? ' › ' : null}
          <span style={NO_WRAP}>{part}</span>
        </span>
      ))}
    </>
  )
}
