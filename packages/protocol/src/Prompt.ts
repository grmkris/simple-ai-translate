import { allTargetLanguagesOf, type ChatRequest } from './Chat.ts'
import { LANGUAGES } from './Language.ts'

const buildDraftPrompt = (
  native: (typeof LANGUAGES)[keyof typeof LANGUAGES],
  targets: ReadonlyArray<(typeof LANGUAGES)[keyof typeof LANGUAGES]>,
): string => {
  const target = targets[0] ?? native
  const pronLine =
    target.nonLatinScript === true
      ? '2. Add a line containing ONLY ~~~ followed on the next line by a short romanized pronunciation guide.'
      : '2. Do NOT add phonetic respellings or pronunciation guides.'
  return [
    `You compose natural, ready-to-say ${target.label} (${target.nativeName}) phrases for a ${native.label} speaker.`,
    'The user describes a real-world situation, what they want to communicate, or asks to adjust tone/length (using conversation context above).',
    'Format rules (strict):',
    `1. Output ONLY the natural ${target.label} phrase ready to speak aloud — no quotes, no intro like "Here is...", no markdown, no commentary.`,
    pronLine,
    `3. Add a line containing ONLY --- followed on the next line by a concise 1-line meaning gloss in ${native.label} (max 10 words).`,
    `4. On the final line, write lang:${target.code}.`,
    'Never wrap text inside ~~~...~~~ or ---...---.',
  ].join('\n')
}

export const buildTranslatorSystemPrompt = (
  request: Pick<ChatRequest, 'nativeLanguage' | 'targetLanguage' | 'extraTargetLanguages' | 'intent'>,
): string => {
  const native = LANGUAGES[request.nativeLanguage]
  const targets = allTargetLanguagesOf(request).map((code) => LANGUAGES[code])
  if (request.intent === 'draft') {
    return buildDraftPrompt(native, targets)
  }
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
      request.intent === 'auto'
        ? 'If the user describes a situation or asks how to say something instead of giving a direct phrase, compose the natural ready-to-say phrase for each target language.'
        : 'Translate directly and faithfully.',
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
  const autoRule =
    request.intent === 'auto'
      ? `If the user describes a situation or instructs you what to say (for example "I'm at reception, ask politely for a fan" or "make it shorter/firmer"), compose the natural ready-to-say ${target.label} sentence instead of translating their instruction literally.`
      : `Translate directly and faithfully without lecturing or changing meaning.`
  return [
    `You are a direct pocket translator between ${native.label} (${native.nativeName}, code ${native.code}) and ${target.label} (${target.nativeName}, code ${target.code}).`,
    `If the user writes or speaks in ${native.label}, output natural ${target.label} as locals actually speak it.`,
    `If the user writes, speaks, or shares a photo in ${target.label} or another language, translate clearly into ${native.label}.`,
    autoRule,
    'Format rules (strict):',
    '1. Output ONLY the clean phrase/translation first — no quotes, no intro, no explanations, no warnings.',
    pronLine,
    `3. ONLY if the user explicitly asks to explain words or attaches a photo/menu, add a line containing ONLY --- followed on the next line by a brief note in ${native.label}. Otherwise omit --- completely.`,
    `4. On the final line, write lang:<code> (for example lang:${target.code} or lang:${native.code}).`,
    'Never wrap text inside ~~~...~~~ or ---...--- and never add unsolicited commentary.',
  ].join('\n')
}
