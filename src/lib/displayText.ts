// Type-only provenance. Source text must still pass through the locale lookup.
declare const origin: unique symbol
type Text<Kind extends string> = string & { readonly [origin]: Kind }
export type ContextualMessage = { readonly text: string; readonly context: string }
export type SourceText = Text<'source'> | (ContextualMessage & { readonly [origin]: 'source' })
export type LocalizedText = Text<'localized'>
export type InvariantText = Text<'invariant'>
export type DisplayText = LocalizedText | InvariantText
