import { Loader } from '@mantine/core'
import { useIntersection } from '@mantine/hooks'
import { useEffect } from 'react'
import classes from './LoadMore.module.css'

type Props = {
  results: { hasNextPage: boolean; isFetchingNextPage: boolean; isLoading: boolean; fetchNextPage: () => unknown }
}

/** Loads the next page shortly before the end of the list is reached. */
export function LoadMore({ results: { hasNextPage, isFetchingNextPage, isLoading, fetchNextPage } }: Props) {
  const { ref, entry } = useIntersection({ rootMargin: '800px' })
  const isVisible = entry?.isIntersecting ?? false
  useEffect(() => {
    if (isVisible && hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [isVisible, hasNextPage, isFetchingNextPage, fetchNextPage])

  return (
    <div ref={ref} className={classes.end}>
      {(isLoading || isFetchingNextPage) && <Loader size="sm" />}
    </div>
  )
}
