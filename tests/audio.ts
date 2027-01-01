// Observe the actual Web Audio graph in Chromium. Do not substitute the game
// clock, decoded files, source nodes, user gestures or save state.
import { enter } from './entry'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { cuts } from '../src/samples'
import { orders } from './strategies'
import { STAGES } from '../src/engine'
import { SAVE_KEY } from '../src/profile'

declare global {
  interface Window {
    meter?: AnalyserNode
    starts: { offset: number; rate: number; loop: boolean; seconds: number }[]
  }
}

const base = process.env.BASE_URL ?? 'http://127.0.0.1:5223/'
const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({
    isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul',
  })
  page.setDefaultTimeout(15_000)
  const errors: string[] = [], requests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', r => { if (r.url().endsWith('.mp3')) requests.push(r.url()) })
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()) })
  await page.addInitScript(() => {
    window.starts = []
    const compressor = AudioContext.prototype.createDynamicsCompressor
    AudioContext.prototype.createDynamicsCompressor = function () {
      const node = compressor.call(this)
      window.meter = this.createAnalyser()
      node.connect(window.meter)
      return node
    }
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args)
      window.starts.push({
        offset: args[1] ?? 0, rate: this.playbackRate.value,
        loop: this.loop, seconds: this.buffer!.duration,
      })
    }
  })
  const button = (id: string) => page.locator('[data-do="' + id + '"]:not([inert] *)').first()
  let taps = 0
  const tap = async (id: string) => { await button(id).tap(); taps++ }
  const screenshot = async (name: string) => page.screenshot({
    path: (process.env.SCREENSHOT_DIR ?? '.local') + '/audio-' + name + '.png',
  })
  const waitState = (state: AudioContextState) =>
    page.waitForFunction(s => window.meter?.context.state === s, state)
  const waitPeak = (audible: boolean) => page.waitForFunction(on => {
    const meter = window.meter!
    const samples = new Float32Array(meter.fftSize)
    meter.getFloatTimeDomainData(samples)
    const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0)
    return on ? peak > .005 && peak < 1 : peak < .00001
  }, audible)
  await enter(page,base)
  if (process.env.OFFLINE === '1') requests.length = 0
  await button('play').waitFor()
  assert.ok(await page.evaluate(() => navigator.maxTouchPoints > 0 && !window.meter))
  await tap('settings')
  await waitState('running')
  await page.waitForFunction(() => window.starts.some(s => s.loop))
  await waitPeak(true)
  await tap('toggle:music')
  await waitPeak(false)
  await screenshot('settings')
  await tap('toggle:sound')
  await waitState('suspended')
  assert.ok(await button('toggle:music').isDisabled())
  assert.deepEqual(requests.sort(), ['keep', 'watch'].map(n => new URL('sound/' + n + '.mp3', base).href))
  requests.length = 0
  await page.reload()
  await tap('settings')
  assert.equal(await button('toggle:sound').innerText(), '꺼짐')
  assert.equal(await page.evaluate(() => !!window.meter), false)
  assert.deepEqual(requests, [])
  await tap('toggle:sound')
  await waitState('running')
  assert.equal(await button('toggle:music').innerText(), '꺼짐')
  await tap('toggle:music')
  await waitPeak(true)
  await page.evaluate(() => (window.meter!.context as AudioContext).suspend())
  await tap('close')
  await waitState('running')
  await tap('challenge')
  await tap('free:4')
  await tap('pause')
  await waitState('suspended')
  await tap('settings')
  await tap('toggle:music')
  await tap('pause')
  const stopped = await page.evaluate(() => {
    window.meter!.fftSize = 32768
    return window.meter!.context.currentTime
  })
  await tap('close')
  await waitState('running')
  // Include the beginning of playback, when an unfinished music fade used
  // to leak through. The ready screen has no firing towers or new UI cues.
  await page.waitForFunction(t => window.meter!.context.currentTime - t > .18, stopped)
  const resumePeak = await page.evaluate(t => {
    const meter = window.meter!, c = meter.context
    const data = new Float32Array(meter.fftSize)
    meter.getFloatTimeDomainData(data)
    meter.fftSize = 2048
    return data.slice(-Math.floor((c.currentTime - t) * c.sampleRate))
      .reduce((max, v) => Math.max(max, Math.abs(v)), 0)
  }, stopped)
  assert.ok(resumePeak < .002, 'Music leaked on resume: ' + resumePeak)
  await tap('speed'); await tap('speed')
  const plan = orders(4, 'star')
  const waves = STAGES[3].waves.length
  for (let wave = 1; wave <= waves; wave++) {
    while (plan.length) {
      const { pad, kind, level } = plan[0]
      await tap('pad:' + pad)
      if (level === 1) await tap('tower:' + kind)
      const cmd = level === 1 ? 'build' : 'upgrade'
      if (await button(cmd).isDisabled()) { await tap('deselect'); break }
      await tap(cmd); plan.shift()
    }
    await tap('wave')
    if (wave === 1) {
      await waitPeak(true)
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
      await waitState('suspended')
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow')))
      await button('restart').waitFor()
      assert.equal(await page.evaluate(() => window.meter!.context.state), 'suspended')
      await tap('close')
      await waitState('running')
      await waitPeak(true)
    }
    if (wave === waves) {
      await page.locator('#boss').waitFor()
      await screenshot('boss')
      await page.locator('.result').waitFor()
    } else await tap('perk:power')
  }
  const starts = await page.evaluate(() => window.starts)
  const loops = starts.filter(s => s.loop)
  assert.equal(loops.length, 1)
  assert.ok(Math.abs(loops[0].seconds - 32) < .01)
  const effects = starts.filter(s => !s.loop)
  assert.ok(effects.every(s => Math.abs(s.seconds - 4.026) < .01))
  const counts = Object.fromEntries(Object.entries(cuts).map(([key, [offset]]) =>
    [key, effects.filter(s => s.offset === offset).length]))
  assert.equal(counts.boss, 1)
  assert.equal(counts.wave, waves)
  assert.ok(counts.bolt > 0 && counts.bell > 0)
  assert.ok(effects.some(s => s.offset === cuts.build[0] && s.rate === 1))
  assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).profile.stats.bosses, SAVE_KEY), 1)
  assert.deepEqual(errors, [])
  console.log('PASS Chromium', browser.version(), taps, 'taps, music, mute/reload, suspend, pagehide/pageshow, boss',
    { resumePeak, ...counts })
} finally {
  await browser.close()
}
