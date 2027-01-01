// Run against an already started local server. Each strategy gets empty browser storage.
// STRATEGY=star|volt|both, RAF_MS=0 for native timing, PARALLEL=1 for two concurrent contexts.
import { enter } from './entry'
import assert from 'node:assert/strict'
import { chromium, type Browser } from 'playwright'
import { STAGES } from '../src/engine'
import { SAVE_KEY, type Profile } from '../src/profile'
import { orders, type Strategy } from './strategies'

const base = process.env.BASE_URL ?? 'http://127.0.0.1:5223/'
const chosen = process.env.STRATEGY ?? 'both'
const frameMs = Number(process.env.RAF_MS ?? 100)
assert.ok(chosen === 'both' || chosen === 'star' || chosen === 'volt', 'STRATEGY=star, volt, or both')
assert.ok(frameMs === 0 || frameMs === 100, 'RAF_MS=0 or 100')
const strategies: Strategy[] = chosen === 'both' ? ['star', 'volt'] : [chosen]

async function campaign(browser: Browser, strategy: Strategy) {
  const context = await browser.newContext({
    isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(12_000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  const log = (line: string) => console.log('[campaign/' + strategy + '] ' + line)
  const button = (action: string) => page.locator('[data-do="' + action + '"]')
  const saved = async (): Promise<Profile> => page.evaluate(key => {
    const text = localStorage.getItem(key)
    if (!text) throw Error('No local profile')
    return JSON.parse(text).profile
  }, SAVE_KEY)
  let taps = 0, waves = 0, stage = 0, wave = 0
  const tap = async (action: string) => {
    await button(action).tap()
    taps++
  }
  const capture = async (name: string) => {
    const path = (process.env.SCREENSHOT_DIR ?? 'docs/screenshots') + '/campaign-' + strategy + '-' + name + '.png'
    await page.screenshot({ path, animations: 'disabled' })
    log('screenshot ' + path)
  }
  const pair = strategy === 'star' ? ['frost', 'star'] : ['bloom', 'volt']
  const end = page.locator('.result')
  const outcome = page.locator('.result, [data-do="perk:power"]').first()
  try {
    log('fresh Chromium 390x844 DPR 1 touch, ' + pair.join('+') +
      ', ' + (frameMs ? 'accelerated rAF +100 ms per rendered frame' : 'native rAF') + ', UI speed 3x')
    if (frameMs) {
      // Change only the browser frame timestamp. Every input is a Playwright touchscreen tap.
      await page.addInitScript(increment => {
        const native = window.requestAnimationFrame.bind(window)
        let last = -1, time = performance.now()
        window.requestAnimationFrame = callback => native(stamp => {
          if (stamp !== last) {
            time += increment
            last = stamp
          }
          callback(time)
        })
      }, frameMs)
    }
    await enter(page,base)
    await button('play').waitFor()
    assert.ok(await page.evaluate(key => {
      const text = localStorage.getItem(key)
      if (!text) return true
      const p = JSON.parse(text).profile
      return !p.tutorial && !p.stats.wins && !p.coins && !p.gems && !p.built.length && !p.game
    }, SAVE_KEY), 'Expected an empty profile')
    await tap('play')
    await tap('guide-ok')
    for (const map of STAGES) {
      stage = map.id
      const plan = orders(stage, strategy)
      await button('wave').waitFor()
      assert.equal((await page.locator('.stagename h2').innerText()).trim(), map.name)
      for (let i = 0; i < 2 && !(await button('speed').innerText()).includes('3'); i++) await tap('speed')
      assert.match(await button('speed').innerText(), /3/)
      for (wave = 1; wave <= map.waves.length; wave++) {
        // Let the UI decide affordability. Keep the first unaffordable order for the next wave.
        while (plan.length) {
          const { pad, kind, level } = plan[0]
          await tap('pad:' + pad)
          if (level === 1) await tap('tower:' + kind)
          const command = level === 1 ? 'build' : 'upgrade'
          if (await button(command).isDisabled()) {
            await tap('deselect')
            break
          }
          await tap(command)
          plan.shift()
        }
        await tap('wave')
        waves++
        const boss = stage % 4 === 0 && wave === map.waves.length
        const round = stage === 3 && wave === 2
        if (boss || round) {
          await page.waitForFunction(({ key, wave, boss }) => {
            if (document.querySelector('.result, [data-do="perk:power"]')) return true
            const text = localStorage.getItem(key)
            const g = text && JSON.parse(text).profile.game
            if (!g || g.wave !== wave || g.phase !== 'wave') return false
            return boss
              ? g.enemies.some((e: { kind: string; elapsed: number }) =>
                ['crown', 'tide', 'eclipse'].includes(e.kind) && e.elapsed >= 2.1)
              : g.enemies.length >= 3
          }, { key: SAVE_KEY, wave, boss }, { timeout: 45_000 })
          if (!await outcome.isVisible()) await capture(boss ? 'boss-' + stage : 'fork')
        }
        await outcome.waitFor({ timeout: 45_000 })
        if (await end.isVisible()) {
          const title = await end.locator('h1').innerText()
          assert.match(title, /방어 성공|왕국에 빛이 돌아왔어요/, await end.innerText())
          assert.equal(wave, map.waves.length)
          break
        }
        assert.ok(wave < map.waves.length, 'Missing final result')
        await tap('perk:power')
      }
      await page.waitForFunction(({ key, stage }) => {
        const text = localStorage.getItem(key)
        const p = text && JSON.parse(text).profile
        return p && p.game === null && p.stats.wins === stage && p.stars[stage - 1] > 0
      }, { key: SAVE_KEY, stage })
      const p = await saved()
      const stars = p.stars.reduce((a, b) => a + b, 0)
      assert.equal(p.stats.losses, 0)
      assert.equal(p.stats.bosses, Math.floor(stage / 4))
      assert.equal(p.stats.daily, 0)
      assert.ok(p.tutorial)
      assert.deepEqual([...p.built].sort(), pair)
      assert.deepEqual(p.training, { power: 0, life: 0, gold: 0 })
      assert.equal(p.adDay, '')
      assert.deepEqual(p.receipts, [])
      assert.deepEqual(p.claimed, [])
      assert.equal(p.gems, 3 * (stage + Math.floor(stage / 4)))
      assert.equal(p.coins, 50 * stage + 5 * stage * (stage + 1) / 2 + stars * 10)
      assert.deepEqual(errors, [])
      log(stage + '/12 ' + map.name + ' WIN, waves=' + wave + ' stars=' + p.stars[stage - 1] +
        ' running=' + stars + '/36 bosses=' + p.stats.bosses + ' coins=' + p.coins + ' gems=' + p.gems)
      if (stage < STAGES.length) await tap('next')
      else await capture('victory')
    }
    const before = await saved()
    await tap('home')
    await button('play').waitFor()
    await page.reload()
    await button('play').waitFor()
    const after = await saved()
    assert.deepEqual({ ...after, revision: 0 }, { ...before, revision: 0 })
    assert.equal(after.stats.wins, 12)
    assert.equal(after.stats.bosses, 3)
    assert.ok(after.stars.every(x => x > 0))
    assert.deepEqual(errors, [])
    log('PASS 12/12 stages, stars=' + after.stars.join(',') + ', ' + waves + ' waves, ' +
      taps + ' touchscreen taps, no purchases/ads/training, reload identical')
    // Exercise the unlocked skill separately so the 12-stage results stay comparable.
    if(strategy==='star') {
      await tap('challenge')
      await tap('free:4')
      await tap('wave')
      await tap('light')
      const active=(await saved()).game!
      assert.equal(active.light?.used,true)
      await capture('time')
      await tap('pause')
      await tap('leave')
      await tap('home')
      const stable=await saved()
      for(const round of [1,2]){
        await tap('challenge');await tap('daily')
        const daily=(await saved()).game!
        assert.equal(daily.mode,'daily')
        const plan=orders(daily.stage,'star')
        await tap('speed');await tap('speed')
        for(let i=0;i<STAGES[daily.stage-1].waves.length;i++){
          while(plan.length){
            const {pad,kind,level}=plan[0]
            await tap('pad:'+pad)
            if(level===1)await tap('tower:'+kind)
            const cmd=level===1?'build':'upgrade'
            if(await button(cmd).isDisabled()){await tap('deselect');break}
            await tap(cmd);plan.shift()
          }
          await tap('wave')
          await outcome.waitFor({timeout:45000})
          if(await end.isVisible())break
          await tap('perk:power')
        }
        const result=await saved()
        assert.equal(result.stats.daily,1)
        assert.equal(result.stats.wins,stable.stats.wins+round)
        assert.equal(result.gems,stable.gems+5)
        assert.equal(result.coins,stable.coins+40+20*round)
        assert.deepEqual(result.stars,stable.stars)
        log('PASS daily '+daily.day+' map '+daily.stage+' attempt '+round+', cumulative gems +5 coins +'+(40+20*round))
        await tap('home')
      }
      assert.deepEqual(errors,[])
      log('PASS free skill + two daily wins with one bonus, '+taps+' taps including challenges')
    }
  } catch (error) {
    log('FAIL stage=' + stage + ' wave=' + wave + ' taps=' + taps + ' pageErrors=' + JSON.stringify(errors))
    await capture('failure').catch(() => {})
    throw error
  } finally {
    await context.close()
  }
}

const browser = await chromium.launch({ headless: true })
try {
  if (process.env.PARALLEL === '1') {
    const results = await Promise.allSettled(strategies.map(strategy => campaign(browser, strategy)))
    for (const result of results) if (result.status === 'rejected') throw result.reason
  } else {
    for (const strategy of strategies) await campaign(browser, strategy)
  }
} finally {
  await browser.close()
}
