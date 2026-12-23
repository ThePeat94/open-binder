import { type ComponentProps, lazy, Suspense } from 'react'

const PriceChart = lazy(async () => ({ default: (await import('./PriceChart.tsx')).PriceChart }))

export function LazyPriceChart(props: ComponentProps<typeof PriceChart>) {
  return (
    <Suspense fallback={<div style={{ height: props.height ?? 200 }} />}>
      <PriceChart {...props} />
    </Suspense>
  )
}
