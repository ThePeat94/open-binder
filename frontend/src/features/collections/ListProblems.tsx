import { Text } from '@mantine/core'
import { ProblemLine, ProblemLines } from '../../components/ProblemLines.tsx'
import { formatCount } from '../../format.ts'
import { textOf } from '../../i18n.ts'
import type { ListProblem } from '../../shared/listImport.ts'
import { t } from './messages.tsx'

const MAX_PROBLEMS = 100

export function ListProblems({ problems }: { problems: ListProblem[] }) {
  const leftOut = problems.filter(({ added }) => !added)
  const changed = problems.filter(({ added }) => added)
  return (
    <>
      <ProblemSection title={t.linesLeftOut(leftOut.length)} problems={leftOut} />
      <ProblemSection title={t.printingsToCheck(changed.length)} problems={changed} />
    </>
  )
}

function ProblemSection({ title, problems }: { title: string; problems: ListProblem[] }) {
  if (problems.length === 0) return null
  return (
    <section>
      <Text fw={700}>{title}</Text>
      <ProblemLines>
        {problems.slice(0, MAX_PROBLEMS).map(({ line, text, message, added }) => (
          <ProblemLine key={line} line={line} text={text} message={textOf(message)} isSolved={added} />
        ))}
      </ProblemLines>
      {problems.length > MAX_PROBLEMS && (
        <Text mt="xs" fz="sm" c="dimmed">
          {t.more(formatCount(problems.length - MAX_PROBLEMS))}
        </Text>
      )}
    </section>
  )
}
