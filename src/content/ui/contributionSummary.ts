import type { JsxChildren } from '@generaltranslation/format'

// Retain the two spans so mobile wrapping and replay use the same boundaries.
export default [
  {
    t: 'span',
    i: 1,
    c: [
      {
        i: 2,
        k: '_gt_value_2',
        v: 'v',
      },
      ' Github contributions',
    ],
  },
  ' ',
  {
    t: 'span',
    i: 3,
    c: 'in the last year',
  },
] satisfies JsxChildren
