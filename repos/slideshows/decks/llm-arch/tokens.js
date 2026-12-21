import data from './tokens.json'
export const tokens = data.sequence.parts.map((part) => part.trim())
// Illustrative, normalized attention rows. Future keys have no entry.
export const weights = [
  [1],
  [0.3, 0.7],
  [0.16, 0.22, 0.62],
  [0.31, 0.12, 0.08, 0.49],
  [0.17, 0.09, 0.06, 0.27, 0.41],
  [0.1, 0.04, 0.04, 0.19, 0.35, 0.28],
  [0.06, 0.06, 0.04, 0.1, 0.1, 0.21, 0.43],
]
