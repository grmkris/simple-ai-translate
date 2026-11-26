import type { ESTree } from '@oxlint/plugins'

export const isStringLiteral = (node: ESTree.Node): node is ESTree.StringLiteral =>
  node.type === 'Literal' && typeof node.value === 'string'

export const propertyName = (node: ESTree.MemberExpression): string | undefined => {
  if (!node.computed && node.property.type === 'Identifier') return node.property.name
  if (node.computed && isStringLiteral(node.property)) return node.property.value
  return undefined
}
