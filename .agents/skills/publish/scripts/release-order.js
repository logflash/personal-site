import { graph, topologicalOrder } from './graph.js'

// Only explicitly requested package names belong to the npm release.
// Discover dependent repositories independently for the Git rollout.
const requested = new Set(process.argv.slice(2))
if (!requested.size) throw Error('Usage from site root: node release-order.js <package> ...')
const state = graph(process.cwd())
if (state.unknown.length)
  throw Error('Resolve local dependencies before publishing: ' + state.unknown.join(', '))
const packages = new Map()
for (const name of requested) {
  const matches = state.packages.filter(({ pkg }) => pkg.name === name)
  if (matches.length !== 1 || matches[0].pkg.private)
    throw Error('Expected one public package: ' + name)
  packages.set(name, matches[0])
}
const npm = topologicalOrder(requested, (name) => packages.get(name).dependencies)
const producers = new Set(npm.map((name) => packages.get(name).node.name))
const affected = [...state.nodes.keys()].filter((name) =>
  Object.keys(state.inputs(name)).some((input) => producers.has(input)),
)
const git = topologicalOrder(affected, (name) => state.edges[name])
console.log(JSON.stringify({ npm, git }, null, 2))
