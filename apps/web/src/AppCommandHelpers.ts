import { Command, Component } from '@effect/ui'
import { LANGUAGES, type LanguageCode } from '@simple-ai-translate/protocol'
import {
  DownloadOfflinePack,
  ReleaseHoldVoice,
  RemoveOfflinePack,
  SaveHistory,
  SpeakTranslation,
  StartHoldVoice,
} from './AppCommands.ts'
import { AppMessage, type AppModel, type OfflinePackKind } from './AppModel.ts'
import { toPersistedSession } from './AppReducers.ts'

export const speakCommand = (messageId: string, text: string, language: LanguageCode) =>
  SpeakTranslation.make({ messageId, text, language }).pipe(
    Command.match({
      onSuccess: () => AppMessage.CompletedSpeak({ messageId }),
      onFailure: (error) => AppMessage.FailedSpeak({ reason: error.reason }),
    }),
  )

export const failModel = (error: { readonly reason: string }) => AppMessage.FailedModelAction({ reason: error.reason })

export const saveHistoryCommand = (model: AppModel) => SaveHistory.make({ session: toPersistedSession(model) })

export const startVoiceCommand = (language: LanguageCode) => {
  const { bcp47, whisperLanguage } = LANGUAGES[language]
  return StartHoldVoice.make({ bcp47, whisperLanguage }).pipe(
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
