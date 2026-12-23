import { expect, test } from '@playwright/test'

test('资源列表支持搜索并保留查询参数', async ({ page }) => {
  await page.goto('/resources')
  await expect(page.getByRole('heading', { name: '发现共享的学习资源' })).toBeVisible()
  const search = page.getByRole('textbox', { name: '搜索集合名称' })
  await search.fill('不存在的集合名称xyz')
  await expect(page).toHaveURL(/q=/, { timeout: 5_000 })
  await expect(page.getByText('没有找到与「不存在的集合名称xyz」相关的集合')).toBeVisible()
})

test('可以打开公开集合详情', async ({ page }) => {
  await page.goto('/resources')
  const firstCollection = page.getByRole('link', { name: /查看集合 / }).first()
  if ((await firstCollection.count()) === 0) {
    test.skip(true, '当前环境没有公开资源可供浏览')
  }
  await firstCollection.click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('textbox', { name: '搜索当前集合内容' })).toBeVisible()
})
