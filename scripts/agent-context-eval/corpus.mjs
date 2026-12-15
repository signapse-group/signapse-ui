export const contextRevision = "ed5232e63e2834354f426dbb8b867723e47fcac2"
export const contextPath = name => /^(?:\.agents|\.codex|\.claude|\.cursor|docs|artifacts|\.scratch|\.migration)\//.test(name)
  || name === "skills-lock.json" || /\.(md|mdx|mdc|markdown|rules|rst|adoc|txt)$/i.test(name)

export const binaryAsset = name => /\.(png|jpe?g|gif|ico|webp|woff2?|pyc|pdf|zip)$/i.test(name)
