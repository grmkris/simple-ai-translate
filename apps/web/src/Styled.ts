import type { Html as ZyzzHtml } from 'zyzz/runtime'

interface Styleable<Result> {
  class(...tokens: ReadonlyArray<string>): Result
  attr(name: string, value: string): Result
}

export const styled = <Result extends Styleable<Result>>(
  element: Styleable<Result>,
  attributes: ZyzzHtml.Attributes,
): Result => {
  let next = element.class(attributes.class)
  if (attributes.style !== undefined) next = next.attr('style', attributes.style)
  for (const [name, value] of Object.entries(attributes)) {
    if (name.startsWith('data-') && value !== undefined) next = next.attr(name, value)
  }
  return next
}
