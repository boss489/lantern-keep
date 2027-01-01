import test from 'node:test'
import { run } from './strategies'
import assert from 'node:assert/strict'
import { build, createGame, startWave, step } from '../src/engine'
import {
  ProfileStore, SAVE_KEY, MIRROR_KEY, newProfile, unlocked, campaignGoal, train, trainCost, finish, missions, claim,
  PRODUCTS, equip, buy, mockPurchase, restore, today, mockAd,
} from '../src/profile'
import type { Profile } from '../src/profile'
import type { Game, Mode } from '../src/model'

class Memory {
  data = new Map<string, string>()
  blocked = false
  full = false
  getItem(key: string) {
    if (this.blocked) throw Error('Storage disabled')
    return this.data.get(key) ?? null
  }
  setItem(key: string, value: string) {
    if (this.full) throw Error('Storage full')
    this.data.set(key, value)
  }
}

let serial = 0
function start(p: Profile, stage = 1, mode: Mode = 'campaign', day = '2026-12-30') {
  const game = createGame(stage, mode, p.training, 'run-' + (++serial), day, 123)
  p.game = game
  return game
}

// These fixtures isolate settlement from combat. The stage tests use full waves.
function won(g: Game, stars = 3) {
  g.phase = 'won'
  g.stars = stars
  g.seen.push('dash')
  g.built.push('star')
  g.kills = 20
  g.upgrades = 2
  return g
}

test('프로필 최초 상태와 캠페인 순서, 자유 도전은 캠페인에 영향 없음', () => {
  const p = newProfile()
  assert.equal(unlocked(p), 1)
  assert.equal(finish(p, won(start(p, 2))), null)
  assert.equal(p.coins, 0)
  assert.deepEqual(finish(p, won(start(p, 12, 'free'))), { coins: 20, gems: 0, stars: 3, first: false })
  assert.equal(unlocked(p), 1)
  assert.equal(p.stars[11], 0)
})

test('음악 설정이 없는 버전 1 백업의 음소거, 전투와 재화 유지', () => {
  const store = new ProfileStore(new Memory()), p = store.load()
  delete p.settings.music
  p.settings.sound = false
  p.coins = 125
  const game = start(p)
  build(game, 1, 'star')
  startWave(game)
  step(game, 4)
  const restored = store.import(p, store.export(p))!
  assert.equal(restored.settings.sound, false)
  assert.equal(restored.coins, 125)
  assert.deepEqual(restored.game, game)
  restored.settings.music = false
  restored.settings.sound = true
  assert.ok(store.save(restored))
  assert.deepEqual(store.load(), restored)
})

test('잘못된 음악 설정이 있는 백업으로 현재 기록을 덮어쓰지 않음', () => {
  const store = new ProfileStore(new Memory()), p = store.load()
  assert.ok(store.save(p))
  const invalid = { ...p, settings: { ...p.settings, music: 'off' } } as unknown as Profile
  assert.equal(store.import(p, store.export(invalid)), null)
  assert.deepEqual(store.load(), p)
})

test('해금 전 종루와 시간등이 포함된 전투는 복원하지 않음', () => {
  const store = new ProfileStore(new Memory()), p = store.load()
  const game = start(p)
  game.light = { used: false, left: 0 }
  assert.equal(store.import(p, store.export(p)), null)
  delete game.light
  build(game, 1, 'bell')
  assert.equal(store.import(p, store.export(p)), null)
  p.stars[0] = 1
  assert.ok(store.import(p, store.export(p)))
})

test('캠페인 최초 보상, 최고 별 갱신, 반복 보상, 직전 결과 중복 반영 차단', () => {
  const p = newProfile()
  const g = won(start(p), 1)
  assert.deepEqual(finish(p, g), { coins: 65, gems: 3, stars: 1, first: true })
  assert.equal(finish(p, g), null)
  p.game = g
  assert.equal(finish(p, g), null)
  assert.equal(unlocked(p), 2)
  const improved = won(start(p))
  assert.equal(finish(p, g), null)
  assert.equal(finish(p, improved)?.coins, 40)
  assert.equal(finish(p, won(start(p), 2))?.coins, 20)
  assert.equal(p.gems, 3)
  assert.equal(p.stats.wins, 3)
  assert.equal(p.stars[0], 3)
  assert.deepEqual(p.seen, ['dash'])
  assert.deepEqual(p.built, ['star'])
})

test('전투 중 정산 금지, 패배 후 재도전은 새 기록', () => {
  const p = newProfile(), g = start(p)
  assert.equal(finish(p, g), null)
  g.phase = 'lost'
  g.kills = 5
  assert.deepEqual(finish(p, g), { coins: 0, gems: 0, stars: 0, first: false })
  assert.equal(p.stats.losses, 1)
  assert.equal(p.stats.kills, 5)
  assert.equal(p.game, null)
  assert.equal(unlocked(p), 1)
  assert.equal(finish(p, won(start(p)))?.first, true)
  assert.equal(p.stats.kills, 25)
})

