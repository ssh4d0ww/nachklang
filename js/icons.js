// Custom, simple line icons (24×24)
const S = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';

const ICONS = {
  play: '<path fill="currentColor" d="M8.2 5.3c0-.8.9-1.3 1.6-.9l9.4 5.9c.7.4.7 1.4 0 1.8l-9.4 5.9c-.7.4-1.6-.1-1.6-.9z"/>',
  pause: '<rect fill="currentColor" x="6.5" y="5" width="4" height="14" rx="1.2"/><rect fill="currentColor" x="13.5" y="5" width="4" height="14" rx="1.2"/>',
  next: '<path fill="currentColor" d="M5.5 6.6c0-.8.9-1.3 1.6-.8l7.6 5.4c.6.4.6 1.2 0 1.6l-7.6 5.4c-.7.5-1.6 0-1.6-.8z"/><rect fill="currentColor" x="16.3" y="5.5" width="2.4" height="13" rx="1.1"/>',
  prev: '<path fill="currentColor" d="M18.5 6.6c0-.8-.9-1.3-1.6-.8l-7.6 5.4c-.6.4-.6 1.2 0 1.6l7.6 5.4c.7.5 1.6 0 1.6-.8z"/><rect fill="currentColor" x="5.3" y="5.5" width="2.4" height="13" rx="1.1"/>',
  shuffle: `<g ${S}><path d="M4 7.5h2.8c1.8 0 3 .9 4 2.4l2.4 3.9c.9 1.5 2.2 2.4 4 2.4H20"/><path d="M4 16.2h2.8c1.3 0 2.3-.5 3.1-1.3"/><path d="M13.9 8.8c.8-.8 1.8-1.3 3.1-1.3H20"/><path d="m17.6 5 2.5 2.5-2.5 2.5"/><path d="m17.6 13.7 2.5 2.5-2.5 2.5"/></g>`,
  repeat: `<g ${S}><path d="M4.5 11.2V9.8a2.8 2.8 0 0 1 2.8-2.8H19"/><path d="m16.5 4.5 2.5 2.5-2.5 2.5"/><path d="M19.5 12.8v1.4a2.8 2.8 0 0 1-2.8 2.8H5"/><path d="m7.5 19.5-2.5-2.5 2.5-2.5"/></g>`,
  heart: `<path ${S} d="M12 19.5s-7.2-4.4-7.2-9.9A4.1 4.1 0 0 1 12 7a4.1 4.1 0 0 1 7.2 2.6c0 5.5-7.2 9.9-7.2 9.9z"/>`,
  heartFilled: '<path fill="currentColor" d="M12 19.5s-7.2-4.4-7.2-9.9A4.1 4.1 0 0 1 12 7a4.1 4.1 0 0 1 7.2 2.6c0 5.5-7.2 9.9-7.2 9.9z"/>',
  queue: `<g ${S}><path d="M4 6.5h12"/><path d="M4 11.5h12"/><path d="M4 16.5h7"/></g><path fill="currentColor" d="M15 14.4c0-.6.7-1 1.2-.7l3.9 2.4c.5.3.5 1 0 1.3l-3.9 2.4c-.5.3-1.2-.1-1.2-.7z"/>`,
  more: '<circle fill="currentColor" cx="6" cy="12" r="1.7"/><circle fill="currentColor" cx="12" cy="12" r="1.7"/><circle fill="currentColor" cx="18" cy="12" r="1.7"/>',
  close: `<g ${S}><path d="M6.5 6.5l11 11"/><path d="M17.5 6.5l-11 11"/></g>`,
  volume: `<g ${S}><path d="M4.5 9.6h2.8l4.2-3.7v12.2l-4.2-3.7H4.5z"/><path d="M15.3 9.2a4 4 0 0 1 0 5.6"/><path d="M17.9 6.6a7.6 7.6 0 0 1 0 10.8"/></g>`,
  phone: `<g ${S}><rect x="7" y="3" width="10" height="18" rx="2.6"/><path d="M11 17.6h2"/></g>`,
  computer: `<g ${S}><rect x="3.5" y="5" width="17" height="11" rx="2"/><path d="M9 20h6"/><path d="M12 16v4"/></g>`,
  speaker: `<g ${S}><rect x="6" y="3" width="12" height="18" rx="3"/><circle cx="12" cy="14" r="3"/><circle cx="12" cy="7.6" r=".6" fill="currentColor"/></g>`,
  tv: `<g ${S}><rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 20h8"/></g>`,
  device: `<g ${S}><rect x="5" y="4" width="14" height="16" rx="3"/><circle cx="12" cy="13" r="3"/></g>`,
  library: `<g ${S}><rect x="4" y="4.5" width="3.2" height="15" rx="1"/><rect x="9.6" y="4.5" width="3.2" height="15" rx="1"/><path d="m15.4 5.6 3-.8 3.2 13.9-3 .8z"/></g>`,
  search: `<g ${S}><circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.6 15.6 4.4 4.4"/></g>`,
  recent: `<g ${S}><circle cx="12" cy="12" r="7.8"/><path d="M12 7.6V12l3 1.8"/></g>`,
  grid: `<g ${S}><rect x="4.5" y="4.5" width="6.2" height="6.2" rx="1.6"/><rect x="13.3" y="4.5" width="6.2" height="6.2" rx="1.6"/><rect x="4.5" y="13.3" width="6.2" height="6.2" rx="1.6"/><rect x="13.3" y="13.3" width="6.2" height="6.2" rx="1.6"/></g>`,
  pin: `<g ${S}><path d="M9 4.5h6l-.7 5.600 2.700 3.100H7l2.700-3.100z"/><path d="M12 13.200v6.300"/></g>`,
  sliders: `<g ${S}><path d="M4.5 7.500h6M16 7.500h3.500M4.5 16.500H8M13.500 16.500h6"/><circle cx="13.200" cy="7.500" r="2.500"/><circle cx="10.800" cy="16.500" r="2.500"/></g>`,
  sort: `<g ${S}><path d="M4.5 7h15"/><path d="M4.5 12h10"/><path d="M4.5 17h5"/></g>`,
  dice: `<g ${S}><rect x="4.5" y="4.5" width="15" height="15" rx="4"/></g><g fill="currentColor"><circle cx="9" cy="9" r="1.35"/><circle cx="15" cy="15" r="1.35"/><circle cx="12" cy="12" r="1.35"/></g>`,
  link: `<g ${S}><path d="M10.2 13.800a3.600 3.600 0 0 0 5.100 0l2.900-2.900a3.600 3.600 0 0 0-5.100-5.100l-1 1"/><path d="M13.800 10.200a3.600 3.600 0 0 0-5.100 0l-2.900 2.900a3.600 3.600 0 0 0 5.100 5.100l1-1"/></g>`,
  back: `<path ${S} d="M14.5 5.5 8 12l6.5 6.5"/>`,
  chevron: `<path ${S} d="m9.5 6 6 6-6 6"/>`,
  winMin: `<path ${S} d="M6.5 12h11"/>`,
  winMax: `<rect ${S} x="6.8" y="6.8" width="10.4" height="10.4" rx="2"/>`,
  stats: `<g ${S}><path d="M5.5 19v-6"/><path d="M12 19V5"/><path d="M18.5 19v-9"/></g>`,
  cinema: `<g ${S}><rect x="3.5" y="5.5" width="17" height="13" rx="2.6"/><path d="m3.8 14.8 4.4-3.9 3.6 3.2 3-2.4 5.4 4.4"/><circle cx="15.6" cy="9.2" r=".9" fill="currentColor"/></g>`,
  expand: `<g ${S}><path d="M9 5H5v4"/><path d="M15 5h4v4"/><path d="M9 19H5v-4"/><path d="M15 19h4v-4"/></g>`,
  palette: `<g ${S}><path d="M12 4.2a7.8 7.8 0 1 0 0 15.6c1.3 0 1.9-.9 1.6-2-.4-1.5.5-2.6 2-2.6h1.6c1.7 0 2.6-1.2 2.6-2.9 0-4.6-3.5-8.1-7.8-8.1z"/><circle cx="8.4" cy="11" r=".9" fill="currentColor"/><circle cx="11.6" cy="8.2" r=".9" fill="currentColor"/><circle cx="15.4" cy="9.8" r=".9" fill="currentColor"/></g>`,
  radio: `<g ${S}><circle cx="12" cy="12" r="2"/><path d="M8.2 15.800a5.400 5.400 0 0 1 0-7.600"/><path d="M15.800 8.200a5.400 5.400 0 0 1 0 7.600"/><path d="M5.500 18.500a9.200 9.200 0 0 1 0-13"/><path d="M18.500 5.500a9.200 9.200 0 0 1 0 13"/></g>`,
  gear: `<g ${S}><circle cx="12" cy="12" r="2.9"/><path d="M12 3.8l1.2 2.3 2.5.6 2.2-1.2 1.6 1.6-1.2 2.2.6 2.5 2.3 1.2-2.3 1.2-.6 2.5 1.2 2.2-1.6 1.6-2.2-1.2-2.5.6L12 21.2l-1.2-2.3-2.5-.6-2.2 1.2-1.6-1.6 1.2-2.2-.6-2.5L2.8 13l2.3-1.2.6-2.5-1.2-2.2 1.6-1.6 2.2 1.2 2.5-.6z"/></g>`,
  sidebar: `<g ${S}><rect x="3.8" y="5" width="16.4" height="14" rx="3.2"/><path d="M9.4 5v14"/></g>`,
  sparkle: '<path fill="currentColor" d="M10 4.5c.5 3.900 1.700 5.100 5.600 5.600-3.900.5-5.100 1.700-5.600 5.600-.5-3.900-1.700-5.100-5.600-5.600 3.900-.5 5.100-1.700 5.600-5.600zM17.300 13.500c.3 2 .9 2.600 2.900 2.900-2 .3-2.600.9-2.900 2.900-.3-2-.9-2.600-2.900-2.900 2-.3 2.600-.9 2.900-2.900z"/>',
  tray: `<g ${S}><path d="M5 13.500V17a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3.500"/><path d="M12 4.500v9"/><path d="m8.500 10.300 3.500 3.500 3.500-3.500"/></g>`,
  power: `<g ${S}><path d="M12 4.200v7.300"/><path d="M7.600 7.100a6.900 6.900 0 1 0 8.800 0"/></g>`,
  reload: `<g ${S}><path d="M18.900 10.200A7.200 7.200 0 1 0 19 14"/><path d="M19.300 5.600v4.700h-4.700"/></g>`,
  logout: `<g ${S}><path d="M13.500 5H8a2.200 2.200 0 0 0-2.200 2.200v9.600A2.200 2.200 0 0 0 8 19h5.500"/><path d="M11 12h9"/><path d="m16.800 8.800 3.200 3.200-3.200 3.200"/></g>`,
  pulse: `<path ${S} d="M3.5 12.5h4l2.2-6 4 11.5 2.3-5.5h4.5"/>`,
  home: `<path ${S} d="M4.5 11 12 4.8 19.5 11v7a1.6 1.6 0 0 1-1.6 1.6h-3.4v-5.2h-5v5.2H6.1A1.6 1.6 0 0 1 4.5 18z"/>`,
  down: `<path ${S} d="m6 9.5 6 6 6-6"/>`,
  plus: `<g ${S}><path d="M12 5.5v13"/><path d="M5.5 12h13"/></g>`,
  logo: '<circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3.4" fill="currentColor"/><path d="M12 3.8a8.2 8.2 0 0 1 8.2 8.2" fill="none" stroke="#ff4d4d" stroke-width="1.8" stroke-linecap="round"/>',
};

export function icon(name, cls = "") {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;
}

export function deviceIcon(type) {
  const t = String(type || "").toLowerCase();
  if (t === "smartphone" || t === "tablet") return icon("phone");
  if (t === "computer") return icon("computer");
  if (t === "speaker" || t === "castaudio" || t === "avr" || t === "stb") return icon("speaker");
  if (t === "tv" || t === "castvideo") return icon("tv");
  return icon("device");
}

// replace every <i data-icon="name"> in the document with an SVG
export function hydrateIcons(root = document) {
  for (const el of root.querySelectorAll("i[data-icon]")) {
    el.outerHTML = icon(el.dataset.icon, el.className);
  }
}
