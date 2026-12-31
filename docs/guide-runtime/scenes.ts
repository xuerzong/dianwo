export interface GuideMarkTarget {
  n: number
  text?: string
  selector?: string
  placeholder?: string
}

export interface GuideSceneAction {
  type: 'click' | 'fill' | 'wait' | 'keys' | 'hotkey'
  text?: string
  selector?: string
  placeholder?: string
  value?: string
  ms?: number
}

export interface GuideScene {
  hash?: string
  auth?: boolean
  login?: 'current' | 'password' | 'otp'
  actions?: GuideSceneAction[]
  marks?: GuideMarkTarget[]
}

const clickSettings = (tab: string): GuideSceneAction[] => {
  return [
    { type: 'click', text: '设置' },
    { type: 'wait', ms: 200 },
    { type: 'click', text: tab },
    { type: 'wait', ms: 200 },
  ]
}

export const guideScenes: Record<string, GuideScene> = {
  home: {
    hash: '#/',
    marks: [
      { n: 1, text: '首页' },
      { n: 2, text: '集合' },
      { n: 3, text: '开始学习' },
      { n: 4, selector: 'button[aria-label="学习日历"]' },
      { n: 5, text: '设置' },
    ],
  },
  'home-local': {
    hash: '#/',
    marks: [{ n: 1, text: '设置' }],
  },
  'home-calendar': {
    hash: '#/',
    actions: [
      { type: 'click', selector: 'button[aria-label="学习日历"]' },
      { type: 'wait', ms: 300 },
    ],
    marks: [
      { n: 1, selector: 'button[aria-label="上个月"]' },
      { n: 2, selector: 'button[aria-label="下个月"]' },
      { n: 3, text: String(new Date().getDate()) },
      { n: 4, selector: 'button[aria-label="关闭"]' },
    ],
  },
  'home-review-mode': {
    hash: '#/',
    actions: [
      { type: 'click', text: '开始学习' },
      { type: 'wait', ms: 300 },
    ],
    marks: [
      { n: 1, text: '全部集合' },
      { n: 2, text: '数量' },
      { n: 3, text: '卡片复习' },
      { n: 4, text: '拼写练习' },
    ],
  },
  'collections-list': {
    hash: '#/collections',
    marks: [
      { n: 1, text: '导入离线包' },
      { n: 2, text: '新建集合' },
      { n: 3, text: '文档演示' },
    ],
  },
  'collection-create-dialog': {
    hash: '#/collections?dialog=collection.create',
    marks: [
      { n: 1, placeholder: '例如：日常口语' },
      { n: 2, text: '颜色' },
    ],
  },
  'collection-create-filled': {
    hash: '#/collections?dialog=collection.create',
    actions: [{ type: 'fill', placeholder: '例如：日常口语', value: '文档演示' }],
    marks: [
      { n: 1, placeholder: '例如：日常口语' },
      { n: 2, text: '创建' },
    ],
  },
  'collections-created': {
    hash: '#/collections',
    marks: [{ n: 1, text: '文档演示' }],
  },
  'collection-empty': {
    hash: '#/collections/5',
    marks: [
      { n: 1, selector: 'button[aria-label="更多"], button[title="更多"]' },
      { n: 2, text: '新建句子' },
    ],
  },
  'collection-more-menu': {
    hash: '#/collections/5',
    actions: [
      { type: 'click', selector: 'button[aria-label="更多"], button[title="更多"]' },
      { type: 'wait', ms: 200 },
    ],
    marks: [
      { n: 1, selector: 'button[aria-label="更多"], button[title="更多"]' },
      { n: 2, text: '新建句子' },
    ],
  },
  'collection-full': {
    hash: '#/collections/5',
    marks: [
      { n: 1, placeholder: '搜索句子、单词、释义…' },
      { n: 2, selector: '[aria-label="内容类型"]' },
      { n: 3, selector: '[aria-label="学习状态"]' },
      { n: 4, text: 'I like to eat apples every morning.' },
    ],
  },
  'collection-after-review': {
    hash: '#/collections/5',
    marks: [
      { n: 1, text: 'I like to eat apples every morning.' },
      { n: 2, text: '学习中' },
    ],
  },
  'sentence-new-empty': {
    hash: '#/contents/new?kind=sentence&collection=5',
    marks: [
      { n: 1, text: '英译中' },
      { n: 2, placeholder: '例如：I like to eat apples every morning.' },
      { n: 3, text: 'AI 生成' },
      { n: 4, text: '保存' },
    ],
  },
  'sentence-typed': {
    hash: '#/contents/new?kind=sentence&collection=5',
    actions: [
      {
        type: 'fill',
        placeholder: '例如：I like to eat apples every morning.',
        value: 'I like to eat apples every morning.',
      },
    ],
    marks: [
      { n: 1, placeholder: '例如：I like to eat apples every morning.' },
      { n: 2, text: 'AI 生成' },
      { n: 3, text: '去设置' },
    ],
  },
  'sentence-zh-en': {
    hash: '#/contents/new?kind=sentence&collection=5',
    actions: [
      { type: 'click', text: '中译英' },
      { type: 'wait', ms: 150 },
    ],
    marks: [
      { n: 1, text: '中译英' },
      { n: 2, placeholder: '例如：我喜欢每天早上吃苹果。' },
      { n: 3, text: 'AI 生成' },
    ],
  },
  'sentence-spacy-preview': {
    hash: '#/contents/new?kind=sentence&collection=5',
    actions: [
      {
        type: 'fill',
        placeholder: '例如：I like to eat apples every morning.',
        value: 'I like to eat apples every morning.',
      },
      { type: 'wait', ms: 600 },
      { type: 'click', text: '分词预览' },
      { type: 'wait', ms: 300 },
    ],
    marks: [
      { n: 1, text: '分词预览' },
      { n: 2, text: '手动分词' },
      { n: 3, text: '主干' },
    ],
  },
  'sentence-manual-chunk': {
    hash: '#/contents/new?kind=sentence&collection=5',
    actions: [
      {
        type: 'fill',
        placeholder: '例如：I like to eat apples every morning.',
        value: 'I like to eat apples every morning.',
      },
      { type: 'wait', ms: 600 },
      { type: 'click', text: '分词预览' },
      { type: 'wait', ms: 200 },
      { type: 'click', text: '手动分词' },
      { type: 'wait', ms: 200 },
      {
        type: 'fill',
        placeholder: '例如：\nI like\nto eat apples\nevery morning',
        value: 'I like\nto eat apples\nevery morning',
      },
    ],
    marks: [
      { n: 1, text: '手动分词' },
      { n: 2, selector: 'textarea[aria-label="手动分词"]' },
    ],
  },
  'sentence-detail': {
    hash: '#/contents/11',
    marks: [
      { n: 1, text: '开始练习' },
      { n: 2, text: 'I like to eat apples every morning.' },
    ],
  },
  'word-new-empty': {
    hash: '#/contents/new?kind=word&collection=5',
    marks: [
      { n: 1, placeholder: '输入英文单词，例如 apple' },
      { n: 2, text: '去设置' },
      { n: 3, placeholder: '填写这个单词的中文释义' },
      { n: 4, text: '添加' },
    ],
  },
  'word-new-filled': {
    hash: '#/contents/new?kind=word&collection=5',
    actions: [
      { type: 'fill', placeholder: '输入英文单词，例如 apple', value: 'apple' },
      { type: 'fill', placeholder: '填写这个单词的中文释义', value: '苹果' },
    ],
    marks: [
      { n: 1, placeholder: '输入英文单词，例如 apple' },
      { n: 2, placeholder: '填写这个单词的中文释义' },
      { n: 3, text: '添加' },
    ],
  },
  'word-detail': {
    hash: '#/contents/12',
    marks: [
      { n: 1, text: '开始练习' },
      { n: 2, selector: 'button[aria-label="更多"], button[title="更多"]' },
    ],
  },
  'word-more-menu': {
    hash: '#/contents/12',
    actions: [
      { type: 'click', selector: 'button[aria-label="更多"], button[title="更多"]' },
      { type: 'wait', ms: 200 },
    ],
    marks: [
      { n: 1, selector: 'button[aria-label="更多"], button[title="更多"]' },
      { n: 2, text: '编辑' },
    ],
  },
  'word-editor': {
    hash: '#/contents/12/edit',
    marks: [
      { n: 1, text: 'AI 重新生成' },
      { n: 2, text: '去设置' },
      { n: 3, text: '保存' },
    ],
  },
  'word-editor-inflections': {
    hash: '#/contents/12/edit',
    actions: [
      { type: 'click', text: '词形变化' },
      { type: 'wait', ms: 200 },
    ],
    marks: [
      { n: 1, text: '词形变化' },
      { n: 2, text: 'AI 重新生成' },
      { n: 3, text: '添加词形' },
    ],
  },
  'phrase-new-empty': {
    hash: '#/contents/new?kind=phrase&collection=5',
    marks: [
      { n: 1, text: '短语' },
      { n: 2, placeholder: '输入英文短语，例如 look forward to' },
      { n: 3, placeholder: '填写这个短语的中文释义' },
    ],
  },
  'phrase-new-filled': {
    hash: '#/contents/new?kind=phrase&collection=5',
    actions: [
      { type: 'fill', placeholder: '输入英文短语，例如 look forward to', value: 'look forward to' },
      { type: 'fill', placeholder: '填写这个短语的中文释义', value: '期待；盼望' },
    ],
    marks: [
      { n: 1, placeholder: '输入英文短语，例如 look forward to' },
      { n: 2, placeholder: '填写这个短语的中文释义' },
      { n: 3, text: '添加' },
    ],
  },
  'practice-start': {
    hash: '#/practice/11',
    marks: [
      { n: 1, selector: 'svg' },
      { n: 2, text: '我喜欢' },
      { n: 3, text: '查看答案' },
    ],
  },
  'practice-typing': {
    hash: '#/practice/11',
    actions: [{ type: 'keys', value: 'I' }],
    marks: [
      { n: 1, text: '我喜欢' },
      { n: 2, text: '查看答案' },
    ],
  },
  'practice-hint': {
    hash: '#/practice/11',
    actions: [
      { type: 'hotkey', value: ';' },
      { type: 'wait', ms: 200 },
    ],
    marks: [
      { n: 1, text: '我喜欢' },
      { n: 2, text: '查看答案' },
    ],
  },
  'practice-leave': {
    hash: '#/practice/11',
    actions: [
      { type: 'click', selector: 'svg' },
      { type: 'wait', ms: 200 },
    ],
    marks: [
      { n: 1, text: '继续努力' },
      { n: 2, text: '狠心离开' },
    ],
  },
  'review-mode': {
    hash: '#/',
    actions: [
      { type: 'click', text: '开始学习' },
      { type: 'wait', ms: 300 },
    ],
    marks: [
      { n: 1, text: '数量' },
      { n: 2, text: '卡片复习' },
      { n: 3, text: '拼写练习' },
    ],
  },
  'review-front': {
    hash: '#/review?limit=3',
    marks: [
      { n: 1, text: 'I like to eat apples every morning.' },
      { n: 2, text: '显示答案' },
    ],
  },
  'review-word-front': {
    hash: '#/review?limit=3',
    marks: [
      { n: 1, text: 'apple' },
      { n: 2, text: '显示答案' },
    ],
  },
  'review-back': {
    hash: '#/review?limit=3',
    actions: [
      { type: 'click', text: '显示答案' },
      { type: 'wait', ms: 200 },
    ],
    marks: [
      { n: 1, text: '忘记' },
      { n: 2, text: '困难' },
      { n: 3, text: '一般' },
      { n: 4, text: '简单' },
    ],
  },
  'spell-start': {
    hash: '#/spell?limit=2',
    marks: [
      { n: 1, text: '苹果' },
      { n: 2, text: 'CTRL+;' },
    ],
  },
  'spell-typed': {
    hash: '#/spell?limit=2',
    actions: [{ type: 'keys', value: 'appl' }],
    marks: [
      { n: 1, text: '苹果' },
      { n: 2, text: 'ENTER' },
    ],
  },
  'spell-phrase': {
    hash: '#/spell?limit=2',
    marks: [
      { n: 1, text: '期待；盼望' },
      { n: 2, text: 'CTRL+;' },
    ],
  },
  'sync-confirm': {
    hash: '#/collections/5',
    auth: true,
    actions: [
      { type: 'click', selector: 'button[aria-label="更多"], button[title="更多"]' },
      { type: 'wait', ms: 150 },
      { type: 'click', text: '同步到云端' },
      { type: 'wait', ms: 250 },
    ],
    marks: [
      { n: 1, text: '取消' },
      { n: 2, text: '同步到云端' },
    ],
  },
  syncing: {
    hash: '#/collections/5',
    auth: true,
    actions: [
      { type: 'click', selector: 'button[aria-label="更多"], button[title="更多"]' },
      { type: 'wait', ms: 150 },
      { type: 'click', text: '同步到云端' },
      { type: 'wait', ms: 200 },
      { type: 'click', text: '同步到云端' },
      { type: 'wait', ms: 300 },
    ],
    marks: [{ n: 1, text: '正在同步…' }],
  },
  'settings-login-entry': {
    hash: '#/',
    actions: clickSettings('账号'),
    marks: [
      { n: 1, text: '账号' },
      { n: 2, text: '登录账号' },
    ],
  },
  'settings-account': {
    hash: '#/',
    auth: true,
    actions: clickSettings('账号'),
    marks: [
      { n: 1, text: '退出登录' },
      { n: 2, text: '新建 Access Token' },
    ],
  },
  'settings-appearance': {
    hash: '#/',
    actions: clickSettings('外观'),
    marks: [
      { n: 1, text: '跟随系统' },
      { n: 2, text: '全局字体' },
    ],
  },
  'settings-sound': {
    hash: '#/',
    actions: clickSettings('声音'),
    marks: [
      { n: 1, text: '启用音效' },
      { n: 2, text: '键盘声' },
    ],
  },
  'settings-models': {
    hash: '#/',
    actions: clickSettings('模型'),
    marks: [
      { n: 1, text: '模型' },
      { n: 2, text: '分词模型' },
    ],
  },
  'settings-models-llm': {
    hash: '#/',
    actions: clickSettings('模型'),
    marks: [{ n: 1, text: 'Base URL' }],
  },
  'settings-keyboard': {
    hash: '#/',
    actions: clickSettings('键盘'),
    marks: [
      { n: 1, text: '预设配色' },
      { n: 2, text: 'Ocean' },
    ],
  },
  'settings-sync': {
    hash: '#/',
    auth: true,
    actions: clickSettings('云端同步'),
    marks: [
      { n: 1, text: '云端同步' },
      { n: 2, text: '同步数据' },
    ],
  },
  'settings-updates': {
    hash: '#/',
    actions: clickSettings('更新'),
    marks: [
      { n: 1, text: '检查更新' },
      { n: 2, text: '自动检查更新' },
    ],
  },
  'login-current-account': {
    login: 'current',
    marks: [
      { n: 1, text: '使用当前账号登录' },
      { n: 2, text: '切换其他账号登录' },
    ],
  },
  'login-password': {
    login: 'password',
    actions: [
      { type: 'click', text: '切换其他账号登录' },
      { type: 'wait', ms: 150 },
      { type: 'click', text: '使用密码登录' },
      { type: 'wait', ms: 150 },
    ],
    marks: [
      { n: 1, placeholder: '邮箱或手机号' },
      { n: 2, placeholder: '输入密码' },
      { n: 3, text: '登录' },
    ],
  },
  'login-otp': {
    login: 'otp',
    actions: [
      { type: 'click', text: '切换其他账号登录' },
      { type: 'wait', ms: 150 },
    ],
    marks: [
      { n: 1, placeholder: '请输入手机号' },
      { n: 2, text: '获取验证码' },
      { n: 3, text: '登录' },
      { n: 4, text: '使用密码登录' },
    ],
  },
  'export-done': {
    hash: '#/collections/5',
    actions: [
      { type: 'click', selector: 'button[aria-label="更多"], button[title="更多"]' },
      { type: 'wait', ms: 150 },
      { type: 'click', text: '导出离线包' },
      { type: 'wait', ms: 300 },
    ],
    marks: [{ n: 1, text: '离线包已导出' }],
  },
  'import-dialog': {
    hash: '#/collections',
    marks: [
      { n: 1, text: '导入离线包' },
      { n: 2, text: '新建集合' },
    ],
  },
}

