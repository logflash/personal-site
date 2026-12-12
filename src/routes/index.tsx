import { createFileRoute } from '@tanstack/react-router'

// The root beforeLoad adds the saved locale for every unprefixed path.
export const Route = createFileRoute('/')({})
