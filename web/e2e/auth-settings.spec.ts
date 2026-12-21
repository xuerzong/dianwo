import { expect, test } from '@playwright/test'
import { createAccount, loginWithPassword } from './helpers'

test('密码登录后可以打开设置、创建令牌并退出', async ({ page, request }) => {
  const account = await createAccount(request, 'E2E Settings')
  await loginWithPassword(page, account.email)

  await page.goto(`/users/${encodeURIComponent(account.userId)}/settings`)
  await expect(page.getByRole('heading', { name: '用户设置' })).toBeVisible()

  await page.getByRole('button', { name: '令牌' }).click()
  const tokenName = `E2E Token ${Date.now()}`
  await page.getByRole('button', { name: '创建令牌' }).click()
  await page.getByLabel('令牌名称').fill(tokenName)
  await page.getByRole('button', { name: '创建', exact: true }).click()
  await expect(page.getByText(tokenName)).toBeVisible()

  await page.getByRole('button', { name: '账户' }).click()
  await page.getByRole('button', { name: '退出登录' }).click()
  await expect(page.getByRole('button', { name: '登录' })).toBeVisible()
})

test('未登录访问设置页会进入 404', async ({ page }) => {
  await page.goto('/users/missing-user/settings')
  await expect(page.getByRole('heading', { name: '页面不存在' })).toBeVisible()
})
