;(function flexible(window, document) {
  var docEl = document.documentElement
  var dpr = window.devicePixelRatio || 1
  var originWidth = 1200
  var originHeight = 800

  // adjust body font size
  function setBodyFontSize() {
    if (document.body) {
      document.body.style.fontSize = 12 * dpr + 'px'
    } else {
      document.addEventListener('DOMContentLoaded', setBodyFontSize)
    }
  }
  setBodyFontSize()

  function isPhone() {
    return window.matchMedia('(max-width: 640px)').matches
  }

  // set 1rem = viewWidth / 10
  function setRemUnit() {
    if (isPhone()) {
      // 手机端按 375px 基准缩放：1rem = 视口宽度 / 375 * 16
      docEl.style.fontSize = (docEl.clientWidth / 375) * 16 + 'px'
      return
    }
    var hRem = (docEl.clientHeight / originHeight) * 16
    var wRem = (docEl.clientWidth / originWidth) * 16
    var maxFontSize = 24
    var minFontSize = 14
    docEl.style.fontSize = Math.max(minFontSize, Math.min(hRem, wRem, maxFontSize)) + 'px'
  }

  setRemUnit()

  // reset rem unit on page resize
  window.addEventListener('resize', setRemUnit)
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) {
      setRemUnit()
    }
  })

  // detect 0.5px supports
  if (dpr >= 2) {
    var fakeBody = document.createElement('body')
    var testElement = document.createElement('div')
    testElement.style.border = '.5px solid transparent'
    fakeBody.appendChild(testElement)
    docEl.appendChild(fakeBody)
    if (testElement.offsetHeight === 1) {
      docEl.classList.add('hairlines')
    }
    docEl.removeChild(fakeBody)
  }
})(window, document)
