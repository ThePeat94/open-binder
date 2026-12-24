/** The List puts the code of the original set in front (M11-120), while some promos start with a year (2020-3). */
export const NUMBER = `CAST(ltrim(lower(
  iif(collector_number GLOB '*[A-Z]*-*', substr(collector_number, instr(collector_number, '-') + 1), collector_number)
), 'abcdefghijklmnopqrstuvwxyz') AS INTEGER)`

/** Newest set first. Needs the view `set_days`, because some sets got cards on several days. */
export function numberOrder(desc: boolean): string {
  const direction = desc ? 'DESC' : 'ASC'
  return `set_day DESC, set_code,
    ${NUMBER} ${direction}, length(collector_number) ${direction}, collector_number ${direction}`
}
