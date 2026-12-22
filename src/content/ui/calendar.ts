import { date, msg, n, part, plural } from 'gt-i18n'

// Only the tree and hash are used at build time. Real values come from each day.
const count = 0
const day = 0
export const daily = msg`${plural(
  { count },
  {
    one: part`${n} contribution`,
    other: part`${n} contributions`,
  },
)} · ${date({ date: day }, { month: 'long', day: 'numeric' })}`