test('일일 도전은 한국 시각 자정에 변경, 시계 되돌림과 재시도로 보너스 중복 불가', () => {
  assert.equal(today(new Date('2026-12-30T14:59:59Z')), '2026-12-30')
  assert.equal(today(new Date('2026-12-30T15:00:00Z')), '2026-12-31')
  const p = newProfile()
  const daily = (day: string) => finish(p, won(start(p, 8, 'daily', day)))
  assert.deepEqual(daily('2026-12-30'), { coins: 60, gems: 5, stars: 3, first: true })
  assert.equal(daily('2026-12-30')?.coins, 20)
  assert.equal(daily('2026-12-29')?.gems, 0)
  assert.equal(daily('2026-12-31')?.gems, 5)
  assert.equal(p.stats.daily, 2)
  assert.equal(unlocked(p), 1)
})

test('업적은 달성한 경우에만 한 번 수령, 새로고침 후에도 유지', () => {
  const store = new ProfileStore(new Memory())
  const p = store.load()
  assert.equal(claim(p, 'welcome'), false)
  finish(p, won(start(p)))
  assert.equal(claim(p, 'missing'), false)
  assert.equal(claim(p, 'welcome'), true)
  assert.equal(claim(p, 'welcome'), false)
  assert.ok(store.save(p))
  const loaded = store.load()
  assert.equal(claim(loaded, 'welcome'), false)
  assert.equal(loaded.coins, 125)
  assert.equal(loaded.gems, 6)
})

test('영구 성장 3종 각각 5단계, 잔액 미달 및 최대치 초과 차감 금지', () => {
  const p = newProfile()
  assert.equal(train(p, 'power'), false)
  for (const key of ['power', 'gold', 'life'] as const) {
    p.coins = 600
    for (let level = 0; level < 5; level++) {
      const old = p.coins
      assert.ok(train(p, key))
      assert.equal(p.coins, old - trainCost(level))
    }
    assert.equal(p.coins, 0)
    p.coins = 999
    assert.equal(train(p, key), false)
    assert.equal(p.coins, 999)
  }
  assert.deepEqual(p.training, { power: 5, gold: 5, life: 5 })
})

test('무광고·무구매 캠페인 별 36개와 업적으로 모든 스킨 교환 가능', () => {
  const p = newProfile()
  assert.equal(buy(p, PRODUCTS[0].sku), false)
  assert.equal(equip(p, PRODUCTS[0].skin), false)
  for (let stage = 1; stage <= 12; stage++) finish(p, won(start(p, stage)))
  for (const m of missions(p)) claim(p, m.id)
  assert.equal(unlocked(p), 12)
  assert.equal(p.stars.reduce((a, b) => a + b), 36)
  for (const item of PRODUCTS) {
    const before = p.gems
    assert.ok(buy(p, item.sku))
    assert.equal(buy(p, item.sku), false)
    assert.equal(p.gems, before - item.gems)
    assert.ok(equip(p, item.skin))
    assert.equal(p.skin, item.skin)
  }
  assert.deepEqual(p.receipts, [])
  assert.equal(p.adDay, '')
})

for (const { sku, skin } of PRODUCTS) {
  test(sku + ' 모의 결제 취소·실패·성공과 중복 주문, 새로고침 및 복원', () => {
    const store = new ProfileStore(new Memory()), p = store.load()
    for (const result of ['cancel', 'failure'] as const) {
      assert.equal(mockPurchase(p, sku, result), false)
      assert.deepEqual(p, newProfile())
    }
    assert.equal(mockPurchase(p, 'forged', 'success'), false)
    assert.equal(mockPurchase(p, sku, 'success', ''), false)
    assert.equal(mockPurchase(p, sku, 'success', 'order-42'), true)
    assert.equal(mockPurchase(p, sku, 'success', 'order-43'), false)
    assert.ok(store.save(p))
    const loaded = store.load()
    assert.equal(mockPurchase(loaded, sku, 'success', 'order-42'), false)
    const other = PRODUCTS.find(x => x.sku !== sku)!
    assert.equal(mockPurchase(loaded, other.sku, 'success', 'order-42'), false)
    assert.equal(loaded.receipts.length, 1)
    assert.equal(loaded.gems + loaded.coins, 0)
    assert.equal(restore(loaded), 0)
    loaded.skins = ['default']
    assert.equal(restore(loaded), 1)
    assert.equal(restore(loaded), 0)
    assert.deepEqual(loaded.skins, ['default', skin])
  })
}

