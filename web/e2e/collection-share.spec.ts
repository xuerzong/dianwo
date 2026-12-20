import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const password = 'e2e-password'

interface TestAccount {
  email: string
  userId: string
}

const createAccount = async (request: APIRequestContext, name: string): Promise<TestAccount> => {
  const email = `e2e-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`
  const response = await request.post('/api/auth/sign-up/email', {
    headers: {
      Origin: 'http://localhost:9898',
    },
    data: {
      name,
      email,
      password,
    },
  })
  expect(response.ok(), await response.text()).toBeTruthy()
  const body = (await response.json()) as { user?: { id?: string } }
  const userId = body.user?.id ?? ''
  expect(userId).toBeTruthy()
  return { email, userId }
}

const loginWithPassword = async (page: Page, email: string): Promise<void> => {
  await page.goto('/login')
  await page.getByRole('button', { name: '使用密码登录' }).click()
  await page.getByLabel('邮箱或手机号').fill(email)
  await page.getByRole('textbox', { name: '密码' }).fill(password)
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page.getByRole('button', { name: '用户菜单' })).toBeVisible()
}

test('登录后可以创建集合、生成分享链接，其他用户可以加入', async ({ page, request, browser }) => {
  const owner = await createAccount(request, 'E2E Owner')
  const member = await createAccount(request, 'E2E Member')
  const collectionName = `E2E 集合 ${Date.now()}`

  await loginWithPassword(page, owner.email)
  await page.goto(`/users/${encodeURIComponent(owner.userId)}`)
  await page.getByRole('button', { name: '创建集合' }).click()
  await page.getByLabel('集合名称').fill(collectionName)
  await page.getByRole('button', { name: '创建', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '创建集合' })).toBeHidden()
  await expect(page.getByRole('link', { name: `查看集合 ${collectionName}` })).toBeVisible()

  await page.getByRole('link', { name: `查看集合 ${collectionName}` }).click()
  await page.getByRole('link', { name: '设置' }).click()
  await page.getByRole('button', { name: '分享' }).click()

  const shareCode = page.getByLabel('分享链接')
  await expect(shareCode).toHaveText(/\/share\/[A-Za-z0-9]{8}$/)
  const shareUrl = (await shareCode.textContent())?.trim() ?? ''

  const guestContext = await browser.newContext({
    baseURL: 'http://localhost:9898',
    locale: 'zh-CN',
  })
  const guestPage = await guestContext.newPage()
  await guestPage.goto(shareUrl)
  await expect(guestPage.getByRole('heading', { name: collectionName })).toBeVisible()
  await expect(guestPage.getByLabel('添加 0 次')).toBeVisible()
  await expect(guestPage.getByRole('button', { name: '加入' })).toBeVisible()
  await guestContext.close()

  const memberContext = await browser.newContext({
    baseURL: 'http://localhost:9898',
    locale: 'zh-CN',
  })
  const memberPage = await memberContext.newPage()
  await loginWithPassword(memberPage, member.email)
  await memberPage.goto(shareUrl)
  await memberPage.getByRole('button', { name: '加入' }).click()
  await expect(memberPage.getByRole('button', { name: '已加入' })).toBeVisible()
  await expect(memberPage.getByLabel('添加 1 次')).toBeVisible()

  await memberPage.goto(`/users/${encodeURIComponent(member.userId)}`)
  await expect(memberPage.getByRole('link', { name: `查看集合 ${collectionName}` })).toBeVisible()
  await memberContext.close()
})
