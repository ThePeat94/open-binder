/** The List puts the code of the original set in front (M11-120), while some promos start with a year (2020-3). */
const NUMBER = `CAST(ltrim(lower(
  iif(collector_number GLOB '*[A-Z]*-*', substr(collector_number, instr(collector_number, '-') + 1), collector_number)
), 'abcdefghijklmnopqrstuvwxyz') AS INTEGER)`

/** Newest set first. Some sets got cards on several days, so their first day counts for all of them. */
export function numberOrder(desc: boolean): string {
  const direction = desc ? 'DESC' : 'ASC'
  return `min(cards.released_at) OVER (PARTITION BY cards.set_code) DESC, cards.set_code,
    ${NUMBER} ${direction}, length(collector_number) ${direction}, collector_number ${direction}`
}