test('선택형 모의 광고 완료 시 하루 한 번 지급, 중단·실패 보상 없음', () => {
  const store = new ProfileStore(new Memory()), p = store.load()
  assert.equal(mockAd(p, 'cancel'), false)
  assert.equal(mockAd(p, 'failure'), false)
  assert.equal(mockAd(p, 'success'), true)
  assert.equal(p.coins, 15)
  assert.ok(store.save(p))
  assert.equal(mockAd(store.load(), 'success'), false)
})

test('저장 파일로 전투 복원, 캠페인 데이터와 진행 중인 전투를 함께 검증', () => {
  const store = new ProfileStore(new Memory()), p = store.load()
  const g = start(p)
  p.tutorial = true
  p.settings.motion = false
  assert.ok(store.save(p))
  const text = store.export(p)
  const target = new ProfileStore(new Memory()), initial = target.load()
  assert.equal(target.import(initial, '{'), null)
  assert.equal(target.import(initial, text.replace('"coins":0', '"coins":888')), null)
  assert.equal(target.import(initial, store.export({ ...p, coins: -1 })), null)
  assert.equal(target.import(initial, store.export({ ...p, stars: [1, 2] })), null)
  assert.equal(target.import(initial, store.export({ ...p, game: { ...g, stage: 999 } })), null)
  const restored = target.import(initial, text)
  assert.ok(restored)
  assert.deepEqual(target.load().game, g)
  assert.equal(restored.settings.motion, false)
  assert.ok(restored.tutorial)
})

test('저장본 하나가 깨지면 최신 사본으로 일회성 보상도 복구', () => {
  const disk = new Memory(), store = new ProfileStore(disk)
  const p = store.load()
  finish(p, won(start(p)))
  assert.ok(store.save(p))
  assert.ok(claim(p, 'welcome'))
  assert.ok(store.save(p))
  disk.setItem(SAVE_KEY, 'partial')
  const recovered = store.load()
  assert.equal(store.status, 'recovered')
  assert.deepEqual(recovered, p)
  assert.equal(claim(recovered, 'welcome'), false)
  assert.ok(store.save(recovered))
  assert.equal(disk.getItem(SAVE_KEY), disk.getItem(MIRROR_KEY))
})

test('두 저장본이 모두 깨지면 원문 보관 후 새 프로필 저장', () => {
  const disk = new Memory(), store = new ProfileStore(disk)
  disk.setItem(SAVE_KEY, 'a')
  disk.setItem(MIRROR_KEY, 'b')
  const p = store.load()
  assert.equal(store.status, 'corrupt')
  assert.deepEqual(p, newProfile())
  assert.ok(store.save(p))
  assert.deepEqual(JSON.parse(disk.getItem(SAVE_KEY + '.damaged')!), ['a', 'b'])
})

test('다른 탭이 이미 저장한 기록을 이전 상태로 덮어쓰지 않음', () => {
  const disk = new Memory(), a = new ProfileStore(disk), b = new ProfileStore(disk)
  const first = a.load(), second = b.load()
  first.coins = 100
  assert.ok(a.save(first))
  second.coins = 10
  assert.equal(b.save(second), false)
  assert.equal(b.status, 'stale')
  assert.equal(b.load().coins, 100)
})

test('브라우저 저장 차단 및 용량 초과를 알리고 기존 저장본 유지', () => {
  const disk = new Memory(), store = new ProfileStore(disk)
  disk.blocked = true
  assert.deepEqual(store.load(), newProfile())
  assert.equal(store.status, 'unavailable')
  disk.blocked = false
  const p = store.load()
  assert.ok(store.save(p))
  disk.full = true
  p.coins++
  assert.equal(store.save(p), false)
  assert.equal(store.status, 'unavailable')
  assert.equal(store.load().coins, 0)
})

test('같은 탭의 이전 프로필도 최신 저장본을 덮어쓰지 못함', () => {
  const store = new ProfileStore(new Memory())
  const old = store.load(), live = store.load()
  assert.ok(mockPurchase(live, PRODUCTS[0].sku, 'success'))
  assert.ok(store.save(live))
  assert.equal(store.save(old), false)
  assert.equal(store.status, 'stale')
  assert.deepEqual(store.load(), live)
})

test('웨이브 중 재접속하면 적 좌표, 발사 간격, 불씨와 다음 결정 상태가 일치함', () => {
  const disk = new Memory(), store = new ProfileStore(disk)
  const p = store.load(), game = start(p)
  assert.ok(build(game, 0, 'star'))
  assert.ok(build(game, 1, 'frost'))
  assert.ok(startWave(game))
  step(game, 2.587)
  assert.ok(game.enemies.length)
  assert.ok(store.save(p))
  const next = new ProfileStore(disk).load()
  assert.deepEqual(next.game, game)
  assert.deepEqual(next.built, ['star', 'frost'])
  assert.ok(next.seen.length)
  step(game, 60)
  step(next.game!, 60)
  assert.equal(game.phase, 'choice')
  assert.deepEqual(next.game, game)
})

