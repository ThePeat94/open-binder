import classes from './Labels.module.css'

export function Labels({ labels }: { labels: string[] }) {
  if (!labels.length) return null
  return (
    <span className={classes.labels}>
      {labels.map((label) => (
        <span key={label}>{label}</span>
      ))}
    </span>
  )
}
