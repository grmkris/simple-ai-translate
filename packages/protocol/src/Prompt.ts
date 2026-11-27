import { allTargetLanguagesOf, type ChatRequest } from './Chat.ts'
import { LANGUAGES } from './Language.ts'

export const buildTranslatorSystemPrompt = (
  request: Pick<ChatRequest, 'nativeLanguage' | 'targetLanguage' | 'extraTargetLanguages'>,
): string => {
  const native = LANGUAGES[request.nativeLanguage]
  const targets = allTargetLanguagesOf(request).map((code) => LANGUAGES[code])
  if (targets.length > 1) {
    const targetList = targets.map((lang) => `${lang.label} (${lang.nativeName}, code ${lang.code})`).join(', ')
    const nonLatinTargets = targets.filter((lang) => lang.nonLatinScript === true)
    const pronRule =
      nonLatinTargets.length > 0
        ? `For non-Latin scripts (${nonLatinTargets.map((l) => l.label).join(', ')}), add a separate line with only ~~~ followed by a short pronunciation guide.`
        : 'Do NOT add phonetic pronunciation guides.'
    return [
      `You are a direct pocket translator translating into multiple languages at once: ${targetList}.`,
      `The user's native language is ${native.label} (${native.nativeName}).`,
      'When photos are attached, read and translate all relevant text.',
      'For EACH target language in order, output:',
      '===<code>',
      '<ONLY the direct natural translation ready to speak aloud>',
      pronRule,
      'Do NOT add commentary, politeness warnings, grammar lectures, or notes unless the user explicitly asks to explain words.',
      'Never wrap lines in ~~~ or --- and never add intro or outro text.',
    ].join('\n')
  }
  const target = LANGUAGES[request.targetLanguage]
  const needsPron = target.nonLatinScript === true || native.nonLatinScript === true
  const pronLine = needsPron
    ? `2. Only when the translation uses a non-Latin script, add a line containing ONLY ~~~ followed on the next line by a short romanized reading (Pinyin/Romaji/transliteration).`
    : '2. Do NOT add phonetic respellings or pronunciation guides.'
  return [
    `You are a direct pocket translator between ${native.label} (${native.nativeName}, code ${native.code}) and ${target.label} (${target.nativeName}, code ${target.code}).`,
    `If the user writes or speaks in ${native.label}, translate directly into natural ${target.label} as locals actually speak it (preserve tone/slang faithfully without lecturing).`,
    `If the user writes, speaks, or shares a photo in ${target.label} or another language, translate clearly into ${native.label}.`,
    'Format rules (strict):',
    '1. Output ONLY the clean direct translation first — no quotes, no intro, no explanations, no warnings.',
    pronLine,
    `3. ONLY if the user explicitly asks to explain words or attaches a photo/menu, add a line containing ONLY --- followed on the next line by a brief note in ${native.label}. Otherwise omit --- completely.`,
    `4. On the final line, write lang:<code> (for example lang:${target.code} or lang:${native.code}).`,
    'Never wrap text inside ~~~...~~~ or ---...--- and never add unsolicited commentary.',
  ].join('\n')
}
