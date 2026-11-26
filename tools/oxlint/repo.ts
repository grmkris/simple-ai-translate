import { definePlugin, defineRule } from '@oxlint/plugins'
import type { Context } from '@oxlint/plugins'
import {
  noEffectRunOutsideBoundary,
  noTestCodeInSrc,
  noThrowInEffectGen,
  noUnboundedFanout,
  noUnboundedRetry,
} from './effect-invariants.ts'
import { noTautologicalExpect, noTestRetries, noTestSleeps } from './test-invariants.ts'

const ALLOWED_COMMENT =
  /^\s*\*?\s*(?:(?:oxlint|eslint)-(?:disable|enable)(?:-next-line|-line)?(?:\s|$)|@effect-(?:diagnostics(?:-next-line|-line)?|expect-leaking|leakable-service)(?:\s|$)|@ts-(?:expect-error|ignore|nocheck)(?:\s|$)|@vitest-environment\s|@vite-ignore\b|@internal\s*$|[@#]__PURE__\b|v8\s+ignore\b|SAFETY:|expected:)/u
const TRIPLE_SLASH = /^\/\s*<(?:reference|amd-)/u
const LEGAL_HEADER = /\b(?:SPDX-License-Identifier:|Copyright\s+\(c\))/iu

const isAllowedComment = (comment: { readonly type: string; readonly value: string }): boolean => {
  const { type, value } = comment
  if (type === 'Shebang') return true
  if (type === 'Line' && TRIPLE_SLASH.test(value)) return true
  return ALLOWED_COMMENT.test(value) || LEGAL_HEADER.test(value)
}

const noComments = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description:
        'Forbid prose and JSDoc comments; allow only mechanical directives, SAFETY, expected and legal headers.',
    },
    messages: {
      forbidden:
        'Prose and JSDoc comments are forbidden (STANDARDS.md STD-LINT-03). Express intent through names, types, Effect Schemas or tests. Only lint/Effect/TypeScript/bundler directives, SAFETY/expected markers, triple-slash references and legal headers are allowed.',
    },
    schema: [],
  },
  create(context: Context) {
    return {
      Program: (): void => {
        for (const comment of context.sourceCode.getAllComments()) {
          if (isAllowedComment(comment)) continue
          context.report({ messageId: 'forbidden', loc: comment.loc })
        }
      },
    }
  },
})

export default definePlugin({
  meta: { name: 'repo' },
  rules: {
    'no-comments': noComments,
    'no-unbounded-fanout': noUnboundedFanout,
    'no-unbounded-retry': noUnboundedRetry,
    'no-effect-run-outside-boundary': noEffectRunOutsideBoundary,
    'no-test-code-in-src': noTestCodeInSrc,
    'no-throw-in-effect-gen': noThrowInEffectGen,
    'no-test-retries': noTestRetries,
    'no-tautological-expect': noTautologicalExpect,
    'no-test-sleeps': noTestSleeps,
  },
})
