// The shape of a BCP 47 tag, without checking its subtags against the registry.
const LANGUAGE_TAG = /^[A-Za-z]{1,8}(?:-[A-Za-z0-9]{1,8})*$/

/** Whether `value` has the shape of a single BCP 47 language tag, e.g. `en` or `pt-BR`. */
export function isLanguageTag(value: string): boolean {
  return LANGUAGE_TAG.test(value)
}
