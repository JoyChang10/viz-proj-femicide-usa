export function tealTint(percent: number) {
  return `color-mix(in srgb, var(--teal) ${percent}%, var(--paper))`
}
