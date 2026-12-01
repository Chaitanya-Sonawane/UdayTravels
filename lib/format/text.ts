/**
 * Formats user-entered information (e.g. passenger/customer names) so each word
 * starts with a capital first letter followed by lowercase letters, while
 * preserving whitespace during active typing.
 */
export function formatTitleCaseWhileTyping(input: string): string {
  return String(input || '').replace(/\S+/g, (word) =>
    word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
  )
}

/**
 * Formats and normalizes completed text input to clean Title Case.
 */
export function formatTitleCaseClean(input: string): string {
  return formatTitleCaseWhileTyping(input).trim().replace(/\s+/g, ' ')
}
