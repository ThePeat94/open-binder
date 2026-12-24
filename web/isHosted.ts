/** At home the app has no domain, only `localhost`, an address in the network or a name like `my-mac.local`. */
export const isHomeName = (hostname: string) => /^(localhost|[\d.]+|\[[\da-f:]+\]|.+\.local)$/i.test(hostname)

export const isHosted = !isHomeName(globalThis.location?.hostname ?? 'localhost')
