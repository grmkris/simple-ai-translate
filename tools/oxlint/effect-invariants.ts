import { defineRule } from '@oxlint/plugins'
import type { Context, ESTree } from '@oxlint/plugins'
import { isStringLiteral, propertyName } from './scope.ts'

type AnyNode = ESTree.Node

const RUN_METHODS = new Set([
  'runPromise',
  'runPromiseExit',
  'runPromiseWith',
  'runSync',
  'runSyncExit',
  'runFork',
  'runCallback',
])

const UNBOUNDED_SCHEDULES = new Set(['exponential', 'spaced', 'fixed', 'forever'])
const BOUND_KEYS = new Set(['times', 'while', 'until'])
const RETRY_METHODS = new Set(['retry', 'retryOrElse'])

const isMemberOf = (node: AnyNode, objectName: string): string | undefined => {
  if (node.type !== 'MemberExpression') return undefined
  if (node.object.type !== 'Identifier' || node.object.name !== objectName) return undefined
  return propertyName(node)
}

const effectOrStreamMethod = (callee: AnyNode): readonly [string | undefined, string | undefined] => [
  isMemberOf(callee, 'Effect'),
  isMemberOf(callee, 'Stream'),
]

const findUnboundedConcurrency = (node: AnyNode): AnyNode | undefined => {
  if (node.type !== 'ObjectExpression') return undefined
  for (const prop of node.properties) {
    if (prop.type !== 'Property' || prop.computed) continue
    if (
      prop.key.type === 'Identifier' &&
      prop.key.name === 'concurrency' &&
      prop.value.type === 'Literal' &&
      prop.value.value === 'unbounded'
    ) {
      return prop
    }
  }
  return undefined
}

const isBareUnboundedSchedule = (node: AnyNode): boolean => {
  if (node.type === 'MemberExpression') return isMemberOf(node, 'Schedule') === 'forever'
  if (node.type !== 'CallExpression') return false
  const scheduleMethod = isMemberOf(node.callee, 'Schedule')
  return scheduleMethod !== undefined && UNBOUNDED_SCHEDULES.has(scheduleMethod)
}

const hasUnboundedRetryOption = (node: AnyNode): boolean => {
  if (node.type !== 'ObjectExpression') return false
  let hasSchedule = false
  let hasBound = false
  for (const prop of node.properties) {
    if (prop.type !== 'Property' || prop.computed || prop.key.type !== 'Identifier') continue
    if (prop.key.name === 'schedule' && isBareUnboundedSchedule(prop.value)) hasSchedule = true
    if (BOUND_KEYS.has(prop.key.name)) hasBound = true
  }
  return hasSchedule && !hasBound
}

export const noUnboundedFanout = defineRule({
  meta: {
    type: 'problem',
    docs: { description: 'Forbid unbounded concurrency on dynamic Effect.forEach, Stream.mapEffect and Effect.all.' },
    messages: {
      unbounded:
        "`concurrency: 'unbounded'` on a dynamic collection can exhaust sockets and connections (STANDARDS.md STD-EFF-01). Pass an explicit positive integer concurrency bound.",
    },
    schema: [],
  },
  create(context: Context) {
    return {
      CallExpression: (node: ESTree.CallExpression): void => {
        const [effectMethod, streamMethod] = effectOrStreamMethod(node.callee)
        if (effectMethod !== 'forEach' && effectMethod !== 'all' && streamMethod !== 'mapEffect') return
        if (effectMethod === 'all') {
          const first = node.arguments[0]
          if (first !== undefined && (first.type === 'ArrayExpression' || first.type === 'ObjectExpression')) return
        }
        for (const arg of node.arguments) {
          const prop = findUnboundedConcurrency(arg)
          if (prop !== undefined) context.report({ messageId: 'unbounded', node: prop })
        }
      },
    }
  },
})

export const noUnboundedRetry = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Forbid unbounded Schedule.exponential/spaced/fixed/forever in Effect.retry or Stream.retry.',
    },
    messages: {
      unbounded:
        'Unbounded retry schedule can loop indefinitely on permanent failures (STANDARDS.md STD-EFF-01). Bound retries with `Schedule.recurs`, `Schedule.upTo`, `times`, `while`, or `until`.',
    },
    schema: [],
  },
  create(context: Context) {
    return {
      CallExpression: (node: ESTree.CallExpression): void => {
        const [effectMethod, streamMethod] = effectOrStreamMethod(node.callee)
        const isRetry =
          (effectMethod !== undefined && RETRY_METHODS.has(effectMethod)) ||
          (streamMethod !== undefined && RETRY_METHODS.has(streamMethod))
        if (!isRetry) return
        for (const arg of node.arguments) {
          if (isBareUnboundedSchedule(arg) || hasUnboundedRetryOption(arg)) {
            context.report({ messageId: 'unbounded', node: arg })
          }
        }
      },
    }
  },
})

