import { memo } from 'react'
import ContactContent from '../content/mdx/Contact.mdx'
import HomeContent from '../content/mdx/Home.mdx'
import HomeLinksContent from '../content/mdx/HomeLinks.mdx'
import { sharedMdxComponents } from './MdxContent'

const documents = {
  contact: ContactContent,
  home: HomeContent,
  homeLinks: HomeLinksContent,
}

type ContentSectionName = keyof typeof documents

export const ContentSection = memo(function ContentSection({ name }: { name: ContentSectionName }) {
  const Document = documents[name]
  return <Document components={sharedMdxComponents} />
})
