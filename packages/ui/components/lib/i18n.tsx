import { createContext, useCallback, useContext } from 'react'

export interface UiMessages {
  'common.back': string
  'common.select': string
  'common.close': string
  'common.search': string
  'common.noResults': string
  'common.remove': string
  'common.decrease': string
  'common.increase': string
  'common.showPassword': string
  'common.hidePassword': string
}

const defaultMessages: UiMessages = {
  'common.back': '返回',
  'common.select': '选择',
  'common.close': '关闭',
  'common.search': '搜索…',
  'common.noResults': '没有找到结果',
  'common.remove': '移除',
  'common.decrease': '减少',
  'common.increase': '增加',
  'common.showPassword': '显示密码',
  'common.hidePassword': '隐藏密码',
}

const UiMessagesContext = createContext<UiMessages>(defaultMessages)

export const UiMessagesProvider = UiMessagesContext.Provider

export const useUiTranslate = (): ((key: keyof UiMessages) => string) => {
  const messages = useContext(UiMessagesContext)
  return useCallback((key: keyof UiMessages) => messages[key], [messages])
}
