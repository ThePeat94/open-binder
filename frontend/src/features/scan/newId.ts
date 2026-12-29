let lastId = 0

/** Follows the clock, so it is also greater than every ID that is still stored on the device from an earlier visit. */
export function newId(): number {
  lastId = Math.max(lastId + 1, Date.now())
  return lastId
}
