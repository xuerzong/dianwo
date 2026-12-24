import { expect, test } from '@playwright/test'
import { createAccount, loginWithPassword } from './helpers'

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
  await page.getByRole('switch', { name: '共享' }).click()

  const shareSwitch = page.getByRole('switch', { name: '共享' })
  await expect(shareSwitch).toBeChecked()
  const shareCode = page.getByLabel('分享链接')
  await expect(shareCode).toHaveText(/\/share\/[A-Za-z0-9]{16}$/)
  const shareUrl = (await shareCode.textContent())?.trim() ?? ''

  await shareSwitch.click()
  await expect(shareSwitch).not.toBeChecked()
  await expect(shareCode).toBeHidden()
  await shareSwitch.click()
  await expect(shareSwitch).toBeChecked()
  await expect(shareCode).toHaveText(shareUrl)

  await page.getByRole('button', { name: '重置链接' }).click()
  await page.getByRole('button', { name: '重置', exact: true }).click()
  await expect(shareCode).not.toHaveText(shareUrl)
  await expect(shareCode).toHaveText(/\/share\/[A-Za-z0-9]{16}$/)
  const resetShareUrl = (await shareCode.textContent())?.trim() ?? ''
  await page.goto(shareUrl)
  await expect(page.getByRole('heading', { name: '页面不存在' })).toBeVisible()

  await page.goto(`/users/${encodeURIComponent(owner.userId)}`)
  await page.getByRole('link', { name: `查看集合 ${collectionName}` }).click()
  await expect(page).toHaveURL(/\/resources\/[^/]+$/)
  await expect(page.getByRole('heading', { name: collectionName })).toBeVisible()

  const guestContext = await browser.newContext({
    baseURL: 'http://localhost:9898',
    locale: 'zh-CN',
  })
  const guestPage = await guestContext.newPage()
  await guestPage.goto(resetShareUrl)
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
  await memberPage.goto(resetShareUrl)
  await memberPage.getByRole('button', { name: '加入' }).click()
  await expect(memberPage.getByRole('button', { name: '已加入' })).toBeVisible()
  await expect(memberPage.getByLabel('添加 1 次')).toBeVisible()

  await memberPage.goto(`/users/${encodeURIComponent(member.userId)}`)
  await expect(memberPage.getByRole('link', { name: `查看集合 ${collectionName}` })).toBeVisible()
  await memberContext.close()
})
