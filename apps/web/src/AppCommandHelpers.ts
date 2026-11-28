import { Command, Component } from '@effect/ui'
import { LANGUAGES, type LanguageCode } from '@simple-ai-translate/protocol'
import { Effect, Match, Schema } from 'effect'
import {
  DownloadOfflinePack,
  DownloadVoicePack,
  PrimeLocalAi,
  ReleaseHoldVoice,
  RemoveOfflinePack,
  RemoveVoicePack,
  SaveHistory,
  SpeakTranslation,
  StartHoldVoice,
} from './AppCommands.ts'
import { AppMessage, type AppModel, type OfflinePackKind } from './AppModel.ts'
import { toPersistedSession } from './AppReducers.ts'
import { prepareFileAttachment } from './chat/ImageAttachment.ts'

export const PrepareAttachment = Command.make(
  'PrepareAttachment',
  { args: { file: Schema.instanceOf(File) }, mode: 'concurrent' },
  ({ file }) =>
    prepareFileAttachment(file).pipe(
      Effect.match({
        onSuccess: (prepared) =>
          Match.value(prepared).pipe(
            Match.tag('Image', ({ image }) => AppMessage.AttachedImage({ image })),
            Match.tag('Text', ({ name, text }) => AppMessage.AttachedTextFile({ name, text })),
            Match.exhaustive,
          ),
        onFailure: (error) => AppMessage.FailedAttachImage({ reason: error.reason }),
      }),
    ),
)

export const speakCommand = (messageId: string, text: string, language: LanguageCode) =>
  SpeakTranslation.make({ messageId, text, language }).pipe(
    Command.match({
      onSuccess: (engine) => AppMessage.CompletedSpeak({ messageId, language, engine }),
      onFailure: (error) => AppMessage.FailedSpeak({ reason: error.reason }),
    }),
  )

export const failModel = (error: { readonly reason: string }) => AppMessage.FailedModelAction({ reason: error.reason })

export const primeIfReady = (
  nativeLanguage: LanguageCode,
  targetLanguage: LanguageCode,
  extraTargetLanguages: ReadonlyArray<LanguageCode>,
) => PrimeLocalAi.make({ nativeLanguage, targetLanguage, extraTargetLanguages: [...extraTargetLanguages] })

export const saveHistoryCommand = (model: AppModel) => SaveHistory.make({ session: toPersistedSession(model) })

export const saveAndPrimeCommands = (model: AppModel) =>
  model.localAiStatus === 'ready'
    ? [saveHistoryCommand(model), primeIfReady(model.nativeLanguage, model.targetLanguage, model.extraTargetLanguages)]
    : [saveHistoryCommand(model)]

export const startVoiceCommand = (language: LanguageCode) => {
  const { bcp47, label: languageLabel, whisperLanguage } = LANGUAGES[language]
  return StartHoldVoice.make({ bcp47, languageLabel, whisperLanguage }).pipe(
    Command.match({
      onSuccess: () => Component.noop,
      onFailure: (error) => AppMessage.FailedVoiceInput({ reason: error.reason }),
    }),
  )
}

export const releaseVoiceCommand = () =>
  ReleaseHoldVoice.make({}).pipe(
    Command.match({
      onSuccess: ({ transcript, engine }) => AppMessage.CompletedVoiceTranscription({ transcript, engine }),
      onFailure: (error) => AppMessage.FailedVoiceInput({ reason: error.reason }),
    }),
  )

export const downloadVoiceCommand = (language: LanguageCode) =>
  DownloadVoicePack.make({ language }).pipe(
    Command.match({
      onSuccess: (code) => AppMessage.CompletedDownloadVoice({ language: code }),
      onFailure: failModel,
    }),
  )

export const removeVoiceCommand = (language: LanguageCode) =>
  RemoveVoicePack.make({ language }).pipe(
    Command.match({
      onSuccess: (code) => AppMessage.CompletedRemoveVoice({ language: code }),
      onFailure: failModel,
    }),
  )

export const downloadPackCommand = (pack: OfflinePackKind) =>
  DownloadOfflinePack.make({ pack }).pipe(
    Command.match({
      onSuccess: (done) => AppMessage.CompletedDownloadPack({ pack: done }),
      onFailure: failModel,
    }),
  )

export const removePackCommand = (pack: OfflinePackKind) =>
  RemoveOfflinePack.make({ pack }).pipe(
    Command.match({
      onSuccess: (done) => AppMessage.CompletedRemovePack({ pack: done }),
      onFailure: failModel,
    }),
  )
