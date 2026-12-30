import { expect, type APIRequestContext, type Page } from '@playwright/test'

export const e2ePassword = 'e2e-password'

export interface TestAccount {
  email: string
  userId: string
}

export const createAccount = async (
  request: APIRequestContext,
  name: string
): Promise<TestAccount> => {
  const email = `e2e-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`
  const response = await request.post('/api/auth/sign-up/email', {
    headers: {
      Origin: 'http://localhost:9898',
    },
    data: {
      name,
      email,
      password: e2ePassword,
    },
  })
  expect(response.ok(), await response.text()).toBeTruthy()
  const body = (await response.json()) as { user?: { id?: string } }
  const userId = body.user?.id ?? ''
  expect(userId).toBeTruthy()
  return { email, userId }
}

export const loginWithPassword = async (page: Page, email: string): Promise<void> => {
  await page.goto('/login')
  await page.getByRole('button', { name: '使用密码登录' }).click()
  await page.getByLabel('邮箱或手机号').fill(email)
  await page.getByRole('textbox', { name: '密码' }).fill(e2ePassword)
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/login'))
  await expect(
    page.getByRole('navigation', { name: '应用导航' }).getByRole('link', { name: '主页' })
  ).toBeVisible()
}
