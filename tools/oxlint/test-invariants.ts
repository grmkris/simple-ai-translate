import { defineRule } from '@oxlint/plugins'
import type { Context, ESTree } from '@oxlint/plugins'
import { propertyName } from './scope.ts'

type AnyNode = ESTree.Node

const TEST_ROOTS = new Set(['it', 'test', 'describe'])
const RETRY_HELPERS = new Set(['vi', 'jest'])
const EQUALITY_MATCHERS = new Set(['toBe', 'toEqual', 'toStrictEqual'])
const SLEEP_GLOBALS = new Set(['setTimeout', 'setInterval'])
const SLEEP_MEMBERS = new Set(['Effect', 'Bun', 'globalThis', 'window'])

const rootCalleeName = (node: AnyNode): string | undefined => {
  if (node.type === 'Identifier') return node.name
  if (node.type === 'MemberExpression') return rootCalleeName(node.object)
  if (node.type === 'CallExpression') return rootCalleeName(node.callee)
  return undefined
}

const isNonFalseRetryValue = (node: AnyNode): boolean =>
  node.type !== 'Literal' || (node.value !== false && node.value !== 0 && node.value !== null)

const findRetryProperty = (arg: AnyNode): AnyNode | undefined => {
  if (arg.type !== 'ObjectExpression') return undefined
  for (const prop of arg.properties) {
    if (prop.type !== 'Property' || prop.computed) continue
    if (prop.key.type === 'Identifier' && prop.key.name === 'retry' && isNonFalseRetryValue(prop.value)) return prop
  }
  return undefined
}

const isConstantLiteral = (node: AnyNode): boolean => {
  if (node.type === 'Literal') return true
  if (node.type === 'UnaryExpression' && (node.operator === '-' || node.operator === '!' || node.operator === '+'))
    return isConstantLiteral(node.argument)
  return node.type === 'TemplateLiteral' && node.expressions.length === 0
}

const isTautologicalMatcher = (matcher: string, subject: AnyNode, expected: AnyNode | undefined): boolean => {
  if (EQUALITY_MATCHERS.has(matcher)) return expected !== undefined && isConstantLiteral(expected)
  if (subject.type !== 'Literal') return false
  return (matcher === 'toBeTruthy' && subject.value === true) || (matcher === 'toBeFalsy' && subject.value === false)
}

export const noTestRetries = defineRule({
  meta: {
    type: 'problem',
    docs: { description: 'Forbid Vitest retry options and retryTimes that mask flaky tests.' },
    messages: {
      retryOption:
        'Test-level `retry` masks flakes (STANDARDS.md STD-TEST-01). Fix the nondeterminism with TestClock or bounded observable waits instead of retrying.',
      retryTimes:
        '`{{callee}}` masks flakes (STANDARDS.md STD-TEST-01). Remove retryTimes and fix the nondeterminism directly.',
    },
    schema: [],
  },
  create(context: Context) {
    return {
      CallExpression: (node: ESTree.CallExpression): void => {
        if (node.callee.type === 'MemberExpression') {
          const method = propertyName(node.callee)
          const receiver = node.callee.object
          if (method === 'retryTimes' && receiver.type === 'Identifier' && RETRY_HELPERS.has(receiver.name)) {
            context.report({
              messageId: 'retryTimes',
              data: { callee: `${receiver.name}.retryTimes` },
              node,
            })
            return
          }
        }
        const root = rootCalleeName(node.callee)
        if (root === undefined || !TEST_ROOTS.has(root)) return
        for (const arg of node.arguments) {
          const prop = findRetryProperty(arg)
          if (prop !== undefined) context.report({ messageId: 'retryOption', node: prop })
        }
      },
    }
  },
})

export const noTautologicalExpect = defineRule({
  meta: {
    type: 'problem',
    docs: { description: 'Forbid literal-to-literal or constant-boolean assertions in tests.' },
    messages: {
      tautology:
        'This assertion compares constants and cannot fail on regressions (STANDARDS.md STD-TEST-01). Assert on observable output or state produced by the code under test.',
    },
    schema: [],
  },
  create(context: Context) {
    return {
      CallExpression: (node: ESTree.CallExpression): void => {
        if (node.callee.type !== 'MemberExpression') return
        const matcher = propertyName(node.callee)
        const target = node.callee.object
        if (
          matcher === undefined ||
          target.type !== 'CallExpression' ||
          target.callee.type !== 'Identifier' ||
          target.callee.name !== 'expect'
        ) {
          return
        }
        const subject = target.arguments[0]
        if (subject === undefined || !isConstantLiteral(subject)) return
        if (isTautologicalMatcher(matcher, subject, node.arguments[0])) context.report({ messageId: 'tautology', node })
      },
    }
  },
})

const sleepCalleeName = (callee: AnyNode): string | undefined => {
  if (callee.type === 'Identifier' && SLEEP_GLOBALS.has(callee.name)) return callee.name
  if (callee.type !== 'MemberExpression' || callee.object.type !== 'Identifier') return undefined
  if (!SLEEP_MEMBERS.has(callee.object.name)) return undefined
  const prop = propertyName(callee)
  if ((callee.object.name === 'Effect' || callee.object.name === 'Bun') && prop === 'sleep')
    return `${callee.object.name}.sleep`
  if (
    (callee.object.name === 'globalThis' || callee.object.name === 'window') &&
    prop !== undefined &&
    SLEEP_GLOBALS.has(prop)
  )
    return `${callee.object.name}.${prop}`
  return undefined
}

export const noTestSleeps = defineRule({
  meta: {
    type: 'problem',
    docs: { description: 'Forbid fixed real-time sleeps (setTimeout, setInterval, Effect.sleep, Bun.sleep) in tests.' },
    messages: {
      sleep:
        '`{{callee}}` introduces real-time delay or flakiness in tests (STANDARDS.md STD-TEST-01). Use Effect `TestClock`, `vi.useFakeTimers()`, or bounded observable waits (`vi.waitFor`) instead.',
    },
    schema: [],
  },
  create(context: Context) {
    return {
      CallExpression: (node: ESTree.CallExpression): void => {
        const name = sleepCalleeName(node.callee)
        if (name !== undefined) context.report({ messageId: 'sleep', data: { callee: name }, node })
      },
    }
  },
})
