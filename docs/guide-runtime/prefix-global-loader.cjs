module.exports = function prefixGlobalLoader(source) {
  const text = String(source)
  const preserved = []
  const rest = text
    .replace(/@import\s+[^;]+;/g, (block) => {
      preserved.push(block)
      return ''
    })
    .replace(/@font-face\s*\{[\s\S]*?\}/g, (block) => {
      preserved.push(block)
      return ''
    })
  const scoped = rest
    .replace(/:root/g, '&')
    .replace(/\bhtml\.dark\b/g, '&.dark')
    .replace(/\bhtml\.(android|iphone|ipad|pad)\b/g, '&.$1')
    .replace(/\bhtml\b/g, '&')
    .replace(/\bbody\b/g, '&')
    .replace(/#root/g, '&')
  return `${preserved.join('\n')}\n:where([data-guide-preview]) {\n${scoped}\n}\n`
}
