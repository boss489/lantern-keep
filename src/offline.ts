import { btn } from './ui'

const scope = new URL('/lantern-keep/', location.href).href
const script = scope + 'sw.js'
function serviceWorker() {
  try {
    if (import.meta.env.PROD && new URL('.', location.href).href === scope &&
        'caches' in window && window.isSecureContext) return navigator.serviceWorker
  } catch { /* storage access denied */ }
}
const service = serviceWorker()
let registration: ServiceWorkerRegistration | undefined
let ready = false, busy = '', note = ''
let prompt: (Event & { prompt(): Promise<void> }) | undefined
const failed = '파일을 저장하지 못했어요. 연결과 저장 공간을 확인하고 다시 시도하세요.'
const otherTab = '다른 등불 왕국 탭을 닫고 다시 시도하세요.'
const seen = new WeakSet<ServiceWorker>()

// Keep the sheet and its keyboard focus in place while progress changes.
export function renderOffline() {
  const online = navigator.onLine
  const waiting = registration?.waiting
  const active = registration?.active
  const badge = document.querySelector<HTMLElement>('#offline-label')
  if (badge) {
    const label = busy ? '확인 중' : waiting ? '업데이트' : !online ? '오프라인' : ready ? '저장됨' : '설치'
    badge.textContent = label
    badge.parentElement!.setAttribute('aria-label',label+' · 설치 및 오프라인 플레이')
  }
  const status = document.getElementById('offline-status')
  if (!status) return
  const inGame = !!document.querySelector('.battle')
  const text = !service ? '이 환경에서는 오프라인 저장을 지원하지 않아요.'
    : ready ? '오프라인 플레이 가능' : '오프라인 파일이 필요해요.'
  status.textContent = (online ? '' : '연결 끊김 · ') + text
  document.getElementById('offline-note')!.textContent = busy || note || (waiting
    ? inGame ? '새 버전이 준비됐어요. 전투를 마치고 지도에서 적용하세요.'
      : '새 버전이 준비됐어요. 지금 적용하면 게임을 다시 열어요. 모든 탭을 닫아도 적용돼요.'
    : ready ? '다음에 이 주소를 열면 저장한 전투를 이어갈 수 있어요.'
      : '처음 저장할 때는 인터넷 연결이 필요해요.')
  const actions = document.getElementById('offline-actions')!
  let html = ''
  if (service && !busy) {
    if (waiting && !inGame) html += btn('pack-apply','새 버전으로 다시 열기','primary wide')
    if (!waiting) html += btn('pack-save',ready?'업데이트 확인':'오프라인 저장 · 약 660 KB',
      ready?'secondary wide':'primary wide',!online)
    if (ready && prompt) html += btn('pack-install','홈 화면에 설치','primary wide')
    if (active && !inGame) html += btn('pack-remove','오프라인 파일 삭제','secondary wide')
  }
  if (actions.dataset.html !== html) {
    actions.innerHTML = html
    actions.dataset.html = html
  }
}

function send(worker: ServiceWorker, action: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const { port1, port2 } = new MessageChannel()
    const timer = setTimeout(() => { port1.close(); reject(Error('No reply')) }, action==='repair'?60000:6000)
    port1.onmessage = e => { clearTimeout(timer); port1.close(); resolve(e.data) }
    worker.postMessage(action, [port2])
  })
}

export async function inspectOffline() {
  const active = registration?.active
  const ok = active && await send(active,'status').catch(()=>'failed') === 'ready'
  if (active === registration?.active) {
    if (ready && !ok) note = '일부 파일이 없어요. 인터넷에 연결해 다시 저장하세요.'
    ready = !!ok
  }
  renderOffline()
}

function observe(worker: ServiceWorker | null) {
  if (!worker || seen.has(worker)) return
  seen.add(worker)
  const change = () => {
    if (!registration) return
    switch (worker.state) {
      case 'installing': busy = '파일을 확인하고 있어요.'; note = ''; break
      case 'installed': busy = registration?.active ? '' : '저장을 마치고 있어요.'; break
      case 'activating': busy = '오프라인 파일을 준비하고 있어요.'; break
      case 'activated': busy = ''; void inspectOffline(); break
      case 'redundant':
        if (registration.active !== worker && !registration.installing && !registration.waiting &&
            registration.active?.state !== 'activating') {
          busy = ''
          note = failed
        }
        break
    }
    renderOffline()
  }
  worker.addEventListener('statechange', change)
  change()
}

function watch(reg: ServiceWorkerRegistration) {
  if (reg.scope !== scope || [reg.active, reg.installing, reg.waiting].some(w => w && w.scriptURL !== script))
    throw Error('Unrelated worker')
  registration = reg
  reg.onupdatefound = () => observe(reg.installing)
  observe(reg.installing || reg.waiting || (reg.active?.state==='activating' ? reg.active : null))
  void inspectOffline()
}

export function initOffline() {
  window.addEventListener('offline',renderOffline)
  window.addEventListener('online',() => {
    renderOffline()
    if (registration && !busy && !registration.waiting) void registration.update().catch(()=>{})
  })
  if (!service) return
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault()
    prompt = e as typeof prompt
    renderOffline()
  })
  window.addEventListener('appinstalled', () => { prompt = undefined; renderOffline() })
  service.addEventListener('message', e => {
    if (busy && (e.source as ServiceWorker)?.scriptURL === script && e.data?.type === 'lantern-progress') {
      busy = '파일 저장 중 · ' + e.data.done + ' / ' + e.data.total
      renderOffline()
    }
  })
  const reconnect = () => service.getRegistration(scope).then(reg => {
    if (reg?.scope === scope) watch(reg)
  }).catch(()=>{})
  service.addEventListener('controllerchange', reconnect)
  void reconnect()
}

// Only the explicitly confirmed lobby action can request a reload.
export async function manageOffline(action: string, canReload: () => boolean) {
  if (busy || !service) return
  note = ''
  busy = '확인하고 있어요.'
  renderOffline()
  try {
    let reg = registration
    if (action === 'pack-install') {
      await prompt?.prompt()
      prompt = undefined
    } else if (action === 'pack-apply' || action === 'pack-delete') {
      const apply = action === 'pack-apply'
      const worker = apply ? reg?.waiting : reg?.active
      if (!worker) throw Error()
      const result = await send(worker,apply?'apply':'remove')
      if (result === 'busy') note = otherTab
      else if (result !== 'ok') throw Error()
      else if (apply) {
        // skipWaiting may reply while the browser is still switching controllers.
        if (worker.state !== 'activated') await new Promise<void>((resolve,reject) => {
          const timer = setTimeout(reject,6000)
          worker.addEventListener('statechange', () => {
            if (worker.state === 'activated') { clearTimeout(timer); resolve() }
          })
        })
        if (canReload()) location.reload()
      } else {
        registration = undefined
        ready = false
        note = '오프라인 파일을 삭제했어요. 게임 기록은 그대로예요.'
      }
    } else if (action === 'pack-save') {
      if (!reg?.active) {
        reg = await service.register(script,{scope,updateViaCache:'none'})
        watch(reg)
      } else await reg.update()
      // Re-registering immediately after removal can reuse the same active
      // worker without firing install. Check the actual files in either case.
      if (reg.active && !reg.installing && !reg.waiting) {
        await inspectOffline()
        if (!ready) {
          if (await send(reg.active,'repair') !== 'ready') throw Error()
          await inspectOffline()
        }
        note = ready ? '최신 버전이에요.' : failed
      }
    }
  } catch {
    note = failed
  } finally {
    if (!registration?.installing) busy = ''
    renderOffline()
  }
}
