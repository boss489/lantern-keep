// Native Chromium clocks and ordinary touch commands. Storage is read only by the test.
import { enter } from './entry'
import assert from 'node:assert/strict'
import { chromium, type Browser } from 'playwright'
import { ENEMIES } from '../src/balance'
import { roarForecast } from '../src/engine'
import { SAVE_KEY, type Profile } from '../src/profile'
import { ARENAS, totalCs, totalStars } from '../src/relay'
import { orders, emptyTraining, type Strategy } from './strategies'

const base = process.env.BASE_URL ?? 'http://127.0.0.1:5223/'
const dir = process.env.SCREENSHOT_DIR ?? '.local'
async function play(browser: Browser, strategy: Strategy) {
  const small = strategy === 'volt'
  const viewport = small ? { width: 320, height: 568 } : { width: 390, height: 844 }
  const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport, deviceScaleFactor: 1,
    locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  page.setDefaultTimeout(20_000)
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()) })
  const read = (): Promise<Profile> => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).profile, SAVE_KEY)
  const button = (id: string) => page.locator('[data-do="' + id + '"]:not([inert] *)').first()
  let taps = 0
  const tap = async (id: string) => { await button(id).tap(); taps++ }
  const capture = async (name: string) => {
    await page.screenshot({ path: dir + '/relay-' + strategy + '-' + name + '.png', animations: 'disabled' })
    assert.ok(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.sheet,main')]
      .every(el => el.scrollWidth <= el.clientWidth + 1)), 'overflow on ' + name)
  }
  const log = (s: string) => console.log('[relay/' + strategy + '] ' + s)
  const fast = async () => {
    await tap('speed'); await tap('speed')
    assert.equal(await button('speed').innerText(), '3×')
  }
  const reload = async (id: string) => {
    const before = await read()
    await page.reload()
    await button(id).waitFor()
    assert.deepEqual({ ...await read(), revision: 0 }, { ...before, revision: 0 })
  }
  try {
    await enter(page,base)
    assert.ok(await page.evaluate(key => navigator.maxTouchPoints > 0 && !localStorage.getItem(key), SAVE_KEY))
    await tap('challenge'); await capture('entry'); await tap('relay')
    await capture('route')
    await tap('relay:2')
    assert.equal(await button('relay-start').count(), 0)
    assert.match(await page.locator('.arena').innerText(), /그믐용/)
    await tap('relay')
    for (const [i, arena] of ARENAS.entries()) {
      const gift = i === 0 ? '' : i === 1 ? (small ? 'haste' : 'reach') : (small ? 'reach' : 'power')
      assert.ok((await page.locator('.arena').innerText()).includes(ENEMIES[arena.boss].description))
      if (i) {
        await capture('gifts-' + i)
        const gifts=await page.locator('.gifts button').evaluateAll(choices => choices.map(el => {
          const r=el.getBoundingClientRect()
          return r.height >= 44 && r.width >= 44 && r.top >= 0 && r.bottom <= innerHeight - 12 &&
            el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
        }))
        assert.deepEqual(gifts, [true,true,true], 'all three gifts visible on entry')
        await tap('relay-reset'); await tap('relay') // cancel
        assert.equal((await read()).relay!.legs.length, i)
      }
      await tap('relay-start' + (gift ? ':' + gift : ''))
      const start = (await read()).game!
      assert.equal(start.mode, 'relay')
      assert.equal(start.stage, arena.id)
      assert.equal(start.gold, arena.gold)
      assert.deepEqual(start.perks, gift ? [gift] : [])
      assert.equal(start.light, undefined)
      await tap('intel')
      assert.ok((await page.locator('.sheet').innerText()).includes(ENEMIES[arena.boss].description))
      await tap('close')
      if (i === 1 && !small) {
        await fast(); await tap('wave'); await button('retry').waitFor()
        await capture('loss')
        const lost = await read()
        assert.equal(lost.coins, 20)
        assert.equal(lost.stats.losses, 1)
        assert.equal(lost.relay!.legs.length, 1)
        await tap('retry')
        const retried = (await read()).game!
        assert.notEqual(retried.id, start.id)
        assert.deepEqual({ ...retried, id: start.id }, start)
        await tap('pause'); await tap('restart'); await tap('retry')
        assert.deepEqual({ ...(await read()).game!, id: start.id }, start)
        await tap('pause'); await tap('leave'); await tap('home')
        await reload('play')
        await tap('challenge'); await tap('relay'); await tap('relay-start:' + gift)
        assert.deepEqual({ ...(await read()).game!, id: start.id }, start)
        log('loss, retry, pause restart and return from map kept the checkpoint')
      }
      await fast()
      const plan = orders(arena.id, strategy, true)
      for (let wave = 1; wave <= 2; wave++) {
        assert.equal(await page.locator('#wave').innerText(), '웨이브 ' + wave + '/2')
        while (plan.length) {
          const { pad, kind, level } = plan[0]
          await tap('pad:' + pad)
          if (level === 1) await tap('tower:' + kind)
          const action = level === 1 ? 'build' : 'upgrade'
          if (await button(action).isDisabled()) { await tap('deselect'); break }
          await tap(action)
          plan.shift()
        }
        if (wave === 2 && arena.boss === 'eclipse') await tap('speed') // 3× → 1× for placement
        await tap('wave')
        if (wave === 1) {
          await button('perk:power').waitFor()
          if (i === 1) await reload('perk:power')
          await tap('perk:power')
          if (i === 1) await fast()
        } else {
          await page.locator('#countdown').waitFor()
          assert.ok((await page.locator('#countdown').innerText()).includes(arena.skill))
          if (arena.boss === 'eclipse') {
            const warning = page.locator('#roar')
            assert.match(await warning.innerText(), /탑 2기/)
            await capture('warning')
            await tap('pause')
            const saved = (await read()).game!
            const forecast = roarForecast(saved)!
            const pads = forecast.towers.map(t => t.pad).sort()
            assert.deepEqual(pads, [2, 3])
            const tip = await page.locator('.sheet .tip').innerText()
            assert.ok(tip.includes(forecast.seconds.toFixed(1) + '초'))
            await reload('restart')
            assert.equal(await page.locator('.sheet .tip').innerText(), tip)
            await capture('roar-resume')
            await tap('close')
            await tap('pad:0')
            assert.match(await warning.innerText(), /범위 안/)
            await capture('inside')
            await tap('pad:9')
            assert.match(await warning.innerText(), /범위 밖/)
            if (!small) {
              await tap('tower:star')
              await capture('outside')
              await tap('build')
              assert.match(await warning.innerText(), /탑 2기/)
            } else await tap('deselect')
            await warning.waitFor({ state: 'hidden' })
            await capture('roar')
            await tap('pause')
            const hit = (await read()).game!
            const cast = hit.effects.find(f => f.text === '포효')!
            assert.deepEqual([cast.x, cast.y], [forecast.origin.x, forecast.origin.y])
            for (const t of hit.towers.filter(t => pads.includes(t.pad))) assert.ok(t.cd >= .97 - cast.age)
            if (!small) assert.ok(hit.towers.find(t => t.pad === 9)!.cd <= .44)
            log('roar at ' + cast.x + ',' + cast.y.toFixed(1) + ' after reload · age ' + cast.age.toFixed(2) +
              ' · pad/cooldown ' + hit.towers.map(t => t.pad + '/' + t.cd.toFixed(2)).join(' '))
            await tap('close')
            await fast()
          } else await page.waitForTimeout(690)
          await capture(arena.boss)
          if (i === 1) {
            await tap('pause')
            assert.ok((await read()).game!.enemies.some(e => e.kind === arena.boss))
            await reload('restart'); await capture('resume')
            if (small) {
              const before = await read()
              await tap('settings')
              const waiting = page.waitForEvent('download')
              await tap('export')
              const backup = await waiting
              await tap('pause'); await tap('leave'); await tap('home')
              await tap('settings')
              await page.locator('#file').setInputFiles(await backup.path())
              await tap('import-ok'); await button('restart').waitFor()
              assert.deepEqual({ ...await read(), revision: 0 }, { ...before, revision: 0 })
              log('backup file restored mid-boss with progression and counters intact')
            }
            await tap('close'); await fast()
          }
          await page.locator('.result').waitFor()
        }
      }
      await capture('win-' + (i + 1))
      const p = await read()
      assert.equal(p.game, null)
      assert.equal(p.stats.wins, i + 1)
      assert.equal(p.stats.bosses, i + 1)
      assert.equal(p.coins, (i + 1) * 20)
      assert.equal(p.relay!.legs.length, i + 1)
      assert.equal(totalStars(p.relay!), 3 * (i + 1))
      assert.deepEqual(p.stars, Array(12).fill(0))
      assert.deepEqual(p.training, emptyTraining)
      assert.equal(p.dailyDay + p.adDay, '')
      assert.deepEqual([p.receipts, p.claimed, p.gems], [[], [], 0])
      assert.deepEqual(p.built.sort(), small ? ['bloom', 'volt'] : ['frost', 'star'])
      log(arena.boss + ' won · ' + JSON.stringify(p.relay))
      if (i === 0) {
        await reload('play')
        await tap('challenge'); await tap('relay')
      } else if (i === 1) await tap('relay')
      else {
        assert.equal(p.relay!.clears, 1)
        assert.equal(p.relay!.bestStars, 9)
        assert.equal(p.relay!.bestCs, totalCs(p.relay!))
        await reload('play')
        await tap('challenge'); await tap('relay')
        assert.match(await page.locator('.records').innerText(), /완주 1회/)
        await capture('records')
        await tap('relay-start')
        assert.equal((await read()).game!.stage, 4)
        assert.equal((await read()).coins, 60)
        if (small) {
          await tap('pause'); await tap('leave'); await tap('home')
          await tap('challenge'); await tap('relay')
          await page.setViewportSize({ width: 568, height: 320 })
          await tap('relay:2'); await capture('landscape-preview')
          await tap('relay:0'); await tap('relay-start')
          await tap('pad:5'); await tap('tower:volt'); await tap('build')
          await tap('wave'); await page.waitForTimeout(2000)
          await capture('landscape-play')
          await tap('pause'); await tap('leave'); await tap('home')
          assert.deepEqual((await read()).relay, p.relay)
        }
      }
    }
    assert.deepEqual(errors, [])
    log('PASS native 1×/3× ' + viewport.width + 'x' + viewport.height + ', 6 waves, ' + taps + ' taps, 0 errors')
  } catch (error) {
    log('FAIL ' + taps + ' taps ' + JSON.stringify(errors) + '\n' + await page.locator('body').innerText())
    await capture('failure').catch(() => {})
    throw error
  } finally { await page.close() }
}
const browser = await chromium.launch()
try {
  console.log('Chromium ' + browser.version())
  const results = await Promise.allSettled([play(browser, 'star'), play(browser, 'volt')])
  for (const r of results) if (r.status === 'rejected') throw r.reason
} finally { await browser.close() }
