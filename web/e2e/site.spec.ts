import { expect, test } from '@playwright/test'

test('首页可以进入下载页和资源页', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'AI 驱动的英语学习软件' })).toBeVisible()
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '下载' }).click()
  await expect(page).toHaveURL(/\/download/)
  await expect(page.getByRole('heading', { name: '选择你的平台' })).toBeVisible()
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '资源' }).click()
  await expect(page).toHaveURL(/\/resources/)
  await expect(page.getByRole('heading', { name: '发现共享的学习资源' })).toBeVisible()
})

test('下载页展示当前版本和平台入口', async ({ page }) => {
  await page.goto('/download')
  await expect(page.getByRole('heading', { name: '选择你的平台' })).toBeVisible()
  await expect(page.getByRole('link', { name: '下载 Mac 版' })).toBeVisible()
  await expect(page.getByRole('link', { name: '下载 Windows 版' })).toBeVisible()
})

test('未知页面显示 404', async ({ page }) => {
  await page.goto('/this-page-does-not-exist')
  await expect(page.getByRole('heading', { name: '页面不存在' })).toBeVisible()
  await expect(page.getByRole('link', { name: '返回首页' })).toBeVisible()
})

test('可以切换深色主题', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '切换主题' }).click()
  await page.getByRole('menuitem', { name: '深色' }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('dianwo.web.theme')))
    .toBe('dark')
})
