import { Schema } from 'effect'

export const SHARE_CODE_REGEX = /^[A-Z2-9]{6}$/u
export const SHARE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export const ShareCode = Schema.String.check(Schema.isPattern(SHARE_CODE_REGEX))
export type ShareCode = typeof ShareCode.Type

export const ShareRole = Schema.Literals(['host', 'peer'])
export type ShareRole = typeof ShareRole.Type

export const ShareCreateRequest = Schema.Struct({
  offer: Schema.String.check(Schema.isNonEmpty(), Schema.isMaxLength(32_000)),
  ice: Schema.Array(Schema.String.check(Schema.isMaxLength(2_048))).check(Schema.isMaxLength(64)),
})
export type ShareCreateRequest = typeof ShareCreateRequest.Type

export const ShareCreateResponse = Schema.Struct({
  code: ShareCode,
})
export type ShareCreateResponse = typeof ShareCreateResponse.Type

export const ShareAnswerRequest = Schema.Struct({
  answer: Schema.String.check(Schema.isNonEmpty(), Schema.isMaxLength(32_000)),
  ice: Schema.Array(Schema.String.check(Schema.isMaxLength(2_048))).check(Schema.isMaxLength(64)),
})
export type ShareAnswerRequest = typeof ShareAnswerRequest.Type

export const ShareIceRequest = Schema.Struct({
  role: ShareRole,
  candidates: Schema.Array(Schema.String.check(Schema.isMaxLength(2_048))).check(Schema.isMaxLength(64)),
})
export type ShareIceRequest = typeof ShareIceRequest.Type

export const ShareRoomState = Schema.Struct({
  offer: Schema.String,
  answer: Schema.NullOr(Schema.String),
  hostIce: Schema.Array(Schema.String),
  peerIce: Schema.Array(Schema.String),
  expiresAt: Schema.Number,
})
export type ShareRoomState = typeof ShareRoomState.Type
