import assert from 'node:assert/strict'
import type { Page } from 'playwright'

// Reuse the whole gameplay suites against the real, explicitly installed pack.
export async function enter(page: Page, base: string) {
  await page.goto(base)
  if (process.env.OFFLINE !== '1') return
  await page.locator('[data-do="offline"]').tap()
  await page.locator('[data-do="pack-save"]').tap()
  await page.locator('#offline-status').filter({hasText:'오프라인 플레이 가능'}).waitFor()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.context().setOffline(true)
  const response = await page.reload()
  assert.ok(response?.fromServiceWorker())
  console.log('Offline reload from service worker, network disabled for the rest of this run')
}