export const guideSceneFromComponent: Record<string, string> = {
  GuideHome: 'home',
  GuideHomeLocal: 'home-local',
  GuideHomeCalendar: 'home-calendar',
  GuideHomeReviewMode: 'home-review-mode',
  GuideCollectionsList: 'collections-list',
  GuideCollectionCreateDialog: 'collection-create-dialog',
  GuideCollectionCreateFilled: 'collection-create-filled',
  GuideCollectionsCreated: 'collections-created',
  GuideCollectionEmpty: 'collection-empty',
  GuideCollectionMoreMenu: 'collection-more-menu',
  GuideCollectionFull: 'collection-full',
  GuideCollectionAfterReview: 'collection-after-review',
  GuideSentenceNewEmpty: 'sentence-new-empty',
  GuideSentenceTyped: 'sentence-typed',
  GuideSentenceZhEn: 'sentence-zh-en',
  GuideSentenceSpacyPreview: 'sentence-spacy-preview',
  GuideSentenceManualChunk: 'sentence-manual-chunk',
  GuideSentenceDetail: 'sentence-detail',
  GuideWordNewEmpty: 'word-new-empty',
  GuideWordNewFilled: 'word-new-filled',
  GuideWordDetail: 'word-detail',
  GuideWordMoreMenu: 'word-more-menu',
  GuideWordEditor: 'word-editor',
  GuideWordEditorInflections: 'word-editor-inflections',
  GuidePhraseNewEmpty: 'phrase-new-empty',
  GuidePhraseNewFilled: 'phrase-new-filled',
  GuidePracticeStart: 'practice-start',
  GuidePracticeTyping: 'practice-typing',
  GuidePracticeHint: 'practice-hint',
  GuidePracticeLeave: 'practice-leave',
  GuideReviewMode: 'review-mode',
  GuideReviewFront: 'review-front',
  GuideReviewWordFront: 'review-word-front',
  GuideReviewBack: 'review-back',
  GuideSpellStart: 'spell-start',
  GuideSpellTyped: 'spell-typed',
  GuideSpellPhrase: 'spell-phrase',
  GuideSyncConfirm: 'sync-confirm',
  GuideSyncing: 'syncing',
  GuideSettingsLoginEntry: 'settings-login-entry',
  GuideSettingsAccount: 'settings-account',
  GuideSettingsAppearance: 'settings-appearance',
  GuideSettingsSound: 'settings-sound',
  GuideSettingsModels: 'settings-models',
  GuideSettingsModelsLlm: 'settings-models-llm',
  GuideSettingsKeyboard: 'settings-keyboard',
  GuideSettingsSync: 'settings-sync',
  GuideSettingsUpdates: 'settings-updates',
  GuideLoginCurrentAccount: 'login-current-account',
  GuideLoginPassword: 'login-password',
  GuideLoginOtp: 'login-otp',
  GuideExportDone: 'export-done',
  GuideImportDialog: 'import-dialog',
}