for (const strategy of ['star', 'volt'] as const) {
  test(strategy + ' 무료 조합으로 캠페인 전투·저장·정산을 거쳐 보석으로 스킨 3종 획득', () => {
    const store = new ProfileStore(new Memory())
    let p = store.load()
    for (let stage = 1; stage <= 12; stage++) {
      assert.equal(unlocked(p), stage)
      const result = run(stage, strategy, 'campaign', 0, game => {
        p.game = game
        assert.ok(store.save(p), stage + ' ' + game.phase)
        p = store.load()
        assert.deepEqual(p.game, game)
      })
      assert.equal(result.phase, 'won', stage + ' ' + strategy)
      assert.ok(finish(p, p.game!)?.first)
      assert.ok(store.save(p))
      p = store.load()
      assert.equal(finish(p, result), null)
    }
    assert.equal(p.stats.wins, 12)
    assert.equal(p.stats.bosses, 3)
    assert.equal(p.gems, 45)
    for (const m of missions(p)) claim(p, m.id)
    for (const item of PRODUCTS) assert.ok(buy(p, item.sku))
    assert.equal(p.skins.length, 4)
    assert.equal(p.adDay, '')
    assert.deepEqual(p.receipts, [])
    assert.deepEqual(p.training, { power: 0, life: 0, gold: 0 })
    assert.ok(store.save(p))
    assert.deepEqual(store.load(), p)
  })
}

test('완주까지 순서 유지, 완주 뒤 가장 앞선 미완벽 지도 안내와 최고기록 갱신', () => {
  const p=newProfile()
  assert.deepEqual(campaignGoal(p),{kind:'advance',stage:1,perfect:0,stars:0})
  p.stars=[2,3,1,0,0,0,0,0,0,0,0,0]
  assert.deepEqual(campaignGoal(p),{kind:'advance',stage:4,perfect:1,stars:6})
  p.stars=[2,3,3,3,3,1,3,3,3,3,3,3]
  assert.deepEqual(campaignGoal(p),{kind:'perfect',stage:1,perfect:10,stars:33})
  const before=structuredClone(p)
  assert.ok(finish(p,won(start(p,1,'free'),3)))
  assert.deepEqual(p.stars,before.stars)
  const lost=start(p,1)
  lost.phase='lost';lost.life=0
  assert.equal(finish(p,lost)?.coins,0)
  assert.deepEqual(p.stars,before.stars)
  assert.equal(finish(p,won(start(p,1),1))?.coins,20)
  assert.equal(campaignGoal(p).stage,1)
  assert.equal(finish(p,won(start(p,1),3))?.coins,30)
  assert.deepEqual(campaignGoal(p),{kind:'perfect',stage:6,perfect:11,stars:34})
  assert.equal(finish(p,won(start(p,6),3))?.coins,40)
  assert.deepEqual(campaignGoal(p),{kind:'complete',stage:12,perfect:12,stars:36})
})

test('지역 완벽 방어 보상은 각 지역 4개 지도 별 3개 조건, 기존 버전1 기록은 소급 가능',()=>{
  const store=new ProfileStore(new Memory())
  const legacy=store.load()
  legacy.stars=[2,3,3,3,3,3,3,3,3,3,3,3]
  legacy.claimed=['welcome','chapter1'];legacy.coins=100;legacy.gems=20
  assert.ok(store.save(legacy))
  const p=store.import(legacy,store.export(legacy))!
  assert.deepEqual(p.stars,legacy.stars);assert.equal(p.masteryClaimed,undefined)
  assert.equal(claim(p,'perfect1'),false)
  assert.ok(claim(p,'perfect2'));assert.ok(claim(p,'perfect3'))
  assert.deepEqual([p.coins,p.gems,p.masteryClaimed],[210,27,[2,3]])
  assert.deepEqual(p.claimed,legacy.claimed)
  finish(p,won(start(p,1),3))
  assert.ok(claim(p,'perfect1'));assert.ok(!claim(p,'perfect1'))
  assert.deepEqual([p.coins,p.gems,p.masteryClaimed],[280,29,[2,3,1]])
  assert.ok(store.save(p))
  const restored=store.load()
  assert.ok(!claim(restored,'perfect2'));assert.ok(!claim(restored,'perfect3'))
  assert.ok(claim(restored,'stars'));assert.deepEqual([restored.coins,restored.gems],[380,37])
  assert.deepEqual(restored.claimed,['welcome','chapter1','stars'])
  for(const masteryClaimed of [[1,1],[0],[4],['1'],null]){
    assert.equal(store.import(p,store.export({...restored,masteryClaimed} as Profile)),null)
  }
  assert.equal(store.import(p,store.export({...restored,stars:legacy.stars})),null)
})
