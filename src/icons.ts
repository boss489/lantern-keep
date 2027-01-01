// Small, hand-drawn interface glyphs. The viewBox is shared so text and icons line up.
const shapes = {
  shield:'<path d="M12 2 21 6V12Q20 18 12 22 4 18 3 12V6Z" fill="#2677ae" stroke="#abfaff"/><path d="M13 5 7 13h4l-1 6 7-9h-5Z" fill="#fff3ab" stroke="none"/>',
  coin:'<circle cx="12" cy="12" r="10" fill="#f3a335" stroke="#ffdc75"/><circle cx="12" cy="12" r="7" fill="#ffe370" stroke="#d58828"/><path fill="#d58b24" d="M12 5 16 12 12 19 8 12Z" stroke="none"/><path d="M6 7 9 5" stroke="#fff"/>',
  gem:'<path fill="#c28aff" stroke="#ebc1ff" d="M6 4h12l5 6-11 11L1 10Z"/><path d="M6 4 9 10 12 20 16 10 18 4M2 10H22" stroke="#8054cc"/><path d="m9 9 3-5 4 5" fill="#fff" stroke="none"/>',
  flame:'<path fill="#ff833d" stroke="#ffce60" d="M13 1c-7 6-2 8-7 10l-1-3C-4 26 28 28 19 8l-1 4Z"/><path fill="#ffef86" d="M12 10q-1 4-4 7a4 4 0 0 0 8 0Z" stroke="none"/>',
  heart:'<path d="M12 21Q-2 12 3 5Q7 1 12 6Q17 1 21 5Q26 12 12 21Z" fill="#fa6874" stroke="#ffb290"/><path d="M5 9Q5 6 8 6"/>',
  star:'<path d="m12 1 3.3 7 7.7 1-5.6 5.3 1.5 7.7-6.9-3.8L5 22l1.5-7.7L1 9l7.7-1Z" fill="#ffcb48" stroke="#fff0a7"/><path stroke="none" fill="#fff19c" d="M12 5v8l-6-3 4-.7Z"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" stroke-width="2.3"/>',
  gear:'<path d="M10 3h4l1 2 2 1 2-1 2 4-2 1v4l2 1-2 4-2-1-2 1-1 2h-4l-1-2-2-1-2 1-2-4 2-1v-4L3 9l2-4 2 1 2-1Z"/><circle cx="12" cy="12" r="3.5"/>',
  close:'<path d="m6 6 12 12M6 18 18 6" stroke-width="2.5"/>',
  lock:'<path d="M7 11V7a5 5 0 0 1 10 0v4" stroke-width="2.5"/><rect x="4" y="10" width="16" height="12" rx="3" fill="currentColor"/><path d="M12 15v3" stroke="#37455a" stroke-width="3"/>',
  play:'<path d="M6 3 21 12 6 21Z" fill="currentColor"/>',
  pause:'<rect x="5" y="4" width="4" height="16" rx="1" fill="currentColor"/><rect x="15" y="4" width="4" height="16" rx="1" fill="currentColor"/>',
  back:'<path d="m15 5-7 7 7 7" stroke-width="3"/>',
  next:'<path d="m9 5 7 7-7 7" stroke-width="3"/>',
  check:'<path d="m4 12 5 5L20 6" stroke-width="3"/>',
  wave:'<path d="M5 22V3l14 3-3 4 3 4-14-2" fill="#72c9cf" stroke="#b4faff"/>',
  book:'<path d="M2 5q5-3 10 1 5-4 10-1v15q-5-3-10 1-5-4-10-1Z" stroke="#edc374" fill="#3d6590"/><path d="M12 6v15M5 9l4 1m-4 2 4 1m6-3 4-1m-4 4 4-1" stroke="#ffebb8"/>',
  shop:'<path d="M4 10v10h16V10ZM9 20v-6h5v6" fill="#ac6b49" stroke="#ffd786"/><path d="M2 10 6 3h12l4 7q-2 4-5 1-3 3-5 0-3 3-5 0-3 3-5-1Z" fill="#ed7771" stroke="#ffd296"/><path d="M9 4 7 10m8-6 2 6" stroke="#ffe7b6" stroke-width="2.5"/>',
  train:'<path d="M12 1v21M4 9l8-8 8 8" stroke="#ffdd82" stroke-width="2.4"/><path d="M12 18Q1 17 2 7q9 1 10 11Zm0 3q11-1 10-12-9 2-10 12Z" fill="#63c49e" stroke="#bcfca2"/>',
  trophy:'<path stroke="#efac4f" d="M6 6H2q0 7 6 7m10-7h4q0 7-6 7"/><path d="M6 3h12q0 11-5 12v3l4 3H7l4-3v-3Q6 14 6 3Z" fill="#f2a443" stroke="#ffe68a"/><path d="M12 6 10 9l2 3 2-3Z" fill="#fff0ab" stroke="none"/>',
  compass:'<circle cx="12" cy="12" r="10" fill="#364865" stroke="#ffd889"/><path d="m18 5-4 9-9 5 4-10Z" fill="#72e6d0" stroke="#c3ffed"/><path d="m18 5-4 9-5-5Z" fill="#ff806a" stroke="#ffb694"/>',
  retry:'<path d="M5 8a8 8 0 1 1-1 7M4 3v6h6" stroke-width="2.5"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 12v5m0-10v.2" stroke-width="2.5"/>',
  map:'<path d="m2 5 7-2 6 2 7-2v16l-7 2-6-2-7 2Zm7-2v16m6 2V5"/>',
  medal:'<path d="M5 2h5l5 9-5 2Z" fill="#db5471" stroke="#fd95a0"/><path d="M19 2h-5L9 11l5 2Z" fill="#27888a" stroke="#7de8d1"/><path d="M12 8l7 3v4q-1 5-7 8-6-3-7-8v-4Z" fill="currentColor" stroke="#fff4cd" stroke-width="1.2"/><path d="M12 10l1.6 3.6L17 15l-3.4 1.4L12 20l-1.6-3.6L7 15l3.4-1.4Z" fill="#593656" stroke="none"/>',
  crown:'<path fill="#ffb646" stroke="#fff49d" d="M2 6l5 4 5-7 5 7 5-4-3 13H5Z"/>',
}
export type Icon = keyof typeof shapes
export function icon(key:Icon, size=20) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${shapes[key]}</svg>`
}
export function stars(n:number) {
  return [1,2,3].map(x=>`<i class="${x>n?'empty':''}">${icon('star',19)}</i>`).join('')
}

export function medal(rank:number,size=22) {
  return `<span class="medal" style="color:${['#65829c','#e79256','#c7e5ff','#ffce44'][rank]}">${icon('medal',size)}</span>`
}

// A swivelling lantern above a striped stone lighthouse.
export function beacon(size = 48, lower = false) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 64 64">
    <g transform="${lower?'translate(0 38) scale(1 -1)':''}">
      <path d="M32 19 1 1v18l31 2 31-2V1Z" fill="#ffef93" opacity=".4"/>
      <path d="M32 19 3 5v8l29 8 29-8V5Z" fill="#ffeeb1" opacity=".8"/>
    </g>
    <g stroke="#152441" stroke-width="2.5" stroke-linejoin="round">
      <path d="M26 23h12l6 32H20Z" fill="#ffebbf"/>
      <path d="m25 30 15 5 1 7-18-6Z" fill="#ea635d" stroke="none"/>
      <path d="M22 24h20v4H22z" fill="#789bc0"/>
      <path d="M25 14h14v10H25Z" fill="#ffcf55"/>
      <path d="m21 14 11-9 11 9Z" fill="#f5715e"/>
      <path d="M29 54v-9a3 3 0 0 1 6 0v9" fill="#345078"/>
      <path d="M9 53q6-6 12 0t12 0 12 0 12 0v5H9" fill="#4bbcc4" stroke="#a5f4ea" stroke-width="2"/>
    </g>
    <circle cx="32" cy="19" r="4" fill="#fffde0"/>
  </svg>`
}
