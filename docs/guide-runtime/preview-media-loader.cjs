module.exports = function previewMediaLoader(source) {
  return String(source)
    .replace(/@media\s*\(\s*max-width:\s*640px\s*\)/g, '@media (max-width: 0px)')
    .replace(/@media\s*\(\s*max-width:\s*520px\s*\)/g, '@media (max-width: 0px)')
    .replace(/@media\s*\(\s*min-width:\s*641px\s*\)/g, '@media (min-width: 0px)')
    .replace(/@media\s*\(\s*max-height:\s*820px\s*\)/g, '@media (max-height: 10000px)')
    .replace(/@media\s*\(\s*max-height:\s*520px\s*\)/g, '@media (max-height: 0px)')
    .replace(/\bhtml\.dark\b/g, '[data-guide-preview].dark')
    .replace(/\bhtml\.(android|iphone|ipad|pad)\b/g, '[data-guide-preview].$1')
}
