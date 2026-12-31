export type TicketTitleVariant = 'classic' | 'vhs' | 'premiere' | 'cinematic' | 'sleeve'

/**
 * Returns responsive font-size and leading classes scaled to title length
 * so long movie titles stay fully legible without harsh ellipsis truncation
 * or overflowing their ticket frame.
 */
export function getAdaptiveTicketTitleClass(
  title: string,
  variant: TicketTitleVariant
): string {
  const len = (title || '').trim().length

  if (variant === 'classic') {
    if (len <= 14) return 'text-[26px] sm:text-[32px] leading-[0.95]'
    if (len <= 26) return 'text-[22px] sm:text-[26px] leading-[0.98]'
    if (len <= 42) return 'text-[18px] sm:text-[21px] leading-[1.03]'
    return 'text-[15px] sm:text-[17px] leading-[1.08]'
  }

  if (variant === 'vhs') {
    if (len <= 14) return 'text-[25px] sm:text-[33px] leading-[0.94]'
    if (len <= 26) return 'text-[21px] sm:text-[26px] leading-[0.98]'
    if (len <= 42) return 'text-[17px] sm:text-[21px] leading-[1.03]'
    return 'text-[14px] sm:text-[17px] leading-[1.08]'
  }

  if (variant === 'premiere') {
    if (len <= 14) return 'text-[30px] sm:text-[38px] leading-[0.93]'
    if (len <= 26) return 'text-[24px] sm:text-[31px] leading-[0.96]'
    if (len <= 42) return 'text-[19px] sm:text-[24px] leading-[1.02]'
    return 'text-[16px] sm:text-[19px] leading-[1.07]'
  }

  if (variant === 'cinematic') {
    if (len <= 16) return 'text-[28px] sm:text-[36px] leading-[0.94]'
    if (len <= 28) return 'text-[23px] sm:text-[29px] leading-[0.98]'
    if (len <= 44) return 'text-[19px] sm:text-[23px] leading-[1.03]'
    return 'text-[16px] sm:text-[18px] leading-[1.08]'
  }

  // Sleeve caption beneath ticket in the fixed-height Gallery pouch
  if (len <= 18) return 'text-[28px] sm:text-[32px] leading-[0.98]'
  if (len <= 32) return 'text-[23px] sm:text-[26px] leading-[1.02]'
  if (len <= 50) return 'text-[19px] sm:text-[21px] leading-[1.06]'
  return 'text-[16px] sm:text-[18px] leading-[1.1]'
}
