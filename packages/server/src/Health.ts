import { Effect, Schema } from 'effect'

export const HealthStatus = Schema.Struct({
  ok: Schema.Literal(true),
  service: Schema.Literal('simple-ai-translate'),
})
export type HealthStatus = typeof HealthStatus.Type

export const checkHealth: Effect.Effect<HealthStatus> = Effect.succeed({
  ok: true,
  service: 'simple-ai-translate',
})
