export type ArtworkStatus = {
  state: 'idle' | 'running' | 'failed'
  percent: number
  error: string | null
  artworks: number
  hashed: number
  /** Pictures that could not be loaded in the last run. The next run tries them again. */
  skipped: number
  /** The card data is from before the scanner existed and has to be loaded once more. */
  needsCardData: boolean
}