export const noEffectRunOutsideBoundary = defineRule({
  meta: {
    type: 'problem',
    docs: { description: 'Forbid Effect.run* outside explicit runtime boundary modules.' },
    messages: {
      boundary:
        '`Effect.{{method}}` executes an Effect outside a declared runtime boundary (STANDARDS.md STD-EFF-01). Compose inside Effect (`yield*`) or route execution through a declared boundary in tools/lint-effect-boundaries.ts.',
    },
    schema: [],
  },
  create(context: Context) {
    return {
      CallExpression: (node: ESTree.CallExpression): void => {
        const method = isMemberOf(node.callee, 'Effect')
        if (method === undefined || !RUN_METHODS.has(method)) return
        context.report({ messageId: 'boundary', data: { method }, node })
      },
    }
  },
})

const TEST_IMPORT_PATTERN =
  /^(?:vitest(?:\/|$)|@vitest\/|@playwright\/|@testing-library\/|msw(?:\/|$)|happy-dom(?:\/|$)|jsdom(?:\/|$))|^\.\.?\/(?:.*\/)?tests?\/|^\.\.?\/.*\.(?:test|spec)\.[cm]?[jt]sx?$/u

const GENERATOR_CONSTRUCTORS = new Set(['gen', 'fn', 'fnUntraced'])
const CURRIED_CONSTRUCTORS = new Set(['fn', 'fnUntraced'])

const isAstNode = (value: unknown): value is AnyNode =>
  typeof value === 'object' && value !== null && 'type' in value && typeof value.type === 'string'

const isEffectGenerator = (fn: ESTree.Function, parent: AnyNode | undefined): boolean => {
  if (fn.type !== 'FunctionExpression' || !fn.generator) return false
  if (parent?.type !== 'CallExpression' || !parent.arguments.includes(fn)) return false
  const direct = isMemberOf(parent.callee, 'Effect')
  if (direct !== undefined) return GENERATOR_CONSTRUCTORS.has(direct)
  if (parent.callee.type === 'CallExpression') {
    const curried = isMemberOf(parent.callee.callee, 'Effect')
    return curried !== undefined && CURRIED_CONSTRUCTORS.has(curried)
  }
  return false
}

const throwsIntoEffectGen = (ancestors: readonly AnyNode[], node: ESTree.ThrowStatement): boolean => {
  let child: AnyNode = node
  for (let i = ancestors.length - 1; i >= 0; i -= 1) {
    const current = ancestors[i]
    if (current === undefined) break
    if (current.type === 'TryStatement' && current.block === child && current.handler !== null) return false
    if (current.type === 'FunctionExpression' || current.type === 'FunctionDeclaration') {
      return isEffectGenerator(current, ancestors[i - 1])
    }
    if (
      current.type === 'ArrowFunctionExpression' ||
      current.type === 'StaticBlock' ||
      current.type === 'PropertyDefinition'
    ) {
      return false
    }
    child = current
  }
  return false
}

export const noThrowInEffectGen = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Forbid throw statements directly inside Effect.gen, Effect.fn or Effect.fnUntraced generators.',
    },
    messages: {
      throwInGen:
        'A raw `throw` inside `Effect.gen`/`Effect.fn` creates an untyped defect instead of a typed failure (STANDARDS.md STD-EFF-01). Use `return yield* Effect.fail(...)` or `return yield* new MyTaggedError(...)`.',
    },
    schema: [],
  },
  create(context: Context) {
    return {
      ThrowStatement: (node: ESTree.ThrowStatement): void => {
        if (throwsIntoEffectGen(context.sourceCode.getAncestors(node).filter(isAstNode), node)) {
          context.report({ messageId: 'throwInGen', node })
        }
      },
    }
  },
})

export const noTestCodeInSrc = defineRule({
  meta: {
    type: 'problem',
    docs: { description: 'Forbid test libraries and test-file imports inside production src/ modules.' },
    messages: {
      testImport:
        'Production source module must not import test library or test file `{{specifier}}` (STANDARDS.md STD-TEST-01). Keep test helpers under test/.',
    },
    schema: [],
  },
  create(context: Context) {
    const checkSpecifier = (node: AnyNode, value: string): void => {
      if (TEST_IMPORT_PATTERN.test(value)) {
        context.report({ messageId: 'testImport', data: { specifier: value }, node })
      }
    }
    return {
      ImportDeclaration: (node: ESTree.ImportDeclaration): void => {
        if (isStringLiteral(node.source)) checkSpecifier(node.source, node.source.value)
      },
      ExportNamedDeclaration: (node: ESTree.ExportNamedDeclaration): void => {
        if (node.source != null && isStringLiteral(node.source)) checkSpecifier(node.source, node.source.value)
      },
      ExportAllDeclaration: (node: ESTree.ExportAllDeclaration): void => {
        if (isStringLiteral(node.source)) checkSpecifier(node.source, node.source.value)
      },
      ImportExpression: (node: ESTree.ImportExpression): void => {
        if (isStringLiteral(node.source)) checkSpecifier(node.source, node.source.value)
      },
    }
  },
})
