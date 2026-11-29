// Ghostline: real-world hide and seek with timed location pings.
// One player's device (the host) keeps the shared game state and broadcasts it.
// Hiders never stream their live location: their phone only sends a (blurred) spot at each ping.
import { createNet } from './net.js';
import * as G from './geo.js?v=2';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
// Line icons (24x24, stroked with currentColor). No emoji anywhere in the UI.
const ICONS = {
  vibrate: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M3 9v6M21 9v6"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  decoy: '<path d="M6 20V10a6 6 0 0 1 12 0v10l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5z"/><path d="M10 10h.01M14 10h.01"/>',
  jammer: '<path d="M3 3l18 18"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 12.6a10 10 0 0 1 5-2.5"/><path d="M19 12.6a10 10 0 0 0-2.2-1.6"/><path d="M2 8.8a15 15 0 0 1 4.2-2.6"/><path d="M22 8.8A15 15 0 0 0 11 5"/><path d="M12 20h.01"/>',
  sonar: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>',
  radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l6.5-6.5"/>',
  ghost: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c5 0 9 4.5 10 7a13 13 0 0 1-3 4"/><path d="M6.6 6.6C4 8.2 2.5 10.6 2 12c1 2.5 5 7 10 7a10 10 0 0 0 4.3-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  swarm: '<circle cx="6" cy="7" r="2.5"/><circle cx="17" cy="5.5" r="2.5"/><circle cx="7" cy="17.5" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  blackout: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  xray: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="1.5"/>',
  tracker: '<path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1.5"/>',
  infection: '<circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8"/>',
  jail: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M9 3v18M15 3v18M4 10h16"/>',
  fugitive: '<path d="M4 12h12"/><path d="M12 6l6 6-6 6"/><path d="M4 7h4M4 17h4"/>',
  starter: '<path d="M6 9a6 6 0 0 1 12 0v11H6z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/><path d="M9 14h6"/>',
  drops: '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5l9 4.5 9-4.5"/><path d="M12 12v9"/>',
  missions: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  capture: '<path d="M5 21V4"/><path d="M5 4h13l-2.5 4.5L18 13H5"/>',
  treasure: '<path d="M4 10h16v9H4z"/><path d="M4 10a8 5 0 0 1 16 0"/><path d="M11 12h2v3h-2z"/>',
  duel: '<path d="M4 4l9 9M4 4h4M4 4v4"/><path d="M20 4l-9 9M20 4h-4M20 4v4"/><path d="M7 15l-3 3 2 2 3-3M17 15l3 3-2 2-3-3"/>',
  wire: '<path d="M13 2 5 13h6l-1 9 8-11h-6z"/>',
  drug: '<path d="M12 22v-8"/><path d="M12 14c-1.6-3.2-1.6-7 0-11 1.6 4 1.6 7.8 0 11z"/><path d="M12 14c-3.2-1-5.6-3.6-7-7.5 3.6 1 6 3.7 7 7.5z"/><path d="M12 14c3.2-1 5.6-3.6 7-7.5-3.6 1-6 3.7-7 7.5z"/><path d="M12 14c-2.7.6-5.4.1-8-1.6 2.7-.9 5.4-.6 8 1.6z"/><path d="M12 14c2.7.6 5.4.1 8-1.6-2.7-.9-5.4-.6-8 1.6z"/>',
  carol: '<path d="M12 22v-8"/><path d="M12 14c-1.6-3.2-1.6-7 0-11 1.6 4 1.6 7.8 0 11z"/><path d="M12 14c-3.2-1-5.6-3.6-7-7.5 3.6 1 6 3.7 7 7.5z"/><path d="M12 14c3.2-1 5.6-3.6 7-7.5-3.6 1-6 3.7-7 7.5z"/>',
  deal: '<path d="M4 8h14l-3.5-3.5"/><path d="M20 16H6l3.5 3.5"/>',
  fence: '<path d="M5 21V7l2-3 2 3v14"/><path d="M15 21V7l2-3 2 3v14"/><path d="M3 10h18M3 16h18"/>',
  potato: '<path d="M12 3c1 4 6 5.5 6 11a6 6 0 0 1-12 0c0-3 2-4.5 2.5-6.5 1 1.2 2 2 3 2 .3-2.3-.5-4.5.5-6.5z"/>',
  sprint: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v6H4V6h6"/>',
  shrink: '<path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="M14 10l7-7"/><path d="M3 21l7-7"/>',
  strictZone: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  chevR: '<path d="M9 5l7 7-7 7"/>',
  chevD: '<path d="M5 9l7 7 7-7"/>',
  chevL: '<path d="M15 5l-7 7 7 7"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.8"/><path d="M16 14.2A5.5 5.5 0 0 1 21.5 20"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  play: '<path d="M8 5v14l11-7z" fill="currentColor"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3.5"/>',
  compose: '<path d="M20 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h6"/><path d="M17.5 3.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  gamepad: '<path d="M6 7h12a4 4 0 0 1 4 4l-1 6a2.5 2.5 0 0 1-4.4 1.3L15 16H9l-1.6 2.3A2.5 2.5 0 0 1 3 17l-1-6a4 4 0 0 1 4-4z"/><path d="M7 11v3M5.5 12.5h3M15.5 12h.01M18 13.5h.01"/>',
  box: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
  caught: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  play: '<path d="M7 4.5v15L19 12z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13.5" r="3.5"/>',
  tag: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  locate: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  circle: '<circle cx="12" cy="12" r="8" stroke-dasharray="3 3"/><circle cx="12" cy="12" r="1.5"/>',
  shape: '<path d="M12 3l8 6-3 11H7L4 9z"/><circle cx="12" cy="3" r="1"/><circle cx="20" cy="9" r="1"/><circle cx="4" cy="9" r="1"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  share: '<path d="M12 3v12"/><path d="M7 8l5-5 5 5"/><path d="M5 13v7h14v-7"/>',
  qr: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
  eye: '<path d="M2 12c1.5-3.5 5.5-7 10-7s8.5 3.5 10 7c-1.5 3.5-5.5 7-10 7s-8.5-3.5-10-7z"/><circle cx="12" cy="12" r="3"/>',
  zone: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4l2.5 2.5"/>',
  hide: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><path d="M9 9h6"/>',
  cloak: '<path d="M12 3c-4 0-6 3-6 7v10l3-2 3 2 3-2 3 2V10c0-4-2-7-6-7z"/><path d="M4 4l16 16"/>',
  pass: '<path d="M3 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v2h18v-2a2 2 0 0 1 0-4 2 2 0 0 0 0-4V6H3z"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
  peek: '<path d="M2 12c1.5-3.5 5.5-7 10-7s8.5 3.5 10 7"/><circle cx="12" cy="12" r="3"/><path d="M12 19v2"/>',
  trail: '<circle cx="12" cy="12" r="9"/><path d="M12 6l3 7-3-1.5L9 13z"/>',
  spotlight: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
  lockdown: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  mirror: '<rect x="6" y="3" width="12" height="18" rx="6"/><path d="M10 8l-1.5 3M14 9l-3 6"/>',
  snitch: '<path d="M4 10v4h3l6 4V6l-6 4z"/><path d="M17 9l3-2M17 12h4M17 15l3 2"/>',
  frame: '<rect x="3" y="5" width="18" height="14" rx="1"/><circle cx="12" cy="11" r="2.5"/><path d="M7.5 19c.8-2.5 2.5-3.5 4.5-3.5s3.7 1 4.5 3.5"/>',
  pickpocket: '<path d="M8 9h8l1 11H7z"/><path d="M10 9V7a2 2 0 0 1 4 0v2"/><path d="M14 3l4-1M18 2l1 4"/>',
  scramble: '<path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4"/><path d="M19 4l2 3-2 3M19 14l2 3-2 3"/>',
  phantoms: '<path d="M6 20V10a6 6 0 0 1 12 0v10l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5z"/><circle cx="10" cy="10" r="1"/><circle cx="14" cy="10" r="1"/>',
  butter: '<path d="M7 11V5a1.5 1.5 0 0 1 3 0v5M10 10V4a1.5 1.5 0 0 1 3 0v6M13 10V5a1.5 1.5 0 0 1 3 0v8c0 4-2.5 7-6 7s-5-2-6.5-5L3 11a1.5 1.5 0 0 1 2.5-1.5L7 11"/><path d="M19 3l2 2M21 9h-2"/>',
  fastfwd: '<path d="M3 6l8 6-8 6zM12 6l8 6-8 6z"/>',
  siren: '<path d="M6 18v-6a6 6 0 0 1 12 0v6z"/><path d="M4 18h16v3H4zM12 2v2M4 6l1.5 1.5M20 6l-1.5 1.5"/>',
  flashbang: '<circle cx="12" cy="12" r="3"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5M4 4l3.5 3.5M16.5 16.5 20 20M4 20l3.5-3.5M16.5 7.5 20 4"/>',
  fog: '<path d="M3 9h14M6 13h15M3 17h12"/><path d="M17 9a3 3 0 1 0-3-4"/>',
  silencer: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M16 9l6 6M22 9l-6 6"/>',
  tax: '<circle cx="12" cy="12" r="9"/><path d="M15 8.5c-.6-1-1.7-1.5-3-1.5-1.7 0-3 .9-3 2.3 0 3.2 6 1.8 6 5 0 1.4-1.3 2.4-3 2.4-1.4 0-2.6-.6-3.2-1.7M12 5v2M12 17v2"/>',
  truth: '<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5 21 21"/><path d="M7.5 10l2 2 3.5-4"/>',
  overtime: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/><path d="M19 4l2 2"/>',
  firewall: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M12 17c-2 0-3-1.3-3-3 0-2 2-3 2-5 1.5 1 4 3 4 5 0 1.7-1 3-3 3z"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  shop: '<path d="M4 7h16l-1.5 12h-13z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
  star: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.4 6.5 20.3l1-6.2L3 9.7l6.2-.9z"/>',
  heart: '<path d="M12 20s-8-4.6-8-10.2A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.8C20 15.4 12 20 12 20z"/>',
  diamond: '<path d="M12 3l8 9-8 9-8-9z"/>',
  flame: '<path d="M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-3-2 2-3 4-3 7a6 6 0 0 0 6 6z"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
};
const ic = (name, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;
const ROLE_INK = { hider: '#1c1c1e', seeker: '#007aff' };
const COLORS = ['#35c8ff', '#ffd23d', '#b98cff', '#3dffb5', '#ff8a3d', '#ff6bd6', '#7dff5a', '#5a8cff', '#ff5a5a', '#5affea', '#d9ff3d', '#ffffff'];
const ITEM_INFO = {
  decoy: { ic: 'decoy', name: 'Decoy', desc: 'Your next ping shows a spot you pick', role: 'hider' },
  jammer: { ic: 'jammer', name: 'Jammer', desc: 'Skip your next ping', role: 'hider' },
  sonar: { ic: 'sonar', name: 'Sonar', desc: 'See every seeker for 30 s', role: 'hider' },
  radar: { ic: 'radar', name: 'Radar', desc: 'Force every hider to ping now', role: 'seeker' },
  // super power-ups: only from supply drops and seeker rewards
  ghost: { ic: 'ghost', name: 'Ghost', desc: 'No pings at all for the next 2 rounds', role: 'hider', sup: true },
  shield: { ic: 'shield', name: 'Shield', desc: 'Blocks the next tag on you', role: 'hider', sup: true },
  swarm: { ic: 'swarm', name: 'Swarm', desc: 'Next ping shows 4 spots, only 1 is real', role: 'hider', sup: true },
  blackout: { ic: 'blackout', name: 'Blackout', desc: "Every hider's next ping is hidden and seekers' maps go dark until then", role: 'hider', sup: true },
  xray: { ic: 'xray', name: 'X-ray', desc: 'Every hider pings their exact spot now', role: 'seeker', sup: true },
  tracker: { ic: 'tracker', name: 'Tracker', desc: 'Hiders ping every 15 s for a minute', role: 'seeker', sup: true },
  // bought in the points shop
  cloak: { ic: 'cloak', name: 'Cloak', desc: 'Your next ping is hidden, plus any surprise pings before it', role: 'hider' },
  pass: { ic: 'pass', name: 'Escape pass', desc: 'Ready: the next time you get caught, you get away', role: 'hider' },
  peek: { ic: 'peek', name: 'Peek', desc: 'See the nearest seeker for 10 s', role: 'hider' },
  trail: { ic: 'trail', name: 'Hot trail', desc: 'See the nearest hider live on the map for 20 s, with a line to them', role: 'seeker' },
  spotlight: { ic: 'spotlight', name: 'Spotlight', desc: "Pick a hider and see their exact spot for 10 s", role: 'seeker' },
  lockdown: { ic: 'lockdown', name: 'Lockdown', desc: "Hiders can't use power-ups for 30 s", role: 'seeker' },
  // sabotage (points shop). "Aimed" ones pick a hider; a Mirror bounces them back
  mirror: { ic: 'mirror', name: 'Mirror', desc: 'The next power aimed at you bounces back to whoever used it', role: 'hider' },
  snitch: { ic: 'snitch', name: 'Snitch', desc: "Pick a hider: their exact spot pings to the seekers, even through a cloak", role: 'hider', aim: true },
  frame: { ic: 'frame', name: 'Frame', desc: 'Pick a hider: they ping now and your next ping is hidden', role: 'hider', aim: true },
  pickpocket: { ic: 'pickpocket', name: 'Pickpocket', desc: 'Pick a hider: steal one of their power-ups (or 40 points if they have none)', role: 'hider', aim: true },
  scramble: { ic: 'scramble', name: 'Scramble', desc: "Seekers' maps go blurry for 20 s", role: 'hider' },
  phantoms: { ic: 'phantoms', name: 'Phantoms', desc: 'Seekers see 3 fake hider pings', role: 'hider' },
  butter: { ic: 'butter', name: 'Butterfingers', desc: "Seekers can't tag for 20 s", role: 'hider' },
  fastfwd: { ic: 'fastfwd', name: 'Fast forward', desc: 'Cut 1 minute off the round clock', role: 'hider' },
  siren: { ic: 'siren', name: 'Siren', desc: "Every hider's phone blares the seeker alarm out loud for 6 s", role: 'seeker' },
  flashbang: { ic: 'flashbang', name: 'Flashbang', desc: "Every hider's screen goes bright white for 30 s", role: 'seeker' },
  fog: { ic: 'fog', name: 'Fog', desc: "Hiders' maps go dark for 30 s", role: 'seeker' },
  silencer: { ic: 'silencer', name: 'Silencer', desc: "Hiders' seeker alarms go quiet for 45 s", role: 'seeker' },
  tax: { ic: 'tax', name: 'Tax', desc: 'Take 15 points from every hider still in', role: 'seeker' },
  truth: { ic: 'truth', name: 'Truth lens', desc: 'Fake pings (decoys, swarms, phantoms) vanish from your map for 60 s', role: 'seeker' },
  overtime: { ic: 'overtime', name: 'Overtime', desc: 'Add 1 minute to the round clock', role: 'seeker' },
  firewall: { ic: 'firewall', name: 'Firewall', desc: 'Blocks the next hider sabotage on you (Scramble, Phantoms or Butterfingers)', role: 'seeker' },
};
ITEM_INFO.spotlight.aim = true;
// points shop: spend the points you earn. Bought in the lobby, an item waits until a round where you have that role
const SHOP = {
  decoy: { cost: 50, role: 'hider' },
  jammer: { cost: 50, role: 'hider' },
  sonar: { cost: 50, role: 'hider' },
  peek: { cost: 65, role: 'hider' },
  cloak: { cost: 75, role: 'hider' },
  pass: { cost: 150, role: 'hider' },
  radar: { cost: 50, role: 'seeker' },
  trail: { cost: 75, role: 'seeker' },
  lockdown: { cost: 90, role: 'seeker' },
  spotlight: { cost: 100, role: 'seeker' },
  pickpocket: { cost: 55, role: 'hider' },
  mirror: { cost: 60, role: 'hider' },
  phantoms: { cost: 65, role: 'hider' },
  scramble: { cost: 70, role: 'hider' },
  frame: { cost: 80, role: 'hider' },
  butter: { cost: 90, role: 'hider' },
  snitch: { cost: 110, role: 'hider' },
  fastfwd: { cost: 120, role: 'hider' },
  siren: { cost: 45, role: 'seeker' },
  truth: { cost: 50, role: 'seeker' },
  firewall: { cost: 50, role: 'seeker' },
  flashbang: { cost: 85, role: 'seeker' },
  tax: { cost: 60, role: 'seeker' },
  fog: { cost: 70, role: 'seeker' },
  silencer: { cost: 80, role: 'seeker' },
  overtime: { cost: 120, role: 'seeker' },
  icon: { ic: 'star', name: 'Shape', desc: 'Your shape shows instead of your initial. Lasts all game', cost: 10 },
  color: { ic: 'star', name: 'Color', desc: 'Your color behind your initial, shape or character', cost: 5 },
};
const BADGES = ['star', 'heart', 'diamond', 'flame', 'bolt', 'moon'];
// characters (art from the Mafia game, in public/chars/). The cooler they are, the more they cost. Once bought, free to switch back to all game
const CHAR_TIERS = { 600: 'Legendary', 350: 'Epic', 200: 'Rare', 100: 'Common' };
const CHARS = Object.fromEntries([
  ['mewtwo', 'Mewtwo', 600], ['godzilla', 'Godzilla', 600], ['mega_clawd', 'Mega Clawd', 600], ['rolling_hero', 'Rolling Hero', 600],
  ['pikachu', 'Pikachu', 350], ['shrek', 'Shrek', 350], ['gru', 'Gru', 350], ['kirby', 'Kirby', 350], ['ghost_gold', 'Specter', 350],
  ['yoshi', 'Yoshi', 200], ['luigi', 'Luigi', 200], ['peach', 'Peach', 200], ['mike', 'Mike', 200], ['rumi', 'Rumi', 200], ['sparky', 'Sparky', 200],
  ['clawd', 'Clawd', 200], ['gooigi', 'Gooigi', 200], ['ghost_blue', 'Phantom', 200], ['ghost_purple', 'Wraith', 200], ['ghost_orange', 'Ember', 200], ['ghost_red', 'Crimson', 200],
  ['toad', 'Toad', 100], ['toadette', 'Toadette', 100], ['crewmate', 'Crewmate', 100],
].map(([id, name, cost]) => [id, { name, cost }]));
const charOf = (icon) => typeof icon === 'string' && icon.startsWith('c:') && CHARS[icon.slice(2)] ? icon.slice(2) : null;
const isLook = (icon) => BADGES.includes(icon) || !!charOf(icon);
// what goes inside an avatar circle: a character, a shape, or nothing (caller shows the initial)
const lookHtml = (icon) => { const c = charOf(icon); return c ? `<img class="ch" src="chars/${c}.png" alt="">` : icon && ICONS[icon] ? ic(icon) : ''; };
const SABOTAGE_DIRECT = ['mirror', 'firewall', 'scramble', 'phantoms', 'butter', 'fastfwd', 'siren', 'fog', 'silencer', 'tax', 'truth', 'overtime', 'flashbang'];
const shopInfo = (k) => ({ ...(ITEM_INFO[k] || {}), ...SHOP[k] });
function giveShop(w, k) { const item = k === 'powerup' ? pick(BASICS.hider) : k; w.inv = w.inv || {}; w.inv[item] = (w.inv[item] || 0) + 1; return item; }
function credit(s, id, pts) { s.wallet = s.wallet || {}; s.wallet[id] = (s.wallet[id] || 0) + pts; const w = s.players[id]; if (w) w.banked = (w.banked || 0) + pts; }
const SUPERS = { hider: ['ghost', 'shield', 'swarm', 'blackout'], seeker: ['xray', 'tracker'] };
const BASICS = { hider: ['decoy', 'jammer', 'sonar'], seeker: ['radar'] };
const STARTER = { hider: { decoy: 1, jammer: 1, sonar: 1 }, seeker: { radar: 1 } };
const GPS_OK = 20, GPS_POOR = 30; // meters: phone accuracy we trust fully / at all
const TREASURE_PTS = 30, WIRE_PASS_M = 15, DUEL_PTS = 25;
// Carol Mode: Carol's Son collects drugs only he can see and meets other hiders to sell them
const DRUG_PTS = 10, DEAL_PTS = 75, STASH_MAX = 5, DRUG_N = 3, DRUG_R = 12, DEAL_R = 20, DRUG_RESPAWN_MS = 15000;
const DEAL_SMELL_MS = 90000, DEAL_MAX_MS = 300000, BUST_PTS = 20, KINGPIN_PTS = 100;
// Carol (a hider in Carol Mode) can put up a fence: nobody inside it can be tagged. One at a time, then a cooldown
const FENCE_NAME = 'Putting Up the Fence', FENCE_COOLDOWN_MS = 120000;
const DUEL_GAMES = ['rps', 'tap', 'react', 'memory'];
const DUEL_NAMES = { rps: 'Rock paper scissors', tap: 'Tap race', react: 'Reaction test', memory: 'Memory' };
const MISS_PTS = 10; // a GPS tag that reaches nobody costs the seeker this much
const REACH_M = 20; // how close you have to get to a flag, jail, mission or extraction point
const dropR = () => (S && S.settings.dropM) || 10; // supply drops and treasure: the host picks how small
// game modes the host can mix and match
const MODES = [
  ['infection', 'Infection', 'Caught hiders join the seekers'],
  ['jail', 'Jailbreak', 'Caught hiders go to jail. A free hider reaching it frees them all'],
  ['fugitive', 'Fugitive', 'One runner, everyone else hunts'],
  ['starter', 'Starter power-ups', 'Everyone starts with a few tricks'],
  ['drops', 'Supply drops', 'Super power-ups land on the map. Everyone can see them'],
  ['missions', 'Missions', 'Each hider gets secret spots to reach for points and power-ups'],
  ['capture', 'Capture points', 'Hold a flag for 1 min for +50. You ping while you hold it'],
  ['treasure', 'Treasure drops', 'Chests pop up out in the open. Grab one for +30'],
  ['duel', 'Showdown', 'Two hiders get paired for a quick head-to-head game: rock paper scissors, tap race, reaction or memory. Winner gets +25'],
  ['wire', 'Live Wire', 'One hider holds a live wire and can see the other hiders. Walk near one to pass it. Holding it when the fuse runs out means you go live: seekers see you for the rest of the round'],
  ['carol', 'Carol Mode', "Seekers become Carol's Husband. Carol's Son (one or more hiders) collects drugs only he can see and meets other hiders to sell them: the buyer gets a random power-up, the son gets +75"],
  ['potato', 'Hot potato', 'Whoever carries it pings twice as often but scores double'],
  ['sprint', 'Final sprint', 'An extraction point opens near the end. Reach it for +100'],
  ['shrink', 'Shrinking zone', 'The zone closes in over the round'],
  ['strictZone', 'Strict zone', 'Out of the zone for 20 s and you are out'],
];
const puOn = (st) => !!(st && (st.starter || st.drops || st.missions));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const evId = () => 'e' + Math.random().toString(36).slice(2, 9);
const OPTS = {
  hideSec: [[30, '30 s'], [60, '1 min'], [120, '2 min'], [180, '3 min'], [300, '5 min'], [600, '10 min']],
  huntSec: [[300, '5 min'], [600, '10 min'], [900, '15 min'], [1200, '20 min'], [1800, '30 min'], [2700, '45 min'], [3600, '60 min']],
  pingSec: [[30, '30 s'], [60, '1 min'], [120, '2 min'], [180, '3 min'], [300, '5 min'], [600, '10 min']],
  blurM: [[0, 'Exact'], [10, '10 m'], [25, '25 m'], [50, '50 m'], [100, '100 m']],
  tagRadiusM: [[10, '10 m'], [20, '20 m'], [30, '30 m'], [40, '40 m'], [50, '50 m']],
  duelSec: [[60, 'Every 1 min'], [120, 'Every 2 min'], [180, 'Every 3 min'], [300, 'Every 5 min'], [600, 'Every 10 min']],
  carolSons: [[1, '1'], [2, '2'], [3, '3']],
  carolSec: [[120, 'Every 2 min'], [180, 'Every 3 min'], [300, 'Every 5 min']],
  fenceM: [[10, '10 m'], [20, '20 m'], [30, '30 m'], [50, '50 m']],
  fenceSec: [[30, '30 s'], [60, '1 min'], [120, '2 min'], [180, '3 min']],
  wireSec: [[60, '1 min'], [120, '2 min'], [180, '3 min'], [300, '5 min'], [600, '10 min']],
  alarmM: [[0, 'Off'], [20, 'Within 20 m'], [30, 'Within 30 m'], [50, 'Within 50 m'], [75, 'Within 75 m'], [100, 'Within 100 m'], [150, 'Within 150 m'], [200, 'Within 200 m']],
  seekers: [[1, '1'], [2, '2'], [3, '3']],
  seekPick: [['random', 'Random'], ['choose', 'Host picks']],
  dropM: [[5, '5 m'], [10, '10 m'], [15, '15 m'], [20, '20 m'], [30, '30 m']],
  dropSec: [[60, 'Every 1 min'], [120, 'Every 2 min'], [180, 'Every 3 min'], [300, 'Every 5 min'], [600, 'Every 10 min']],
  shrinkStyle: [['smooth', 'Closes in smoothly'], ['steps', 'Jumps in at each ping']],
  shrinkTo: [[0.6, 'Down to 60%'], [0.4, 'Down to 40%'], [0.2, 'Down to 20%']],
  tagMode: [['gps', 'GPS range: hit TAG when close'], ['honor', 'Honor: tag them, they confirm'], ['photo', 'Photo: snap them, they confirm']],
};
const TAG_HINT = {
  gps: (s) => `Get within ${s.tagRadiusM} m of a hider and hit TAG. A tag that reaches nobody costs ${MISS_PTS} points.`,
  honor: () => 'Touch them for real, then hit TAG and pick who. They confirm on their phone.',
  photo: () => 'Snap a clear photo of them. They confirm it is them, or the host decides.',
};
const DEFAULT_SETTINGS = {
  hideSec: 120, huntSec: 1200, pingSec: 300, blurM: 25, tagRadiusM: 20, seekers: 1, seekPick: 'random',
  tagMode: 'gps', infection: true, fugitive: false, jail: false, starter: true, drops: true, dropSec: 180, dropM: 10,
  missions: false, capture: false, potato: false, sprint: false, treasure: false, duel: false, duelSec: 180, wire: false, wireSec: 180, carol: false, carolSons: 1, carolSec: 180, fenceM: 20, fenceSec: 60,
  shrink: true, shrinkStyle: 'smooth', shrinkTo: 0.4, strictZone: true, graceSec: 20,
  alarmM: 50, // seeker alarm: hiders hear the alarm clip on repeat when a seeker is this close (0 = off)
};
// host-picked seekers (or the runner in Fugitive): only counts for the matching mode, only players still online
const pickKind = (s) => (s.settings.fugitive ? 'run' : 'seek');
function pickedIds(s, online) {
  const pk = s.picks;
  if (s.settings.seekPick !== 'choose' || !pk || pk.kind !== pickKind(s)) return [];
  return pk.ids.filter((id) => s.players[id] && online.includes(id));
}
function pickProblem(s, online) { // why the host can't start yet, or '' if the pick is fine
  if (s.settings.seekPick !== 'choose') return '';
  const ids = pickedIds(s, online);
  if (s.settings.fugitive) return ids.length === 1 ? '' : 'Pick the runner to start.';
  if (!ids.length) return 'Pick at least one seeker to start.';
  if (ids.length >= online.length) return 'Leave at least one player as a hider.';
  return '';
}
const ALARM_SEND_MS = 2000, ALARM_MOVE_M = 8, ALARM_SLACK_M = 15, ALARM_STALE_MS = 10000, ALARM_HYST_M = 5;

// ---------------- identity ----------------
function loadMe() {
  let m = null;
  try { m = JSON.parse(localStorage.getItem('gl:me') || 'null'); } catch {}
  if (!m || !m.id) m = { id: 'p' + Math.random().toString(36).slice(2, 10), name: '' };
  if (params.get('pid')) m.id = params.get('pid'); // lets one browser test several players
  return m;
}
function saveMe() { try { localStorage.setItem('gl:me', JSON.stringify({ id: me.id, name: me.name })); } catch {} }
const me = loadMe();
// characters you bought are yours forever: kept on this phone, and on your account when signed in
const cleanOwned = (a) => [...new Set((Array.isArray(a) ? a : []).filter((c) => typeof c === 'string' && CHARS[c]))].slice(0, 64);
const loadLocal = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } };
// personal settings, saved on this phone only
const prefs = Object.assign({ theme: 'auto', map: 'sat', haptics: true, chatSounds: true, motion: true }, loadLocal('gl:prefs', {}));
function savePrefs() { try { localStorage.setItem('gl:prefs', JSON.stringify(prefs)); } catch {} }
// Light/dark and reduce motion: the stylesheet's own @media blocks are switched on or off, so every rule follows the choice.
const mediaRules = [];
for (const sh of document.styleSheets) { let rs; try { rs = sh.cssRules; } catch { continue; } for (const r of rs) if (r.media && /prefers-(color-scheme|reduced-motion)/.test(r.media.mediaText)) mediaRules.push([r, r.media.mediaText]); }
function applyLook() {
  for (const [r, orig] of mediaRules) {
    let t = orig;
    if (/prefers-color-scheme:\s*dark/.test(orig) && prefs.theme !== 'auto') t = prefs.theme === 'dark' ? 'all' : 'not all';
    if (/prefers-reduced-motion:\s*reduce/.test(orig) && !prefs.motion) t = 'all';
    if (r.media.mediaText !== t) r.media.mediaText = t;
  }
  const dark = prefs.theme === 'dark' || (prefs.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) {
    if (!m.dataset.orig) m.dataset.orig = m.content;
    m.content = prefs.theme === 'auto' ? m.dataset.orig : dark ? '#000000' : '#f2f2f7';
  }
}
applyLook();
let myOwned = cleanOwned(loadLocal('gl:owned', []));
let myLook = isLook(loadLocal('gl:look', null)) ? loadLocal('gl:look', null) : null;
function keepOwned(list) {
  const n = cleanOwned([...myOwned, ...(list || [])]);
  if (n.length !== myOwned.length) { myOwned = n; try { localStorage.setItem('gl:owned', JSON.stringify(n)); } catch {} }
}
function keepLook(icon) { if (isLook(icon) && icon !== myLook) { myLook = icon; try { localStorage.setItem('gl:look', JSON.stringify(icon)); } catch {} } }

// ---------------- runtime state ----------------
let S = null;            // shared game state (host is the authority)
let acct = null;         // signed-in account: { user, profile } or null for guests
let acctGame = null;     // the game code we joined while signed in (only then do we save points back)
let net = null;
let code = null;
let peers = new Set();
let clockOffset = 0, clockSet = false;
const hostNow = () => Date.now() + clockOffset;
let myPos = null;        // {p:[lat,lng], acc, t}
let geoWatch = null, geoError = null, geoBlocked = false;
let wakeLock = null;
let L_ = {};             // local per-round state
let prevPhase = null, prevRound = 0;
const processed = new Set();
const chat = [];
let chatOpen = false;
// map pins players drop and send to each other: id -> { id, from, p, note, to: [ids], all, t }
const pins = new Map(), hiddenPins = new Set();
let placingPin = false;
let chatConv = null, chatCompose = false; // chat screen: null = the inbox, else a conversation key (see convTitle)
const unreadBy = {};
let sheetCollapsed = false;
let zoneDraft = null;    // host editing
let mapView = false;     // lobby: sheet shrinks to just the zone tools so the map is usable
let replay = null;
let lastStateSent = 0;
let hostMissingSince = 0;

let shopOpen = false, endMore = false, playersOpen = false, rulesOpen = false, moreOpen = false;
function resetLocal() {
  L_ = {
    pings: [],             // {id, p, blur, kind, n, t}
    lastPingN: -1, warnedN: -1,
    decoyArmed: null, jamArmed: false, placingDecoy: false,
    outSince: null, lastBreach: 0,
    sonarUntil: 0, seekerLocs: {}, nearLocs: {}, lastNearSend: 0, peekUntil: 0, trailUntil: 0, trailLocs: {}, wireLocs: {}, duelShown: {}, duelSent: {}, trailSendUntil: 0, spotUntil: 0,
    tracks: {}, myTrack: [],
    tagCooldown: 0, lastShrinkK: 0,
    swarmArmed: false, lastTrack: 0, lastPotN: -1, sentAt: {}, capStart: {}, capPing: {}, dqSent: false, ozSec: -1,
  };
}
resetLocal();

// ---------------- helpers ----------------
const P = (id) => S && S.players[id];
const mine = () => P(me.id);
const isHost = () => !!S && S.hostId === me.id;
const alive = (p) => p && !p.caughtAt && !p.extracted;
// Carol Mode names and roles
const carolOn = () => !!(S && S.settings.carol);
const seekWord = (plural) => (carolOn() ? "Carol's Husband" : plural ? 'Seekers' : 'Seeker');
const isSon = (p) => !!(p && p.son && p.role === 'hider' && alive(p));
const isCarol = (p) => !!(p && p.carol && p.role === 'hider' && alive(p));
const fenceUp = (now = hostNow()) => (S && S.fence && now < S.fence.until ? S.fence : null);
const inFence = (pt, slack = 0) => { const f = fenceUp(); return !!(f && pt && G.dist(pt, f.p) <= f.r + slack); };
const myDeal = () => Object.values((S && S.deals) || {}).find((x) => x.son === me.id || x.buyer === me.id) || null;
// who a Carol's Son can sell to: free hiders online who aren't a son themselves and aren't already in a deal
function dealPool(s, son) {
  const busy = new Set(Object.values(s.deals || {}).map((x) => x.buyer));
  return liveHiders(s, son).filter((id) => !s.players[id].son && !busy.has(id));
}
const nm = (id) => esc(P(id)?.name || 'Someone');
const colorOf = (id) => P(id)?.color || '#fff';
function fmt(ms) {
  ms = Math.max(0, ms);
  const s = Math.ceil(ms / 1000), m = Math.floor(s / 60), r = s % 60;
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}
function ago(ms) { const s = Math.round(ms / 1000); return s < 60 ? s + 's ago' : Math.round(s / 60) + 'm ago'; }
function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  return Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join('');
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------------- feedback: toasts, sound, vibration ----------------
const inGame = () => !!S && (S.phase === 'hiding' || S.phase === 'hunting');
let chatSeq = 0;
function pushChat(c) {
  c.cid = ++chatSeq; chat.push(c);
  if (chat.length > 400) { const old = chat.shift(); if (old.audio) URL.revokeObjectURL(old.audio); }
}
// unread counts per conversation. Game updates get a dot in the inbox but don't count on the Chat badge
function bumpUnread(conv) {
  if (chatOpen && chatConv === conv && !chatCompose) return;
  unreadBy[conv] = (unreadBy[conv] || 0) + 1;
  updateChatBadges();
}
const unreadTotal = (skip) => Object.entries(unreadBy).reduce((a, [k, n]) => a + (k === 'game' || k === skip ? 0 : n), 0);
function updateChatBadges() {
  const n = unreadTotal();
  const b = $('#chat-n'); if (b) { b.textContent = n; b.hidden = !n || chatOpen; }
  const d = $('#chat-dot'); if (d) d.hidden = !n || chatOpen;
}
// during a round every update goes into the Game updates conversation (one line each) instead of popping up
function feed(html, cls = '', icon = null) {
  pushChat({ sys: true, conv: 'game', html, cls, icon, t: Date.now() });
  bumpUnread('game');
  L_.lastUp = { html, icon, t: Date.now(), conv: 'game' };
  showLastUp();
  if (chatOpen) renderChat();
}
// quick animations for big moments: a ring burst with the icon (never blocks taps)
function fx(icon, text = '', cls = '') {
  const el = document.createElement('div');
  el.className = 'fx ' + cls;
  el.innerHTML = `<div class="fx-ring"></div><div class="fx-ic">${icon && ICONS[icon] ? ic(icon) : ''}</div>${text ? `<b>${text}</b>` : ''}`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}
function endHeadline() {
  const r = S.results || {}, survivors = Object.keys(S.players).filter((id) => r[id]?.survived);
  return S.endWhy === 'allCaught' ? 'Seekers win! Everyone got caught.' : survivors.length ? `Hiders win! ${survivors.map(nm).join(', ')} made it.` : S.settings.sprint ? 'Seekers win! Nobody escaped.' : 'Round over';
}
function endSplash() {
  document.querySelector('.endsplash')?.remove();
  const el = document.createElement('div');
  const r = S.results || {}, hidersWon = Object.keys(S.players).some((id) => r[id]?.survived);
  el.className = 'endsplash ' + (hidersWon ? 'hiders' : '');
  el.innerHTML = `<div><small>Round ${S.round}</small><h1>GAME OVER</h1><p>${endHeadline()}</p></div>`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}
function showLastUp() {
  const el = $('#last-up'); if (!el) return;
  const u = L_.lastUp, on = !!u && !chatOpen && Date.now() - u.t < 9000;
  el.hidden = !on;
  if (on) { el.innerHTML = (u.icon && ICONS[u.icon] ? ic(u.icon) : '') + `<span>${u.html}</span>`; el.dataset.conv = u.conv || 'game'; }
}
function toast(text, cls = '', icon = null) {
  if (inGame()) { feed(text, cls, icon); return; }
  const el = document.createElement('div');
  el.className = 'toast ' + cls;
  el.innerHTML = (icon ? ic(icon) : '') + `<div>${text}</div>`;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 4200);
  while ($('#toasts').children.length > 2) $('#toasts').firstChild.remove();
}
let actx = null;
// Sound is always on: no mute. Phones only start web audio after a tap, so every tap (and coming
// back to the app) makes sure it's running, and on iPhone it plays even with the silent switch on.
function unlockAudio() {
  try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch {}
  try {
    if (!actx) { actx = new (window.AudioContext || window.webkitAudioContext)(); actx.onstatechange = () => { if (actx.state !== 'running' && document.visibilityState === 'visible') actx.resume().catch(() => {}); }; }
    if (actx.state !== 'running') actx.resume().catch(() => {});
    if (!L_unlocked) { L_unlocked = true; const b = actx.createBuffer(1, 1, 22050), src = actx.createBufferSource(); src.buffer = b; src.connect(actx.destination); src.start(0); } // iOS needs a sound played inside a tap
  } catch {}
  primeMedia();
  if (typeof loadAlarm === 'function' && S) loadAlarm();
  if (typeof loadSfx === 'function') loadSfx();
}
let L_unlocked = false;
const audioOk = () => !!actx && actx.state === 'running';
// Backup player for when web audio is shut off. iPhones stop web audio when the screen dims, a
// notification or call comes in, or the app comes back from the background, and only a tap starts it
// again, so a hider sitting still would hear nothing. A media element that has played once inside a
// tap can play again later without one, so every tap primes it with a moment of silence, and any
// sound that can't go through web audio plays through it instead.
const media = { el: null, mode: null, silent: null, urls: {} };
function wavUrl(seq, wave = 'square', vol = 0.3) { // beeps (or silence, f = 0) as a WAV file
  const rate = 22050, gap = Math.round(0.04 * rate);
  let n = 0; for (const [, d] of seq) n += Math.round(d * rate) + gap;
  const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  let o = 44;
  for (const [f, d] of seq) {
    const len = Math.round(d * rate);
    for (let k = 0; k < len; k++) {
      const ph = Math.sin(2 * Math.PI * f * k / rate), x = wave === 'square' ? (ph >= 0 ? 1 : -1) : ph;
      v.setInt16(o, f ? Math.round(x * vol * Math.exp(-5 * k / len) * 32767) : 0, true); o += 2;
    }
    o += gap * 2;
  }
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
function mediaEl() {
  if (!media.el) { const a = new Audio(); a.preload = 'auto'; a.setAttribute('playsinline', ''); a.setAttribute('webkit-playsinline', ''); media.el = a; }
  return media.el;
}
function primeMedia() { // call inside a tap
  try {
    if (media.mode) return; // it's playing something real
    const a = mediaEl();
    if (!media.silent) media.silent = wavUrl([[0, 0.05]]);
    a.loop = false; a.src = media.silent;
    const pr = a.play(); if (pr && pr.catch) pr.catch(() => {});
  } catch {}
}
function mediaPlay(url, loop, mode) {
  try {
    const a = mediaEl();
    media.mode = mode;
    if (a.getAttribute('src') !== url) a.src = url;
    a.loop = loop; try { a.currentTime = 0; } catch {}
    a.onended = () => { if (media.mode === mode && !a.loop) media.mode = null; };
    const pr = a.play();
    if (pr && pr.catch) pr.catch(() => { if (media.mode === mode) media.mode = null; }); // not primed yet: the next tick tries again
    return true;
  } catch { if (media.mode === mode) media.mode = null; return false; }
}
function mediaStop(mode) { if (media.mode !== mode) return; media.mode = null; try { media.el.pause(); } catch {} }
// a short sound through the backup player (never over the seeker alarm)
function mediaSfx(key, make) {
  if (media.mode === 'alarm' || media.mode === 'siren') return;
  try { if (!media.urls[key]) media.urls[key] = make(); mediaPlay(media.urls[key], false, 'sfx'); } catch {}
}
function beep(kind) {
  try {
    if (!actx) unlockAudio();
    if (actx.state !== 'running') actx.resume().catch(() => {});
    const seq = { ping: [[880, .08], [1320, .12]], warn: [[660, .1], [660, .1]], caught: [[300, .2], [200, .35]], tag: [[1000, .05], [1500, .08]], alarm: [[900, .15], [600, .15], [900, .15]], start: [[523, .1], [659, .1], [784, .2]] }[kind] || [[700, .1]];
    if (!audioOk()) { mediaSfx('beep:' + kind, () => wavUrl(seq)); return; }
    let t = actx.currentTime;
    for (const [f, d] of seq) {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'square'; o.frequency.value = f;
      g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d + .02); t += d + .04;
    }
  } catch {}
}
// chat sounds: the iPhone send swoosh when you send, a soft two-note chime when a message comes in
const sfx = { send: null, loading: false };
function loadSfx() {
  if (sfx.send || sfx.loading || !actx) return;
  sfx.loading = true;
  fetch('audio/send.m4a').then((r) => r.arrayBuffer())
    .then((b) => new Promise((ok, no) => actx.decodeAudioData(b, ok, no)))
    .then((buf) => { sfx.send = buf; })
    .catch(() => {})
    .finally(() => { sfx.loading = false; });
}
function playSend() {
  if (!prefs.chatSounds) return;
  try {
    if (!actx) unlockAudio();
    if (actx.state !== 'running') actx.resume().catch(() => {});
    if (!audioOk() || !sfx.send) { loadSfx(); mediaSfx('send', () => 'audio/send.m4a'); return; }
    const src = actx.createBufferSource(); src.buffer = sfx.send; src.connect(actx.destination); src.start();
  } catch {}
}
function playRecv() {
  if (!prefs.chatSounds) return;
  try {
    if (!actx) unlockAudio();
    if (!audioOk()) { actx && actx.resume().catch(() => {}); mediaSfx('recv', () => wavUrl([[1175, .09], [1568, .16]], 'sine', 0.4)); return; }
    let t = actx.currentTime;
    for (const [f, d] of [[1175, .09], [1568, .16]]) {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + .01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d + .02); t += d * .7;
    }
  } catch {}
}
const buzz = (p) => { if (!prefs.haptics) return; try { navigator.vibrate && navigator.vibrate(p); } catch {} };

// Seeker alarm: the alarm clip loops on a hider's phone while a seeker is in range.
// The closer the seeker, the louder it plays and the shorter the gap between plays.
const ALARM_URL = 'audio/seeker-alarm.m4a';
const alarm = { buf: null, loading: false, src: null, gain: null, nextAt: 0, on: false, lastBuzz: 0 };
function loadAlarm() {
  if (alarm.buf || alarm.loading || !actx) return;
  alarm.loading = true;
  fetch(ALARM_URL).then((r) => r.arrayBuffer())
    .then((b) => new Promise((ok, no) => actx.decodeAudioData(b, ok, no)))
    .then((buf) => { alarm.buf = buf; })
    .catch(() => {})
    .finally(() => { alarm.loading = false; });
}
function stopAlarm() {
  alarm.on = false; alarm.nextAt = 0;
  mediaStop('alarm');
  if (alarm.src) { try { alarm.gain.gain.setTargetAtTime(0, actx.currentTime, 0.05); alarm.src.stop(actx.currentTime + 0.3); } catch {} }
  alarm.src = null; alarm.gain = null;
}
// d: meters to the nearest seeker (Infinity if none), range: the lobby setting
function alarmUpdate(d, range) {
  const inRange = range > 0 && d <= range + (alarm.on ? ALARM_HYST_M : 0);
  if (!inRange) { if (alarm.on) stopAlarm(); return; }
  const k = Math.max(0, Math.min(1, 1 - d / range)); // 0 at the edge of the range, 1 right on top of you
  const vol = 0.3 + 0.7 * k;
  if (!alarm.on) { alarm.on = true; alarm.nextAt = 0; alarm.lastBuzz = 0; }
  const nowMs = Date.now();
  if (nowMs - alarm.lastBuzz > 2500) { alarm.lastBuzz = nowMs; buzz([150, 80, 150]); }
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch {} }
  if (actx && actx.state !== 'running') actx.resume().catch(() => {});
  if (actx && !alarm.buf) loadAlarm();
  // web audio is off (or the clip isn't decoded yet): the backup player loops the clip until they leave
  if (!audioOk() || !alarm.buf) { if (media.mode !== 'alarm' || media.el.paused) mediaPlay(ALARM_URL, true, 'alarm'); return; }
  if (media.mode === 'alarm') { mediaStop('alarm'); alarm.nextAt = 0; } // web audio is back: hand over
  if (alarm.gain) alarm.gain.gain.setTargetAtTime(vol, actx.currentTime, 0.1); // gets louder mid-clip as they close in
  const t = actx.currentTime;
  if (t < alarm.nextAt) return;
  const src = actx.createBufferSource(), g = actx.createGain();
  src.buffer = alarm.buf; g.gain.value = vol;
  src.connect(g).connect(actx.destination);
  src.onended = () => { if (alarm.src === src) { alarm.src = null; alarm.gain = null; } };
  src.start(t);
  alarm.src = src; alarm.gain = g;
  alarm.nextAt = t + alarm.buf.duration + 2.5 * (1 - k); // back to back when they're right there
}

// ---------------- map ----------------
const map = L.map('map', { zoomControl: false, attributionControl: true, worldCopyJump: true, maxZoom: 20 }).setView([39.5, -98.35], 4);
// satellite photo with street names and place labels on top, so players can see buildings, roads and trees
const satLayers = [
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 20, maxNativeZoom: 19, className: 'map-tiles',
    attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics',
  }),
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 20, maxNativeZoom: 19, opacity: .8,
  }),
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 20, maxNativeZoom: 19,
  }),
];
// plain street map, for players who find the satellite photo hard to read
const streetLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
  maxZoom: 20, maxNativeZoom: 19, className: 'map-street',
  attribution: 'Map &copy; Esri, HERE, Garmin, OpenStreetMap contributors',
});
function applyMapStyle() {
  const street = prefs.map === 'street';
  for (const l of satLayers) if (street) map.removeLayer(l); else if (!map.hasLayer(l)) l.addTo(map);
  if (street) { if (!map.hasLayer(streetLayer)) streetLayer.addTo(map); } else map.removeLayer(streetLayer);
}
applyMapStyle();
const layers = {
  zone: L.layerGroup().addTo(map),
  draft: L.layerGroup().addTo(map),
  marks: L.layerGroup().addTo(map),
  replay: L.layerGroup().addTo(map),
  pins: L.layerGroup().addTo(map),
};
let meMarker = null, meAcc = null, fittedZone = false;

// ---------------- map rotation ----------------
// The map element is turned with CSS (twist with two fingers, or the compass button). While it's turned
// it is made big enough to cover the screen at any angle, and taps and drags are turned back so
// Leaflet still gets map coordinates.
let mapBear = 0, mapBig = false;
const mapEl = document.getElementById('map');
const unturn = (dx, dy) => { const a = -mapBear * Math.PI / 180, c = Math.cos(a), s_ = Math.sin(a); return [dx * c - dy * s_, dx * s_ + dy * c]; };
const _m2c = L.Map.prototype.mouseEventToContainerPoint;
L.Map.prototype.mouseEventToContainerPoint = function (e) {
  if (!mapBear || this !== map) return _m2c.call(this, e);
  const r = mapEl.getBoundingClientRect(), [x, y] = unturn(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
  return L.point(x + mapEl.offsetWidth / 2, y + mapEl.offsetHeight / 2);
};
function sizeMap(big) {
  if (big === mapBig) return;
  mapBig = big;
  if (big) { const W = innerWidth, H = innerHeight, D = Math.ceil(Math.hypot(W, H)); Object.assign(mapEl.style, { inset: 'auto', width: D + 'px', height: D + 'px', left: (W - D) / 2 + 'px', top: (H - D) / 2 + 'px' }); }
  else Object.assign(mapEl.style, { inset: '', width: '', height: '', left: '', top: '' });
  map.invalidateSize({ pan: true });
}
function setBearing(b, live = false) {
  mapBear = ((Math.round(b) % 360) + 360) % 360; if (mapBear > 180) mapBear -= 360;
  if (Math.abs(mapBear) < 3 && !live) mapBear = 0;
  if (!live) sizeMap(mapBear !== 0);
  mapEl.style.transform = mapBear ? `rotate(${mapBear}deg)` : '';
  document.documentElement.style.setProperty('--bear', mapBear + 'deg');
  document.body.classList.toggle('turned', !!mapBear);
  const n = document.getElementById('north-n'); if (n) n.style.transform = `rotate(${mapBear}deg)`;
}


function zoneLayer(z, style) {
  if (!z) return null;
  return z.type === 'circle' ? L.circle(z.c, { radius: z.r, ...style }) : L.polygon(z.pts, style);
}
function sheetPad() { return window.innerWidth < 720 && !sheet.hidden ? sheet.offsetHeight : 0; }
{ // drags: turn the finger movement back into map directions
  const dr = map.dragging && map.dragging._draggable;
  if (dr) {
    const mv = dr._onMove;
    dr._onMove = function (e) {
      const f = e.touches && e.touches.length === 1 ? e.touches[0] : e, s0 = this._startPoint, sc = this._parentScale;
      if (!mapBear || !s0 || !f || f.clientX == null) return mv.call(this, e);
      const [rx, ry] = unturn(f.clientX - s0.x, f.clientY - s0.y);
      this._startPoint = L.point(f.clientX - rx, f.clientY - ry); this._parentScale = L.point(1, 1);
      try { mv.call(this, e); } finally { this._startPoint = s0; this._parentScale = sc; }
    };
  }
  let tw = null; // two-finger twist turns the map
  const ang = (t) => Math.atan2(t[1].clientY - t[0].clientY, t[1].clientX - t[0].clientX) * 180 / Math.PI;
  mapEl.addEventListener('touchstart', (e) => { if (e.touches.length === 2) tw = { a0: ang(e.touches), b0: mapBear, on: false }; }, { passive: true });
  mapEl.addEventListener('touchmove', (e) => {
    if (!tw || e.touches.length !== 2) return;
    let d = ang(e.touches) - tw.a0; d = ((d + 540) % 360) - 180;
    if (!tw.on && Math.abs(d) < 12) return;
    tw.on = true; setBearing(tw.b0 + d - Math.sign(d) * 12, true);
  }, { passive: true });
  mapEl.addEventListener('touchend', (e) => { if (tw && e.touches.length < 2) { if (tw.on) setBearing(mapBear); tw = null; } }, { passive: true });
  addEventListener('resize', () => { if (mapBig) { mapBig = false; sizeMap(true); } });
}
function fitTo(bounds) {
  if (mapBear && mapBig) { // fit inside a square that stays on screen at any angle
    const W = innerWidth, D = mapEl.offsetWidth, top = 110, bot = sheetPad() + 30;
    const sz = Math.max(80, Math.min(W - 60, innerHeight - top - bot) / Math.SQRT2);
    const [vx, vy] = unturn(0, (top + innerHeight - bot) / 2 - innerHeight / 2), bx = D / 2 + vx, by = D / 2 + vy;
    map.fitBounds(bounds, { paddingTopLeft: [bx - sz / 2, by - sz / 2], paddingBottomRight: [D - bx - sz / 2, D - by - sz / 2], maxZoom: 18 });
    return;
  }
  map.fitBounds(bounds, { paddingTopLeft: [30, 110], paddingBottomRight: [30, sheetPad() + 30], maxZoom: 18 });
}
function fitZone(z) {
  const l = zoneLayer(z, {});
  if (!l) return;
  const tmp = l.addTo(map); const b = tmp.getBounds(); map.removeLayer(tmp);
  requestAnimationFrame(() => fitTo(b));
}
function blipIcon(color, label, sub, cls = '', key = '') {
  return L.divIcon({ className: '', iconSize: [16, 16], iconAnchor: [8, 8],
    html: `<div class="blip ${cls}" style="color:${color};--c:${color}"${key ? ` data-mk="${key}"` : ''}><div class="ring"></div><div class="core"></div><div class="lbl"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div></div>` });
}
function updateMeMarker() {
  if (!myPos) return;
  const role = mine()?.role;
  const col = role === 'hider' ? 'var(--hider)' : 'var(--seeker)';
  const ch = charOf(mine()?.icon);
  // Apple Maps-style flashlight beam. It's a direct child of the marker icon (not inside .me-wrap) so it
  // isn't counter-rotated with the character when the map is turned: it stays pointing at the real compass direction.
  const cone = (sz) => { if (heading === null) return ''; const R = sz < 30 ? 56 : 72;
    return `<div class="me-cone" style="width:${2 * R}px;height:${2 * R}px;left:${sz / 2 - R}px;top:${sz / 2 - R}px;transform:rotate(${beamAngle()}deg)"></div>`; };
  const icon = ch ? L.divIcon({ className: '', iconSize: [40, 40], iconAnchor: [20, 20], html: `${cone(40)}<div class="me-wrap"><div class="me-ch"><img src="chars/${ch}.png" alt=""></div></div>` })
    : L.divIcon({ className: '', iconSize: [22, 22], iconAnchor: [11, 11], html: `${cone(22)}<div class="me-wrap"><div class="me-dot ${role === 'seeker' ? 'seeker' : ''}" style="background:${col}"></div></div>` });
  if (meMarker && replay) { map.removeLayer(meMarker); map.removeLayer(meAcc); meMarker = null; meAcc = null; }
  if (replay) return;
  if (!meMarker) {
    meMarker = L.marker(myPos.p, { icon, zIndexOffset: 1000, interactive: false }).addTo(map);
    meAcc = L.circle(myPos.p, { radius: myPos.acc, color: '#0a84ff', weight: 1, opacity: .35, fillColor: '#0a84ff', fillOpacity: .12, interactive: false }).addTo(map);
  } else { meMarker.setLatLng(myPos.p); meMarker.setIcon(icon); meAcc.setLatLng(myPos.p); meAcc.setRadius(myPos.acc); }
}

// ---------------- compass: which way my phone is facing ----------------
let heading = null, headingOn = false, headingAsked = false, headingDrawn = null, beamDeg = null;
// keeps counting past 360 so the beam turns the short way (359° -> 1° is a 2° turn, not a full spin)
function beamAngle() {
  if (heading === null) return 0;
  if (beamDeg === null) beamDeg = heading;
  else beamDeg += ((heading - beamDeg) % 360 + 540) % 360 - 180;
  return Math.round(beamDeg * 10) / 10;
}
function onOrient(e) {
  let h = null;
  if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading; // iPhone: degrees from north
  else if (e.absolute && typeof e.alpha === 'number') h = 360 - e.alpha; // Android: alpha counts the other way
  if (h === null || Number.isNaN(h)) return;
  const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  heading = (h + ang + 360) % 360;
  if (L_.ozBack) ozArrow();
  if (headingDrawn !== null && Math.abs(((heading - headingDrawn + 540) % 360) - 180) < 1.5) return; // ignore jitter
  headingDrawn = heading;
  // turn the beam that's already on screen (smooth, cheap); only rebuild the marker the first time
  const el = meMarker && meMarker.getElement() && meMarker.getElement().querySelector('.me-cone');
  if (el) el.style.transform = `rotate(${beamAngle()}deg)`;
  else updateMeMarker();
}
function startHeading() {
  if (headingOn) return;
  const go = () => {
    headingOn = true;
    if ('ondeviceorientationabsolute' in window) window.addEventListener('deviceorientationabsolute', onOrient);
    else window.addEventListener('deviceorientation', onOrient);
  };
  const D = window.DeviceOrientationEvent;
  if (!D) return;
  if (typeof D.requestPermission === 'function') { // iPhone asks once, and only from a tap
    if (headingAsked) return;
    headingAsked = true;
    D.requestPermission().then((r) => { if (r === 'granted') go(); }).catch(() => { headingAsked = false; });
  } else go();
}
document.addEventListener('click', () => { if (S) startHeading(); }, { passive: true });

// ---------------- zone over time ----------------
function huntMs() { return S.settings.huntSec * 1000; }
function pingMs() { return S.settings.pingSec * 1000; }
function nextPingAt(s, now) { const ms = s.settings.pingSec * 1000; return s.huntStart + (Math.floor((now - s.huntStart) / ms) + 1) * ms; } // when the next regular ping goes out
// sabotage powers from the points shop (host only). Returns true when it handled the item.
// An aimed power that hits a Mirror bounces back onto a hider who used it; a seeker's just fizzles (a Flashbang still flashes them).
function useSabotage(s, q, by, item, target, now) {
  const info = ITEM_INFO[item];
  let victim = target, bounced = false;
  if (info.aim) {
    const t = s.players[target];
    if (t.fx && t.fx.mirror) {
      t.fx.mirror = 0; bounced = true;
      s.events.push({ id: evId(), k: 'mirrorHit', who: target, by, item, t: now });
      if (info.role === 'seeker' && item !== 'flashbang') return true;
      victim = by;
    }
  }
  const ev = (extra = {}) => s.events.push({ id: evId(), k: item, by, t: now, ...extra });
  // seekers a hider sabotage reaches: a Firewall eats it
  const hitSeekers = () => Object.entries(s.players).filter(([, x]) => x.role === 'seeker' && !x.extracted).map(([id, x]) => {
    x.fx = x.fx || {};
    if (!x.fx.firewall) return id;
    x.fx.firewall = 0; s.events.push({ id: evId(), k: 'firewallHit', who: id, by, item, t: now }); return null;
  }).filter(Boolean);
  const hidersIn = () => Object.entries(s.players).filter(([, x]) => x.role === 'hider' && alive(x));
  switch (item) {
    case 'spotlight': return false; // the normal spotlight code runs
    case 'mirror': q.fx.mirror = 1; ev(); return true;
    case 'firewall': q.fx.firewall = 1; ev(); return true;
    case 'snitch': ev({ target: victim, bounced }); return true;
    case 'flashbang': { // every hider still in; a Mirror spares that hider and flashes the seeker instead
      const hit = [];
      for (const [id, x] of hidersIn()) {
        if (x.fx && x.fx.mirror) { x.fx.mirror = 0; bounced = true; s.events.push({ id: evId(), k: 'mirrorHit', who: id, by, item, t: now }); }
        else hit.push(id);
      }
      if (bounced) hit.push(by);
      ev({ targets: hit, bounced }); return true;
    }
    case 'frame': {
      const w = s.players[bounced ? target : by]; w.fx = w.fx || {};
      w.fx.ghostUntil = Math.max(w.fx.ghostUntil || 0, nextPingAt(s, now) + 1500);
      ev({ target: victim, bounced }); return true;
    }
    case 'pickpocket': {
      const thief = bounced ? target : by, v = s.players[victim], th = s.players[thief];
      const ks = Object.keys(v.inv || {}).filter((k) => v.inv[k] > 0);
      let got = null, pts = 0;
      if (ks.length) { got = pick(ks); v.inv[got]--; if (!v.inv[got]) delete v.inv[got]; th.inv = th.inv || {}; th.inv[got] = (th.inv[got] || 0) + 1; }
      else { s.wallet = s.wallet || {}; pts = Math.min(40, s.wallet[victim] || 0); s.wallet[victim] = (s.wallet[victim] || 0) - pts; s.wallet[thief] = (s.wallet[thief] || 0) + pts; }
      ev({ target: victim, thief, got, pts, bounced }); return true;
    }
    case 'scramble': case 'butter': {
      const hit = hitSeekers(), key = item === 'scramble' ? 'scrambleUntil' : 'butterUntil';
      for (const id of hit) s.players[id].fx[key] = now + 20000;
      ev({ hit }); return true;
    }
    case 'phantoms': {
      const hit = hitSeekers(), hs = hidersIn().map(([id]) => id), z = currentZone(now) || s.zone;
      const fakes = hs.length && z ? [0, 1, 2].map(() => ({ id: pick(hs), p: randomSpotIn(z) })) : [];
      ev({ hit, fakes }); return true;
    }
    case 'fastfwd': {
      const was = s.huntEnd;
      s.huntEnd = Math.max(now + 60000, s.huntEnd - 60000);
      if (s.sprint && !s.sprint.p) s.sprint.at = Math.min(s.sprint.at, Math.max(now, s.huntEnd - 60000));
      ev({ cut: was - s.huntEnd }); return true;
    }
    case 'overtime': s.huntEnd += 60000; ev(); return true;
    case 'fog': s.fogUntil = now + 30000; ev(); return true;
    case 'silencer': s.silenceUntil = now + 45000; ev(); return true;
    case 'siren': case 'truth': ev(); return true;
    case 'tax': {
      s.wallet = s.wallet || {}; let total = 0;
      for (const [id] of hidersIn()) { const take = Math.min(15, s.wallet[id] || 0); s.wallet[id] = (s.wallet[id] || 0) - take; total += take; }
      s.wallet[by] = (s.wallet[by] || 0) + total;
      ev({ total }); return true;
    }
  }
  return false;
}
function shrinkStep(t) {
  if (!S || S.phase !== 'hunting' || !S.settings.shrink) return 0;
  const K = Math.max(1, Math.floor(huntMs() / pingMs()));
  return Math.max(0, Math.min(K, Math.floor((t - S.huntStart) / pingMs())));
}
function zoneScale(k) {
  const K = Math.max(1, Math.floor(huntMs() / pingMs()));
  return 1 - (1 - S.settings.shrinkTo) * Math.min(1, k / K);
}
function smoothShrink() { return S.settings.shrinkStyle !== 'steps'; }
function scaleAt(t) {
  if (!S || !S.settings.shrink || S.phase !== 'hunting') return 1;
  if (!smoothShrink()) return zoneScale(shrinkStep(t));
  const f = Math.max(0, Math.min(1, (t - S.huntStart) / huntMs()));
  return 1 - (1 - S.settings.shrinkTo) * f;
}
function currentZone(t = hostNow()) {
  if (!S || !S.zone) return null;
  return S.settings.shrink && S.phase === 'hunting' ? G.scaleZone(S.zone, scaleAt(t)) : S.zone;
}
function finalZone() { return S.settings.shrink ? G.scaleZone(S.zone, S.settings.shrinkTo) : S.zone; }
function nextZone(t = hostNow()) {
  if (!S || !S.zone || !S.settings.shrink || S.phase !== 'hunting') return null;
  if (smoothShrink()) return finalZone();
  const K = Math.max(1, Math.floor(huntMs() / pingMs()));
  const k = shrinkStep(t);
  if (k >= K) return null;
  return G.scaleZone(S.zone, zoneScale(k + 1));
}

// ---------------- networking ----------------
function send(t, d = {}) {
  const m = { t, from: me.id, d, ts: Date.now() };
  if (net) net.send(m);
  queueMicrotask(() => handle(m, true)); // everyone also handles their own message
}
function broadcastState() {
  if (!isHost()) return;
  lastStateSent = Date.now();
  net && net.send({ t: 'state', from: me.id, d: { S, now: Date.now() }, ts: Date.now() });
}
function hostApply(fn) {
  if (!isHost()) return;
  fn(S);
  S.v++;
  broadcastState();
  onState(true);
}
function newer(a, b) { // is a newer than b
  if (!b) return true;
  if (a.code !== b.code) return true;
  return a.epoch > b.epoch || (a.epoch === b.epoch && a.v > b.v);
}

async function connect(roomCode, asHost) {
  code = roomCode;
  acctGame = acct ? roomCode : null;
  if (net) { try { net.close(); } catch {} }
  setHomeBusy(true);
  try {
    net = await createNet(code, me);
  } catch (e) {
    setHomeBusy(false);
    showHomeErr(e.message || 'Could not connect. Check your signal and try again.');
    return false;
  }
  net.onMessage((m) => handle(m, false));
  net.onPeers((s) => { peers = s; onPeers(); });
  peers.add(me.id);
  history.replaceState(null, '', location.pathname + '?room=' + code + (DEBUG ? '&debug' : '') + (params.get('pid') ? '&pid=' + params.get('pid') : '') + (params.get('net') ? '&net=' + params.get('net') : ''));
  if (asHost) {
    S = {
      code, v: 1, epoch: 1, hostId: me.id, phase: 'lobby', round: 0,
      settings: { ...DEFAULT_SETTINGS }, zone: null,
      players: {}, events: [], kicked: [], results: null, totals: {}, wallet: {},
      roundStart: 0, huntStart: 0, huntEnd: 0, endedAt: 0,
    };
    addPlayer(S, me.id, me.name, acctHello());
    clockOffset = 0; clockSet = true;
    broadcastState();
    onState(true);
  } else {
    S = null;
  }
  setHomeBusy(false);
  enterGameUI();
  startGeo();
  // keep saying hello until the host lists us
  const helloLoop = () => {
    if (!net || code !== roomCode) return;
    if (!S || !S.players[me.id]) { send('hello', { name: me.name, ...acctHello() }); setTimeout(helloLoop, 2500); }
  };
  helloLoop();
  if (!asHost) setTimeout(() => { if (!S && code === roomCode) banner(`Waiting for game ${esc(code)}… Is the host's app open?`, 'warn'); }, 7000);
  return true;
}

function addPlayer(st, id, name, acc) {
  // signed-in players bring their saved points and badge into a new game
  if (acc && Number.isFinite(+acc.pts) && (st.wallet || {})[id] === undefined) { st.wallet = st.wallet || {}; st.wallet[id] = Math.max(0, Math.min(1e6, Math.floor(+acc.pts))); }
  const owned = cleanOwned(acc && acc.owned);
  let savedIcon = acc && isLook(acc.icon) ? acc.icon : null;
  if (charOf(savedIcon) && !owned.includes(charOf(savedIcon))) { if (acc.pts !== undefined) owned.push(charOf(savedIcon)); else savedIcon = null; } // accounts saved before owned lists existed
  const used = new Set(Object.values(st.players).map((p) => p.color));
  const color = COLORS.find((c) => !used.has(c)) || COLORS[Object.keys(st.players).length % COLORS.length];
  const late = st.phase === 'hiding' || st.phase === 'hunting';
  st.players[id] = {
    name: (name || 'Player').slice(0, 16), color, joinedAt: Date.now(),
    role: late ? 'seeker' : 'hider', startRole: late ? 'seeker' : null,
    caughtAt: null, caughtBy: null, used: {}, seekerCount: 0,
  };
  if (owned.length) st.players[id].owned = owned;
  if (savedIcon && !st.players[id].icon) st.players[id].icon = savedIcon;
  st.totals[id] = st.totals[id] || 0;
}

function handle(m, self) {
  if (!m || !m.t) return;
  const d = m.d || {};
  switch (m.t) {
    case 'state': {
      if (self) return;
      const ns = d.S;
      if (!ns || ns.code !== code) return;
      if (!newer(ns, S)) return;
      // clock sync from the host
      const off = d.now - Date.now();
      if (!clockSet || Math.abs(off - clockOffset) > 1500) clockOffset = off; else clockOffset = clockOffset * 0.8 + off * 0.2;
      clockSet = true;
      const first = !S;
      S = ns;
      if (first) S.events.forEach((e) => processed.add(e.id)); // don't replay old news on join
      onState(false);
      break;
    }
    case 'loc': { // who has shared their location (shown in the lobby)
      const was = locOk[m.from]?.ok;
      locOk[m.from] = { ok: !!d.ok, t: Date.now() };
      if (was !== !!d.ok && S && S.phase === 'lobby' && !chatOpen && !mapView) renderSheet();
      break;
    }
    case 'hello': {
      if (!self) resendPins([m.from]); // they just (re)joined and may have missed pins sent to them
      if (!isHost()) return;
      if (S.kicked.includes(m.from)) return;
      if (S.players[m.from]) {
        if (d.name && S.players[m.from].name !== d.name) hostApply((s) => { s.players[m.from].name = d.name.slice(0, 16); });
        else broadcastState();
      } else hostApply((s) => addPlayer(s, m.from, d.name, d));
      break;
    }
    case 'ping': {
      if (!S || S.phase === 'lobby') return;
      if (L_.pings.some((x) => x.id === m.from && x.n === d.n && x.kind === d.kind && d.kind !== 'breach')) return;
      const okPt = (q) => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite);
      const alts = Array.isArray(d.alts) ? d.alts.filter(okPt).slice(0, 3) : null;
      L_.pings.push({ id: m.from, p: okPt(d.p) ? d.p : null, alts, blur: Math.min(+d.blur || 0, 200), kind: d.kind, n: d.n, t: hostNow(), fake: !!d.decoy, ri: Number.isInteger(d.ri) ? d.ri : null });
      if (!self && d.kind === 'away') { // everyone hears about it, seekers get the spot
        toast(`<b>${nm(m.from)}</b> turned off their screen.${mine()?.role === 'seeker' && okPt(d.p) ? ' Exact spot showing.' : ''}`, 'seeker', 'alert');
        if (mine()?.role === 'seeker') { beep('alarm'); buzz([80, 60, 80]); }
      } else if (!self && mine()?.role === 'seeker') {
        if (d.kind === 'breach') { toast(`<b>${nm(m.from)}</b> left the zone. Exact spot shown.`, 'seeker', 'alert'); beep('alarm'); buzz([80, 60, 80]); }
        else if (d.kind === 'jam') { toast(`<b>${nm(m.from)}</b> jammed their signal`, 'seeker', 'jammer'); }
        else if (d.kind === 'blackout') { /* nothing to show */ }
        else if (d.kind === 'ghost') { toast(`<b>${nm(m.from)}</b> is a ghost. No signal.`, 'seeker', 'ghost'); }
        else if (d.kind === 'capture') { beep('ping'); toast(`<b>${nm(m.from)}</b> is capturing a flag`, 'seeker', 'capture'); }
        else if (d.kind === 'nosignal') { toast(`<b>${nm(m.from)}</b> has no GPS fix`, '', 'pin'); }
        else { beep('ping'); buzz(60); }
      }
      renderMarks();
      break;
    }
    case 'tag': {
      // host: remember the tag; if no hider answers that it landed (or nearly did), it was a miss
      if (isHost() && S && S.phase === 'hunting' && S.players[m.from] && S.players[m.from].role === 'seeker') hostTags.push({ by: m.from, t: Date.now(), hit: false });
      // a seeker hit TAG: my own phone decides if I was in range
      if (self || !S || S.phase !== 'hunting') return;
      const p = mine();
      if (!p || p.role !== 'hider' || !alive(p) || !myPos) return;
      if (hostNow() < ((P(m.from)?.fx || {}).butterUntil || 0)) return; // that seeker has butterfingers
      if (inFence(myPos.p) && G.dist(myPos.p, d.p) <= S.settings.tagRadiusM + 10) { send('fenceBlock', { to: m.from }); toast(`<b>${nm(m.from)}</b> tried to tag you, but Carol's fence kept you safe.`, 'good', 'fence'); return; }
      // both phones' GPS error counts: a good pair gets a few meters of slack, a weak fix only counts when clearly in range
      const a = myPos.acc || 0, b = +d.acc || 0, u = Math.hypot(a, b), R = S.settings.tagRadiusM;
      const weak = Math.max(a, b) > GPS_POOR;
      const dd = G.dist(myPos.p, d.p);
      if ((!weak && dd <= R + Math.min(5, u / 4)) || dd <= R / 2) {
        send('caught', { who: me.id, by: m.from, how: 'tag', p: myPos.p });
      } else if (weak && dd <= R + u) {
        send('tagWeak', { to: m.from, acc: Math.round(Math.max(a, b)) });
        toast(`<b>${nm(m.from)}</b> almost tagged you (weak GPS).`, 'seeker', 'alert');
        buzz([40, 40, 40]);
      } else if (dd <= 60) {
        toast(`<b>${nm(m.from)}</b> tried a tag ${G.fmtDist(dd)} from you.`, 'seeker', 'alert');
        buzz([40, 40, 40]);
      }
      break;
    }
    case 'tagWeak': {
      if (isHost()) markTagHit(d.to);
      if (d.to !== me.id || !S || S.phase !== 'hunting') return;
      toast(`Too close to call (weak GPS). Get closer and tag again.`, 'seeker', 'alert');
      break;
    }
    case 'caught': {
      if (!isHost() || S.phase !== 'hunting') return;
      if (d.how === 'tag' && m.from === d.who) markTagHit(d.by);
      if (m.from === d.who) for (const q of Object.values(hostPending)) if (q.target === d.who) q.status = 'done'; // the hider answered: nothing left to rule on
      const who = S.players[d.who];
      if (!who || who.role !== 'hider' || who.caughtAt || who.extracted) return;
      if (m.from !== d.who && m.from !== S.hostId) return; // only the hider (or the host) can confirm a catch
      if (d.how !== 'zone' && d.how !== 'host' && Array.isArray(d.p) && inFence(d.p, 3)) { // safe inside Carol's fence
        if (d.by) markTagHit(d.by);
        hostApply((s) => { s.events.push({ id: evId(), k: 'fenceSaved', who: d.who, by: d.by || null, t: Date.now() }); });
        return;
      }
      const by = d.how !== 'zone' && d.by && S.players[d.by] && S.players[d.by].role === 'seeker' ? d.by : null;
      hostApply((s) => {
        const w = s.players[d.who], now = Date.now();
        if (d.how !== 'zone' && w.fx && w.fx.shield) { // a shield eats one tag
          w.fx.shield = 0;
          s.events.push({ id: evId(), k: 'shieldHit', who: d.who, by, t: now });
          return;
        }
        if (d.how !== 'zone' && w.inv && w.inv.pass) { // escape pass: shake them off once
          w.inv.pass--; if (!w.inv.pass) delete w.inv.pass;
          s.events.push({ id: evId(), k: 'passHit', who: d.who, by, t: now });
          return;
        }
        w.caughtAt = now; w.caughtBy = by;
        if (w.son && (w.stash || 0) > 0 && by && s.players[by]) { // Busted: Carol's Husband takes the stash as points
          const pts = BUST_PTS * w.stash, b = s.players[by];
          b.bonus = (b.bonus || 0) + pts; credit(s, by, pts);
          s.events.push({ id: evId(), k: 'busted', who: d.who, by, n: w.stash, pts, t: now });
          w.stash = 0;
        }
        for (const [k, x] of Object.entries(s.deals || {})) if (k === d.who || x.buyer === d.who) endDeal(s, k, 'out', d.who, now);
        const hadItems = Object.values(w.inv || {}).some((n) => n > 0);
        w.inv = {}; w.fx = {};
        if (s.potato && s.potato.holder === d.who) { potatoHand(s, now); s.potato.holder = null; s.potato.p = Array.isArray(d.p) ? d.p : randomSpotIn(currentZone(now) || s.zone); }
        if (s.settings.infection) w.role = 'seeker';
        let reward = null;
        if (by && puOn(s.settings)) { // every catch pays the seeker; catching someone still holding power-ups pays a super one
          reward = hadItems ? pick(SUPERS.seeker) : 'radar';
          const b = s.players[by]; b.inv = b.inv || {}; b.inv[reward] = (b.inv[reward] || 0) + 1;
        }
        if (by && s.players[by]) credit(s, by, 50); // catch points can be spent right away
        s.events.push({ id: evId(), k: 'catch', who: d.who, by, how: d.how, p: d.p || null, reward, t: now });
        checkEnd(s);
      });
      break;
    }
    case 'useItem': {
      if (!isHost() || S.phase !== 'hunting') return;
      const p = S.players[m.from], item = d.item;
      if (!p || !ITEM_INFO[item] || item === 'pass') return;
      const needs = ITEM_INFO[item].role;
      if (p.role !== needs || (needs === 'hider' && !alive(p))) return;
      if (!p.inv || (p.inv[item] || 0) < 1) return;
      if (needs === 'hider' && Date.now() < (S.lockdownUntil || 0)) return;
      const tgt = S.players[d.target];
      if (ITEM_INFO[item].aim && !(tgt && tgt.role === 'hider' && alive(tgt) && d.target !== m.from)) return;
      hostApply((s) => {
        const q = s.players[m.from], now = Date.now();
        q.inv[item]--; if (!q.inv[item]) delete q.inv[item];
        q.fx = q.fx || {};
        if (useSabotage(s, q, m.from, item, d.target, now)) return;
        if (item === 'ghost') { const ms = s.settings.pingSec * 1000, n = Math.floor((now - s.huntStart) / ms) + 1; q.fx.ghostUntil = s.huntStart + (n + 1) * ms + 1500; }
        if (item === 'shield') q.fx.shield = 1;
        if (item === 'blackout') s.blackoutUntil = nextPingAt(s, now) + 1500;
        if (item === 'tracker') s.trackerUntil = now + 60000;
        if (item === 'cloak') q.fx.ghostUntil = Math.max(q.fx.ghostUntil || 0, nextPingAt(s, now) + 1500);
        if (item === 'lockdown') s.lockdownUntil = now + 30000;
        if (['radar', 'sonar', 'blackout', 'xray', 'tracker', 'ghost', 'shield', 'cloak', 'peek', 'trail', 'lockdown'].includes(item)) s.events.push({ id: evId(), k: item, by: m.from, t: now });
        if (item === 'spotlight') s.events.push({ id: evId(), k: 'spotlight', by: m.from, target: d.target, t: now });
      });
      break;
    }
    case 'claim': case 'mission': case 'flag': case 'treasure': case 'potato': case 'potatoDrop': case 'breakout': case 'extract': case 'drug': case 'dealHere': {
      if (!isHost() || S.phase !== 'hunting') return;
      const q = S.players[m.from];
      if (!q || !Array.isArray(d.p) || !d.p.every(Number.isFinite)) return;
      const ok = (pt, r = REACH_M) => pt && G.dist(d.p, pt) <= r + Math.min(10, (+d.acc || 0) / 2);
      const now = Date.now();
      if (m.t === 'claim') {
        const dr = (S.drops || []).find((x) => x.id === d.id && !x.claimedBy);
        if (!dr || !ok(dr.p, dropR()) || !(q.role === 'seeker' || alive(q))) return;
        hostApply((s) => {
          const x = s.drops.find((y) => y.id === d.id);
          if (!x || x.claimedBy) return;
          const w = s.players[m.from], item = pick(SUPERS[w.role]);
          x.claimedBy = m.from; x.item = item;
          w.inv = w.inv || {}; w.inv[item] = (w.inv[item] || 0) + 1;
          s.events.push({ id: evId(), k: 'claim', who: m.from, item, t: now });
        });
        return;
      }
      if (q.role !== 'hider') return;
      if (m.t === 'breakout') {
        if (!S.jail || !alive(q) || !ok(S.jail.p) || now < (S.jailCooldownUntil || 0)) return;
        const jailed = Object.entries(S.players).filter(([, x]) => x.role === 'hider' && x.caughtAt && !x.extracted).map(([id]) => id);
        if (!jailed.length) return;
        hostApply((s) => {
          for (const id of jailed) { s.players[id].caughtAt = null; s.players[id].caughtBy = null; }
          s.jailCooldownUntil = now + 60000;
          s.events.push({ id: evId(), k: 'breakout', by: m.from, freed: jailed, t: now });
        });
        return;
      }
      if (!alive(q)) return;
      if (m.t === 'mission') {
        // once per mission: the id must match, the player must have moved since the last one, and not too soon after it
        if (!q.mission || q.mission.id !== d.id || !ok(q.mission.p)) return;
        if (q.mission.from && G.dist(d.p, q.mission.from) < 40) return;
        if (now - (q.missionAt || 0) < 20000) return;
        hostApply((s) => {
          const w = s.players[m.from];
          if (!w.mission || w.mission.id !== d.id) return;
          w.missionAt = now;
          w.bonus = (w.bonus || 0) + 25; w.missionsDone = (w.missionsDone || 0) + 1; credit(s, m.from, 25);
          const item = puOn(s.settings) ? pick(BASICS.hider) : null;
          if (item) { w.inv = w.inv || {}; w.inv[item] = (w.inv[item] || 0) + 1; }
          w.mission = { id: 'm' + Math.random().toString(36).slice(2, 7), p: randomSpotIn(finalZone(), d.p, 80), from: d.p };
          s.events.push({ id: evId(), k: 'mission', who: m.from, item, t: now });
        });
      }
      if (m.t === 'flag') {
        const f = (S.flags || []).find((x) => x.id === d.id && !x.by);
        if (!f || !ok(f.p) || !(d.held >= 55000)) return;
        hostApply((s) => {
          const x = s.flags.find((y) => y.id === d.id); if (!x || x.by) return;
          x.by = m.from; const w = s.players[m.from]; w.bonus = (w.bonus || 0) + 50; w.flags = (w.flags || 0) + 1; credit(s, m.from, 50);
          s.events.push({ id: evId(), k: 'flag', who: m.from, t: now });
        });
      }
      if (m.t === 'treasure') {
        if (!S.treasure || S.treasure.id !== d.id || q.role !== 'hider' || !alive(q) || !ok(S.treasure.p, dropR())) return;
        hostApply((s) => { const w = s.players[m.from]; w.bonus = (w.bonus || 0) + TREASURE_PTS; credit(s, m.from, TREASURE_PTS); s.events.push({ id: evId(), k: 'treasureGot', who: m.from, p: s.treasure.p, t: now }); s.treasure = null; s.nextTreasureAt = now + 90000; });
      }
      if (m.t === 'drug') {
        const x = (S.drugs || []).find((y) => y.id === d.id);
        if (!x || !q.son || (q.stash || 0) >= STASH_MAX || !ok(x.p, DRUG_R)) return;
        hostApply((s) => {
          const w = s.players[m.from];
          s.drugs = s.drugs.filter((y) => y.id !== d.id);
          w.stash = (w.stash || 0) + 1; w.bonus = (w.bonus || 0) + DRUG_PTS; credit(s, m.from, DRUG_PTS);
          s.nextDrugAt = now + DRUG_RESPAWN_MS;
          s.events.push({ id: evId(), k: 'drugGot', who: m.from, n: w.stash, t: now });
        });
      }
      if (m.t === 'dealHere') {
        const dl = Object.values(S.deals || {}).find((x) => x.id === d.id);
        if (!dl || (m.from !== dl.son && m.from !== dl.buyer) || !ok(dl.p, DEAL_R)) return;
        const k = m.from === dl.son ? 'inSon' : 'inBuyer';
        if (dl[k]) return;
        hostApply((s) => {
          const x = s.deals[dl.son]; if (!x) return;
          x[k] = now;
          if (x.inSon && x.inBuyer && !x.code) { x.code = String(1000 + Math.floor(Math.random() * 9000)); s.events.push({ id: evId(), k: 'dealReady', son: x.son, buyer: x.buyer, t: now }); }
        });
      }
      if (m.t === 'potato') {
        if (!S.potato || S.potato.holder || !ok(S.potato.p)) return;
        hostApply((s) => { s.potato.holder = m.from; s.potato.since = now; s.events.push({ id: evId(), k: 'potato', who: m.from, t: now }); });
      }
      if (m.t === 'potatoDrop') {
        if (!S.potato || S.potato.holder !== m.from) return;
        hostApply((s) => { potatoHand(s, now); s.potato.holder = null; s.potato.p = G.randomInDisk(d.p, 15); s.events.push({ id: evId(), k: 'potatoDrop', who: m.from, t: now }); });
      }
      if (m.t === 'extract') {
        if (!S.sprint || !S.sprint.p || !ok(S.sprint.p)) return;
        hostApply((s) => {
          const w = s.players[m.from]; w.extracted = now;
          if (s.potato && s.potato.holder === m.from) { potatoHand(s, now); s.potato.holder = null; s.potato.p = s.sprint.p; }
          s.events.push({ id: evId(), k: 'extracted', who: m.from, t: now });
          checkEnd(s);
        });
      }
      return;
    }
    case 'tagReq':
    case 'photoTag': {
      if (!S || S.phase !== 'hunting') return;
      const by = m.from, sk = P(by), tg = P(d.target);
      if (!sk || sk.role !== 'seeker' || !tg || tg.role !== 'hider' || tg.caughtAt) return;
      const img = m.t === 'photoTag' ? (validImg(d.img) ? d.img : null) : null;
      if (m.t === 'photoTag' && !img) return;
      if (isHost()) hostPending[d.reqId] = { by, target: d.target, img, t: Date.now(), status: 'open' };
      if (d.target === me.id) {
        incoming[d.reqId] = { by, kind: m.t === 'photoTag' ? 'photo' : 'honor', img };
        beep('alarm'); buzz([200, 100, 200]);
        if ($('#modal').hidden) nextIncoming();
      }
      break;
    }
    case 'tagDenied': {
      if (!S) return;
      if (d.by === me.id) toast(`<b>${nm(m.from)}</b> says your tag missed.${isHost() ? '' : ' The host can overrule.'}`, 'seeker', 'close');
      if (isHost() && hostPending[d.reqId] && m.from === hostPending[d.reqId].target) {
        hostPending[d.reqId].status = 'disputed'; hostPending[d.reqId].why = 'denied';
        if ($('#modal').hidden) nextHostRuling();
      }
      break;
    }
    case 'ruling': {
      if (!S || m.from !== S.hostId) return;
      if (d.by === me.id && !d.counted) toast(`Host ruled: no catch on <b>${nm(d.target)}</b>.`, 'seeker', 'close');
      break;
    }
    case 'buy': {
      if (!isHost() || !S) return;
      const q = S.players[m.from], now = Date.now();
      if (!q) return;
      const inRound = S.phase === 'hiding' || S.phase === 'hunting';
      let cost;
      if (d.k === 'char') { const c = CHARS[d.opt]; if (!c || q.icon === 'c:' + d.opt) return; cost = (q.owned || []).includes(d.opt) ? 0 : c.cost; }
      else if (d.k === 'color') { if (!COLORS.includes(d.opt) || Object.values(S.players).some((x) => x.color === d.opt)) return; cost = SHOP.color.cost; }
      else if (d.k === 'icon') { if (!BADGES.includes(d.opt) || q.icon === d.opt) return; cost = SHOP.icon.cost; }
      else { const it = SHOP[d.k]; if (!it) return; cost = it.cost; if (inRound && (it.role !== q.role || (q.role === 'hider' && !alive(q)))) return; }
      if (((S.wallet || {})[m.from] || 0) < cost) return;
      hostApply((s) => {
        s.wallet = s.wallet || {}; s.wallet[m.from] -= cost;
        const w = s.players[m.from];
        let got = d.k, saved = false;
        if (d.k === 'icon') w.icon = d.opt;
        else if (d.k === 'char') { w.icon = 'c:' + d.opt; w.owned = [...new Set([...(w.owned || []), d.opt])]; got = 'char'; }
        else if (d.k === 'color') { w.color = d.opt; w.tinted = true; }
        else if (inRound) got = giveShop(w, d.k);
        else { w.bank = w.bank || {}; w.bank[d.k] = (w.bank[d.k] || 0) + 1; saved = true; }
        s.events.push({ id: evId(), k: 'buy', who: m.from, item: got, opt: d.opt, saved, t: now });
      });
      break;
    }
    case 'wirePass': {
      if (!isHost() || !S || S.phase !== 'hunting' || !S.wire || S.wire.holder !== m.from) return;
      const t = S.players[d.to];
      if (!t || t.role !== 'hider' || t.caughtAt || t.extracted || d.to === m.from) return;
      hostApply((s) => { s.wire.from = m.from; s.wire.holder = d.to; s.wire.at = Date.now(); s.events.push({ id: evId(), k: 'wirePass', from: m.from, to: d.to, t: Date.now() }); });
      break;
    }
    case 'dealStart': {
      if (!isHost() || !S || S.phase !== 'hunting' || !S.settings.carol) return;
      const q = S.players[m.from];
      if (!isSon(q) || (q.stash || 0) < 1 || (S.deals || {})[m.from]) return;
      const pool = dealPool(S, m.from);
      const to = d.to === 'random' ? pick(pool) : pool.includes(d.to) ? d.to : null;
      if (!to) return;
      const near = Array.isArray(d.p) && d.p.length === 2 && d.p.every(Number.isFinite) ? d.p : null;
      hostApply((s) => {
        const now = Date.now();
        s.deals = s.deals || {};
        s.deals[m.from] = { id: 'dl' + Math.random().toString(36).slice(2, 8), son: m.from, buyer: to, p: meetSpot(currentZone(now) || s.zone, near), at: now, inSon: 0, inBuyer: 0, code: null, smelt: false };
        s.events.push({ id: evId(), k: 'dealStart', son: m.from, buyer: to, t: now });
      });
      break;
    }
    case 'fence': {
      if (!isHost() || !S || S.phase !== 'hunting' || !S.settings.carol) return;
      const q = S.players[m.from], now = Date.now();
      if (!isCarol(q) || S.fence || now < (q.fenceReadyAt || 0) || !Array.isArray(d.p) || d.p.length !== 2 || !d.p.every(Number.isFinite)) return;
      hostApply((s) => {
        const r = s.settings.fenceM || 20, until = now + (s.settings.fenceSec || 60) * 1000;
        s.fence = { by: m.from, p: d.p, r, until };
        s.players[m.from].fenceReadyAt = until + FENCE_COOLDOWN_MS;
        s.events.push({ id: evId(), k: 'fenceUp', by: m.from, p: d.p, r, until, t: now });
      });
      break;
    }
    case 'fenceBlock': { // a hider inside Carol's fence: the tag doesn't count (and isn't a miss)
      if (isHost()) markTagHit(d.to);
      if (d.to === me.id && S && S.phase === 'hunting') { buzz([60, 40, 60]); toast(`<b>${nm(m.from)}</b> is inside Carol's fence. You can't tag them there.`, 'seeker', 'fence'); }
      break;
    }
    case 'dealCancel': {
      if (!isHost() || !S) return;
      const dl = Object.values(S.deals || {}).find((x) => x.id === d.id);
      if (!dl || (m.from !== dl.son && m.from !== dl.buyer)) return;
      hostApply((s) => endDeal(s, dl.son, 'cancel', m.from, Date.now()));
      break;
    }
    case 'dealCode': {
      if (!isHost() || !S || S.phase !== 'hunting') return;
      const dl = Object.values(S.deals || {}).find((x) => x.id === d.id);
      if (!dl || m.from !== dl.buyer || !dl.code) return;
      const now = Date.now();
      if (String(d.code || '').trim() !== dl.code) { hostApply((s) => { s.events.push({ id: evId(), k: 'dealWrong', son: dl.son, buyer: dl.buyer, t: now }); }); return; }
      hostApply((s) => {
        const a = s.players[dl.son], b = s.players[dl.buyer];
        delete s.deals[dl.son];
        const item = giveShop(b, pick(Object.keys(SHOP).filter((k) => SHOP[k].role === 'hider'))); // a random power-up from the hider shop
        a.stash = Math.max(0, (a.stash || 0) - 1); a.deals = (a.deals || 0) + 1;
        a.bonus = (a.bonus || 0) + DEAL_PTS; credit(s, dl.son, DEAL_PTS);
        s.events.push({ id: evId(), k: 'dealDone', son: dl.son, buyer: dl.buyer, item, t: now });
      });
      break;
    }
    case 'duelRes': {
      if (!isHost() || !S || !S.duel || d.id !== S.duel.id || d.tie !== S.duel.tie || (m.from !== S.duel.a && m.from !== S.duel.b) || S.duel.res[m.from] != null) return;
      const g = S.duel.game;
      const v = g === 'rps' ? (['rock', 'paper', 'scissors'].includes(d.v) ? d.v : null) : Number.isFinite(+d.v) ? Math.max(0, Math.min(g === 'tap' ? 150 : 9999999, Math.round(+d.v))) : null;
      if (v === null) return;
      hostApply((s) => { s.duel.res[m.from] = v; });
      break;
    }
    case 'hiderLoc': {
      if (d.wire) { if (S && S.wire && S.wire.holder === me.id && Array.isArray(d.p) && d.p.every(Number.isFinite)) L_.wireLocs[m.from] = { p: d.p, t: hostNow() }; break; }
      if (hostNow() < (L_.trailUntil || 0) && Array.isArray(d.p)) { L_.trailLocs[m.from] = { p: d.p, t: hostNow() }; updateTrail(); renderMarks(); }
      break;
    }
    case 'seekerLoc': {
      L_.seekerLocs[m.from] = { p: d.p, t: hostNow() };
      renderMarks();
      break;
    }
    case 'away': { // a seeker turned off their screen mid-hunt
      if (!self && S && S.phase === 'hunting') toast(`<b>${nm(m.from)}</b> turned off their screen.`, '', 'alert');
      break;
    }
    case 'seekerNear': { // for the seeker alarm only: never drawn on the map
      if (Array.isArray(d.p) && d.p.length === 2 && d.p.every(Number.isFinite)) L_.nearLocs[m.from] = { p: d.p, acc: Math.min(100, Math.max(0, +d.acc || 0)), t: hostNow() };
      break;
    }
    case 'chat': {
      if (!S) return;
      if (d.aid !== undefined) { // one part of a longer audio message: wait for the rest
        const audio = joinAudio(m.from, d); if (!audio) return;
        return handle({ ...m, d: { ...d, aid: undefined, chunk: undefined, audio } }, self);
      }
      // to: 'all', 'hider' / 'seeker' (that team only) or a player id (a private message)
      const to = String(d.to || (d.team && d.team !== 'all' ? d.team : 'all'));
      let conv;
      if (to === 'all') conv = 'all';
      else if (to === 'hider' || to === 'seeker') { if (!self && to !== myTeam()) return; conv = to; }
      else { if (!self && to !== me.id) return; conv = 'dm:' + (self ? to : m.from); }
      const text = String(d.text || '').slice(0, 500);
      const audio = typeof d.audio === 'string' && d.audio.length < AUDIO_MAX_B64 && /^data:audio\/[\w.+-]+(;[\w.+=-]+)*;base64,[A-Za-z0-9+/=]+$/.test(d.audio) ? dataToUrl(d.audio) : null;
      if (!text && !audio) return;
      const sender = P(m.from);
      const c = { conv, from: m.from, name: sender?.name || 'Someone', text, t: Date.now() };
      if (audio) { c.audio = audio; c.dur = Math.max(0, Math.min(AUDIO_MAX_S, +d.dur || 0)); c.bars = Array.isArray(d.bars) ? d.bars.slice(0, 40).map((v) => Math.max(1, Math.min(9, v | 0))) : []; }
      pushChat(c);
      if (!self) {
        bumpUnread(conv); playRecv(); buzz(30);
        const pre = `<b>${esc(c.name)}</b>${conv.startsWith('dm:') ? '' : ' to ' + esc(convTitle(conv))}: ${esc(msgPreview(c))}`;
        if (inGame()) { L_.lastUp = { html: pre, icon: 'chat', t: Date.now(), conv }; showLastUp(); }
        else if (!chatOpen) toast(pre, sender?.role === 'seeker' && S.phase !== 'lobby' ? 'seeker' : 'hider');
      }
      if (chatOpen) renderChat();
      break;
    }
    case 'pin': {
      if (!S) return;
      const pn = cleanPin(d, m.from); if (!pn) return;
      if (!self && !pn.to.includes(me.id)) return; // only the players it was sent to keep it
      if (pins.has(pn.id) || hiddenPins.has(pn.id)) return; // a resend after a reconnect
      pins.set(pn.id, pn); renderPins();
      const text = pn.note || 'Dropped a pin';
      const add = (conv) => pushChat({ conv, from: m.from, name: P(m.from)?.name || 'Someone', text, pin: pn.id, t: Date.now() });
      if (self) { if (pn.all) add('all'); else pn.to.forEach((id) => add('dm:' + id)); }
      else {
        const conv = pn.all ? 'all' : 'dm:' + m.from;
        add(conv); bumpUnread(conv); playRecv(); buzz([30, 60, 30]);
        const pre = `<b>${nm(m.from)}</b> sent you a pin${pn.note ? ': ' + esc(pn.note) : ''}`;
        if (inGame()) { L_.lastUp = { html: pre, icon: 'pin', t: Date.now(), conv }; showLastUp(); }
        else toast(pre + ` <button class="btn small" data-pin-go="${esc(pn.id)}">Show</button>`, 'pin-toast', 'pin');
      }
      if (chatOpen) renderChat();
      break;
    }
    case 'pinDel': {
      const pn = pins.get(String(d.id || ''));
      if (!pn || pn.from !== m.from) return; // only whoever dropped it can take it down
      pins.delete(pn.id); renderPins();
      if (!self) toast(`<b>${nm(m.from)}</b> removed their pin${pn.note ? ' "' + esc(pn.note) + '"' : ''}.`, '', 'pin');
      if (chatOpen) renderChat();
      break;
    }
    case 'track': {
      if (!Array.isArray(d.pts)) return;
      L_.tracks[m.from] = d.pts.slice(0, 1500);
      if (replay) renderReplay();
      break;
    }
    case 'endRound': {
      if (!isHost() || m.from !== me.id) return;
      break;
    }
  }
}

// someone who reconnects may have missed pins sent to them: send those again a moment later, once their phone
// has the game again (phones drop pins they already have)
let pinPeers = new Set();
const pinResendAt = {};
function resendPins(ids) {
  for (const id of ids) {
    if (!pins.size || Date.now() - (pinResendAt[id] || 0) < 2000) continue;
    pinResendAt[id] = Date.now();
    setTimeout(() => { for (const pn of pins.values()) if (pn.from === me.id && pn.to.includes(id)) send('pin', pinWire(pn)); }, 2500);
  }
}
function onPeers() {
  resendPins([...peers].filter((id) => id !== me.id && !pinPeers.has(id)));
  pinPeers = new Set(peers);
  if (S) {
    const hostHere = peers.has(S.hostId);
    if (!hostHere) {
      if (!hostMissingSince) hostMissingSince = Date.now();
    } else hostMissingSince = 0;
  }
  renderSheet();
}

function maybeTakeOverHost() {
  if (!S || !hostMissingSince || Date.now() - hostMissingSince < 8000) return;
  // the longest-standing player who is still here becomes host
  const cands = Object.entries(S.players).filter(([id]) => peers.has(id)).sort((a, b) => a[1].joinedAt - b[1].joinedAt);
  if (cands[0] && cands[0][0] === me.id) {
    const oldHost = S.hostId;
    S.hostId = me.id; S.epoch++; S.v = 1;
    // translate times so they stay meaningful on this device's clock
    const shift = -clockOffset;
    for (const k of ['roundStart', 'huntStart', 'huntEnd', 'endedAt']) if (S[k]) S[k] += shift;
    Object.values(S.players).forEach((p) => { if (p.caughtAt) p.caughtAt += shift; });
    S.events.forEach((e) => { e.t += shift; });
    clockOffset = 0;
    hostMissingSince = 0;
    toast(`You're the host now (${esc(S.players[oldHost]?.name || 'host')} dropped).`, 'good', 'crown');
    broadcastState();
    onState(true);
  }
}

// ---------------- host game flow ----------------
function startRound() {
  hostApply((s) => {
    const ids = Object.keys(s.players).filter((id) => peers.has(id));
    const n = s.settings.fugitive ? Math.max(1, ids.length - 1) : Math.max(1, Math.min(s.settings.seekers, ids.length - 1));
    const picked = pickedIds(s, ids);
    // host picked: the picked players seek (in Fugitive, the one picked runs and everyone else seeks)
    // random: favour people who have sought the least
    const order = picked.length ? (s.settings.fugitive ? ids.filter((id) => id !== picked[0]) : picked)
      : s.settings.fugitive
      ? shuffle(ids.slice()).sort((a, b) => (s.players[b].runnerCount || 0) - (s.players[a].runnerCount || 0)) // the runner is last: whoever ran least
      : shuffle(ids.slice()).sort((a, b) => (s.players[a].seekerCount || 0) - (s.players[b].seekerCount || 0));
    const seekers = new Set(picked.length ? order : order.slice(0, n));
    s.picks = null; // picks reset every round
    for (const [id, p] of Object.entries(s.players)) {
      p.role = seekers.has(id) ? 'seeker' : 'hider';
      p.startRole = p.role;
      if (seekers.has(id)) p.seekerCount = (p.seekerCount || 0) + 1; else if (s.settings.fugitive) p.runnerCount = (p.runnerCount || 0) + 1;
      p.caughtAt = null; p.caughtBy = null; p.fx = {}; p.bonus = 0; p.potatoMs = 0; p.live = false; p.extracted = null; p.mission = null; p.flags = 0; p.missionsDone = 0; p.son = false; p.stash = 0; p.deals = 0; p.carol = false; p.fenceReadyAt = 0;
      p.inv = s.settings.starter ? { ...STARTER[p.role] } : {};
      p.banked = 0;
      for (const [k, n] of Object.entries(p.bank || {})) { // shop items saved for a round with this role
        if (!SHOP[k] || SHOP[k].role !== p.role) continue;
        for (let i = 0; i < n; i++) giveShop(p, k);
        delete p.bank[k];
      }
    }
    s.wallet = s.wallet || {}; s.lockdownUntil = 0;
    s.drugs = []; s.deals = {}; s.nextDrugAt = Infinity; s.fence = null;
    if (s.settings.carol) { // Carol's Sons: random hiders, always leaving at least one hider to sell to
      const hs = shuffle(ids.filter((id) => !seekers.has(id)));
      const nSons = Math.max(1, Math.min(s.settings.carolSons || 1, hs.length - 1));
      hs.slice(0, nSons).forEach((id) => { s.players[id].son = true; });
      if (hs[nSons]) s.players[hs[nSons]].carol = true; // Carol: one of the other hiders (she can still buy)
    }
    s.drops = []; s.flags = []; s.jail = null; s.potato = null; s.sprint = null; s.treasure = null; s.wire = null; s.duel = null; s.nextDuelAt = Infinity; s.nextTreasureAt = Infinity; s.nextWireAt = Infinity; s.blackoutUntil = 0; s.trackerUntil = 0; s.fogUntil = 0; s.silenceUntil = 0; s.jailCooldownUntil = 0;
    const now = Date.now();
    s.round++; s.phase = 'hiding';
    s.roundStart = now; s.huntStart = now + s.settings.hideSec * 1000; s.huntEnd = s.huntStart + s.settings.huntSec * 1000;
    s.nextDropAt = s.huntStart + Math.min(s.settings.dropSec * 1000, s.settings.huntSec * 400);
    s.events = [{ id: 'e' + Math.random().toString(36).slice(2, 9), k: 'start', t: now }];
    s.results = null; s.endedAt = 0;
  });
}
function randomSpotIn(z, avoid = null, minD = 0) {
  const inner = G.scaleZone(z, 0.85);
  const c = G.zoneCenter(inner);
  const R = inner.type === 'circle' ? inner.r : Math.max(...inner.pts.map((q) => G.dist(c, q)));
  let best = c, bestD = avoid ? G.dist(c, avoid) : 0;
  for (let i = 0; i < 300; i++) {
    const pt = G.randomInDisk(c, R);
    if (!G.inZone(pt, inner)) continue;
    if (!avoid || G.dist(pt, avoid) >= minD) return pt;
    const dd = G.dist(pt, avoid); if (dd > bestD) { best = pt; bestD = dd; } // small zone: as far away as it can be
  }
  return best;
}
function setupModes(s) {
  const fz = finalZone();
  const hiders = Object.entries(s.players).filter(([, p]) => p.role === 'hider');
  if (s.settings.jail && !s.settings.infection) s.jail = { p: randomSpotIn(fz) };
  if (s.settings.missions) for (const [, p] of hiders) p.mission = { id: 'm' + Math.random().toString(36).slice(2, 7), p: randomSpotIn(fz) };
  if (s.settings.capture) s.flags = [0, 1].map((i) => ({ id: 'f' + i, p: randomSpotIn(fz, i ? s.flags?.[0]?.p : null, 60), by: null }));
  if (s.settings.capture && s.flags[1] && s.flags[0] && G.dist(s.flags[0].p, s.flags[1].p) < 60) s.flags[1].p = randomSpotIn(fz, s.flags[0].p, 60);
  if (s.settings.potato) s.potato = { p: randomSpotIn(fz), holder: null, since: 0 };
  const t0 = Date.now();
  if (s.settings.treasure) s.nextTreasureAt = t0 + 60000;
  if (s.settings.wire) armWire(s, t0);
  if (s.settings.carol) { s.drugs = Array.from({ length: DRUG_N }, () => newDrug(s)); s.nextDrugAt = Infinity; }
  if (s.settings.duel) s.nextDuelAt = t0 + Math.min(60, s.settings.duelSec || 180) * 1000;
  if (s.settings.sprint) s.sprint = { at: s.huntEnd - Math.max(60, Math.min(300, s.settings.huntSec * 0.2)) * 1000, p: null };
}
function spawnDrop(s) {
  const now = Date.now();
  s.drops = (s.drops || []).filter((x) => x.claimedBy || now - x.t < 2 * s.settings.dropSec * 1000); // unreachable drops expire
  if (s.drops.some((x) => !x.claimedBy)) { s.nextDropAt = now + 5000; return; } // only one drop on the map at a time
  if (now > s.huntEnd - 30000) { s.nextDropAt = Infinity; return; }
  const x = { id: 'd' + Math.random().toString(36).slice(2, 8), p: randomSpotIn(nextZone(now) || currentZone(now) || s.zone), t: now };
  s.drops.push(x);
  s.nextDropAt = now + s.settings.dropSec * 1000;
  s.events.push({ id: evId(), k: 'drop', drop: x.id, t: now });
}
function potatoHand(s, now) { // stop the clock on whoever holds the potato
  const pt = s.potato;
  if (pt && pt.holder && s.players[pt.holder]) { s.players[pt.holder].potatoMs = (s.players[pt.holder].potatoMs || 0) + Math.max(0, Math.min(now, s.huntEnd) - pt.since); }
}
function checkEnd(s) {
  if (s.phase !== 'hunting') return;
  const hiders = Object.values(s.players).filter((p) => p.startRole === 'hider');
  const left = hiders.filter((p) => !p.caughtAt && !p.extracted);
  const out = hiders.filter((p) => p.extracted);
  if (Date.now() >= s.huntEnd || (hiders.length && !left.length)) endRound(s, left.length || out.length ? 'time' : 'allCaught');
}
function endRound(s, why) {
  s.phase = 'ended'; s.endedAt = Date.now(); s.endWhy = why;
  potatoHand(s, s.endedAt); if (s.potato) s.potato.holder = null;
  const res = {};
  for (const [id, p] of Object.entries(s.players)) {
    res[id] = { pts: 0, survivedMs: 0, catches: 0, startRole: p.startRole || p.role, survived: false };
    if (p.startRole === 'hider') {
      const until = Math.min(p.caughtAt || p.extracted || s.endedAt, s.huntEnd);
      res[id].survivedMs = Math.max(0, until - s.huntStart);
      res[id].pts += Math.floor(res[id].survivedMs / 60000) * 10;
      if (p.extracted) { res[id].survived = true; res[id].extracted = true; res[id].pts += 100; }
      else if (!p.caughtAt && !s.settings.sprint) { res[id].survived = true; res[id].pts += 50; }
      // with a final sprint on, hiding until the end without escaping earns the minutes but doesn't win
      res[id].pts += Math.floor((p.potatoMs || 0) / 60000) * 10; // hot potato: double points while you held it
    }
    res[id].pts += p.bonus || 0;
  }
  for (const e of s.events) if (e.k === 'catch' && e.by && res[e.by]) { res[e.by].catches++; res[e.by].pts += 50; }
  if (s.settings.carol) { // Kingpin: the Carol's Son with the most deals gets +100 (ties share it)
    const sons = Object.entries(s.players).filter(([, p]) => p.son);
    const top = Math.max(0, ...sons.map(([, p]) => p.deals || 0));
    for (const [id, p] of sons) { res[id].son = true; res[id].deals = p.deals || 0; if (top > 0 && p.deals === top) { res[id].kingpin = true; res[id].pts += KINGPIN_PTS; } }
    for (const [id, p] of Object.entries(s.players)) if (p.carol) res[id].carol = true;
    s.drugs = []; s.deals = {}; s.fence = null;
  }
  for (const r of Object.values(res)) r.pts = Math.max(0, r.pts);
  s.results = res;
  s.wallet = s.wallet || {};
  for (const [id, r] of Object.entries(res)) {
    s.totals[id] = (s.totals[id] || 0) + r.pts;
    s.wallet[id] = Math.max(0, (s.wallet[id] || 0) + r.pts - (s.players[id].banked || 0)); // what was not already paid out mid-round (missed tags can take some back)
    s.players[id].banked = 0;
  }
}
function liveHiders(s, except) { return Object.keys(s.players).filter((id) => { const q = s.players[id]; return id !== except && q.role === 'hider' && !q.caughtAt && !q.extracted && peers.has(id); }); }
function armWire(s, now) { // hand the live wire to a random hider who isn't live yet
  const ids = liveHiders(s).filter((id) => !s.players[id].live);
  if (ids.length < 2) { s.wire = null; s.nextWireAt = now + 30000; return; }
  s.wire = { holder: pick(ids), until: now + (s.settings.wireSec || 180) * 1000, from: null, at: now };
  s.nextWireAt = Infinity;
  s.events.push({ id: evId(), k: 'wire', who: s.wire.holder, t: now });
}
function startDuelIn(s, a, b, game, now, ms) {
  s.duel = { id: 'du' + Math.random().toString(36).slice(2, 7), a, b, game, seed: Math.floor(Math.random() * 1e9), until: now + ms, res: {}, tie: 0 };
  s.nextDuelAt = Infinity;
  s.events.push({ id: evId(), k: 'duel', a, b, game, t: now });
}
function resolveDuel(s, now) {
  const d = s.duel; if (!d) return;
  const ok = (id) => { const q = s.players[id]; return q && q.role === 'hider' && !q.caughtAt && !q.extracted && d.res[id] != null; };
  const va = ok(d.a) ? d.res[d.a] : null, vb = ok(d.b) ? d.res[d.b] : null;
  let win = null;
  if (va != null && vb == null) win = d.a; // a no-show (or a caught hider) loses
  else if (vb != null && va == null) win = d.b;
  else if (va != null && vb != null) {
    if (d.game === 'rps') {
      const beats = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
      win = va === vb ? null : beats[va] === vb ? d.a : d.b;
      if (!win && d.tie < 2 && now < s.huntEnd - 20000) { d.tie++; d.res = {}; d.until = now + 30000; s.events.push({ id: evId(), k: 'duelTie', a: d.a, b: d.b, t: now }); return; }
    } else if (d.game === 'react') win = va === vb ? null : va < vb ? d.a : d.b; // fastest reaction
    else win = va === vb ? null : va > vb ? d.a : d.b; // most taps / longest memory
  }
  if (win) { const w = s.players[win]; w.bonus = (w.bonus || 0) + DUEL_PTS; credit(s, win, DUEL_PTS); }
  s.events.push({ id: evId(), k: 'duelEnd', a: d.a, b: d.b, win, game: d.game, t: now });
  s.duel = null; s.nextDuelAt = now + (s.settings.duelSec || 180) * 1000;
}
function hostDuelTick(now) {
  if (!S.duel) {
    if (S.settings.duel && now >= (S.nextDuelAt || Infinity) && now < S.huntEnd - 30000) hostApply((s) => {
      const ids = shuffle(liveHiders(s)); // odd one out sits this one out
      if (ids.length < 2) { s.nextDuelAt = now + 30000; return; }
      startDuelIn(s, ids[0], ids[1], pick(DUEL_GAMES), now, 45000);
    });
    return;
  }
  const d = S.duel, out = (id) => { const q = S.players[id]; return !q || q.role !== 'hider' || q.caughtAt || q.extracted; };
  const has = (id) => d.res[id] != null;
  if ((has(d.a) && has(d.b)) || now > d.until || (out(d.a) && (has(d.b) || out(d.b))) || (out(d.b) && has(d.a))) hostApply((s) => resolveDuel(s, now));
}
function newDrug(s) { return { id: 'dr' + Math.random().toString(36).slice(2, 8), p: randomSpotIn(currentZone(Date.now()) || s.zone) }; }
function meetSpot(z, near) { // a meetup spot 40 to 120 m from Carol's Son, inside the zone
  if (near) {
    const inner = G.scaleZone(z, 0.85);
    for (let i = 0; i < 80; i++) { const pt = G.randomInDisk(near, 120); if (G.dist(pt, near) >= 40 && G.inZone(pt, inner)) return pt; }
  }
  return randomSpotIn(z, near, 40);
}
function endDeal(s, son, why, by, now) {
  const d = s.deals && s.deals[son]; if (!d) return;
  delete s.deals[son];
  s.events.push({ id: evId(), k: 'dealEnd', son, buyer: d.buyer, why, by, t: now });
}
function hostCarolTick(now) {
  if (!S.settings.carol) return;
  if (S.fence && now >= S.fence.until) hostApply((s) => { s.events.push({ id: evId(), k: 'fenceDown', by: s.fence.by, t: now }); s.fence = null; });
  if ((S.drugs || []).length < DRUG_N && now >= (S.nextDrugAt || 0) && now < S.huntEnd - 20000) hostApply((s) => { s.drugs = s.drugs || []; s.drugs.push(newDrug(s)); s.nextDrugAt = now + DRUG_RESPAWN_MS; });
  for (const d of Object.values(S.deals || {})) {
    const a = S.players[d.son], b = S.players[d.buyer];
    const out = !isSon(a) || !b || b.role !== 'hider' || !alive(b);
    if (out || now > d.at + DEAL_MAX_MS) hostApply((s) => endDeal(s, d.son, out ? 'out' : 'timeout', null, now));
    else if (!d.smelt && !d.code && now > d.at + DEAL_SMELL_MS) hostApply((s) => { const x = s.deals[d.son]; if (!x) return; x.smelt = true; s.events.push({ id: evId(), k: 'dealSmell', son: x.son, buyer: x.buyer, t: now }); });
  }
}
function hostModesTick(now) {
  const st = S.settings;
  if (st.treasure && !S.treasure && now >= (S.nextTreasureAt || Infinity) && now < S.huntEnd - 30000) hostApply((s) => {
    s.treasure = { id: 't' + Math.random().toString(36).slice(2, 7), p: randomSpotIn(currentZone(now) || s.zone) };
    s.nextTreasureAt = Infinity; s.events.push({ id: evId(), k: 'treasure', t: now });
  });
  hostDuelTick(now);
  hostCarolTick(now);
  if (!S.wire) { if (st.wire && now >= (S.nextWireAt || Infinity) && now < S.huntEnd - 60000) hostApply((s) => armWire(s, now)); return; }
  const h = S.players[S.wire.holder];
  if (!h || h.role !== 'hider' || h.caughtAt || h.extracted) { // holder is out: the wire jumps to someone else, same fuse
    hostApply((s) => { const ids = liveHiders(s, s.wire.holder); if (!ids.length) { s.wire = null; return; } s.wire.from = null; s.wire.holder = pick(ids); s.wire.at = now; s.events.push({ id: evId(), k: 'wirePass', to: s.wire.holder, t: now }); });
  } else if (now >= S.wire.until) {
    hostApply((s) => { const w = s.players[s.wire.holder]; w.live = true; s.events.push({ id: evId(), k: 'wireLive', who: s.wire.holder, t: now }); s.wire = null; s.nextWireAt = now + 60000; });
  }
}
const hostTags = []; // host: recent GPS tags waiting to hear if they hit anyone
function markTagHit(by) { const t = hostTags.find((x) => x.by === by && !x.hit); if (t) t.hit = true; }
function hostMissTick(now) {
  while (hostTags.length && now - hostTags[0].t > 3500) {
    const t = hostTags.shift();
    if (t.hit || !S || S.phase !== 'hunting') continue;
    hostApply((s) => {
      const q = s.players[t.by];
      if (!q || q.role !== 'seeker') return;
      s.wallet = s.wallet || {};
      const take = Math.min(MISS_PTS, s.wallet[t.by] || 0); // never below 0
      s.wallet[t.by] = (s.wallet[t.by] || 0) - take;
      q.banked = (q.banked || 0) - take;
      q.bonus = (q.bonus || 0) - MISS_PTS;
      s.events.push({ id: evId(), k: 'tagMiss', by: t.by, t: now });
    });
  }
}
function hostTick() {
  if (!isHost()) return;
  hostRulingsTick();
  const now = Date.now();
  hostMissTick(now);
  if (S.phase === 'hunting') hostModesTick(now);
  if (S.phase === 'hiding' && now >= S.huntStart) hostApply((s) => { s.phase = 'hunting'; setupModes(s); s.events.push({ id: evId(), k: 'hunt', t: now }); });
  else if (S.phase === 'hunting' && now >= S.huntEnd) hostApply((s) => checkEnd(s));
  else if (S.phase === 'hunting' && S.settings.drops && now >= (S.nextDropAt || Infinity)) hostApply(spawnDrop);
  else if (S.phase === 'hunting' && S.sprint && !S.sprint.p && now >= S.sprint.at) hostApply((s) => { s.sprint.p = randomSpotIn(finalZone()); s.events.push({ id: evId(), k: 'extract', t: now }); });
  else if (now - lastStateSent > 4000) broadcastState(); // heartbeat for clock sync and late joiners
}

// ---------------- reacting to state ----------------
function onState(local) {
  if (!S) return;
  banner(null);
  if (S.kicked.includes(me.id)) { leave('The host removed you from the game.'); return; }
  if (S.phase !== prevPhase || S.round !== prevRound) phaseChanged(prevPhase, S.phase);
  if (S.phase === 'lobby' && prevPhase && prevPhase !== 'lobby' && mapBear) setBearing(0); // back to north for the next round
  prevPhase = S.phase; prevRound = S.round;
  for (const e of S.events) {
    if (processed.has(e.id)) continue;
    processed.add(e.id);
    onEvent(e);
  }
  if (S.zone && !fittedZone) { fitZone(S.zone); fittedZone = true; }
  renderAll();
}

function phaseChanged(from, to) {
  if (to === 'hiding') {
    mapView = false; zoneDraft = null; drawDraft();
    resetLocal();
    replay = null; layers.replay.clearLayers();
    sheetCollapsed = false;
    const r = mine()?.role;
    beep('start'); buzz([200, 100, 200]);
    toast(r === 'seeker' ? `You're <b>${seekWord().toUpperCase()}</b>. Wait for the hunt.` : mine()?.carol ? "You're <b>CAROL</b>. Go hide in the zone." : mine()?.son ? "You're <b>CAROL'S SON</b>. Go hide in the zone." : 'You\'re a <b>HIDER</b>. Go hide in the zone.', r === 'seeker' ? 'seeker' : 'hider', r === 'seeker' ? 'eye' : mine()?.carol ? 'fence' : mine()?.son ? 'drug' : 'hide');
    if (mine()?.carol) bigAlert('fence', "YOU'RE CAROL", `During the hunt, tap <b>${FENCE_NAME}</b> to put up a ${S.settings.fenceM || 20} m safe zone around you for ${optLabel('fenceSec', S.settings.fenceSec || 60)}. Nobody inside can be tagged.`, 12000);
    else if (mine()?.son) bigAlert('drug', "YOU'RE CAROL'S SON", `When the hunt starts, blue leaves (drugs) pop up on your map. Only you can see them. Grab them, then meet other hiders to sell: +${DEAL_PTS} a deal.`, 12000);
    else if (r === 'seeker' && S.settings.carol) bigAlert('eye', "YOU'RE CAROL'S HUSBAND", "Catch the hiders. Catch Carol's Son holding drugs for +20 a drug.", 8000);
    requestWake();
    if (S.zone) fitZone(S.zone);
  }
  if (to === 'hunting' && from) {
    beep('alarm'); buzz([300, 100, 300]);
    toast(mine()?.role === 'seeker' ? 'The hunt is on. Go!' : (carolOn() ? "Carol's Husband is moving. Stay hidden." : 'Seekers are moving. Stay hidden.'), mine()?.role === 'seeker' ? 'seeker' : 'hider', 'clock');
  }
  if (to === 'ended') {
    endMore = false; endSplash();
    const pts = compactTrack(L_.myTrack);
    L_.tracks[me.id] = pts;
    if (pts.length) send('track', { pts });
    beep('start'); buzz([100, 50, 100, 50, 300]);
    sheetCollapsed = false;
  }
  if (to === 'lobby') { replay = null; layers.replay.clearLayers(); }
}

function onEvent(e) {
  const p = mine();
  const IN = (k) => `<b>${ITEM_INFO[k].name}</b>`;
  bigAlertFor(e, p);
  if (e.k === 'catch') {
    if (e.who === me.id) { L_.lastNearSend = 0; beep('caught'); buzz([500]); fx('caught', 'Caught!', 'blue'); toast(S.settings.infection ? 'You got caught. You\'re a seeker now.' : 'You got caught.', 'seeker', 'caught'); }
    else if (e.by === me.id) { beep('tag'); buzz([60, 40, 160]); fx('check', 'Got them! +50', 'blue'); toast(`You caught <b>${nm(e.who)}</b>. +50${e.reward ? ` and ${IN(e.reward)}` : ''}`, 'good', 'check'); }
    else toast(e.how === 'zone' ? `<b>${nm(e.who)}</b> left the zone and is out` : `<b>${nm(e.who)}</b> was caught${e.by ? ' by ' + nm(e.by) : ''}`, '', e.how === 'zone' ? 'strictZone' : 'caught');
    if (e.who === me.id && S.jail) setTimeout(() => toast('Go to the jail. A free hider can break you out.', 'hider', 'jail'), 2500);
  }
  if (e.k === 'radar') {
    if (p && p.role === 'hider' && alive(p)) { toast(`<b>${nm(e.by)}</b> used radar. You pinged.`, 'seeker', 'radar'); buzz([100, 50, 100]); sendPing('radar'); }
    else toast(`Radar sweep by <b>${nm(e.by)}</b>`, 'seeker', 'radar');
  }
  const self_ = (id) => id === me.id;
  const tone = (id) => (P(id)?.role === 'seeker' ? 'seeker' : 'hider');
  if (e.k === 'hunt' && S.settings.shrink && smoothShrink()) setTimeout(() => toast('Zone is shrinking. Stay inside the blue line.', '', 'shrink'), 1500);
  if (e.k === 'drop') { beep('alarm'); buzz([100, 60, 100, 60, 300]); toast('Supply drop landed. First one there gets a super power-up.', 'good', 'drops'); }
  if (e.k === 'claim') {
    if (self_(e.who)) { beep('tag'); buzz([60, 40, 160]); fx(e.item, ITEM_INFO[e.item].name); toast(`You got ${IN(e.item)}. It's in Power-ups.`, 'good', e.item); }
    else toast(`<b>${nm(e.who)}</b> grabbed the supply drop`, tone(e.who), 'drops');
  }
  if (e.k === 'shieldHit') { beep('alarm'); toast(self_(e.who) ? `Your shield blocked ${e.by ? nm(e.by) + "'s" : 'a'} tag. Run!` : `<b>${nm(e.who)}</b>'s shield blocked a tag`, self_(e.who) ? 'good' : '', 'shield'); }
  if (e.k === 'shield' && self_(e.by)) toast('Shield up. The next tag on you won’t count.', 'hider', 'shield');
  if (e.k === 'ghost') toast(self_(e.by) ? 'Ghost mode: your next 2 pings are blocked.' : `<b>${nm(e.by)}</b> went ghost`, self_(e.by) ? 'hider' : '', 'ghost');
  if (e.k === 'blackout') { beep('alarm'); toast(p && p.role === 'seeker' ? `<b>${nm(e.by)}</b> blacked out your map until the next ping.` : `Blackout by <b>${nm(e.by)}</b>: seekers miss the next ping`, p && p.role === 'seeker' ? 'seeker' : 'hider', 'blackout'); }
  if (e.k === 'xray') {
    if (p && p.role === 'hider' && alive(p)) { beep('alarm'); buzz([200, 80, 200]); toast(`<b>${nm(e.by)}</b> used X-ray. Your exact spot pinged.`, 'seeker', 'xray'); sendPing('xray'); }
    else toast(`X-ray by <b>${nm(e.by)}</b>: exact spots incoming`, 'seeker', 'xray');
  }
  if (e.k === 'tracker') {
    if (p && p.role === 'hider' && alive(p)) { beep('alarm'); toast(`<b>${nm(e.by)}</b> tracked you: you ping every 15 s for 1 min.`, 'seeker', 'tracker'); L_.lastTrack = hostNow(); sendPing('tracker'); }
    else toast(`Tracker by <b>${nm(e.by)}</b>: hiders ping every 15 s for 1 min`, 'seeker', 'tracker');
  }
  if (e.k === 'mission' && self_(e.who)) { beep('tag'); buzz([60, 40, 160]); fx('missions', 'Mission +25'); toast(`Mission done. +25${e.item ? ` and ${IN(e.item)}` : ''}. New target on the map.`, 'good', 'missions'); }
  if (e.k === 'flag') toast(self_(e.who) ? 'Flag captured. +50' : `<b>${nm(e.who)}</b> captured a flag`, self_(e.who) ? 'good' : tone(e.who), 'capture');
  if (e.k === 'potato') { if (self_(e.who)) { toast('You have the hot potato: 2x points, 2x pings.', 'good', 'potato'); sendPing('potato'); } else toast(`<b>${nm(e.who)}</b> has the hot potato`, tone(e.who), 'potato'); }
  if (e.k === 'potatoDrop' && !self_(e.who)) toast(`<b>${nm(e.who)}</b> dropped the hot potato`, '', 'potato');
  if (e.k === 'duel' && (self_(e.a) || self_(e.b))) toast(`Showdown! You vs <b>${nm(self_(e.a) ? e.b : e.a)}</b>: ${DUEL_NAMES[e.game]}`, 'good', 'duel');
  if (e.k === 'duelTie' && (self_(e.a) || self_(e.b))) toast('Tie! Go again.', '', 'duel');
  if (e.k === 'duelEnd') {
    if ($('#modal .duel-wait') || $('#modal [data-dg]')) closeModal();
    if (self_(e.win)) { beep('ping'); fx('duel', `You won! +${DUEL_PTS}`); toast(`You won the showdown! +${DUEL_PTS} points`, 'good', 'duel'); }
    else if (self_(e.a) || self_(e.b)) toast(e.win ? `<b>${nm(e.win)}</b> won the showdown` : 'The showdown was a draw', '', 'duel');
    else if (e.win) toast(`<b>${nm(e.win)}</b> won a showdown vs <b>${nm(e.win === e.a ? e.b : e.a)}</b>`, '', 'duel');
  }
  if (e.k === 'treasure') { beep('warn'); toast(`Treasure dropped. +${TREASURE_PTS} to the first hider there.`, 'good', 'treasure'); }
  if (e.k === 'treasureGot') { if (self_(e.who)) { beep('alarm'); toast(`+${TREASURE_PTS} treasure!`, 'good', 'treasure'); } else toast(`<b>${nm(e.who)}</b> grabbed the treasure`, tone(e.who), 'treasure'); }
  if (e.k === 'wire') { L_.wireLocs = {}; if (self_(e.who)) { beep('alarm'); buzz([200, 80, 200]); toast(`You have the Live Wire (${fmt(S.wire ? S.wire.until - hostNow() : 0)} fuse). Get near a hider to pass it.`, 'seeker', 'wire'); } else toast(`<b>${nm(e.who)}</b> has the Live Wire`, '', 'wire'); }
  if (e.k === 'wirePass') { L_.wireLocs = {}; if (self_(e.to)) { beep('alarm'); buzz([200, 80, 200]); toast(`${e.from ? `<b>${nm(e.from)}</b> passed you` : 'You got'} the Live Wire! Pass it before the fuse runs out.`, 'seeker', 'wire'); } else if (self_(e.from)) toast('Passed the Live Wire.', 'good', 'wire'); else toast(`<b>${nm(e.to)}</b> has the Live Wire`, '', 'wire'); }
  if (e.k === 'wireLive') { if (self_(e.who)) { beep('alarm'); buzz([400, 100, 400]); toast('Fuse ran out. You\'re LIVE: seekers see you all round.', 'seeker', 'wire'); } else toast(`<b>${nm(e.who)}</b> is LIVE. Seekers can see them now.`, 'seeker', 'wire'); }
  if (e.k === 'tagMiss' && self_(e.by)) { buzz([120]); toast(`Missed tag. -${MISS_PTS} points.`, 'seeker', 'alert'); }
  if (e.k === 'extract') { beep('alarm'); buzz([200, 100, 200, 100, 400]); toast(p && p.role === 'seeker' ? 'Extraction is open. Guard it.' : 'Extraction is open. Reach it for +100.', 'good', 'sprint'); }
  if (e.k === 'extracted') toast(self_(e.who) ? 'You made it out. +100. You are safe.' : `<b>${nm(e.who)}</b> escaped`, self_(e.who) ? 'good' : tone(e.who), 'sprint');
  if (e.k === 'breakout') { beep('alarm'); toast((e.freed || []).includes(me.id) ? `<b>${nm(e.by)}</b> broke you out. Run!` : `<b>${nm(e.by)}</b> broke ${e.freed.length} out of jail`, (e.freed || []).includes(me.id) ? 'good' : tone(e.by), 'jail'); }
  if (e.k === 'buy' && self_(e.who)) {
    const look = e.item === 'icon' || e.item === 'char' || e.item === 'color';
    fx(look ? 'star' : shopInfo(e.item).ic || 'shop', e.item === 'char' ? (CHARS[e.opt]?.name || 'New look') : 'Bought!');
    toast(e.item === 'char' ? `You're <b>${CHARS[e.opt]?.name || 'someone new'}</b> now` : e.item === 'icon' ? 'New shape' : e.item === 'color' ? 'New color' : `<b>${shopInfo(e.item).name || e.item}</b> ${e.saved ? 'saved for your next round as ' + (SHOP[e.item]?.role || 'player') : 'is yours'}`, 'good', look ? 'star' : shopInfo(e.item).ic || 'shop');
  }
  if (e.k === 'passHit') { beep('alarm'); toast(self_(e.who) ? 'Escape pass used. You got away. Run!' : `<b>${nm(e.who)}</b> used an escape pass and got away`, self_(e.who) ? 'good' : '', 'pass'); }
  if (e.k === 'cloak' && self_(e.by)) toast('Cloaked: your next ping is hidden.', 'hider', 'cloak');
  if (e.k === 'lockdown') { beep('alarm'); toast(p && p.role === 'hider' ? `<b>${nm(e.by)}</b> locked down your power-ups for 30 s` : `Lockdown by <b>${nm(e.by)}</b>: hiders can't use power-ups for 30 s`, p && p.role === 'hider' ? 'hider' : 'seeker', 'lockdown'); }
  if (e.k === 'peek') {
    if (p && p.role === 'seeker') { if (myPos) send('seekerLoc', { p: myPos.p }); }
    else if (self_(e.by)) { L_.peekUntil = hostNow() + 10000; toast('Peek: the nearest seeker shows for 10 s', 'hider', 'peek'); }
  }
  if (e.k === 'trail') {
    if (p && p.role === 'hider' && alive(p)) { L_.trailSendUntil = hostNow() + 20000; L_.lastTrailSend = 0; }
    if (self_(e.by)) { L_.trailUntil = hostNow() + 20000; L_.trailLocs = {}; toast('Hot trail: follow the line on the map for 20 s', 'seeker', 'trail'); }
  }
  if (e.k === 'spotlight') {
    if (self_(e.target) && p && alive(p)) { beep('alarm'); buzz([200, 80, 200]); toast(`<b>${nm(e.by)}</b> spotlighted you: exact spot for 10 s`, 'hider', 'spotlight'); L_.spotUntil = hostNow() + 10000; L_.lastSpot = 0; }
    else if (self_(e.by)) toast(`Spotlight on <b>${nm(e.target)}</b>`, 'seeker', 'spotlight');
  }
  if (e.k === 'sonar') {
    if (p && p.role === 'seeker') { if (myPos) send('seekerLoc', { p: myPos.p }); toast('A hider used sonar: they see you for 30 s.', 'seeker', 'sonar'); }
    else { L_.sonarUntil = hostNow() + 30000; toast(`Sonar by <b>${nm(e.by)}</b>: seekers visible for 30 s`, 'hider', 'sonar'); }
  }
  carolEvent(e, p, self_);
  sabotageEvent(e, p, self_);
}
// Carol Mode on this phone: drugs, deals, busts
function carolEvent(e, p, self_) {
  const fresh = hostNow() - e.t < 15000;
  const dealModalOpen = () => !$('#modal').hidden && !!$('#modal .deal-modal');
  switch (e.k) {
    case 'drugGot':
      if (self_(e.who)) { beep('tag'); buzz([60, 40, 160]); fx('drug', `+${DRUG_PTS}`, 'drug'); toast(`Drugs grabbed. +${DRUG_PTS}. Stash <b>${e.n}/${STASH_MAX}</b>`, 'good', 'drug'); }
      break;
    case 'dealStart':
      if (self_(e.son)) { toast(`Deal set with <b>${nm(e.buyer)}</b>. Meet at the blue spot on your map.`, 'good', 'deal'); if (dealModalOpen()) closeModal(); }
      else if (self_(e.buyer)) {
        toast(`<b>${nm(e.son)}</b> (Carol's Son) wants to sell you drugs. Meet at the blue spot on your map.`, 'good', 'deal');
        if (fresh) { beep('alarm'); buzz([200, 80, 200, 80, 400]); bigAlert('drug', 'DRUG DEAL', `<b>${nm(e.son)}</b> (Carol's Son) wants to meet up to sell you drugs. The meetup spot is on your map.`, 60000); }
      }
      break;
    case 'dealReady':
      if (!fresh || !(self_(e.son) || self_(e.buyer))) break;
      beep('alarm'); buzz([100, 60, 100]);
      $('#bigalert') && ($('#bigalert').hidden = true);
      if (self_(e.son)) dealCodeModal(); else dealEnterModal();
      break;
    case 'dealWrong':
      if (self_(e.buyer)) { buzz([300]); const er = $('#deal-err'); if (er) { er.textContent = 'Wrong code. Ask Carol\'s Son again.'; $('#deal-in').value = ''; } else toast('Wrong code. Ask Carol\'s Son again.', 'seeker', 'alert'); }
      else if (self_(e.son)) toast(`<b>${nm(e.buyer)}</b> typed the wrong code`, '', 'deal');
      break;
    case 'dealDone':
      if (dealModalOpen()) closeModal();
      if (self_(e.son)) { beep('ping'); fx('drug', `Sold! +${DEAL_PTS}`, 'drug'); toast(`Sold to <b>${nm(e.buyer)}</b>. +${DEAL_PTS} points`, 'good', 'drug'); }
      else if (self_(e.buyer)) { beep('ping'); fx(e.item, ITEM_INFO[e.item]?.name || 'Power-up', 'drug'); toast(`Deal done. You got <b>${ITEM_INFO[e.item]?.name || e.item}</b>. It's in Power-ups.`, 'good', e.item); }
      break;
    case 'dealEnd': {
      if (!(self_(e.son) || self_(e.buyer))) break;
      if (dealModalOpen()) closeModal();
      const other = self_(e.son) ? e.buyer : e.son;
      if (e.why === 'cancel') toast(self_(e.by) ? 'You cancelled the deal.' : `<b>${nm(e.by)}</b> cancelled the deal.`, '', 'deal');
      else if (e.why === 'timeout') toast('The deal timed out.', '', 'deal');
      else toast(`Deal's off: <b>${nm(e.by && !self_(e.by) ? e.by : other)}</b> is out.`, '', 'deal');
      if (self_(e.son)) L_.dealPromptAt = hostNow() + 30000; // a fresh prompt soon after a deal falls through
      break;
    }
    case 'dealSmell':
      if (self_(e.son) || self_(e.buyer)) { beep('warn'); buzz([200, 80, 200]); toast("Carol's Husband smells something. He can see your meetup spot now. Hurry!", 'seeker', 'alert'); }
      else if (p && p.role === 'seeker') { beep('alarm'); toast("You smell a drug deal. The meetup spot is on your map. Go bust them!", 'seeker', 'deal'); }
      break;
    case 'fenceUp': {
      if (!fresh) break;
      beep('alarm'); buzz([100, 60, 100]);
      const where = myPos ? `, ${G.fmtDist(G.dist(myPos.p, e.p))} away` : '';
      if (self_(e.by)) { fx('fence', 'Fence up!', 'fence'); toast(`You're ${FENCE_NAME}: nobody inside can be tagged for ${fmt(e.until - e.t)}.`, 'good', 'fence'); }
      else if (p && p.role === 'seeker') toast(`<b>${nm(e.by)}</b> (Carol) is ${FENCE_NAME}${where}. Nobody inside can be tagged for ${fmt(e.until - e.t)}.`, 'seeker', 'fence');
      else { toast(`<b>${nm(e.by)}</b> (Carol) is ${FENCE_NAME}${where}. Get inside and you can't be tagged for ${fmt(e.until - e.t)}.`, 'good', 'fence'); if (p && alive(p)) bigAlert('fence', 'SAFE ZONE', `<b>${nm(e.by)}</b> (Carol) is ${FENCE_NAME}${where}. Get inside: nobody there can be tagged for ${fmt(e.until - e.t)}.`, 6000); }
      break;
    }
    case 'fenceDown':
      toast(self_(e.by) ? `Your fence is down. You can put up another in ${fmt(FENCE_COOLDOWN_MS)}.` : "Carol's fence is down. Tags count everywhere again.", '', 'fence');
      break;
    case 'fenceSaved':
      if (self_(e.who)) toast(`${e.by ? `<b>${nm(e.by)}</b>'s tag` : 'That tag'} didn't count: you're inside Carol's fence.`, 'good', 'fence');
      else if (self_(e.by)) toast(`<b>${nm(e.who)}</b> is inside Carol's fence. That tag doesn't count.`, 'seeker', 'fence');
      break;
    case 'busted':
      if (self_(e.by)) { fx('drug', `Busted! +${e.pts}`, 'blue'); toast(`BUSTED! You caught Carol's Son with ${e.n} drug${e.n > 1 ? 's' : ''}. +${e.pts}`, 'good', 'drug'); }
      else toast(`BUSTED! <b>${nm(e.by)}</b> caught Carol's Son <b>${nm(e.who)}</b> holding ${e.n} drug${e.n > 1 ? 's' : ''}`, 'seeker', 'drug');
      break;
  }
}
function dealSell(to) { if (myPos) send('dealStart', { to, p: myPos.p }); else send('dealStart', { to }); }
function dealPickModal(prompted) {
  const p = mine(); if (!isSon(p) || myDeal()) return;
  const pool = dealPool(S, me.id);
  if (!(p.stash > 0)) { modal(`<div class="deal-modal"><h3>${ic('drug')} Your stash is empty</h3><p>Grab the blue leaves on your map first. Only you can see them.</p><button class="btn dark" data-act="closeModal" style="width:100%">OK</button></div>`); return; }
  if (!pool.length) { modal(`<div class="deal-modal"><h3>${ic('drug')} Nobody to sell to</h3><p>Every other hider is caught or already in a deal. Try again in a bit.</p><button class="btn dark" data-act="closeModal" style="width:100%">OK</button></div>`); return; }
  modal(`<div class="deal-modal"><h3>${ic('drug')} ${prompted ? 'Time to make a deal' : 'Sell drugs'}</h3>
    <p class="hint">Stash ${p.stash}/${STASH_MAX}. Pick a hider to meet, or let the game pick. A meetup spot shows on both your maps. Sell one for +${DEAL_PTS}.</p>
    <div class="deal-list">${pool.map((id) => `<button class="btn" data-deal="to" data-id="${id}">${avatar(P(id))}<span>${nm(id)}</span></button>`).join('')}</div>
    <button class="btn primary big" data-deal="to" data-id="random" style="width:100%">Random hider</button>
    <button class="btn ghost" data-act="closeModal" style="width:100%;margin-top:8px">Not now</button></div>`);
}
function dealCodeModal() {
  const d = myDeal(); if (!d || d.son !== me.id || !d.code) return;
  modal(`<div class="deal-modal"><h3>${ic('drug')} You're both here</h3><p>Show <b>${nm(d.buyer)}</b> this code. They type it on their phone.</p>
    <p class="deal-code mono">${d.code}</p>
    <button class="btn ghost" data-deal="cancel" style="width:100%">Cancel deal</button></div>`);
}
function dealEnterModal() {
  const d = myDeal(); if (!d || d.buyer !== me.id || !d.code) return;
  modal(`<div class="deal-modal"><h3>${ic('drug')} Enter the code</h3><p>Type the 4-digit code on <b>${nm(d.son)}</b>'s phone.</p>
    <form id="deal-form"><input id="deal-in" class="deal-in mono" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="0000" aria-label="4-digit code">
    <p id="deal-err" class="deal-err" role="alert"></p>
    <button type="submit" class="btn primary big" style="width:100%">Buy</button></form>
    <button class="btn ghost" data-deal="cancel" style="width:100%;margin-top:8px">Cancel deal</button></div>`);
  const inp = $('#deal-in');
  $('#deal-form').onsubmit = (ev) => { ev.preventDefault(); const v = inp.value.replace(/\D/g, ''); if (v.length !== 4) { $('#deal-err').textContent = 'The code is 4 digits.'; return; } const dl = myDeal(); if (dl) send('dealCode', { id: dl.id, code: v }); };
  setTimeout(() => inp.focus(), 50);
}
$('#modal').addEventListener('click', (e) => {
  const b = e.target.closest('[data-deal]'); if (!b) return;
  if (b.dataset.deal === 'to') { closeModal(); dealSell(b.dataset.id); }
  if (b.dataset.deal === 'cancel') { const d = myDeal(); if (d) send('dealCancel', { id: d.id }); closeModal(); }
});
// full-screen blue alert for 5 s, like out of zone: everyone sees a catch, and a hider sees any power that shows
// the seekers where they are (decoys, cloaks and other powers that don't give them away don't trigger it)
const REVEALS = { radar: ['radar', 'RADAR', 'You pinged to the seekers'], xray: ['xray', 'X-RAY', 'Your exact spot pinged. Move!'],
  tracker: ['tracker', 'TRACKED', 'You ping every 15 s for 1 min'], trail: ['trail', 'HOT TRAIL', 'A seeker sees you live on the map for 20 s'],
  spotlight: ['spotlight', 'SPOTLIGHT', 'Your exact spot shows for 10 s'], snitch: ['snitch', 'SNITCHED', 'Your exact spot pinged. Move!'],
  frame: ['frame', 'FRAMED', 'You just pinged to the seekers'], wireLive: ['wire', "YOU'RE LIVE", 'Seekers see you for the rest of the round'] };
function bigAlertFor(e, p) {
  if (!S || S.phase !== 'hunting' && e.k !== 'catch' || hostNow() - e.t > 15000) return; // not for old events (late join, reconnect)
  if (e.k === 'catch') {
    if (e.who !== me.id) { beep('caught'); buzz([300, 100, 300]); }
    const by = e.how === 'zone' ? 'left the zone and is out' : e.by ? (e.by === me.id ? 'caught by you' : 'caught by ' + nm(e.by)) : 'is out';
    return bigAlert('caught', e.who === me.id ? "YOU'RE CAUGHT" : 'CAUGHT', e.who === me.id ? (e.by ? 'by ' + nm(e.by) : 'You are out') : `<b>${nm(e.who)}</b> ${by}`);
  }
  const r = REVEALS[e.k];
  if (!r || !p || p.role !== 'hider' || !alive(p)) return;
  const hitsMe = e.k === 'radar' || e.k === 'xray' || e.k === 'tracker' || e.k === 'trail' ? true : e.k === 'wireLive' ? e.who === me.id : e.target === me.id;
  if (!hitsMe) return;
  buzz([200, 80, 200, 80, 400]);
  bigAlert(r[0], r[1], (e.by && e.by !== me.id ? `<b>${nm(e.by)}</b>: ` : '') + r[2]);
}
let bigAlertT = 0;
function bigAlert(icon, title, sub, ms = 5000) {
  let el = $('#bigalert');
  if (!el) { el = document.createElement('div'); el.id = 'bigalert'; el.setAttribute('role', 'alert'); document.body.appendChild(el); el.onclick = () => { el.hidden = true; }; }
  el.innerHTML = `<div class="ba-ic">${ic(icon)}</div><div class="ba-t">${title}</div><div class="ba-s">${sub}</div><div class="ba-x">Tap to close</div>`;
  el.hidden = false; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  clearTimeout(bigAlertT); bigAlertT = setTimeout(() => { el.hidden = true; }, ms);
}
// what each sabotage power does on this phone. The player it hits is always told who did it
function sabotageEvent(e, p, self_) {
  const fresh = hostNow() - e.t < 15000; // don't blast a siren or flash for an old event (late join, reconnect)
  const iHide = p && p.role === 'hider' && alive(p), iSeek = p && p.role === 'seeker';
  const name = (k) => `<b>${ITEM_INFO[k]?.name || k}</b>`;
  switch (e.k) {
    case 'mirrorHit': {
      const fizz = ITEM_INFO[e.item].role === 'seeker' && e.item !== 'flashbang';
      if (self_(e.who)) { beep('tag'); buzz([60, 40, 160]); toast(`Your mirror bounced <b>${nm(e.by)}</b>'s ${name(e.item)}${fizz ? '' : ' back at them'}`, 'good', 'mirror'); }
      else if (self_(e.by)) { beep('alarm'); toast(`<b>${nm(e.who)}</b> had a mirror. Your ${name(e.item)} ${fizz ? 'was wasted' : 'bounced back at you'}`, 'seeker', 'mirror'); }
      break;
    }
    case 'firewallHit':
      if (self_(e.who)) toast(`Your firewall blocked <b>${nm(e.by)}</b>'s ${name(e.item)}`, 'good', 'firewall');
      else if (self_(e.by)) toast(`<b>${nm(e.who)}</b>'s firewall blocked your ${name(e.item)}`, 'hider', 'firewall');
      break;
    case 'mirror': if (self_(e.by)) toast('Mirror up: the next power aimed at you bounces back.', 'hider', 'mirror'); break;
    case 'firewall': if (self_(e.by)) toast('Firewall up: the next hider sabotage on you is blocked.', 'seeker', 'firewall'); break;
    case 'snitch':
      if (self_(e.target) && iHide) { beep('alarm'); buzz([200, 80, 200]); toast(e.bounced ? 'Bounced! Your own exact spot pinged to the seekers. Move!' : `<b>${nm(e.by)}</b> snitched on you: your exact spot pinged to the seekers. Move!`, 'seeker', 'snitch'); sendPing('snitch'); }
      else if (self_(e.by) && !e.bounced) toast(`You snitched on <b>${nm(e.target)}</b>`, 'hider', 'snitch');
      else if (iSeek) toast(`A hider snitched on <b>${nm(e.target)}</b>. Exact spot incoming`, 'seeker', 'snitch');
      break;
    case 'frame':
      if (self_(e.target) && iHide) { buzz([100, 50, 100]); toast(e.bounced ? 'Bounced! You pinged instead, and their next ping is hidden.' : `<b>${nm(e.by)}</b> framed you: you just pinged and their next ping is hidden`, 'seeker', 'frame'); sendPing('framed'); }
      else if (self_(e.by) && !e.bounced) toast(`Framed <b>${nm(e.target)}</b>: they pinged, and your next ping is hidden`, 'hider', 'frame');
      break;
    case 'pickpocket': {
      const what = e.got ? name(e.got) : `<b>${e.pts} points</b>`, empty = !e.got && !e.pts;
      if (self_(e.target)) toast(empty ? `<b>${nm(e.thief)}</b> tried to pickpocket you but your pockets were empty` : `<b>${nm(e.thief)}</b> ${e.bounced ? 'got your pickpocket bounced and took' : 'pickpocketed'} your ${what}`, 'seeker', 'pickpocket');
      else if (self_(e.thief)) toast(empty ? `<b>${nm(e.target)}</b>'s pockets were empty` : `You stole ${what} from <b>${nm(e.target)}</b>`, 'good', 'pickpocket');
      if (self_(e.target) || self_(e.thief)) renderSheet();
      break;
    }
    case 'scramble':
      if ((e.hit || []).includes(me.id)) { buzz([80, 40, 80]); toast(`<b>${nm(e.by)}</b> scrambled your map for 20 s`, 'seeker', 'scramble'); }
      else if (self_(e.by)) toast(`Seekers' maps scrambled for 20 s`, 'hider', 'scramble');
      break;
    case 'butter':
      if ((e.hit || []).includes(me.id)) { buzz([80, 40, 80]); toast(`<b>${nm(e.by)}</b> gave you butterfingers: no tagging for 20 s`, 'seeker', 'butter'); }
      else if (self_(e.by)) toast(`Butterfingers: seekers can't tag for 20 s`, 'hider', 'butter');
      break;
    case 'phantoms': // seekers aren't told: the fakes look like real pings
      if ((e.hit || []).includes(me.id) && fresh) {
        (e.fakes || []).forEach((f, i) => L_.pings.push({ id: f.id, p: f.p, alts: null, blur: S.settings.blurM, kind: 'scheduled', n: 'f' + e.id + i, t: e.t, fake: true }));
        beep('ping'); buzz(60); renderMarks();
      } else if (self_(e.by)) toast('3 phantom pings sent to the seekers', 'hider', 'phantoms');
      break;
    case 'fastfwd': beep('warn'); toast(`<b>${nm(e.by)}</b> fast-forwarded the clock: ${Math.round((e.cut || 0) / 60000) || 'less than 1'} min less`, 'hider', 'fastfwd'); break;
    case 'overtime': beep('warn'); toast(`<b>${nm(e.by)}</b> called overtime: +1 min on the clock`, 'seeker', 'overtime'); break;
    case 'fog':
      if (iHide) { buzz([80, 40, 80]); toast(`<b>${nm(e.by)}</b> fogged your map for 30 s`, 'seeker', 'fog'); }
      else if (iSeek) toast(`Fog by <b>${nm(e.by)}</b>: hiders' maps are dark for 30 s`, 'seeker', 'fog');
      renderMarks(); break;
    case 'silencer':
      if (iHide) toast(`<b>${nm(e.by)}</b> silenced your seeker alarm for 45 s`, 'seeker', 'silencer');
      else if (iSeek) toast(`Silencer by <b>${nm(e.by)}</b>: hiders' alarms are quiet for 45 s`, 'seeker', 'silencer');
      break;
    case 'siren':
      if (iHide) { if (fresh) { sirenBlast(6); buzz([300, 100, 300, 100, 300]); } toast(`<b>${nm(e.by)}</b> set off your siren. Everyone nearby can hear you!`, 'seeker', 'siren'); }
      else if (iSeek) toast(`Siren by <b>${nm(e.by)}</b>: listen for hiders' phones`, 'seeker', 'siren');
      break;
    case 'tax':
      if (self_(e.by)) toast(`Tax collected: +${e.total} points`, 'good', 'tax');
      else if (p && p.role === 'hider') toast(`<b>${nm(e.by)}</b> taxed every hider up to 15 points`, 'seeker', 'tax');
      break;
    case 'truth': if (self_(e.by)) { L_.truthUntil = hostNow() + 60000; toast('Truth lens: fake pings hidden for 60 s', 'seeker', 'truth'); renderMarks(); } break;
    case 'flashbang':
    { // every hider at once, for 30 s (someone who reconnects mid-flash gets the rest of it)
      const hitMe = (e.targets || (e.target ? [e.target] : [])).includes(me.id), left = FLASH_MS - (hostNow() - e.t);
      if (hitMe) { if (left > 1000) { flashScreen(left); buzz([400]); beep('alarm'); } toast(self_(e.by) ? 'A mirror bounced it. You flashbanged yourself.' : `<b>${nm(e.by)}</b> flashbanged every hider for 30 s`, 'seeker', 'flashbang'); }
      else if (self_(e.by)) toast('Flashbang: every hider is blinded for 30 s', 'seeker', 'flashbang');
      else if (iSeek) toast(`Flashbang by <b>${nm(e.by)}</b>: hiders are blinded for 30 s`, 'seeker', 'flashbang');
    }
      break;
  }
}
const FLASH_MS = 30000;
function flashScreen(ms) {
  document.body.classList.remove('flashed'); void document.body.offsetWidth; // restart the animation
  document.body.style.setProperty('--flash-ms', ms + 'ms');
  document.body.classList.add('flashed');
  clearTimeout(L_.flashT); L_.flashT = setTimeout(() => document.body.classList.remove('flashed'), ms);
}
// plays the seeker alarm clip out loud, back to back, for a few seconds (the Siren)
function sirenBlast(sec) {
  if (actx && actx.state !== 'running') actx.resume().catch(() => {});
  if (actx && !alarm.buf) loadAlarm();
  if (!audioOk() || !alarm.buf) {
    if (media.mode === 'alarm') return; // already blaring
    mediaPlay(ALARM_URL, true, 'siren'); setTimeout(() => mediaStop('siren'), sec * 1000); return;
  }
  let t = actx.currentTime; const end = t + sec;
  while (t < end) { const src = actx.createBufferSource(); src.buffer = alarm.buf; src.connect(actx.destination); src.start(t); src.stop(Math.min(end, t + alarm.buf.duration)); t += alarm.buf.duration + 0.1; }
}

// ---------------- hider pings ----------------
function sendPing(kind = 'scheduled', n = null) {
  const s = S.settings;
  if (n === null) n = kind === 'scheduled' ? L_.lastPingN : 'r' + Date.now();
  const unblockable = kind === 'breach' || kind === 'away' || kind === 'snitch'; // a snitch gets through cloaks and blackouts
  if (!unblockable && hostNow() < ((mine()?.fx || {}).ghostUntil || 0)) { send('ping', { kind: 'ghost', n, p: null }); return; }
  if (!unblockable && hostNow() < (S.blackoutUntil || 0)) { send('ping', { kind: 'blackout', n, p: null }); return; }
  if (kind === 'away') { send('ping', { kind, n: 'a' + Date.now(), p: myPos ? myPos.p : null, blur: 0 }); return; } // power-ups can't hide it
  if (!myPos) { send('ping', { kind: 'nosignal', n, p: null }); return; }
  if (kind === 'breach') { send('ping', { kind, n: 'b' + Date.now(), p: myPos.p, blur: 0 }); return; }
  if (kind === 'xray' || kind === 'snitch' || kind === 'capture' || kind === 'treasure' || kind === 'live') { send('ping', { kind, n, p: myPos.p, blur: 0 }); return; }
  if (kind === 'scheduled' && L_.swarmArmed) {
    L_.swarmArmed = false;
    const z = currentZone() || S.zone;
    const realSpot = G.randomInDisk(myPos.p, s.blurM);
    const spots = shuffle([realSpot, randomSpotIn(z, myPos.p, 80), randomSpotIn(z, myPos.p, 80), randomSpotIn(z, myPos.p, 80)]);
    send('ping', { kind, n, p: spots[0], alts: spots.slice(1), blur: s.blurM, ri: spots.indexOf(realSpot) }); // ri: which spot is real (for a seeker's Truth lens)
    toast('Swarm ping sent: 4 spots, 1 real.', 'hider', 'swarm'); renderSheet(); return;
  }
  if (kind === 'scheduled' && L_.jamArmed) { L_.jamArmed = false; send('ping', { kind: 'jam', n, p: null }); toast('Jammer used. That ping was blocked.', 'hider', 'jammer'); renderSheet(); return; }
  if (kind === 'scheduled' && L_.decoyArmed) { const p = L_.decoyArmed; L_.decoyArmed = null; send('ping', { kind, n, p: G.randomInDisk(p, s.blurM), blur: s.blurM, decoy: true }); toast('Decoy ping sent.', 'hider', 'decoy'); renderSheet(); return; }
  send('ping', { kind, n, p: G.randomInDisk(myPos.p, s.blurM), blur: s.blurM });
}

function bearing(a, b) {
  const r = Math.PI / 180, y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r);
  const x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}
const duelKey = (d) => d.id + ':' + d.tie;
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function duelSubmit(v) { const d = S && S.duel; if (!d || L_.duelSent[duelKey(d)] || (d.a !== me.id && d.b !== me.id)) return; L_.duelSent[duelKey(d)] = true; send('duelRes', { id: d.id, tie: d.tie, v }); }
function openDuel() {
  const d = S && S.duel; if (!d || (d.a !== me.id && d.b !== me.id)) return;
  const opp = d.a === me.id ? d.b : d.a, key = duelKey(d);
  L_.duelShown[key] = true;
  const head = `<h3>${ic('duel')} Showdown vs ${nm(opp)}</h3><p class="hint">${DUEL_NAMES[d.game]} · winner gets +${DUEL_PTS}</p>`;
  const wait = (msg) => head + `<div class="duel-wait"><p>${msg}</p><p>Waiting for ${nm(opp)}…</p></div><button class="btn ghost" data-act="closeModal">Close</button>`;
  if (L_.duelSent[key]) { modal(wait('You played.')); return; }
  const card = () => $('#modal .modal-card');
  const done = (v, msg) => { if (L_.duelSent[key] || !S.duel || duelKey(S.duel) !== key) return; duelSubmit(v); if (card().querySelector('[data-dg]')) card().innerHTML = wait(msg); };
  const r = seeded(d.seed + d.tie * 7919);
  if (d.game === 'rps') {
    modal(head + `<p>Pick one:</p><div class="duel-rps">${['rock', 'paper', 'scissors'].map((v) => `<button class="btn big" data-dg="${v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</div>`);
    card().onclick = (e) => { const b = e.target.closest('[data-dg]'); if (b) done(b.dataset.dg, `You picked ${b.dataset.dg}.`); };
  } else if (d.game === 'tap') {
    modal(head + `<p class="duel-big mono" id="dg-t">3</p><button class="btn primary big duel-pad" data-dg="tap" disabled>Get ready</button><p class="hint">Tap as fast as you can for 5 seconds</p>`);
    const pad = $('#modal [data-dg="tap"]'); let n = 0, live = false, left = 3;
    card().onclick = null;
    pad.onpointerdown = (e) => { e.preventDefault(); if (live) { n++; pad.textContent = n; } };
    const iv = setInterval(() => {
      if (!pad.isConnected) { clearInterval(iv); return; }
      left--; const t = $('#dg-t'); if (t) t.textContent = live ? left : left || 'GO';
      if (!live && left <= 0) { live = true; left = 5; pad.disabled = false; pad.textContent = 'TAP!'; }
      else if (live && left <= 0) { clearInterval(iv); live = false; done(Math.min(n, 150), `${n} taps!`); }
    }, 1000);
  } else if (d.game === 'react') {
    modal(head + `<button class="duel-react" data-dg="react">Wait for green…</button><p class="hint">Tap the moment it turns green. Too soon and you lose.</p>`);
    const pad = $('#modal [data-dg="react"]'); let goAt = 0;
    card().onclick = null;
    const tm = setTimeout(() => { if (!pad.isConnected) return; goAt = performance.now(); pad.classList.add('go'); pad.textContent = 'TAP!'; }, 2500 + r() * 3000);
    pad.onpointerdown = (e) => { e.preventDefault(); if (!goAt) { clearTimeout(tm); done(9999, 'Too soon!'); } else { const ms = Math.round(performance.now() - goAt); done(ms, `${ms} ms`); } };
  } else {
    const seq = Array.from({ length: 6 }, () => Math.floor(r() * 4));
    modal(head + `<p class="hint" id="dg-t">Watch the pattern…</p><div class="duel-mem">${[0, 1, 2, 3].map((i) => `<button class="mp c${i}" data-dg="${i}" disabled aria-label="pad ${i + 1}"></button>`).join('')}</div>`);
    const pads = [...document.querySelectorAll('#modal .mp')]; let i = 0, pos = 0, t0 = 0;
    const finish = () => done(pos * 100000 - Math.min(99999, Math.round(performance.now() - t0)), `${pos} of ${seq.length} right`);
    const show = () => {
      if (!pads[0].isConnected) return;
      if (i >= seq.length) { pads.forEach((x) => { x.disabled = false; }); const t = $('#dg-t'); if (t) t.textContent = 'Your turn: repeat it'; t0 = performance.now(); return; }
      const x = pads[seq[i]]; x.classList.add('lit'); setTimeout(() => { x.classList.remove('lit'); i++; setTimeout(show, 200); }, 600);
    };
    setTimeout(show, 800);
    card().onclick = (e) => {
      const b = e.target.closest('.mp'); if (!b || b.disabled || L_.duelSent[key]) return;
      b.classList.add('lit'); setTimeout(() => b.classList.remove('lit'), 150);
      if (+b.dataset.dg === seq[pos]) { pos++; if (pos === seq.length) finish(); } else finish();
    };
  }
}
function updateWireBar(now) {
  let el = $('#wirebar');
  if (!el) { el = document.createElement('div'); el.id = 'wirebar'; el.hidden = true; document.body.appendChild(el); }
  const p = mine();
  if (!S || S.phase !== 'hunting' || !S.wire || !p) { el.hidden = true; return; }
  const mineW = S.wire.holder === me.id;
  el.hidden = false; el.classList.toggle('hot', mineW);
  el.innerHTML = `${ic('wire')}<span class="tr-t">${mineW ? 'You have the Live Wire' : `<b>${nm(S.wire.holder)}</b> has the Live Wire`} · <b class="mono">${fmt(Math.max(0, S.wire.until - now))}</b>${mineW ? ' · get near a hider' : ''}</span>`;
}
function updateTrail() {
  let el = $('#trail');
  if (!el) { el = document.createElement('div'); el.id = 'trail'; el.hidden = true; document.body.appendChild(el); }
  const now = hostNow();
  let best = null;
  if (now < (L_.trailUntil || 0) && myPos && S) {
    for (const [id, x] of Object.entries(L_.trailLocs || {})) {
      const q = P(id);
      if (!q || q.role !== 'hider' || !alive(q) || now - x.t > 15000) continue;
      const dd = G.dist(myPos.p, x.p);
      if (!best || dd < best.d) best = { d: dd, p: x.p, id };
    }
  }
  if (!best) { el.hidden = !(now < (L_.trailUntil || 0)); el.innerHTML = `${ic('trail')}<span class="tr-t">Picking up the trail…</span>`; return; }
  const band = best.d < 100 ? 'very close' : best.d < 300 ? 'close' : best.d < 800 ? 'getting warm' : 'far';
  el.hidden = false;
  el.innerHTML = `${ic('trail')}<span class="tr-t"><b>${nm(best.id)}</b> · ${G.fmtDist(best.d)} · ${Math.ceil((L_.trailUntil - now) / 1000)}&nbsp;s</span>`;
}
function shopHtml(card) {
  const p = mine();
  if (!p || !S) return '';
  const bal = (S.wallet || {})[me.id] || 0;
  const inRound = S.phase === 'hiding' || S.phase === 'hunting';
  if (inRound && p.role === 'hider' && !alive(p)) return '';
  const roles = inRound ? [p.role] : ['hider', 'seeker'];
  const btn = (k) => { const it = shopInfo(k); return `<button class="item shop" data-act="buy" data-k="${k}" ${bal < it.cost ? 'disabled' : ''}>${ic(it.ic)}${it.name}<span class="cost">${it.cost}</span><small>${k === 'pass' ? 'The next time you get caught, you get away' : it.desc}</small></button>`; };
  const saved = Object.entries(p.bank || {}).filter(([, n]) => n > 0).map(([k, n]) => `${shopInfo(k).name}${n > 1 ? ' ×' + n : ''}`);
  const body = shopOpen ? `
    ${roles.map((r) => `${inRound ? '' : `<div class="section-t" style="margin-top:12px">${r === 'hider' ? 'If you hide' : 'If you seek'}</div>`}<div class="items">${Object.keys(SHOP).filter((k) => SHOP[k].role === r).sort((a, b) => SHOP[a].cost - SHOP[b].cost).map(btn).join('')}</div>`).join('')}
    <div class="section-t" style="margin-top:12px">Characters · yours forever once bought</div>
    <div class="chars">${Object.entries(CHARS).map(([id, c]) => { const own = (p.owned || []).includes(id), on = p.icon === 'c:' + id; return `<button class="char ${on ? 'on' : ''}" data-act="buy" data-k="char" data-opt="${id}" aria-label="${c.name}" ${on || (!own && bal < c.cost) ? 'disabled' : ''}><img src="chars/${id}.png" alt=""><span class="cn">${c.name}</span><span class="cost ${own ? 'own' : ''}">${on ? 'You' : own ? 'Owned' : c.cost}</span><small>${CHAR_TIERS[c.cost]}</small></button>`; }).join('')}</div>
    <div class="section-t" style="margin-top:12px">Shape · ${SHOP.icon.cost} pts</div>
    <div class="row badges">${BADGES.map((b) => `<button class="btn small badge ${p.icon === b ? 'on' : ''}" data-act="buy" data-k="icon" data-opt="${b}" aria-label="${b} shape" ${bal < SHOP.icon.cost || p.icon === b ? 'disabled' : ''}>${ic(b)}</button>`).join('')}</div>
    <div class="section-t" style="margin-top:12px">Color · ${SHOP.color.cost} pts</div>
    <div class="row badges">${COLORS.map((c) => { const taken = Object.values(S.players).some((x) => x.color === c); return `<button class="btn small badge swatch ${p.color === c ? 'on' : ''}" data-act="buy" data-k="color" data-opt="${c}" aria-label="Color ${c}" style="--sw:${c}" ${bal < SHOP.color.cost || taken ? 'disabled' : ''}></button>`; }).join('')}</div>
    ${!inRound ? `<p class="hint" style="text-align:left">Picks you buy now wait for a round where you have that role.${saved.length ? ' Saved: ' + saved.join(', ') + '.' : ''}</p>` : ''}` : '';
  if (card) return `<div class="card shop-box ${shopOpen ? 'open' : ''}"><button class="shop-h card-tap" data-act="toggleShop">${ic('shop')}<span class="ct">Points shop</span><span class="bal mono">${bal} pts</span>${ic(shopOpen ? 'chevD' : 'chevR', 'chev')}</button>${body}</div>`;
  return `<div class="section shop-box"><button class="btn shop-h" data-act="toggleShop">${ic('shop')}Points shop<span class="bal mono">${bal} pts</span><span class="chev">${shopOpen ? '▴' : '▾'}</span></button>${body}</div>`;
}

const locOk = {};
let locSent = null, locSentAt = 0;
function locReport() {
  if (!S || !net) return;
  const ok = !!myPos && !geoBlocked;
  if (ok !== locSent || Date.now() - locSentAt > 15000) { locSent = ok; locSentAt = Date.now(); send('loc', { ok }); }
}
function noLoc(id) { const x = locOk[id]; return x ? !x.ok : Date.now() - (S.players[id]?.joinedAt || 0) > 15000 && peers.has(id); }
function settingsModal() {
  const ok = !!myPos && !geoBlocked;
  const seg = (key, opts) => `<div class="seg set-seg" data-pref="${key}">${opts.map(([v, t]) => `<button type="button" data-v="${v}" class="${prefs[key] === v ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  const sw = (key, icon, title, sub) => `<label class="set-item">${ic(icon)}<span class="set-tx"><b>${title}</b><small>${sub}</small></span><span class="sw"><input type="checkbox" data-pref="${key}" ${prefs[key] ? 'checked' : ''}><span></span></span></label>`;
  const link = (act, icon, title) => `<button type="button" class="set-item set-link" data-act="${act}">${ic(icon)}<span class="set-tx"><b>${title}</b></span><span class="set-chev">›</span></button>`;
  const acctSec = !authClient ? '' : acct
    ? `<div class="set-l">Account</div>
    <div class="set-list set-acct">
      <div class="set-item set-me">${acctBadge()}<span class="set-tx"><b>${esc(acct.profile.name || acctUser())}</b><small>${acct.profile.points || 0} pts saved</small></span></div>
      <div class="set-item"><span class="set-k">Username</span><span class="set-v set-wrap">${esc(acctUser())}</span><button type="button" class="set-btn" data-act="copyUser">Copy</button></div>
      <div class="set-item"><span class="set-k">Password</span>${pwSaved() != null ? `<span class="set-v set-pw">${esc(pwSaved())}</span><button type="button" class="set-btn" data-act="copyPw">Copy</button>` : `<span class="set-v">Not saved yet</span><button type="button" class="set-btn" data-act="setPwAdd">Show</button>`}</div>
      <button type="button" class="set-item set-link" data-act="setPass"><span class="set-tx"><b>Change password</b></span><span class="set-chev">›</span></button>
      <button type="button" class="set-item set-link set-out" data-acct="out"><span class="set-tx"><b>Sign out</b></span></button>
    </div>
    <p class="set-foot">Your password is kept on this phone so you can see it here, and it's removed when you sign out. Anyone using this phone can see it too.</p>`
    : `<div class="set-l">Account</div>
    <div class="set-list set-acct">
      <div class="set-item"><span class="set-tx"><b>Playing as a guest</b><small>Make an account to keep your points and characters.</small></span><button type="button" class="set-btn" data-acct="open">Sign in</button></div>
    </div>`;
  modal(`<h3>Settings</h3>
    ${acctSec}
    <div class="set-l">Appearance</div>
    ${seg('theme', [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']])}
    <div class="set-l">Map</div>
    ${seg('map', [['sat', 'Satellite'], ['street', 'Streets']])}
    <div class="set-l">Sound &amp; feel</div>
    <div class="set-list">
      ${sw('haptics', 'vibrate', 'Vibration', 'Buzz on pings, tags and alerts')}
      ${sw('chatSounds', 'chat', 'Chat sounds', 'Swoosh when you send, chime when a message comes in')}
      ${sw('motion', 'sparkle', 'Animations', 'Turn off to reduce motion')}
    </div>
    <p class="set-foot">Game sounds and the seeker alarm always play, so nobody misses a ping.</p>
    <div class="set-l">Location</div>
    <div class="set-row ${ok ? '' : 'bad'}">${ic('pin')}<div><b>Location</b><span>${ok ? `On (±${myPos.acc} m)` : esc(geoError || 'Not shared yet. You need it to play.')}</span></div></div>
    <button class="btn primary" data-act="allowGeo" style="width:100%;margin:10px 0 0">${ok ? 'Check location again' : 'Allow location'}</button>
    <div class="set-l">Help</div>
    <div class="set-list">
      ${link('setFilm', 'eye', 'Watch how it works')}
      ${link('setKey', 'pin', 'Map key')}
    </div>
    <button class="btn dark big" data-act="closeModal" style="width:100%;margin-top:16px">Done</button>
    <p class="set-foot" style="text-align:center">Saved on this phone.</p>`);
}
function setPref(key, v) {
  prefs[key] = v; savePrefs();
  if (key === 'theme' || key === 'motion') applyLook();
  if (key === 'map') applyMapStyle();
  if (key === 'haptics' && v) buzz(30);
}
function clientTick() {
  locReport();
  if (!S) return;
  if (!wakeLock && Date.now() - (L_.lastWakeTry || 0) > 5000) { L_.lastWakeTry = Date.now(); requestWake(); } // joiners get it as soon as they're in
  maybeTakeOverHost();
  hostTick();
  const now = hostNow();
  if (now < (L_.trailUntil || 0) + 1500) updateTrail();
  updateWireBar(now);
  const p = mine();
  if (S.phase === 'hunting' && p && p.role === 'hider' && alive(p)) {
    const n = Math.floor((now - S.huntStart) / pingMs());
    if (n > L_.lastPingN) { L_.lastPingN = n; sendPing('scheduled', n); if (n > 0) { beep('ping'); buzz(80); toast('You pinged. Seekers see your area.', 'seeker', 'pin'); } }
    if (now < (S.trackerUntil || 0) && now - (L_.lastTrack || 0) >= 15000) { L_.lastTrack = now; sendPing('tracker'); }
    if (now < (L_.trailSendUntil || 0) && now - (L_.lastTrailSend || 0) >= 3000 && myPos) { L_.lastTrailSend = now; send('hiderLoc', { p: myPos.p }); } // hot trail: the seeker sees you live
    if (now < (L_.spotUntil || 0) && now - (L_.lastSpot || 0) >= 5000) { L_.lastSpot = now; sendPing('xray'); }
    if (p.live && now - (L_.lastLive || 0) >= 5000) { L_.lastLive = now; sendPing('live'); }
    if (S.wire && S.wire.holder !== me.id && myPos && now - (L_.lastWireSend || 0) >= 5000) { L_.lastWireSend = now; send('hiderLoc', { p: myPos.p, wire: true }); }
    if (S.wire && S.wire.holder === me.id && myPos) for (const [id, x] of Object.entries(L_.wireLocs)) {
      const q = P(id);
      if (!q || q.role !== 'hider' || !alive(q) || now - x.t > 12000 || (id === S.wire.from && now - S.wire.at < 15000)) continue;
      if (G.dist(myPos.p, x.p) <= WIRE_PASS_M + Math.min(10, (myPos.acc || 0) / 2)) { sendOnce('wire', 'wirePass', { to: id }, now, 3000); break; }
    }
    if (S.duel && (S.duel.a === me.id || S.duel.b === me.id) && !L_.duelShown[duelKey(S.duel)] && $('#modal').hidden) { beep('alarm'); buzz([100, 60, 100]); openDuel(); }
    if (isSon(p)) { // Carol's Son gets nudged to make a deal every few minutes
      const every = (S.settings.carolSec || 180) * 1000;
      if (L_.dealPromptAt == null) L_.dealPromptAt = S.huntStart + Math.min(60000, every);
      if (now >= L_.dealPromptAt) {
        L_.dealPromptAt = now + every;
        if (!myDeal()) {
          if (!(p.stash > 0)) toast('Time to deal, but your stash is empty. Grab the blue leaves on your map.', 'hider', 'drug');
          else if (dealPool(S, me.id).length && $('#modal').hidden) { beep('alarm'); buzz([100, 60, 100]); dealPickModal(true); }
        }
      }
    }
    if (S.potato && S.potato.holder === me.id) { // hot potato: an extra ping halfway between the normal ones
      const h = Math.floor((now - S.huntStart) / (pingMs() / 2));
      if (h % 2 === 1 && h > L_.lastPotN) { L_.lastPotN = h; sendPing('potato'); toast('Hot potato ping', 'hider', 'potato'); }
    }
    const toNext = pingMs() - ((now - S.huntStart) % pingMs());
    if (toNext <= 10000 && L_.warnedN !== n + 1) { L_.warnedN = n + 1; beep('warn'); buzz([60, 80, 60]); toast('<b>Ping in 10 s.</b> Get under cover.', 'hider', 'clock'); }
  }
  if (S.phase === 'hunting' && p) reachThings(p, now);
  // shrink notices
  if (S.phase === 'hunting' && S.settings.shrink && !smoothShrink()) {
    const k = shrinkStep(now);
    if (k > L_.lastShrinkK) { L_.lastShrinkK = k; if (k > 0) toast('The zone just shrank.', '', 'shrink'); }
  }
  checkZone(now);
  renderHud();
  if (Math.floor(now / 1000) !== clientTick.lastSec) { clientTick.lastSec = Math.floor(now / 1000); renderMarks(); if (S.phase === 'hunting' || S.phase === 'hiding') renderDynamicSheet(); }
}

// Seeker alarm, run on its own so nothing else in the game loop can stop it.
// Every seeker shares their spot every few seconds, including hiders who got caught in Infection and
// joined them (they keep caughtAt). A hider's phone plays the alarm when any of them is in range.
function alarmTick() {
  if (!S) return;
  const now = hostNow(), p = mine();
  const range = +S.settings.alarmM || 0;
  const hunting = range && S.phase === 'hunting';
  if (hunting && p && p.role === 'seeker' && !p.extracted && myPos) {
    const since = now - (L_.lastNearSend || 0), moved = L_.lastNearP ? G.dist(L_.lastNearP, myPos.p) : Infinity;
    if (!(since < ALARM_SEND_MS) || (since >= 800 && moved >= ALARM_MOVE_M)) { // every 2 s, and right away when they move
      L_.lastNearSend = now; L_.lastNearP = myPos.p; send('seekerNear', { p: myPos.p, acc: myPos.acc });
    }
  }
  let nearM = Infinity;
  if (hunting && p && p.role === 'hider' && alive(p) && myPos) {
    for (const [id, x] of Object.entries(L_.nearLocs || {})) {
      const q = P(id);
      // only seekers ever send this, so trust the message even if this phone hasn't heard about a catch yet
      if (id === me.id || !q || q.extracted || now - x.t > ALARM_STALE_MS) continue;
      // GPS can be off by a few meters either way, so give the hider the benefit of the doubt
      const slack = Math.min(ALARM_SLACK_M, ((myPos.acc || 0) + (x.acc || 0)) / 2);
      nearM = Math.min(nearM, Math.max(0, G.dist(myPos.p, x.p) - slack));
    }
  }
  L_.alarmM = nearM;
  alarmUpdate(now < (S.silenceUntil || 0) ? Infinity : nearM, range); // a Silencer mutes it
}
function near(pt, r = REACH_M) { return myPos && pt && G.dist(myPos.p, pt) <= r + Math.min(10, (myPos.acc || 0) / 2); }
function sendOnce(key, t, d, now, gap = 4000) { if ((L_.sentAt[key] || 0) > now - gap) return; L_.sentAt[key] = now; send(t, { ...d, p: myPos.p, acc: myPos.acc }); }
function reachThings(p, now) {
  if (!myPos) return;
  const free = p.role === 'hider' && alive(p);
  for (const x of S.drops || []) if (!x.claimedBy && (free || p.role === 'seeker') && near(x.p, dropR())) sendOnce('drop' + x.id, 'claim', { id: x.id }, now);
  if (!free) {
    if (p.role === 'hider' && p.caughtAt && S.jail) L_.capStart = {};
    return;
  }
  if (p.mission && near(p.mission.p)) sendOnce('m' + p.mission.id, 'mission', { id: p.mission.id }, now);
  if (S.treasure && near(S.treasure.p, dropR())) sendOnce('tr' + S.treasure.id, 'treasure', { id: S.treasure.id }, now);
  if (isSon(p) && (p.stash || 0) < STASH_MAX) for (const x of S.drugs || []) if (near(x.p, DRUG_R)) sendOnce('drug' + x.id, 'drug', { id: x.id }, now);
  const dl = myDeal();
  if (dl && !dl[dl.son === me.id ? 'inSon' : 'inBuyer'] && near(dl.p, DEAL_R)) sendOnce('deal' + dl.id, 'dealHere', { id: dl.id }, now, 3000);
  if (S.potato && !S.potato.holder && near(S.potato.p)) sendOnce('potato' + S.potato.p.join(), 'potato', {}, now);
  if (S.sprint && S.sprint.p && near(S.sprint.p)) sendOnce('extract', 'extract', {}, now);
  if (S.jail && near(S.jail.p) && now >= (S.jailCooldownUntil || 0) && Object.values(S.players).some((x) => x.role === 'hider' && x.caughtAt)) sendOnce('breakout', 'breakout', {}, now, 6000);
  for (const f of S.flags || []) {
    if (f.by) { delete L_.capStart[f.id]; continue; }
    if (!near(f.p)) { if (L_.capStart[f.id]) toast('You left the flag. Capture reset.', 'hider', 'capture'); delete L_.capStart[f.id]; continue; }
    if (!L_.capStart[f.id]) { L_.capStart[f.id] = now; L_.capPing[f.id] = 0; toast('Capturing. Stay 1 min. Seekers see you.', 'seeker', 'capture'); }
    if (now - (L_.capPing[f.id] || 0) >= 15000) { L_.capPing[f.id] = now; sendPing('capture'); }
    const held = now - L_.capStart[f.id];
    if (held >= 60000) sendOnce('flag' + f.id, 'flag', { id: f.id, held }, now);
  }
}
function checkZone(now) {
  const p = mine();
  const z = currentZone(now);
  if (!p || !z || !myPos || !(S.phase === 'hiding' || S.phase === 'hunting')) { setZoneBanner(null); outAlert(null); return; }
  const ed = G.edgeDistance(myPos.p, z);
  if (ed >= 0) {
    if (L_.outSince) outAlert(null);
    L_.outSince = null; L_.dqSent = false;
    if (ed < 25 && p.role === 'hider' && alive(p)) setZoneBanner(`Near the edge: ${G.fmtDist(ed)} left`, 'warn');
    else setZoneBanner(null);
    return;
  }
  if (!L_.outSince) { L_.outSince = now; beep('alarm'); buzz([200, 100, 200, 100, 200]); }
  const isHiderAlive = p.role === 'hider' && alive(p);
  if (isHiderAlive && S.phase === 'hunting') {
    const strict = S.settings.strictZone;
    const grace = (strict ? 20 : S.settings.graceSec || 20) * 1000;
    const left = grace - (now - L_.outSince);
    setZoneBanner(null);
    if (left > 0) {
      outAlert(Math.ceil(left / 1000), `${G.fmtDist(-ed)} outside. ${strict ? 'Get back in or you are OUT' : 'Get back in or the seekers see you'}`, G.zoneCenter(z), -ed);
    } else if (strict) {
      outAlert(0, 'You stayed out too long. You are out of this round.');
      if (!L_.dqSent) { L_.dqSent = true; send('caught', { who: me.id, by: null, how: 'zone', p: myPos.p }); }
    } else {
      outAlert(null);
      setZoneBanner(`OUT OF ZONE. Seekers can see you!`, 'danger');
      if (now - L_.lastBreach > 15000) { L_.lastBreach = now; sendPing('breach'); }
    }
  } else { outAlert(null); setZoneBanner(`Out of the zone by ${G.fmtDist(-ed)}`, isHiderAlive ? 'danger' : 'warn'); }
}
// Big arrow on the out-of-zone screen, aimed at the middle of the zone. With the compass on it turns
// as the phone turns, so it always points at the real place to walk to; without it, it's drawn north-up like the map.
let ozDeg = null;
function ozArrow() {
  const el = $('#outzone'), arr = el && $('#oz-arrow', el), dir = el && $('#oz-dir', el);
  if (!arr) return;
  const back = L_.ozBack;
  if (!back || !myPos || el.hidden) { arr.hidden = true; dir.hidden = true; return; }
  const b = bearing(myPos.p, back), want = heading !== null ? b - heading : b + mapBear;
  ozDeg = ozDeg === null ? want : ozDeg + ((want - ozDeg) % 360 + 540) % 360 - 180; // turn the short way round
  arr.hidden = false; arr.style.transform = `rotate(${Math.round(ozDeg)}deg)`;
  dir.hidden = false;
  dir.innerHTML = `Head ${COMPASS[Math.round(((b % 360) + 360) % 360 / 45) % 8]} · ${G.fmtDist(L_.ozOutM || 0)} to get back in` +
    (heading === null ? '<small>Tap to turn on the compass so the arrow turns with you</small>' : '');
}
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
function outAlert(sec, msg, back, outM) {
  const el = $('#outzone');
  if (!el) return;
  if (sec === null) { el.hidden = true; L_.ozSec = -1; L_.ozBack = null; return; }
  el.hidden = false;
  L_.ozBack = back && sec > 0 ? back : null; L_.ozOutM = outM;
  ozArrow();
  $('#oz-n', el).textContent = sec > 0 ? sec : 'OUT';
  $('#oz-s', el).textContent = msg;
  if (sec !== L_.ozSec) { L_.ozSec = sec; if (sec > 0) { beep(sec <= 5 ? 'alarm' : 'warn'); buzz(sec <= 5 ? [300] : [120]); } else { beep('caught'); buzz([600]); } }
}
let zoneBannerOn = false;
function setZoneBanner(text, cls) {
  if (!text) { if (zoneBannerOn) { banner(null); zoneBannerOn = false; } return; }
  zoneBannerOn = true; banner(text, cls === 'danger' ? 'pulse' : cls);
}
function banner(text, cls = '') {
  const b = $('#banner');
  if (!text) { b.hidden = true; return; }
  b.className = cls; b.innerHTML = text; b.hidden = false;
}

// ---------------- geolocation ----------------
function startGeo() {
  if (geoWatch !== null || !navigator.geolocation) { if (!navigator.geolocation) geoError = 'This browser has no location support.'; return; }
  geoWatch = navigator.geolocation.watchPosition(onPos, (err) => {
    geoBlocked = err.code === 1;
    geoError = geoBlocked ? 'Location is off for Ghostline. You need it to play.' : 'Still looking for GPS…';
    if (geoBlocked) { navigator.geolocation.clearWatch(geoWatch); geoWatch = null; }
    if (S) renderSheet();
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
}
// "Allow location" button: ask again. If the phone already blocked it, browsers won't ask again,
// so show how to turn it back on, and re-check when they come back to the game.
async function geoState() { try { return (await navigator.permissions.query({ name: 'geolocation' })).state; } catch { return null; } }
function retryGeo(fromTap) {
  if (!navigator.geolocation) return;
  if (geoWatch !== null) { navigator.geolocation.clearWatch(geoWatch); geoWatch = null; }
  const t0 = Date.now();
  navigator.geolocation.getCurrentPosition((pos) => { geoBlocked = false; geoError = null; if (!$('#modal').hidden && $('#modal .geo-help')) closeModal(); else if (!$('#modal').hidden && $('#modal .set-row')) setTimeout(settingsModal, 0); onPos(pos); startGeo(); if (S) renderSheet(); }, async (err) => {
    if (err.code !== 1) { geoBlocked = false; startGeo(); return; }
    geoBlocked = true; geoError = 'Location is off for Ghostline. You need it to play.';
    if (S) renderSheet();
    if (fromTap && ((await geoState()) === 'denied' || Date.now() - t0 < 1500)) showGeoHelp(); // no prompt came up, so it's blocked in settings
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
}
function showGeoHelp() {
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), chromeIos = /CriOS/.test(ua);
  const steps = ios ? (chromeIos ? [
    'Open the <b>Settings</b> app, then <b>Privacy &amp; Security</b> › <b>Location Services</b>. Make sure it\'s on.',
    'In that list tap <b>Chrome</b> and pick <b>While Using the App</b>.',
    'Come back here and tap <b>Try again</b>. Tap <b>Allow</b> if Chrome asks.',
  ] : [
    'Open the <b>Settings</b> app, then <b>Privacy &amp; Security</b> › <b>Location Services</b>. Make sure it\'s on.',
    'In that list tap <b>Safari Websites</b> and pick <b>While Using the App</b>.',
    'Back in Safari, tap <b>aA</b> (or the page icon) in the address bar › <b>Website Settings</b> › <b>Location</b> › <b>Allow</b>.',
    'Tap <b>Try again</b> below.',
  ]) : [
    'Tap the icon just left of the web address (a lock or sliders) › <b>Permissions</b> › <b>Location</b> › <b>Allow</b>.',
    'Make sure your phone\'s <b>Location</b> is on (swipe down from the top and tap it).',
    'Tap <b>Try again</b> below.',
  ];
  modal(`<div class="geo-help"><h3>${ic('pin')} Turn on location</h3><p>Your phone blocked location for Ghostline, so it won't ask again by itself.</p><ol class="steps">${steps.map((x) => `<li>${x}</li>`).join('')}</ol><button class="btn primary" data-act="allowGeo" style="width:100%">Try again</button><button class="btn ghost" data-act="closeModal" style="width:100%">Close</button></div>`);
}
(async () => { try { const ps = await navigator.permissions.query({ name: 'geolocation' }); ps.onchange = () => { if (ps.state === 'granted' && geoBlocked) retryGeo(false); }; } catch {} })();
window.addEventListener('focus', () => { if (geoBlocked) retryGeo(false); });
// Fresh fixes only. A poor fix is skipped while a recent good one exists, and the last few
// fixes that agree are averaged (weighted by accuracy) to take out jitter.
const fixes = [];
let rawAcc = null;
function onPos(pos) {
  const c = pos.coords, now = Date.now();
  if (!Number.isFinite(c.latitude) || !Number.isFinite(c.longitude)) return;
  const f = { p: [c.latitude, c.longitude], acc: Math.max(3, +c.accuracy || 50), t: now };
  rawAcc = Math.round(f.acc);
  if (f.acc > GPS_POOR && myPos && myPos.acc <= GPS_OK && now - myPos.t < 15000) { updateGpsChip(); return; }
  for (let i = fixes.length - 1; i >= 0; i--) if (now - fixes[i].t > 5000 || G.dist(fixes[i].p, f.p) > fixes[i].acc + f.acc) fixes.splice(i, 1);
  fixes.push(f); if (fixes.length > 4) fixes.shift();
  let w = 0, lat = 0, lng = 0;
  for (const x of fixes) { const k = 1 / (x.acc * x.acc); w += k; lat += x.p[0] * k; lng += x.p[1] * k; }
  setPos(lat / w, lng / w, Math.min(...fixes.map((x) => x.acc)));
}
function gpsInfo() {
  if (!myPos) return null;
  const acc = Math.max(myPos.acc, Date.now() - myPos.t > 15000 ? rawAcc || 0 : 0);
  return { cls: acc > GPS_POOR ? 'bad' : acc > GPS_OK ? 'fair' : 'good', text: `GPS ±${acc} m`, title: acc > GPS_POOR ? 'Weak GPS. Step outside, away from buildings.' : 'Location accuracy' };
}
function updateGpsChip() {
  const g = gpsInfo();
  for (const el of [$('#gps-chip'), ...document.querySelectorAll('.gps-chip.lob')]) {
    if (!el) continue;
    const lob = el.classList.contains('lob');
    if (!g) { if (lob) { el.className = 'gps-chip lob'; el.textContent = 'No GPS yet'; } else el.hidden = true; continue; }
    el.hidden = false;
    el.className = 'gps-chip ' + g.cls + (lob ? ' lob' : '');
    el.textContent = g.text; el.title = g.title;
  }
}
function setPos(lat, lng, acc = 10) {
  const first = !myPos;
  geoError = null;
  myPos = { p: [lat, lng], acc: Math.round(acc), t: Date.now() };
  updateMeMarker();
  updateGpsChip();
  if (first && !(S && S.zone)) map.setView(myPos.p, 16);
  if (S && (S.phase === 'hiding' || S.phase === 'hunting')) {
    const last = L_.myTrack[L_.myTrack.length - 1];
    if (!last || G.dist(last, myPos.p) > 8 || Date.now() - last[2] > 20000) L_.myTrack.push([+lat.toFixed(6), +lng.toFixed(6), hostNow()]);
  }
  if (first) renderSheet();
}
function compactTrack(t) {
  if (t.length <= 600) return t;
  const step = Math.ceil(t.length / 600);
  return t.filter((_, i) => i % step === 0 || i === t.length - 1);
}
// Keep the screen on for as long as you're in a game (lobby included).
// First choice is the Wake Lock API. Where that's missing or refused (older iPhones, some
// home-screen apps, battery saver), a tiny silent video loops off-screen, which also keeps phones awake.
let wakeVideo = null;
function wakeVideoOn() {
  try {
    if (!wakeVideo) {
      wakeVideo = document.createElement('video');
      wakeVideo.src = 'media/keep-awake.mp4';
      wakeVideo.muted = true; wakeVideo.loop = true; wakeVideo.playsInline = true;
      wakeVideo.setAttribute('playsinline', ''); wakeVideo.setAttribute('muted', ''); wakeVideo.setAttribute('aria-hidden', 'true');
      wakeVideo.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0.01;pointer-events:none;z-index:-1';
      document.body.appendChild(wakeVideo);
    }
    if (wakeVideo.paused) wakeVideo.play().catch(() => {});
  } catch {}
}
function wakeVideoOff() { try { if (wakeVideo && !wakeVideo.paused) wakeVideo.pause(); } catch {} }
let wakePending = false;
async function requestWake() {
  if (!S || document.visibilityState !== 'visible') return;
  if (wakeLock || wakePending) return;
  wakePending = true;
  try {
    if (!('wakeLock' in navigator)) throw 0;
    const lock = await navigator.wakeLock.request('screen');
    if (!S) { lock.release().catch(() => {}); return; }
    wakeLock = lock; wakeVideoOff();
    lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; if (S && document.visibilityState === 'visible') requestWake(); });
  } catch { wakeVideoOn(); } finally { wakePending = false; }
}
function releaseWake() {
  const l = wakeLock; wakeLock = null;
  try { l && l.release(); } catch {}
  wakeVideoOff();
}
// re-arm on every tap (a tap lets the video start on phones that need one) and when the app comes back
document.addEventListener('pointerdown', () => { if (S) requestWake(); unlockAudio(); }, { passive: true });
document.addEventListener('touchend', unlockAudio, { passive: true });
document.addEventListener('keydown', unlockAudio);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { requestWake(); unlockAudio(); L_.lastNearSend = 0; if (L_.wentAway) { L_.wentAway = false; showAwayWarning(); } }
  else screenWentAway();
});
window.addEventListener('pagehide', screenWentAway);
// The power button can't be blocked from a web page, so turning the screen off (or leaving the app)
// during the hunt gives a hider away: their exact spot goes to the seekers, and everyone is told.
function screenWentAway() {
  if (!S || S.phase !== 'hunting') return;
  const p = mine();
  if (!p || p.extracted || (p.role === 'hider' && p.caughtAt)) return; // infected seekers count: they keep caughtAt
  const now = Date.now();
  if (now - (L_.lastAway || 0) < 5000) return; // visibilitychange and pagehide can both fire
  L_.lastAway = now; L_.wentAway = true;
  if (p.role === 'hider') sendPing('away');
  else send('away', {});
}
function showAwayWarning() {
  const hider = mine()?.role === 'hider';
  toast(hider ? '<b>Keep Ghostline open.</b> Seekers saw your exact spot.' : '<b>Keep Ghostline open.</b> Everyone was told.', 'seeker', 'alert');
  beep('warn'); buzz([200, 100, 200]);
}

// ---------------- rendering ----------------
function renderAll() { renderHud(); renderSheet(); renderZone(); renderMarks(); renderPins(); updateMeMarker(); }

function renderHud() {
  if (!S) return;
  const p = mine();
  const now = hostNow();
  const phaseEl = $('#hud-phase'), roleEl = $('#hud-role'), t = $('#hud-time'), sub = $('#hud-sub');
  setMapBtn();
  phaseEl.textContent = { lobby: 'Lobby', hiding: 'Hide phase', hunting: 'Hunt is on', ended: 'Round over' }[S.phase];
  if (p && S.phase !== 'lobby') {
    roleEl.hidden = false;
    const out = (p.caughtAt && !S.settings.infection) || p.extracted;
    roleEl.className = 'pill ' + (out ? 'caught' : p.role);
    roleEl.textContent = p.extracted ? 'Escaped' : p.caughtAt ? (S.settings.infection ? 'Caught · Seeker' : 'Caught') : p.role === 'seeker' ? seekWord() : isSon(p) ? "Carol's Son" : isCarol(p) ? 'Carol' : 'Hider';
  } else roleEl.hidden = true;
  if (S.phase === 'hiding') { t.textContent = fmt(S.huntStart - now); sub.innerHTML = 'until seekers are released'; }
  else if (S.phase === 'hunting') {
    t.textContent = fmt(S.huntEnd - now);
    const toNext = pingMs() - ((now - S.huntStart) % pingMs());
    const left = Object.values(S.players).filter((x) => x.startRole === 'hider' && !x.caughtAt && !x.extracted).length;
    sub.innerHTML = `next ping <b>${fmt(toNext)}</b> · ${left} hiding`;
  } else if (S.phase === 'ended') { t.textContent = 'Done'; sub.textContent = `round ${S.round}`; }
  else { t.textContent = S.code; sub.textContent = `${Object.keys(S.players).length} in lobby`; }
  // seeker blindfold during hide phase
  const blind = S.phase === 'hiding' && p && p.role === 'seeker';
  let bf = $('#blindfold');
  if (blind) {
    if (!bf) { bf = document.createElement('div'); bf.id = 'blindfold'; bf.className = 'blindfold'; document.body.appendChild(bf); }
    bf.innerHTML = `<div><small>Hide phase</small><h2>You're seeking</h2><p>Stay where you are. Hiders are on the move.</p><div class="mono">${fmt(S.huntStart - now)}</div><p>The map unlocks when the hunt starts.</p></div>`;
  } else if (bf) bf.remove();
}

function renderZone() {
  layers.zone.clearLayers();
  if (!S || !S.zone) return;
  const z = currentZone();
  const nz = nextZone();
  const full = S.phase === 'hunting' && S.settings.shrink ? S.zone : null;
  if (full) zoneLayer(full, { color: '#111111', weight: 1.5, opacity: .35, fill: false, dashArray: '2 6', interactive: false }).addTo(layers.zone);
  zoneLayer(z, { color: '#007aff', weight: 4, opacity: .95, fillColor: '#007aff', fillOpacity: .05, interactive: false }).addTo(layers.zone);
  if (nz) zoneLayer(nz, { color: '#111111', weight: 2, opacity: .7, fill: false, dashArray: '8 8', interactive: false }).addTo(layers.zone);
}
let lastZoneKey = '';

function nearestSeeker() {
  let best = null, bd = Infinity;
  for (const [id, x] of Object.entries(L_.seekerLocs)) { if (!myPos || id === me.id) continue; const dd = G.dist(myPos.p, x.p); if (dd < bd) { bd = dd; best = id; } }
  return best;
}
function renderMarks() {
  if (!S) return;
  const zk = S.phase + ':' + scaleAt(hostNow()).toFixed(3) + ':' + JSON.stringify(S.zone);
  if (zk !== lastZoneKey) { lastZoneKey = zk; renderZone(); }
  layers.marks.clearLayers();
  if (S.phase === 'lobby' || replay) return; // the replay draws its own dots; old last-known spots would just clutter it
  const now = hostNow();
  const p = mine();
  const iSeek = p && p.role === 'seeker';
  const blind = iSeek && S.phase === 'hunting' && now < (S.blackoutUntil || 0);
  const fogged = p && p.role === 'hider' && alive(p) && S.phase === 'hunting' && now < (S.fogUntil || 0);
  document.body.classList.toggle('blackout', !!blind);
  document.body.classList.toggle('fog', !!fogged);
  document.body.classList.toggle('scramble', !!(iSeek && S.phase === 'hunting' && now < ((p.fx || {}).scrambleUntil || 0)));
  const truth = iSeek && now < (L_.truthUntil || 0);
  markInfo.clear();
  // every mark gets a stable key; tapping it opens markInfo.get(key)() (see openMark)
  const info = (key, fn) => { markInfo.set(key, fn); return key; };
  const pin = (pt, html, z = 700, size = 34, key = '') => L.marker(pt, { icon: L.divIcon({ className: '', html: key ? `<div class="mk" data-mk="${key}">${html}</div>` : html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] }), zIndexOffset: z, interactive: false }).addTo(layers.marks);
  const ring = (pt, color, r = REACH_M) => L.circle(pt, { radius: r, color, weight: 1.5, dashArray: '4 5', opacity: .7, fillOpacity: .06, interactive: false }).addTo(layers.marks);
  const BLUE = ROLE_INK.seeker, INK = ROLE_INK.hider, RED = EXPOSED_INK, DRUG_INK = '#00A3FF';
  const obj = (key, pt, icon, title, text) => info(key, () => ({ p: pt, icon, title, lines: [text] }));
  if (S.phase === 'hunting') {
    for (const x of S.drops || []) if (!x.claimedBy) { ring(x.p, BLUE, dropR()); pin(x.p, `<div class="map-pin solid bob">${ic('drops')}</div>`, 700, 28, obj('drop:' + x.id, x.p, 'drops', 'Supply drop', 'A free power-up. Walk into the ring to grab it. Seekers can grab it too.')); }
    S.flags?.forEach((f, i) => { ring(f.p, f.by ? INK : BLUE); pin(f.p, `<div class="map-pin ${f.by ? 'dark' : 'blue'}">${ic('capture')}</div>`, 700, 34, obj('flag:' + (f.id || i), f.p, 'capture', f.by ? 'Captured point' : 'Capture point', f.by ? `Captured by ${esc(P(f.by)?.name || 'a hider')}.` : 'Hiders: stand in the ring to capture it for points.')); });
    if (S.jail) { ring(S.jail.p, INK); pin(S.jail.p, `<div class="map-pin dark">${ic('jail')}</div>`, 700, 34, obj('jail', S.jail.p, 'jail', 'Jail', 'Caught hiders wait here. A free hider who walks into the ring breaks them out.')); }
    if (S.treasure) { ring(S.treasure.p, BLUE, dropR()); pin(S.treasure.p, `<div class="map-pin solid bob">${ic('treasure')}</div>`, 700, 28, obj('treasure', S.treasure.p, 'treasure', 'Treasure', 'Hiders: grab it for +30.')); }
    if (S.settings.carol && fenceUp(now)) {
      const f = S.fence;
      L.circle(f.p, { radius: f.r, color: '#34C759', weight: 3, opacity: .9, fillColor: '#34C759', fillOpacity: .15, interactive: false }).addTo(layers.marks);
      pin(f.p, `<div class="map-pin fence">${ic('fence')}</div>`, 750, 30, info('fence', () => ({ p: f.p, icon: 'fence', title: "Carol's fence", lines: [`Safe zone: nobody inside can be tagged. ${fmt(f.until - hostNow())} left.`] })));
    }
    if (S.settings.carol) {
      if (isSon(p)) for (const x of S.drugs || []) { ring(x.p, DRUG_INK, DRUG_R); pin(x.p, `<div class="map-pin drug bob">${ic('drug')}</div>`, 700, 30, obj('drug:' + x.id, x.p, 'drug', 'Drugs', `Only you can see these. Walk into the ring to add them to your stash (+${DRUG_PTS}).`)); }
      for (const dl of Object.values(S.deals || {})) {
        const mineD = dl.son === me.id || dl.buyer === me.id;
        if (!mineD && !(iSeek && dl.smelt)) continue;
        const other = dl.son === me.id ? dl.buyer : dl.son;
        ring(dl.p, DRUG_INK, DEAL_R);
        pin(dl.p, `<div class="map-pin drug meet bob">${ic('deal')}</div>`, 800, 34, obj('deal:' + dl.id, dl.p, 'deal', mineD ? 'Meetup spot' : 'Drug deal', mineD ? `Meet ${esc(P(other)?.name || 'them')} here. Both of you get inside the ring.` : "Carol's Son is selling drugs here. Go bust him!"));
      }
    }
    if (S.potato && !S.potato.holder) { ring(S.potato.p, BLUE); pin(S.potato.p, `<div class="map-pin blue bob">${ic('potato')}</div>`, 700, 34, obj('potato', S.potato.p, 'potato', 'Hot potato', 'Nobody is holding it. Whoever picks it up has to pass it on before it goes off.')); }
    if (S.sprint && S.sprint.p) { ring(S.sprint.p, BLUE); pin(S.sprint.p, `<div class="map-pin solid bob">${ic('sprint')}</div>`, 800, 34, obj('sprint', S.sprint.p, 'sprint', 'Extraction point', 'Final sprint: hiders who reach the ring before time runs out get a bonus.')); }
    if (iSeek && now < (L_.trailUntil || 0) && myPos) { // hot trail: the nearest hider, live, with a line from you to them
      let tb = null;
      for (const [id, x] of Object.entries(L_.trailLocs || {})) {
        const q = P(id); if (!q || q.role !== 'hider' || !alive(q) || now - x.t > 15000) continue;
        const dd = G.dist(myPos.p, x.p); if (!tb || dd < tb.d) tb = { id, p: x.p, d: dd };
      }
      if (tb) {
        L.polyline([myPos.p, tb.p], { color: '#fff', weight: 9, opacity: .9, interactive: false, className: 'trail-line' }).addTo(layers.marks);
        L.polyline([myPos.p, tb.p], { color: RED, weight: 5, opacity: 1, dashArray: '10 8', interactive: false, className: 'trail-line' }).addTo(layers.marks);
        pin(tb.p, `<div class="map-pin red bob">${ic('trail')}</div><div class="lbl"><b>${nm(tb.id)}</b> ${G.fmtDist(tb.d)}</div>`, 900, 34, obj('trail:' + tb.id, tb.p, 'trail', 'Hot trail', `${nm(tb.id)} is here right now. Follow the line.`));
      }
    }
    if (p && p.mission && alive(p)) { ring(p.mission.p, INK); pin(p.mission.p, `<div class="map-pin">${ic('missions')}</div>`, 700, 34, obj('mission', p.mission.p, 'missions', 'Your mission', 'Only you can see this. Walk into the ring to finish it for points.')); }
  }
  if (blind || fogged) return;
  // latest ping per hider + a short faded trail (a Truth lens drops decoys and phantoms, and keeps only a swarm's real spot)
  const byId = {};
  for (const x of L_.pings) {
    if (truth && x.fake) continue;
    const y = truth && x.alts && x.ri !== null && x.ri !== undefined ? { ...x, p: [x.p, ...x.alts][x.ri] || x.p, alts: null } : x;
    (byId[x.id] = byId[x.id] || []).push(y);
  }
  for (const [id, list] of Object.entries(byId)) {
    const pl = P(id);
    if (!pl) continue;
    const real = list.filter((x) => x.p);
    const last = real[real.length - 1];
    real.slice(-4, -1).forEach((x) => L.circleMarker(x.p, { radius: 4, color: INK, weight: 1, opacity: .35, fillOpacity: .2, interactive: false }).addTo(layers.marks));
    if (!last || (pl.caughtAt && S.phase !== 'ended')) continue;
    const loud = last.kind === 'breach' || last.kind === 'xray' || last.kind === 'snitch' || last.kind === 'live' || last.kind === 'away';
    const isMe = id === me.id;
    const tag = { live: 'LIVE', snitch: 'SNITCHED', breach: 'OUT OF ZONE', away: 'SCREEN OFF', xray: 'X-RAY' }[last.kind];
    const sub = (tag ? tag + ' · ' : isMe ? 'last ping · ' : '') + ago(now - last.t);
    const col = loud ? RED : pl.color || INK;
    const spots = [last.p, ...(last.alts || [])];
    const key = info('ping:' + id, () => pingInfo(id, last, spots.length));
    for (const spot of spots) {
      if (last.blur) L.circle(spot, { radius: last.blur, color: col, weight: 1.5, opacity: .55, fill: false, interactive: false }).addTo(layers.marks);
      L.marker(spot, { icon: blipIcon(col, isMe ? 'You' : esc(pl.name), sub, (loud ? 'loud' : '') + (isMe ? ' me' : ''), key), zIndexOffset: loud ? 560 : isMe ? 450 : 500, interactive: false }).addTo(layers.marks);
    }
  }
  // catches
  for (const e of S.events) if (e.k === 'catch' && e.p) pin(e.p, `<div class="map-pin small dark">${ic('caught')}</div>`, 400, 26, info('catch:' + e.id, () => ({ p: e.p, icon: 'caught', title: `${esc(P(e.who)?.name || 'Someone')} was caught here`, lines: [`Tagged by ${esc(P(e.by)?.name || 'a seeker')} ${ago(hostNow() - e.t)}.`] })));
  // seekers visible to hiders via sonar, or to seeker teammates always
  for (const [id, s] of Object.entries(L_.seekerLocs)) {
    if (id === me.id || !P(id)) continue;
    if (now < L_.sonarUntil || iSeek || (now < L_.peekUntil && id === nearestSeeker())) {
      if (now - s.t > 45000) continue;
      L.marker(s.p, { icon: blipIcon(BLUE, esc(P(id).name), 'seeker · ' + ago(now - s.t), 'seeker', info('seek:' + id, () => ({ p: s.p, icon: 'radar', title: `${esc(P(id)?.name || 'Seeker')} (seeker)`, lines: [`Seen here ${ago(hostNow() - s.t)}.`, iSeek ? 'Your teammate.' : 'You can see them thanks to Sonar or Peek.'] }))), zIndexOffset: 600, interactive: false }).addTo(layers.marks);
    }
  }
  if (S.phase === 'hunting' && S.wire && S.wire.holder === me.id) for (const [id, x] of Object.entries(L_.wireLocs)) {
    const q = P(id); if (!q || q.role !== 'hider' || !alive(q) || now - x.t > 15000) continue;
    L.marker(x.p, { icon: blipIcon(q.color || INK, esc(q.name), 'pass the wire here', 'loud', info('wire:' + id, () => ({ p: x.p, icon: 'wire', title: `${esc(q.name)} (hider)`, lines: ['You hold the Live Wire. Walk within 15 m of them to pass it on.'] }))), zIndexOffset: 550, interactive: false }).addTo(layers.marks);
  }
  if (L_.decoyArmed) pin(L_.decoyArmed, `<div class="map-pin small">${ic('decoy')}</div>`, 650, 26, info('decoy', () => ({ p: L_.decoyArmed, icon: 'decoy', title: 'Your decoy spot', lines: ['Only you see this. Your next ping shows the seekers this spot instead of where you are.'] })));
}
const EXPOSED_INK = '#ff3b30';
const markInfo = new Map();
const PING_KIND = {
  live: 'Live Wire went off: this is their exact spot, updated live.',
  snitch: 'Snitched by another hider: this is their exact spot.',
  breach: 'They left the play zone: this is their exact spot.',
  away: 'They turned their screen off or left the app: this is their exact spot.',
  xray: 'Caught by X-ray: this is their exact spot.',
  framed: 'Framed by another hider: they pinged early.',
};
function pingInfo(id, last, n) {
  const pl = P(id), isMe = id === me.id;
  const lines = [PING_KIND[last.kind] || (last.blur ? `A rough spot. They were somewhere inside the circle (within ${G.fmtDist(last.blur)}).` : 'Their exact spot when they pinged.')];
  if (n > 1) lines.push(`This ping shows ${n} spots. Only one is real.`);
  lines.push(`Pinged ${ago(hostNow() - last.t)}${pl && pl.role ? ' · ' + pl.role : ''}.`);
  return { p: last.p, icon: 'pin', title: isMe ? 'Your last ping' : `${esc(pl?.name || 'Someone')}'s ping`, lines, color: pl?.color };
}
function openMark(key) {
  const fn = markInfo.get(key); if (!fn) return;
  const m = fn();
  const away = myPos && m.p ? G.fmtDist(G.dist(myPos.p, m.p)) + ' from you' : '';
  modal(`<h3>${ic(m.icon)} ${m.title}</h3>
    ${m.lines.map((l) => `<p>${l}</p>`).join('')}${away ? `<p class="note">${away}</p>` : ''}
    <div class="stack"><button class="btn" id="mk-center">${ic('pin')}Center the map on it</button><button class="btn ghost" data-act="closeModal">Close</button></div>`);
  $('#mk-center').onclick = () => { closeModal(); map.setView(m.p, Math.max(map.getZoom(), 18)); };
}
// marks are redrawn every second, so a tap remembers the key on press and opens it on release
let markTap = null, markTapAt = 0;
$('#map').addEventListener('pointerdown', (e) => { const el = e.target.closest('[data-mk]'); markTap = el ? { key: el.dataset.mk, x: e.clientX, y: e.clientY, t: Date.now() } : null; });
$('#map').addEventListener('pointerup', (e) => {
  const t = markTap; markTap = null;
  if (!t || Date.now() - t.t > 700 || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 12) return;
  markTapAt = Date.now(); openMark(t.key);
});


// ---------------- the bottom sheet ----------------
const sheet = $('#sheet');
let sheetView = '';
// animations play only when a screen or panel opens, not on every refresh
let enterT = 0;
function sheetEnter() { sheet.classList.add('enter'); clearTimeout(enterT); enterT = setTimeout(() => sheet.classList.remove('enter'), 800); }
function setSheet(html, view = '') {
  if (view !== sheetView) { sheetView = view; sheet.scrollTop = 0; sheetEnter(); } // a new screen starts at the top
  sheet.dataset.view = view;
  sheet.innerHTML = `<button class="grab" data-act="toggleSheet" aria-label="${sheetCollapsed ? 'Show panel' : 'Shrink panel to see the map'}"><span class="grab-t">${sheetCollapsed ? 'Show panel ▴' : 'See more map ▾'}</span></button>` + html;
  sheet.hidden = false;
  sheet.classList.toggle('collapsed', sheetCollapsed);
  sheet.classList.toggle('play', view === 'play');
  if (view !== 'chatmode') sheet.classList.remove('chatmode');
  document.body.classList.toggle('chat-full', view === 'chatmode'); // chat fills the screen under the top bar
  const hud = $('#hud'); if (hud && !hud.hidden) document.documentElement.style.setProperty('--hud-b', hud.getBoundingClientRect().bottom + 'px');
  requestAnimationFrame(() => document.documentElement.style.setProperty('--sheet-h', (window.innerWidth < 720 ? sheet.offsetHeight : 0) + 'px'));
}
function selectHtml(key, val, disabled) {
  return `<select data-set="${key}" ${disabled ? 'disabled' : ''}>${OPTS[key].map(([v, l]) => `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
}
function optLabel(key, val) {
  const o = OPTS[key].find(([v]) => String(v) === String(val));
  if (o) return o[1];
  if (/Sec$/.test(key)) return +val % 60 ? `${val} s` : `${val / 60} min`;
  return /M$/.test(key) ? `${val} m` : String(val);
}
function avatar(p, cls = '') { return `<span class="av ${cls} ${p && charOf(p.icon) ? 'has-ch' : ''}"${p && p.tinted && !/\bout\b/.test(cls) ? ` style="background:${p.color};color:#111"` : ''}>${(p && lookHtml(p.icon)) || esc(Array.from((p && p.name) || '?')[0] || '?')}</span>`; }
const roleCls = (r) => (r === 'seeker' ? 'seeker' : r === 'hider' ? 'hider' : '');
function playerRow(id, extra = '', cls = '', pre = '') {
  const p = P(id); const on = peers.has(id);
  return `<div class="player ${on ? '' : 'off'}">${pre}${avatar(p, cls)}<span class="nm"><span style="overflow:hidden;text-overflow:ellipsis">${esc(p.name)}</span>${id === me.id ? '<span class="you">(you)</span>' : ''}${id === S.hostId ? `<span class="host" title="Host">${ic('crown')}</span>` : ''}</span>${extra}</div>`;
}

function renderSheet() {
  if (chatOpen) { renderChat(); return; }
  if (!S) {
    setSheet(`<div class="sheet-h"><h2>Joining ${esc(code || '')}…</h2></div><p class="note">Connecting to the game. Keep this screen open.</p><div class="big-actions"><button class="btn" data-act="leave">Back</button></div>`);
    return;
  }
  if (S.phase === 'lobby') return mapView ? renderMapView() : renderLobby();
  if (S.phase === 'ended') return renderEnded();
  renderPlaying();
}

function geoNote() {
  if (geoBlocked) return `<p class="note warn">${ic('pin')}<span>${esc(geoError)}</span><button class="btn small primary" data-act="allowGeo">Allow location</button></p>`;
  if (geoError) return `<p class="note warn">${ic('pin')}<span>${esc(geoError)}</span></p>`;
  if (!myPos) return `<p class="note">${ic('pin')}<span>Finding your location…</span></p>`;
  if (myPos.acc > GPS_POOR) return `<p class="note warn">${ic('pin')}<span>Weak GPS (±${myPos.acc} m). Step outside, away from tall buildings, for fair tags.</span></p>`;
  return '';
}

function zonePanel(host, inMap) {
  const z = S.zone;
  const zoneInfo = z ? `${z.type === 'circle' ? 'Circle, ' + G.fmtDist(z.r) + ' radius' : 'Custom shape, ' + z.pts.length + ' corners'} · ${(G.zoneArea(z) / 1e6).toFixed(2)} km²` : host ? 'No zone yet. Pick one below.' : 'The host is choosing the play zone.';
  const drafting = host && zoneDraft;
  let zoneTools = '';
  if (host) {
    if (drafting && !inMap) zoneTools = `<p class="note">You're drawing a zone.</p><div class="big-actions"><button class="btn small" data-act="zoneCancel">Cancel</button><button class="btn primary small" data-act="openMap">${ic('shape')}Keep drawing on the map</button></div>`;
    else if (!drafting) zoneTools = `<div class="tools"><button class="btn small" data-act="zoneHere" ${myPos ? '' : 'disabled'}>${ic('locate')}Around me</button><button class="btn small" data-act="drawCircle">${ic('circle')}Pick a circle</button><button class="btn small" data-act="drawPoly">${ic('shape')}Draw a shape</button></div>`;
    else if (zoneDraft.type === 'circle') zoneTools = `<p class="note">${zoneDraft.c ? 'Drag the slider to size it, or tap the map to move it.' : 'Tap the map to drop the center.'}</p>
      <input type="range" class="range" min="50" max="3000" step="25" value="${zoneDraft.r}" data-act="radius" aria-label="Zone radius"><div class="row"><span class="note" style="margin:0">Radius ${G.fmtDist(zoneDraft.r)}</span></div>
      <div class="big-actions"><button class="btn" data-act="zoneCancel">Cancel</button><button class="btn primary" data-act="zoneSave" ${zoneDraft.c ? '' : 'disabled'}>Use this zone</button></div>`;
    else zoneTools = `<p class="note">Tap the map to add corners (${zoneDraft.pts.length} so far, need 3+).</p>
      <div class="big-actions"><button class="btn small" data-act="zoneUndo">Undo</button><button class="btn small" data-act="zoneCancel">Cancel</button><button class="btn primary small" data-act="zoneSave" ${zoneDraft.pts.length >= 3 ? '' : 'disabled'}>Use this zone</button></div>`;
  }
  return { zoneInfo, zoneTools };
}
// map view: the sheet only holds the zone tools, so the map is free to pan, zoom and tap
function renderMapView() {
  const { zoneInfo, zoneTools } = zonePanel(isHost(), true);
  setSheet(`<div class="sheet-h"><h2>Play zone</h2><button class="btn small" data-act="mapDone">Back to lobby</button></div>
    <p class="note" style="margin:0 0 10px">${zoneInfo}</p>${zoneTools}`, 'map');
}
function setMapBtn() {
  document.body.classList.toggle('lobby', !!S && S.phase === 'lobby');
  document.body.classList.toggle('lobby-full', !!S && S.phase === 'lobby' && !mapView && !chatOpen);
  const b = $('#btn-map'); if (!b) return;
  const on = mapView && !chatOpen;
  b.hidden = !S || S.phase !== 'lobby';
  const c = $('#btn-chat'); if (c) c.hidden = inGame();
  const nb = $('#btn-north'); if (nb) nb.hidden = !S || S.phase === 'lobby';
  const fb = $('#btn-fit'); if (fb) fb.hidden = !S || S.phase === 'lobby'; // the lobby's Map button shows the zone
  b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
}
function setMapView(on) {
  mapView = on;
  if (on) { chatOpen = false; sheetCollapsed = false; }
  renderSheet(); setMapBtn();
  if (on && S && S.zone && !zoneDraft) requestAnimationFrame(() => fitZone(S.zone));
}

const CORE = [
  ['classic', 'hide', 'Classic', 'Caught hiders are out'],
  ['infection', 'infection', 'Infection', 'Caught hiders join the seekers'],
  ['jail', 'jail', 'Jailbreak', 'Caught hiders go to jail and can be freed'],
  ['fugitive', 'fugitive', 'Fugitive', 'One runner, everyone else hunts'],
];
const OTHER_MODES = ['missions', 'capture', 'treasure', 'duel', 'wire', 'carol', 'potato', 'sprint'];
const SHORT = { carol: 'Carol Mode', capture: 'Capture points', treasure: 'Treasure drops', duel: 'Showdown', wire: 'Live wire', potato: 'Hot potato', sprint: 'Final sprint', starter: 'Starter power-ups', drops: 'Supply drops', shrink: 'Shrinking zone', strictZone: 'Strict zone', missions: 'Missions' };
const coreOf = (s) => (s.fugitive ? 'fugitive' : s.jail ? 'jail' : s.infection ? 'infection' : 'classic');
function modeInfoModal() {
  const row = (icn, t, d) => `<div class="mi-row">${ic(icn)}<div><b>${t}</b><span>${d}</span></div></div>`;
  const desc = Object.fromEntries(MODES.map(([k, , d]) => [k, d]));
  modal(`<h3>Game modes</h3><div class="mi-list">
    <div class="mi-t">Core mode · pick one</div>${CORE.map(([k, icn, t, d]) => row(icn, t, k === 'classic' ? d : desc[k])).join('')}
    <div class="mi-t">Other modes · mix and match</div>${OTHER_MODES.map((k) => row(k, SHORT[k], desc[k])).join('')}
    <div class="mi-t">Power-ups &amp; events</div>${['starter', 'drops'].map((k) => row(k, SHORT[k], desc[k])).join('')}
    <div class="mi-t">Zone rules</div>${['shrink', 'strictZone'].map((k) => row(k, SHORT[k], desc[k])).join('')}
  </div><button class="btn dark" data-act="closeModal" style="width:100%;margin-top:14px">Got it</button>`);
}

function renderLobby() {
  const host = isHost();
  const s = S.settings;
  const ids = Object.keys(S.players).sort((a, b) => S.players[a].joinedAt - S.players[b].joinedAt);
  const online = ids.filter((id) => peers.has(id));
  const pickWhy = online.length >= 2 ? pickProblem(S, online) : '';
  const canStart = host && S.zone && online.length >= 2 && !pickWhy;
  const { zoneInfo, zoneTools } = zonePanel(host, false);
  const g = gpsInfo();
  const n = ids.length;

  // 1. summary
  const summary = `<div class="card sum">
    <div class="sum-c sum-st"><span class="sum-l">Lobby</span><span class="gps-chip lob ${g ? g.cls : ''}">${g ? g.text : 'No GPS yet'}</span></div>
    <div class="sum-c sum-code"><span class="sum-l">Game code</span><span class="code-big mono">${esc(S.code)}</span></div>
    <div class="sum-c sum-n">${ic('users')}<span><b>${n}</b> player${n === 1 ? '' : 's'}<br>in lobby</span></div>
    <div class="sum-btns"><button class="sq" data-act="share">${ic('share')}<span>Invite</span></button><button class="sq" data-act="qr">${ic('qr')}<span>QR</span></button></div>
  </div>`;

  // 2. players + shop
  const pRow = (id, full) => playerRow(id, full ? `${noLoc(id) ? `<span class="noloc">${ic('pin')}No location</span>` : ''}<span class="meta">${S.totals[id] ? S.totals[id] + ' pts' : ''}</span>${host && id !== me.id ? `<button class="x" data-act="kick" data-id="${id}" aria-label="Remove ${esc(S.players[id].name)}">${ic('close')}</button>` : ''}` : noLoc(id) ? `<span class="noloc sm" title="No location">${ic('pin')}</span>` : '');
  // collapsed: show players missing location first so the warning is visible
  const shownIds = playersOpen ? ids : [...ids].sort((x, y) => noLoc(y) - noLoc(x)).slice(0, 2);
  const players = `<div class="card pl-card ${playersOpen ? 'open' : ''}">
    <button class="card-tap" data-act="togglePlayers">${ic('users')}<span class="ct">Players</span><span class="cnt">${online.length}</span>${ic(playersOpen ? 'chevD' : 'chevR', 'chev')}</button>
    <div class="players">${shownIds.map((id) => pRow(id, playersOpen)).join('')}${!playersOpen && n > 2 ? `<button class="more" data-act="togglePlayers">+${n - 2} more</button>` : ''}</div>
  </div>`;
  const duo = `<div class="duo ${playersOpen || shopOpen ? 'open' : ''}">${players}${shopHtml(true)}</div>`;

  // 3. zone
  const zone = `<div class="card"><div class="card-h">${ic('locate')}<span class="ct">Play zone</span></div>${S.zone || !host ? `<p class="card-note">${zoneInfo}</p>` : ''}${zoneTools}</div>`;

  // 4. modes
  const tog = (k, cls) => `<label class="tg ${cls} ${s[k] ? 'on' : ''}"><span class="mi">${ic(k)}</span><span class="tn">${SHORT[k]}</span><span class="sw"><input type="checkbox" data-set="${k}" ${s[k] ? 'checked' : ''} aria-label="${SHORT[k]}"><span></span></span></label>`;
  const chip = (k) => `<span class="mchip">${ic(k)}${SHORT[k]}</span>`;
  const chips = (keys) => { const on = keys.filter((k) => s[k]); return on.length ? `<div class="mchips">${on.map(chip).join('')}</div>` : '<p class="card-note" style="margin:0">None</p>'; };
  const core = coreOf(s);
  const coreHtml = (host ? CORE : CORE.filter(([k]) => k === core)).map(([k, icn, t, d]) => `<button class="core ${k === core ? 'on' : ''}" ${host ? `data-act="core" data-k="${k}"` : 'disabled'} aria-pressed="${k === core}"><span class="mi">${ic(icn)}</span><span class="mt"><b>${t}</b><small>${d}</small></span>${k === core ? `<span class="ck">${ic('check')}</span>` : ''}</button>`).join('');
  const modes = `<div class="card"><div class="card-h">${ic('gamepad')}<span class="ct">Game mode</span><button class="ib" data-act="modeInfo" aria-label="What the modes do">${ic('info')}</button></div>
    <div class="cores ${host ? '' : 'one'}">${coreHtml}</div>
  </div>`;
  // everything optional lives in one card, closed by default, with a one-line summary of what's on
  const EXTRA = [...OTHER_MODES, 'starter', 'drops', 'shrink', 'strictZone'];
  const extrasOn = EXTRA.filter((k) => s[k]);
  const moreSum = extrasOn.length ? extrasOn.map((k) => SHORT[k]).join(', ') : 'None. Tap to add twists like Missions or a Shrinking zone.';
  const moreBody = host ? `<div class="more-body">
      <div><div class="sub-t">Twists</div><div class="tg3">${OTHER_MODES.map((k) => tog(k, 'sm')).join('')}</div></div>
      <div><div class="sub-t">Power-ups &amp; events</div><div class="tg2">${tog('starter', 'lg')}${tog('drops', 'lg')}</div></div>
      <div><div class="sub-t">Zone rules</div><div class="tg2">${tog('shrink', 'lg')}${tog('strictZone', 'lg')}</div></div>
    </div>` : chips(EXTRA);
  const more = `<div class="card"><button class="card-tap" data-act="toggleExtras" aria-expanded="${moreOpen}">${ic('layers')}<span class="ct">More modes${extrasOn.length ? ` <small>· ${extrasOn.length} on</small>` : ''}</span>${ic('chevD', 'chev' + (moreOpen ? ' up' : ''))}</button>${moreOpen ? moreBody : `<p class="more-sum">${esc(moreSum)}</p>`}</div>`;

  // 5. rules
  const set = (lbl, key, val, cls = '') => `<label class="st ${cls}"><span>${lbl}</span>${selectHtml(key, val, false)}</label>`;
  const rulesBody = host ? `<div class="st-grid">
    ${set('How tags work', 'tagMode', s.tagMode, 's4')}
    ${set('Hide time', 'hideSec', s.hideSec)}${set('Round length', 'huntSec', s.huntSec)}${set('Ping every', 'pingSec', s.pingSec)}${set('Ping fuzz', 'blurM', s.blurM)}
    ${set(s.fugitive ? 'Runner' : 'Seeker pick', 'seekPick', s.seekPick || 'random')}
    ${s.fugitive || s.seekPick === 'choose' ? '' : set('Seekers', 'seekers', s.seekers)}
    ${s.tagMode === 'gps' ? set('Tag range', 'tagRadiusM', s.tagRadiusM) : ''}
    ${set("Seeker alarm (hiders' phones)", 'alarmM', s.alarmM ?? 0, 's2')}
    ${s.shrink ? set('Zone', 'shrinkStyle', s.shrinkStyle || 'steps', 's2') + set('Final zone', 'shrinkTo', s.shrinkTo, 's2') : ''}
    ${s.drops ? set('Supply drops', 'dropSec', s.dropSec, 's2') : ''}
    ${s.drops || s.treasure ? set('Drop size', 'dropM', s.dropM || 10) : ''}
    ${s.duel ? set('Showdowns', 'duelSec', s.duelSec, 's2') : ''}
    ${s.wire ? set('Live wire fuse', 'wireSec', s.wireSec) : ''}
    ${s.carol ? set("Carol's Sons", 'carolSons', s.carolSons || 1) + set('Deal prompts', 'carolSec', s.carolSec || 180) + set("Carol's fence size", 'fenceM', s.fenceM || 20) + set('Fence lasts', 'fenceSec', s.fenceSec || 60) : ''}
  </div>` : `<div class="mode-lines" style="margin:0">
    <div>${ic('clock')}<span class="txt"><b>${optLabel('hideSec', s.hideSec)}</b> to hide, then a <b>${optLabel('huntSec', s.huntSec)}</b> hunt</span></div>
    <div>${ic('pin')}<span class="txt">Hiders ping every <b>${optLabel('pingSec', s.pingSec)}</b>${+s.blurM ? `, fuzzed by ${optLabel('blurM', s.blurM)}` : ', exact spot'}</span></div>
    <div>${ic('tag')}<span class="txt">${s.tagMode === 'gps' ? `Tag by getting within <b>${optLabel('tagRadiusM', s.tagRadiusM)}</b>` : s.tagMode === 'honor' ? 'Honor tags: tag them for real, they confirm' : 'Photo tags: snap them, they confirm'}</span></div>
    <div>${ic('eye')}<span class="txt">${s.fugitive ? `One runner${s.seekPick === 'choose' ? ' (the host picks)' : ''}, everyone else seeks` : s.seekPick === 'choose' ? 'The host picks the seekers' : `<b>${s.seekers}</b> random seeker${s.seekers > 1 ? 's' : ''} to start`}</span></div>
    ${s.carol ? `<div>${ic('carol')}<span class="txt">Carol Mode: <b>${s.carolSons || 1}</b> Carol's Son${(s.carolSons || 1) > 1 ? 's' : ''} sell drugs to hiders. Carol can put up a <b>${s.fenceM || 20} m</b> fence for <b>${optLabel('fenceSec', s.fenceSec || 60)}</b>: nobody inside can be tagged. Seekers are Carol's Husband</span></div>` : ''}
    ${+s.alarmM ? `<div>${ic('sonar')}<span class="txt">Hiders' phones play an alarm when a seeker is within <b>${s.alarmM} m</b>. It gets louder the closer they get</span></div>` : ''}
  </div>`;
  const rulesSum = `${optLabel('hideSec', s.hideSec)} to hide · ${optLabel('huntSec', s.huntSec)} hunt · ping every ${optLabel('pingSec', s.pingSec)}`;
  const rules = `<div class="card"><button class="card-tap" data-act="toggleRules" aria-expanded="${rulesOpen || !host}">${ic('sliders')}<span class="ct">Rules &amp; settings${host ? '' : ' <small>· set by the host</small>'}</span>${host ? ic('chevD', 'chev' + (rulesOpen ? ' up' : '')) : ''}</button>${rulesOpen || !host ? rulesBody : `<p class="more-sum">${esc(rulesSum)}</p>`}</div>`;

  // 6. host-picked seekers / runner
  let pickCard = '';
  if (s.seekPick === 'choose') {
    const run = !!s.fugitive;
    const picked = pickedIds(S, online);
    const title = run ? 'Pick the runner' : 'Pick the seekers';
    const note = run ? 'Tap the player who runs this round. Everyone else seeks.' : 'Tap everyone who starts as a seeker. Picks reset after each round.';
    pickCard = host
      ? `<div class="card pick-card"><div class="card-h">${ic('eye')}<span class="ct">${title}</span><span class="cnt">${picked.length ? picked.length + ' picked' : ''}</span></div><p class="card-note">${note}</p>
        <div class="pick-list">${online.map((id) => { const on = picked.includes(id); return `<button class="pick ${on ? 'on' : ''}" data-act="pick" data-id="${id}" aria-pressed="${on}">${avatar(S.players[id], on && !run ? 'seeker' : '')}<span class="nm">${esc(S.players[id].name)}${id === me.id ? ' <small>(you)</small>' : ''}</span>${on ? `<span class="tagw">${run ? 'Runner' : 'Seeker'}</span>` : ''}</button>`; }).join('')}</div></div>`
      : `<div class="card pick-card"><div class="card-h">${ic('eye')}<span class="ct">${run ? 'Runner' : 'Seekers'} <small>· picked by the host</small></span></div>${picked.length ? `<div class="mchips">${picked.map((id) => `<span class="mchip">${esc(S.players[id].name)}${id === me.id ? ' (you)' : ''}</span>`).join('')}</div>` : '<p class="card-note" style="margin:0">Not picked yet</p>'}</div>`;
  }

  const noLocIds = online.filter(noLoc);
  setSheet(`<div class="lob">
    ${geoNote()}
    ${summary}${duo}${zone}${modes}${more}${rules}${pickCard}
    ${noLocIds.length ? `<p class="note warn">${ic('pin')}<span>${noLocIds.map((id) => esc(S.players[id].name)).join(', ')} ${noLocIds.length > 1 ? "haven't" : "hasn't"} shared location. They can tap the settings button at the top.</span></p>` : ''}
    <div class="lob-foot">
      ${host && !canStart ? `<p class="hint">${!S.zone ? 'Set a play zone to start.' : online.length < 2 ? 'Need at least 2 players.' : pickWhy}</p>` : ''}
      <div class="lob-btns"><button class="btn big lv" data-act="leave">Leave</button>
      ${host ? `<button class="btn primary big" data-act="start" ${canStart ? '' : 'disabled'}>Start round</button>` : `<button class="btn big" disabled>Waiting for host</button>`}</div>
    </div>
  </div>`, 'lobby');
}

function itemsHtml(role) {
  const p = mine();
  if (!p) return '';
  const inv = p.inv || {}, fx = p.fx || {}, now = hostNow();
  const locked = role === 'hider' && now < (S.lockdownUntil || 0);
  const armedOf = (k) => (k === 'decoy' && (L_.decoyArmed || L_.placingDecoy)) || (k === 'jammer' && L_.jamArmed) || (k === 'swarm' && L_.swarmArmed)
    || (k === 'shield' && fx.shield) || (k === 'mirror' && fx.mirror) || (k === 'firewall' && fx.firewall) || (k === 'ghost' && now < (fx.ghostUntil || 0)) || (k === 'cloak' && now < (fx.ghostUntil || 0)) || (k === 'pass' && (inv.pass || 0) > 0);
  const keys = Object.keys(ITEM_INFO).filter((k) => ITEM_INFO[k].role === role && ((inv[k] || 0) > 0 || armedOf(k)));
  const how = [S.settings.drops && 'grab a supply drop', role === 'seeker' && 'catch someone', role === 'hider' && S.settings.missions && 'finish a mission'].filter(Boolean).join(' or ');
  const head = '<div class="section-t" style="margin-top:18px">Power-ups</div>';
  if (!keys.length) return puOn(S.settings) ? `${head}<p class="hint" style="text-align:left;margin:0">None right now.${how ? ' To get one, ' + how + '.' : ''}</p>` : '';
  const picker = L_.aimPick && ITEM_INFO[L_.aimPick] ? `<div class="section-t" style="margin-top:10px">${ITEM_INFO[L_.aimPick].name} who?</div><div class="row">${Object.entries(S.players).filter(([id, x]) => x.role === 'hider' && alive(x) && id !== me.id).map(([id, x]) => `<button class="btn small" data-act="spotTarget" data-id="${id}">${esc(x.name)}</button>`).join('')}<button class="btn small ghost" data-act="spotCancel">Cancel</button></div>` : '';
  return `${head}${locked ? `<p class="hint" style="text-align:left;margin:0;color:var(--blue);font-weight:700">Locked down: power-ups unusable for ${fmt(S.lockdownUntil - now)}</p>` : ''}${picker}<div class="items">${keys.map((k) => {
    const n = inv[k] || 0, armed = armedOf(k);
    return `<button class="item ${armed ? 'armed' : ''} ${ITEM_INFO[k].sup ? 'super' : ''}" data-act="item" data-item="${k}" ${(n <= 0 && !(k === 'decoy' && L_.placingDecoy)) || k === 'pass' || locked ? 'disabled' : ''}>${ic(k)}${ITEM_INFO[k].name}${n > 1 ? `<span class="n">×${n}</span>` : ''}<small>${armed && n <= 0 ? 'Active' : ITEM_INFO[k].desc}</small></button>`;
  }).join('')}</div>`;
}
function modeLines(p, now) {
  const L2 = [];
  const far = (pt) => (myPos ? G.fmtDist(G.dist(myPos.p, pt)) + ' away' : 'see map');
  const row = (i, t, x = '') => `<div>${ic(i)}<span class="txt">${t}</span>${x}</div>`;
  const wrap = (rows) => (rows.length ? `<div class="mode-lines">${rows.join('')}</div>` : '');
  if (p.role === 'hider' && p.extracted) return wrap([row('sprint', 'You escaped. Sit back and watch.')]);
  if (p.role === 'hider' && p.caughtAt && S.jail) return wrap([row('jail', `You're in jail (${far(S.jail.p)}). Walk there and wait. A free hider who reaches it breaks everyone out.`)]);
  if (p.role === 'hider' && alive(p)) {
    if (p.mission) L2.push(row('missions', `Secret mission: reach your target, ${far(p.mission.p)}`));
    for (const f of S.flags || []) if (L_.capStart[f.id]) L2.push(row('capture', `Capturing: <b>${Math.min(100, Math.floor((now - L_.capStart[f.id]) / 600))}%</b> · stay put`));
    if (S.jail && Object.values(S.players).some((x) => x.role === 'hider' && x.caughtAt)) L2.push(row('jail', `Friends in jail, ${far(S.jail.p)}${now < (S.jailCooldownUntil || 0) ? ' · locked for ' + fmt(S.jailCooldownUntil - now) : ''}`));
    const dl = myDeal(), cancel = '<button class="btn small ghost" data-act="dealCancel">Cancel</button>';
    if (dl && dl.son === me.id) L2.push(dl.code ? row('deal', `You're both here. Show <b>${nm(dl.buyer)}</b> your code`, '<button class="btn small" data-act="dealShow">Show code</button>' + cancel)
      : row('deal', `Meet <b>${nm(dl.buyer)}</b> at the blue spot, ${far(dl.p)}${dl.inSon ? '. You\'re there, waiting for them' : ''}${dl.smelt ? '. <b>Carol\'s Husband can see it!</b>' : ''}`, cancel));
    else if (dl && dl.buyer === me.id) L2.push(dl.code ? row('deal', `Type <b>${nm(dl.son)}</b>'s code to buy`, '<button class="btn small" data-act="dealEnter">Enter code</button>' + cancel)
      : row('deal', `<b>${nm(dl.son)}</b> wants to sell you drugs. Meet at the blue spot, ${far(dl.p)}${dl.inBuyer ? '. You\'re there, waiting for them' : ''}`, cancel));
    if (isSon(p)) L2.push(row('drug', `Stash <b>${p.stash || 0}/${STASH_MAX}</b>${(p.stash || 0) >= STASH_MAX ? ' (full)' : ''}. Drugs only show on your map`, !dl && p.stash > 0 ? '<button class="btn small" data-act="dealPick">Sell</button>' : ''));
    if (S.potato && S.potato.holder === me.id) L2.push(row('potato', 'You have the hot potato: double points, extra pings', '<button class="btn small" data-act="dropPotato">Drop it</button>'));
  }
  if (S.settings.carol && S.phase === 'hunting') {
    const f = fenceUp(now);
    if (isCarol(p)) {
      const wait = (p.fenceReadyAt || 0) - now;
      L2.push(row('fence', f ? `Your fence is up: <b>${fmt(f.until - now)}</b> left` : wait > 0 ? `${FENCE_NAME} ready in <b>${fmt(wait)}</b>` : `${FENCE_NAME}: a ${S.settings.fenceM || 20} m safe zone around you for ${optLabel('fenceSec', S.settings.fenceSec || 60)}`, !f && wait <= 0 ? `<button class="btn small" data-act="fence">${FENCE_NAME}</button>` : ''));
    }
    if (f && !(isCarol(p) && f.by === me.id)) {
      const inside = myPos && inFence(myPos.p);
      L2.push(row('fence', p.role === 'seeker' ? `Carol's fence is up, ${far(f.p)}. No tags inside for <b>${fmt(f.until - now)}</b>` : inside && alive(p) ? `<b>You're inside Carol's fence.</b> You can't be tagged for ${fmt(f.until - now)}` : `Carol's fence is up, ${far(f.p)}. Get inside to be safe for ${fmt(f.until - now)}`));
    }
  }
  if (S.treasure) L2.push(row('treasure', p.role === 'hider' && alive(p) ? `Treasure chest, ${far(S.treasure.p)}: +${TREASURE_PTS}` : 'Treasure chest on the map. Hiders who grab it get +' + TREASURE_PTS));
  if (S.duel && (S.duel.a === me.id || S.duel.b === me.id) && !L_.duelSent[duelKey(S.duel)]) L2.push(row('duel', `Showdown vs ${nm(S.duel.a === me.id ? S.duel.b : S.duel.a)}: ${DUEL_NAMES[S.duel.game]}`, '<button class="btn small" data-act="duelOpen">Play</button>'));
  if (p.live && alive(p)) L2.push(row('wire', 'You are LIVE: seekers see where you are'));
  if (S.potato && !S.potato.holder && (p.role === 'seeker' || alive(p))) L2.push(row('potato', 'The hot potato is up for grabs'));
  if (S.sprint && S.sprint.p) L2.push(row('sprint', `Extraction open, ${far(S.sprint.p)}`));
  else if (S.sprint && p.role === 'hider' && alive(p)) L2.push(row('sprint', `Extraction opens in ${fmt(S.sprint.at - now)}`));
  return wrap(L2);
}
function goalCard(p) {
  const hunting = S.phase === 'hunting';
  const card = (cls, i, t, d) => `<div class="goal ${cls}">${ic(i)}<div><b>${t}</b><span>${d}</span></div></div>`;
  if (p.role === 'hider' && p.extracted) return card('out', 'sprint', 'Escaped', 'You made it out. Watch the rest of the round.');
  if (p.role === 'hider' && p.caughtAt) return card('out', 'caught', 'Caught', S.jail ? 'Get to the jail and wait for a rescue.' : 'You are out this round. Watch how it plays out.');
  if (p.role === 'seeker') return card('seeker', 'eye', p.startRole === 'hider' ? seekWord() + ' · infected' : seekWord(), hunting ? 'Follow the pings on the map and tag the hiders.' : 'Stay put. The hunt starts when the timer hits zero.');
  if (isCarol(p)) return card('son', 'fence', 'Carol', `Tap <b>${FENCE_NAME}</b> to make a ${S.settings.fenceM || 20} m safe zone around you for ${optLabel('fenceSec', S.settings.fenceSec || 60)}. Nobody inside can be tagged.`);
  if (isSon(p)) return card('son', 'drug', "Carol's Son", `Grab the blue leaves only you can see, then meet other hiders to sell them: +${DEAL_PTS} a deal. Don't get busted by Carol's Husband.`);
  return card('', 'hide', 'Hider', hunting ? `Stay hidden inside the blue line. Your phone shows seekers your rough spot every ${optLabel('pingSec', S.settings.pingSec)}.` : 'Get inside the blue line and find a hiding spot before the seekers are released.');
}

function modeSeg() {
  return `<div class="seg mode-seg"><button class="${chatOpen ? '' : 'on'}" data-act="modeMap">${ic('pin')}Map</button><button class="${chatOpen ? 'on' : ''}" data-act="modeChat">${ic('chat')}Chat<b id="chat-n" class="pu-n" ${unreadTotal() && !chatOpen ? '' : 'hidden'}>${unreadTotal()}</b></button></div>`;
}
function renderPlaying() {
  const p = mine();
  if (!p) { setSheet(`<div class="sheet-h"><h2>Round in progress</h2></div><p class="note">You'll join as a seeker in a moment.</p>`); return; }
  const host = isHost();
  const hiders = Object.entries(S.players).filter(([, x]) => x.startRole === 'hider');
  const left = hiders.filter(([, x]) => !x.caughtAt && !x.extracted).length;
  const status = hiders.map(([, x]) => `<span class="chip ${x.caughtAt ? 'out' : ''}">${avatar(x, x.caughtAt ? 'out' : 'hider')}${esc(x.name)}</span>`).join('');
  // play screen stays small so the map shows: stats, TAG, and buttons that open power-ups and the rest
  const role = p.role === 'seeker' ? 'seeker' : 'hider';
  const inv = p.inv || {}, nPU = Object.keys(ITEM_INFO).filter((k) => ITEM_INFO[k].role === role && (inv[k] || 0) > 0).reduce((a, k) => a + inv[k], 0);
  const canPU = p.role === 'seeker' || alive(p);
  const tm = S.settings.tagMode || 'gps';
  const shop = shopHtml(), bal = (S.wallet || {})[me.id] || 0;
  const row = `<div class="play-row">
    ${shop ? `<button class="btn small shop-btn ${L_.showShop ? 'on' : ''}" data-act="toggleShop" aria-expanded="${!!L_.showShop}">${ic('shop')}Shop <span class="mono">${bal}</span></button>` : ''}
    <button class="btn small ghost" data-act="toggleMore" aria-expanded="${!!L_.showMore}">${L_.showMore ? 'Less' : 'More'}</button>
    ${canPU ? `<button class="btn small pu-btn ${L_.showPU ? 'on' : ''}" data-act="togglePU" aria-expanded="${!!L_.showPU}">${ic('bolt')}Power-ups${nPU ? ` <b class="pu-n">${nPU}</b>` : ''}</button>` : ''}
    </div>`;
  const tagBtn = p.role === 'seeker' ? `<button class="tag-btn" data-act="${tm === 'photo' ? 'snap' : 'tag'}" ${S.phase === 'hunting' && (myPos || tm !== 'gps') ? '' : 'disabled'}>${ic(tm === 'photo' ? 'camera' : 'tag')}${tm === 'photo' ? 'SNAP TAG' : 'TAG'}</button>
      <input type="file" id="snap-in" accept="image/*" capture="environment" hidden>` : '';
  setSheet(`<div class="play-compact">
    ${modeSeg()}
    <button class="last-up" id="last-up" data-act="modeChat" hidden></button>
    ${geoNote()}
    <div id="dyn"></div>
    ${tagBtn}
    ${L_.placingDecoy ? `<p class="hint" style="color:var(--blue);font-weight:700">Tap the map inside the zone to place your decoy.</p>` : ''}
    ${row}
    ${L_.showPU && canPU ? `<div class="pu-panel">${itemsHtml(role) || '<p class="hint" style="text-align:left;margin:0">No power-ups in this game.</p>'}</div>` : ''}
    ${L_.showShop && shop ? `<div class="pu-panel">${shop}</div>` : ''}
    ${L_.showMore ? `${p.role === 'hider' && alive(p) ? '<div class="big-actions"><button class="btn small" data-act="selfCaught">I got caught</button></div>' : ''}${goalCard(p)}${p.role === 'seeker' ? `<p class="hint">${TAG_HINT[tm](S.settings)}</p>` : ''}
    ${hiders.length ? `<div class="section"><div class="section-t">Hiders · ${left} left</div><div class="hiders-row">${status}</div></div>` : ''}
    ${host ? `<div class="big-actions"><button class="btn small ghost" data-act="ruleCatch">Rule a catch</button><button class="btn small ghost" data-act="endNow">End round</button></div>` : ''}` : ''}
  </div>  `, 'play');
  showLastUp();
  renderDynamicSheet();
}

function renderDynamicSheet() {
  const el = $('#dyn');
  if (!el || !S) return;
  const p = mine(); if (!p) return;
  const now = hostNow();
  if (p.role === 'seeker') {
    // closest known hider blip
    const latest = {};
    for (const x of L_.pings) if (x.p) latest[x.id] = x;
    let best = null;
    for (const [id, x] of Object.entries(latest)) {
      const pl = P(id); if (!pl || pl.caughtAt) continue;
      const d = myPos ? G.dist(myPos.p, x.p) : null;
      if (!best || (d !== null && d < best.d)) best = { id, d, t: x.t };
    }
    el.innerHTML = `<div class="stat-row" style="margin-bottom:12px">
      <div class="stat"><b>${best && best.d !== null ? G.fmtDist(best.d) : '—'}</b><span>${best ? 'to ' + nm(best.id) + "'s last ping" : 'no pings yet'}</span></div>
      <div class="stat"><b class="mono">${S.phase === 'hunting' ? fmt(pingMs() - ((now - S.huntStart) % pingMs())) : fmt(S.huntStart - now)}</b><span>${S.phase === 'hunting' ? 'until next ping' : 'until the hunt'}</span></div></div>${modeLines(p, now)}`;
  } else if (p.caughtAt) {
    el.innerHTML = p.extracted || S.jail ? modeLines(p, now) : '';
  } else {
    const z = currentZone(now);
    const ed = myPos && z ? G.edgeDistance(myPos.p, z) : null;
    el.innerHTML = `<div class="stat-row" style="margin-bottom:4px">
      <div class="stat"><b class="mono">${S.phase === 'hunting' ? fmt(pingMs() - ((now - S.huntStart) % pingMs())) : fmt(S.huntStart - now)}</b><span>${S.phase === 'hunting' ? 'until you ping' : 'to hide'}</span></div>
      <div class="stat ${ed !== null && ed < 0 ? 'alert' : ''}"><b>${ed === null ? '—' : ed >= 0 ? G.fmtDist(ed) : 'OUT'}</b><span>${ed === null || ed >= 0 ? 'to the zone edge' : 'of the zone!'}</span></div></div>${modeLines(p, now)}`;
  }
}

function renderEnded() {
  if (replay) {
    setSheet(`<div class="sheet-h"><h2>Replay · round ${S.round}</h2><button class="btn small" data-act="replayClose">Scores</button></div>
      <div class="replay"><button class="btn small" data-act="replayPlay" aria-label="${replay.playing ? 'Pause' : 'Play'}">${ic(replay.playing ? 'pause' : 'play')}</button><input type="range" min="0" max="1000" value="${Math.round(replay.pos * 1000)}" data-act="replaySeek" aria-label="Replay position"><span class="mono note" style="margin:0" id="rp-t"></span></div>
      <p class="note">Black paths are hiders, blue paths are seekers. X markers show where people got caught. Paths show up as each phone sends them in.</p>`, 'replay');
    return;
  }
  const r = S.results || {};
  const ids = Object.keys(S.players);
  const roundRank = ids.slice().sort((a, b) => (r[b]?.pts || 0) - (r[a]?.pts || 0));
  const totRank = ids.slice().sort((a, b) => (S.totals[b] || 0) - (S.totals[a] || 0));
  const survivors = ids.filter((id) => r[id]?.survived);
  const medal = ['🥇', '🥈', '🥉'];
  const line = (id, i, pts, meta, cls) => playerRow(id, `<span class="meta">${meta}</span><span class="pts">${pts}</span>`, cls, `<span class="rk">${medal[i] || i + 1}</span>`);
  setSheet(`
    <div class="result-hero ${survivors.length ? 'hiders' : ''}"><small>${S.endWhy === 'host' ? 'Ended by the host · ' : ''}Game over · Round ${S.round}</small><h2>${endHeadline()}</h2></div>
    <div class="section"><div class="section-t">Scoreboard</div><div class="lb">
      ${roundRank.map((id, i) => { const x = r[id] || {}; const meta = x.startRole === 'hider' ? (x.extracted ? 'escaped' : x.survived ? 'survived' : 'hid ' + fmt(x.survivedMs)) + (x.carol ? ' · Carol' : '') + (x.son ? ` · ${x.deals} deal${x.deals === 1 ? '' : 's'}${x.kingpin ? ' · Kingpin +' + KINGPIN_PTS : ''}` : '') : (x.catches ? x.catches + ' catch' + (x.catches > 1 ? 'es' : '') : 'seeker'); return line(id, i, '+' + (x.pts || 0), meta, roleCls(x.startRole)); }).join('')}
    </div></div>
    <div class="end-actions">
      <button class="btn big dark" data-act="replay">${ic('play')}Watch the replay</button>
      ${isHost() ? `<button class="btn primary big" data-act="again">Next round</button>` : `<button class="btn big" disabled>Host starts next round</button>`}
    </div>
    <button class="btn small ghost end-more" data-act="endMore" aria-expanded="${endMore}">${endMore ? 'Less' : 'Overall scores, shop and more'}</button>
    ${endMore ? `<div class="pu-panel"><div class="section"><div class="section-t">Overall</div><div class="lb">
      ${totRank.map((id, i) => line(id, i, S.totals[id] || 0, '', '')).join('')}
    </div></div>
    ${shopHtml()}
    <div class="big-actions"><button class="btn ghost" data-act="leave">Leave game</button></div></div>` : ''}
  `, 'ended');
}

// ---------------- replay ----------------
function startReplay() {
  replay = { pos: 0, playing: true, t0: S.roundStart, t1: S.endedAt || hostNow() };
  sheetCollapsed = false;
  renderEnded();
  renderReplay();
  const step = () => {
    if (!replay || !replay.playing) return;
    replay.pos = Math.min(1, replay.pos + 1 / (20 * 30)); // ~20 s for the whole round
    if (replay.pos >= 1) replay.playing = false;
    renderReplay();
    const sl = $('[data-act="replaySeek"]'); if (sl) sl.value = Math.round(replay.pos * 1000);
    if (replay.playing) setTimeout(step, 33); else renderEnded();
  };
  step();
}
function renderReplay() {
  if (!replay) return;
  layers.replay.clearLayers();
  const t = replay.t0 + (replay.t1 - replay.t0) * replay.pos;
  const bounds = [];
  for (const [id, pts] of Object.entries(L_.tracks)) {
    const pl = P(id); if (!pl || !pts.length) continue;
    const rr = (S.results && S.results[id] && S.results[id].startRole) || pl.startRole || pl.role;
    const col = ROLE_INK[rr] || ROLE_INK.hider;
    pts.forEach((x) => bounds.push([x[0], x[1]]));
    const past = pts.filter((x) => x[2] <= t);
    if (!past.length) continue; // not on the map yet at this point in the replay
    // only the last ~2 minutes of path, so the map shows where people are now, not every place they've been
    const recent = past.filter((x) => x[2] >= t - 120000);
    if (recent.length > 1) {
      const ll = recent.map((x) => [x[0], x[1]]);
      L.polyline(ll, { color: '#fff', weight: 7, opacity: .85, interactive: false }).addTo(layers.replay);
      L.polyline(ll, { color: col, weight: 4, opacity: .95, interactive: false }).addTo(layers.replay);
    }
    const cur = past[past.length - 1];
    // a caught player's dot goes away once they're caught (unless they keep moving, e.g. infected into a seeker)
    if (pl.caughtAt && cur[2] < t - 30000 && S.events.some((e) => e.k === 'catch' && e.who === id && e.t <= t)) continue;
    L.marker([cur[0], cur[1]], { icon: blipIcon(col, esc(pl.name), '', rr === 'seeker' ? 'seeker' : ''), interactive: false }).addTo(layers.replay);
  }
  for (const e of S.events) if (e.k === 'catch' && e.p && e.t <= t) L.marker(e.p, { icon: L.divIcon({ className: '', html: `<div class="map-pin small dark">${ic('caught')}</div>`, iconSize: [26, 26], iconAnchor: [13, 13] }), interactive: false }).addTo(layers.replay);
  if (!replay.fitted && bounds.length) { fitTo(bounds); replay.fitted = true; }
  const lbl = $('#rp-t'); if (lbl) lbl.textContent = fmt(t - replay.t0);
}

// ---------------- chat ----------------
// ---------------- chat: an iMessage-style inbox, threads, contacts and audio messages ----------------
// Conversations: 'all' (everyone), 'hider' / 'seeker' (your own team only), 'game' (round updates, read only)
// and 'dm:<player id>' (a private chat). Messages go out over the game's broadcast like everything else and
// each phone keeps only the ones meant for it.
// The live server caps one message at 256 KB, so longer clips go out in parts and are put back together on arrival
const AUDIO_MAX_S = 30, AUDIO_MAX_BYTES = 900000, AUDIO_MAX_B64 = 1300000, AUDIO_PART = 150000;
const audioParts = new Map(); // `${from}:${aid}` -> { parts: [], got, n, t }
function joinAudio(from, d) {
  const n = d.parts | 0, i = d.part | 0;
  if (typeof d.chunk !== 'string' || n < 1 || n > 12 || i < 0 || i >= n || d.chunk.length > AUDIO_PART + 1000) return null;
  const now = Date.now();
  for (const [k, v] of audioParts) if (now - v.t > 120e3) audioParts.delete(k); // drop clips whose parts never all came
  const key = from + ':' + String(d.aid).slice(0, 40);
  let a = audioParts.get(key);
  if (!a) { a = { parts: new Array(n), got: 0, n, t: now }; audioParts.set(key, a); }
  if (a.n !== n || a.parts[i] !== undefined) return null;
  a.parts[i] = d.chunk; a.got++;
  if (a.got < n) return null;
  audioParts.delete(key);
  return a.parts.join('');
}
const myTeam = () => (S && S.phase !== 'lobby' ? mine()?.role || null : null);
function convTitle(k) {
  if (k === 'all') return 'Everyone';
  if (k === 'hider') return 'Hiders';
  if (k === 'seeker') return 'Seekers';
  if (k === 'game') return 'Game updates';
  return P(k.slice(3))?.name || 'Someone';
}
function convKeys() {
  if (!S) return [];
  const team = myTeam();
  return ['all', ...(team ? [team] : []), ...(inGame() || chat.some((c) => c.conv === 'game') ? ['game'] : []),
    ...Object.keys(S.players).filter((id) => id !== me.id).map((id) => 'dm:' + id)];
}
function convAvatar(k) {
  if (k.startsWith('dm:')) return avatar(P(k.slice(3)));
  const icon = { all: 'people', hider: 'hide', seeker: 'eye', game: 'bolt' }[k];
  return `<span class="av im-gav ${k}">${ic(icon)}</span>`;
}
function convSub(k) {
  if (k.startsWith('dm:')) { const p = P(k.slice(3)); return p && S.phase !== 'lobby' && p.role ? (p.role === 'seeker' ? 'Seeker' : 'Hider') : 'Player'; }
  if (k === 'game') return 'Catches, pings and drops';
  const n = Object.values(S.players).filter((p) => k === 'all' || p.role === k).length;
  return `${n} ${n === 1 ? 'person' : 'people'}`;
}
const stripTags = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent || ''; };
const msgPreview = (c) => (c.sys ? stripTags(c.html) : c.audio ? 'Audio Message' : c.pin ? 'Pin: ' + c.text : c.text);
const imTime = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const secs = (x) => { x = Math.max(0, Math.round(x)); return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; };
function dataToUrl(d) {
  try {
    const i = d.indexOf(','), mime = d.slice(5, i).split(';')[0], bin = atob(d.slice(i + 1)), u = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
    return URL.createObjectURL(new Blob([u], { type: mime }));
  } catch { return null; }
}
function sendChat(conv, body) {
  if (!conv || conv === 'game') return;
  const to = conv.startsWith('dm:') ? conv.slice(3) : conv;
  // 'team' keeps older copies of the app from showing these in the wrong place
  const head = { to, team: to === 'all' ? 'all' : conv.startsWith('dm:') ? 'dm' : to };
  if (body.audio && body.audio.length > AUDIO_PART) {
    const { audio, ...rest } = body, n = Math.ceil(audio.length / AUDIO_PART), aid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    for (let i = 0; i < n; i++) setTimeout(() => send('chat', { ...rest, ...head, aid, part: i, parts: n, chunk: audio.slice(i * AUDIO_PART, (i + 1) * AUDIO_PART) }), i * 150);
  } else send('chat', { ...body, ...head });
  playSend(); buzz(15);
}
function openConv(k) {
  stopPlaying();
  chatOpen = true; chatCompose = false; chatConv = k; unreadBy[k] = 0;
  renderChat(); updateChatBadges(); setMapBtn();
}

function inboxRows() {
  const keys = convKeys(), order = new Map(keys.map((k, i) => [k, i]));
  const last = {};
  for (const c of chat) last[c.conv] = c;
  return keys.sort((a, b) => ((last[b]?.t || 0) - (last[a]?.t || 0)) || order.get(a) - order.get(b)).map((k) => {
    const c = last[k], un = (unreadBy[k] || 0) > 0;
    const who = c && !c.sys && c.from !== me.id && !k.startsWith('dm:') ? esc(c.name) + ': ' : '';
    return `<button class="im-conv" data-act="openConv" data-conv="${k}"><span class="im-dot ${un ? 'on' : ''}"></span>${convAvatar(k)}
      <span class="im-mid"><span class="im-top"><b>${esc(convTitle(k))}</b><span class="im-tm">${c ? imTime(c.t) : ''}${ic('chevR')}</span></span>
      <span class="im-prev">${c ? who + esc(msgPreview(c)) : esc(convSub(k))}</span></span></button>`;
  }).join('');
}
function audioBubble(c) {
  const bars = c.bars && c.bars.length ? c.bars : Array.from({ length: 26 }, (_, i) => 2 + ((i * 7 + c.cid * 3) % 6));
  return `<button class="im-aud" data-act="playAud" data-cid="${c.cid}" aria-label="Play audio message, ${Math.round(c.dur || 0)} seconds">
    <span class="pp">${ic('play', 'pl')}${ic('pause', 'pa')}</span><span class="wave">${bars.map((b) => `<i style="height:${4 + b * 2.4}px"></i>`).join('')}</span><span class="dur mono">${secs(c.dur || 0)}</span></button>`;
}
const JUMBO = /^(\p{Extended_Pictographic}(️|‍\p{Extended_Pictographic})*\s*){1,3}$/u;
function threadLog(k) {
  const msgs = chat.filter((c) => c.conv === k);
  if (!msgs.length) return `<div class="im-empty">${k === 'game' ? 'Catches, pings and drops show up here during a round.' : 'No messages yet. Say hi.'}</div>`;
  const group = !k.startsWith('dm:');
  let out = '', prev = null;
  msgs.forEach((c, i) => {
    const next = msgs[i + 1];
    if (!prev || c.t - prev.t > 15 * 60e3) out += `<div class="im-time"><b>Today</b> ${imTime(c.t)}</div>`;
    if (c.sys) { out += `<div class="im-sys ${c.cls || ''}">${c.icon && ICONS[c.icon] ? ic(c.icon) : ''}<span>${c.html}</span><small>${imTime(c.t)}</small></div>`; prev = c; return; }
    const mineM = c.from === me.id;
    const first = !prev || prev.sys || prev.from !== c.from || c.t - prev.t > 15 * 60e3;
    const lastR = !next || next.sys || next.from !== c.from || next.t - c.t > 15 * 60e3;
    if (group && !mineM && first) out += `<div class="im-name">${esc(c.name)}</div>`;
    const jumbo = !c.audio && !c.pin && JUMBO.test(c.text);
    out += `<div class="im-row ${mineM ? 'me' : 'them'} ${lastR ? 'tail' : ''} ${first ? 'first' : ''}">${group && !mineM ? `<span class="im-av">${lastR ? avatar(P(c.from)) : ''}</span>` : ''}<div class="im-b ${c.audio ? 'aud' : ''} ${c.pin ? 'pinb' : ''} ${jumbo ? 'jumbo' : ''}">${c.audio ? audioBubble(c) : c.pin ? pinBubble(c) : esc(c.text)}</div></div>`;
    prev = c;
  });
  if (prev && !prev.sys && prev.from === me.id) out += `<div class="im-dlv">Delivered</div>`;
  return out;
}
function composeRows(q = '') {
  q = q.trim().toLowerCase();
  return convKeys().filter((k) => k !== 'game' && (!q || convTitle(k).toLowerCase().includes(q))).map((k) =>
    `<button class="im-contact" data-act="openConv" data-conv="${k}">${convAvatar(k)}<span><b>${esc(convTitle(k))}</b><small>${esc(convSub(k))}</small></span></button>`).join('')
    || '<div class="im-empty">Nobody by that name in this game.</div>';
}
function filterContacts(q) { const el = $('#im-contacts'); if (el) el.innerHTML = composeRows(q); }

function renderChat() {
  if (!S) return;
  const game = inGame();
  if (chatConv && !convKeys().includes(chatConv)) chatConv = null; // e.g. you switched teams
  const screen = chatCompose ? 'compose' : chatConv || 'inbox';
  const key = `${game}|${screen}|${myTeam()}`;
  // already showing: refresh just the list or the messages, so typing and recording aren't interrupted
  if (sheetView === 'chatmode' && sheet.dataset.ck === key && $('.im')) {
    if (screen === 'inbox') { const l = $('#im-list'); if (l) l.innerHTML = inboxRows(); }
    else if (chatConv) {
      unreadBy[chatConv] = 0;
      const log = $('#chat-log');
      if (log) { const near = log.scrollHeight - log.scrollTop - log.clientHeight < 120; log.innerHTML = threadLog(chatConv); if (near) log.scrollTop = log.scrollHeight; }
      const bc = $('#im-back-n'); if (bc) { const n = unreadTotal(chatConv); bc.textContent = n || ''; }
    }
    updateChatBadges();
    return;
  }
  sheet.dataset.ck = key;
  const top = game ? modeSeg() : '';
  let body;
  if (chatCompose) {
    body = `<div class="im-nav"><span></span><b class="im-ttl">New Message</b><button class="im-link right" data-act="composeCancel">Cancel</button></div>
      <label class="im-to"><span>To:</span><input id="to-in" autocomplete="off" autocapitalize="words" spellcheck="false" aria-label="Who to message"></label>
      <div class="im-contacts" id="im-contacts">${composeRows()}</div>`;
  } else if (!chatConv) {
    body = `<div class="im-nav">${game ? '<span></span>' : '<button class="im-link" data-act="closeChat">Done</button>'}<span></span><button class="im-icon right" data-act="compose" aria-label="New message">${ic('compose')}</button></div>
      <h2 class="im-big">Messages</h2>
      <div class="im-list" id="im-list">${inboxRows()}</div>`;
  } else {
    unreadBy[chatConv] = 0;
    const n = unreadTotal(chatConv), ro = chatConv === 'game';
    body = `<div class="im-nav thread"><button class="im-link im-back" data-act="chatBack" aria-label="Back to messages">${ic('chevL')}<span id="im-back-n" class="im-back-n">${n || ''}</span></button>
      <div class="im-who">${convAvatar(chatConv)}<b>${esc(convTitle(chatConv))}</b><small>${esc(convSub(chatConv))}</small></div><span></span></div>
      <div class="im-log" id="chat-log">${threadLog(chatConv)}</div>
      ${ro ? '' : `<form class="im-bar" id="im-bar" data-act="chatSend">
        <div class="im-field"><input id="chat-in" maxlength="500" placeholder="Message" autocomplete="off" enterkeyhint="send" aria-label="Message ${esc(convTitle(chatConv))}">
          <button type="submit" class="im-send" aria-label="Send">${ic('arrowUp')}</button>
          <div class="im-rec" aria-live="polite"><i class="rdot"></i><span class="mono" id="rec-t">0:00</span><span class="slide">${ic('chevL')} Slide to cancel</span><span class="cx">Release to cancel</span></div></div>
        <button type="button" class="im-mic" id="im-mic" aria-label="Hold to record an audio message">${ic('mic')}</button>
      </form>`}`;
  }
  setSheet(`${top}<div class="im ${chatCompose ? 'compose' : chatConv ? 'in-thread' : 'inbox'}">${body}</div>`, 'chatmode');
  sheet.classList.add('chatmode');
  const log = $('#chat-log'); if (log) log.scrollTop = log.scrollHeight;
  updateChatBadges();
}

// audio messages: hold the mic, up to 30 s. Recorded as AAC where the phone can (plays everywhere), else Opus
const rec = { on: false, held: false, away: false, mr: null, stream: null, src: null, an: null, chunks: [], levels: [], t0: 0, timer: 0, conv: null, x0: 0, y0: 0 };
function setAudioSession(t) { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch {} }
async function recStart(conv) {
  if (rec.on) return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { rec.held = false; chatHint('This browser can\'t record audio messages.'); return; }
  Object.assign(rec, { on: true, conv, chunks: [], levels: [], mr: null });
  setAudioSession('play-and-record');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch { rec.on = false; rec.held = false; setAudioSession('playback'); chatHint('Allow the microphone to send audio messages.'); return; }
  if (!rec.held) { stream.getTracks().forEach((t) => t.stop()); rec.on = false; setAudioSession('playback'); chatHint('Microphone is on. Hold the mic to record, let go to send.'); return; } // let go while the permission prompt was up
  rec.stream = stream;
  const type = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
  try { rec.mr = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 }); }
  catch { rec.mr = new MediaRecorder(stream); }
  rec.mr.ondataavailable = (ev) => { if (ev.data && ev.data.size) rec.chunks.push(ev.data); };
  rec.mr.onstop = recDone;
  try { if (actx) { rec.src = actx.createMediaStreamSource(stream); rec.an = actx.createAnalyser(); rec.an.fftSize = 512; rec.src.connect(rec.an); } } catch {}
  rec.mr.start(250); rec.t0 = Date.now();
  rec.timer = setInterval(recTick, 100);
  $('#im-bar')?.classList.add('recording'); buzz(20);
}
function recTick() {
  const s = (Date.now() - rec.t0) / 1000;
  if (rec.an) {
    const a = new Uint8Array(rec.an.fftSize); rec.an.getByteTimeDomainData(a);
    let sum = 0; for (const v of a) { const x = (v - 128) / 128; sum += x * x; }
    rec.levels.push(Math.sqrt(sum / a.length));
  }
  const el = $('#rec-t'); if (el) el.textContent = secs(Math.floor(s));
  if (s >= AUDIO_MAX_S) recStop(false);
}
function recStop(cancel) {
  rec.held = false;
  if (!rec.on || !rec.mr) return; // still waiting on the permission prompt: recStart cleans up
  rec.cancel = cancel;
  clearInterval(rec.timer);
  try { if (rec.mr.state !== 'inactive') rec.mr.stop(); } catch { recDone(); }
}
function waveBars(levels, n = 26) {
  if (!levels.length) return [];
  const out = [];
  for (let i = 0; i < n; i++) { const a = Math.floor(i * levels.length / n), b = Math.max(a + 1, Math.floor((i + 1) * levels.length / n)); out.push(Math.max(...levels.slice(a, b))); }
  const top = Math.max(...out, 0.02);
  return out.map((v) => Math.max(1, Math.min(9, Math.round(v / top * 9))));
}
function recDone() {
  if (!rec.on) return;
  const dur = Math.min(AUDIO_MAX_S, (Date.now() - rec.t0) / 1000), { cancel, conv, levels } = rec;
  const mime = ((rec.mr && rec.mr.mimeType) || rec.chunks[0]?.type || 'audio/mp4').split(';')[0].trim().replace(/^video\//, 'audio/') || 'audio/mp4';
  const blob = new Blob(rec.chunks, { type: mime });
  rec.stream?.getTracks().forEach((t) => t.stop());
  try { rec.src?.disconnect(); } catch {}
  Object.assign(rec, { on: false, held: false, mr: null, stream: null, src: null, an: null, chunks: [] });
  setAudioSession('playback');
  const bar = $('#im-bar'); if (bar) { bar.classList.remove('recording', 'cancel'); const t = $('#rec-t'); if (t) t.textContent = '0:00'; }
  if (cancel) { buzz(10); return; }
  if (dur < 0.7 || !blob.size) { chatHint('Hold the mic to record, let go to send.'); return; }
  if (blob.size > AUDIO_MAX_BYTES) { chatHint('That audio message is too big to send. Try a shorter one.'); return; }
  const fr = new FileReader();
  fr.onload = () => { if (typeof fr.result === 'string') sendChat(conv, { audio: fr.result, dur: Math.round(dur * 10) / 10, bars: waveBars(levels) }); };
  fr.readAsDataURL(blob);
}
// a short note above the message bar (toasts go into Game updates during a round)
function chatHint(t) {
  const box = $('.im'); if (!box) { toast(t); return; }
  let h = $('#im-hint');
  if (!h) { h = document.createElement('div'); h.id = 'im-hint'; h.className = 'im-hint'; h.setAttribute('role', 'status'); box.appendChild(h); }
  h.textContent = t; h.classList.add('on');
  clearTimeout(h._t); h._t = setTimeout(() => h.classList.remove('on'), 2800);
}
let playing = null; // { cid, a }
function setAud(cid, p, on) {
  const el = document.querySelector(`.im-aud[data-cid="${cid}"]`); if (!el) return;
  el.classList.toggle('on', on);
  const bars = el.querySelectorAll('.wave i'), hit = Math.round(p * bars.length);
  bars.forEach((b, i) => b.classList.toggle('hit', i < hit));
}
function stopPlaying() {
  if (!playing) return;
  const { cid, a } = playing; playing = null;
  try { a.pause(); } catch {}
  setAud(cid, 0, false);
}
function playAudioMsg(cid) {
  const c = chat.find((x) => x.cid === cid); if (!c || !c.audio) return;
  if (playing && playing.cid === cid) { stopPlaying(); return; }
  stopPlaying();
  const a = new Audio(c.audio);
  playing = { cid, a };
  const tick = () => {
    if (!playing || playing.a !== a) return;
    const d = isFinite(a.duration) && a.duration > 0 ? a.duration : c.dur || 1;
    setAud(cid, Math.min(1, a.currentTime / d), true);
    if (!a.paused && !a.ended) requestAnimationFrame(tick);
  };
  a.onplay = tick; a.onended = () => { if (playing && playing.a === a) stopPlaying(); };
  a.play().catch(() => { if (playing && playing.a === a) stopPlaying(); chatHint('Couldn\'t play that audio message on this phone.'); });
  setAud(cid, 0, true);
}

// ---------------- map pins ----------------
// Anyone can drop an exact pin and send it to any players (a meetup spot, or bait). It goes out over the game's
// broadcast like chat, each phone keeps only the pins sent to it, and a pin stays until whoever dropped it removes it
// (or the game ends). Recipients can hide one from their own map.
const PIN_NOTE = 40;
function cleanPin(d, from) {
  const p = Array.isArray(d.p) && d.p.length === 2 && d.p.every(Number.isFinite) && Math.abs(d.p[0]) <= 90 && Math.abs(d.p[1]) <= 180 ? [d.p[0], d.p[1]] : null;
  const id = String(d.id || '').slice(0, 40);
  const to = Array.isArray(d.to) ? [...new Set(d.to.map(String))].filter((x) => x !== from).slice(0, 60) : [];
  if (!p || !id || !to.length) return null;
  return { id, from, p, note: String(d.note || '').replace(/\s+/g, ' ').trim().slice(0, PIN_NOTE), to, all: !!d.all, t: Date.now() };
}
const pinWire = (pn) => ({ id: pn.id, p: pn.p, note: pn.note, to: pn.to, all: pn.all });
function setPinMode(on) {
  placingPin = !!on;
  const b = $('#btn-pin'); if (b) { b.classList.toggle('on', placingPin); b.setAttribute('aria-pressed', String(placingPin)); }
  document.body.classList.toggle('placing-pin', placingPin);
}
function startPinMode() {
  if (!S) return;
  if (placingPin) { setPinMode(false); toast('Pin cancelled'); return; }
  if (replay) { toast('Close the replay to drop a pin'); return; }
  if (Object.keys(S.players).length < 2) { toast('Nobody else is in the game yet'); return; }
  if (chatOpen) { stopPlaying(); chatOpen = false; chatCompose = false; renderSheet(); updateChatBadges(); setMapBtn(); }
  if (S.phase === 'lobby' && !mapView) setMapView(true);
  L_.placingDecoy = false;
  setPinMode(true);
  toast('Tap the map where you want the pin', '', 'pin');
}
function renderPins() {
  layers.pins.clearLayers();
  if (!S) return;
  for (const pn of pins.values()) {
    if (hiddenPins.has(pn.id)) continue;
    const pl = P(pn.from), mineP = pn.from === me.id;
    const col = pl?.color || '#007aff';
    const label = (mineP ? 'Your pin' : esc(pl?.name || 'Someone')) + (pn.note ? `<small>${esc(pn.note)}</small>` : '');
    L.marker(pn.p, {
      icon: L.divIcon({ className: '', iconSize: [30, 40], iconAnchor: [15, 38],
        html: `<div class="upin" data-pin="${esc(pn.id)}" style="--pc:${col}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s-8-7-8-13a8 8 0 0 1 16 0c0 6-8 13-8 13z"/><circle cx="12" cy="9" r="3"/></svg><div class="lbl">${label}</div></div>` }),
      zIndexOffset: 900, title: 'Pin' + (pn.note ? ': ' + pn.note : ''),
    }).on('click', () => pinInfoModal(pn.id)).addTo(layers.pins);
  }
}
function pinBubble(c) {
  const live = pins.has(c.pin) || hiddenPins.has(c.pin);
  return `<button class="im-pin" data-act="showPin" data-pin="${esc(c.pin)}">${ic('pin')}<span><b>${esc(c.text)}</b><small>${live ? 'Show on map' : 'Pin removed'}</small></span></button>`;
}
function showPin(id) {
  const pn = pins.get(id);
  if (!pn) { toast(hiddenPins.has(id) ? 'You hid that pin.' : 'That pin was removed.'); return; }
  if (chatOpen) { stopPlaying(); chatOpen = false; chatCompose = false; renderSheet(); updateChatBadges(); setMapBtn(); }
  if (S && S.phase === 'lobby' && !mapView) mapView = true, renderSheet(), setMapBtn();
  requestAnimationFrame(() => {
    map.setView(pn.p, Math.max(map.getZoom(), 18));
    setTimeout(() => { const el = document.querySelector(`.upin[data-pin="${CSS.escape(id)}"]`); if (el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } }, 350);
  });
}
function pinInfoModal(id) {
  const pn = pins.get(id); if (!pn) return;
  const mineP = pn.from === me.id;
  const away = myPos ? G.fmtDist(G.dist(myPos.p, pn.p)) + ' from you' : '';
  const toNames = pn.all ? 'everyone' : pn.to.map((x) => P(x)?.name || 'someone').join(', ');
  modal(`<h3>${ic('pin')} ${mineP ? 'Your pin' : esc(P(pn.from)?.name || 'Someone') + "'s pin"}</h3>
    ${pn.note ? `<p class="pin-note">"${esc(pn.note)}"</p>` : ''}
    <p>${[away, mineP ? 'Sent to ' + esc(toNames) : (pn.all ? 'Sent to everyone' : 'Sent to you' + (pn.to.length > 1 ? ' and ' + (pn.to.length - 1) + ' more' : ''))].filter(Boolean).join(' · ')}</p>
    <div class="stack">
      <button class="btn" id="pin-center">${ic('pin')}Center the map on it</button>
      ${mineP ? `<button class="btn danger" id="pin-del">Remove for everyone</button>` : `<button class="btn" id="pin-hide">Hide from my map</button>`}
      <button class="btn ghost" data-act="closeModal">Close</button>
    </div>`);
  $('#pin-center').onclick = () => { closeModal(); showPin(id); };
  const del = $('#pin-del'); if (del) del.onclick = () => { closeModal(); send('pinDel', { id }); toast('Pin removed', '', 'pin'); };
  const hide = $('#pin-hide'); if (hide) hide.onclick = () => { closeModal(); hiddenPins.add(id); pins.delete(id); renderPins(); if (chatOpen) renderChat(); toast('Pin hidden from your map', '', 'pin'); };
}
function pinSendModal(ll) {
  if (!S) return;
  const others = Object.entries(S.players).filter(([id]) => id !== me.id);
  if (!others.length) { toast('Nobody else is in the game yet'); return; }
  const teams = S.phase !== 'lobby';
  const roleOf = (x) => (teams ? (x.role === 'seeker' ? 'Seeker' : 'Hider') : 'Player');
  const away = myPos ? G.fmtDist(G.dist(myPos.p, ll)) + ' from you' : 'Exact spot';
  modal(`<h3>${ic('pin')} Send a pin</h3>
    <p>${away}. Only the players you pick see it.</p>
    <input id="pin-note" class="pin-in" maxlength="${PIN_NOTE}" placeholder="Add a note (optional), like &quot;meet here&quot;" autocomplete="off">
    <div class="pin-quick seg"><button type="button" data-pq="all">Everyone</button>${teams ? '<button type="button" data-pq="hider">Hiders</button><button type="button" data-pq="seeker">Seekers</button>' : ''}<button type="button" data-pq="none">None</button></div>
    <div class="pin-to">${others.map(([id, x]) => `<label class="pin-to-row"><input type="checkbox" value="${esc(id)}" data-role="${x.role === 'seeker' ? 'seeker' : 'hider'}">${avatar(x)}<span><b>${esc(x.name)}</b><small>${roleOf(x)}${peers.has(id) ? '' : ' · offline'}</small></span><i class="pin-chk"></i></label>`).join('')}</div>
    <p id="pin-err" class="err" hidden>Pick at least one player.</p>
    <div class="stack"><button class="btn primary big" id="pin-send">Send pin</button><button class="btn ghost" data-act="closeModal">Cancel</button></div>`);
  const boxes = [...document.querySelectorAll('.pin-to input')];
  const sync = () => { const n = boxes.filter((b) => b.checked).length; $('#pin-send').textContent = n ? `Send pin to ${n === boxes.length ? 'everyone' : n === 1 ? P(boxes.find((b) => b.checked).value)?.name || '1 player' : n + ' players'}` : 'Send pin'; if (n) $('#pin-err').hidden = true; };
  boxes.forEach((b) => b.addEventListener('change', sync));
  document.querySelectorAll('.pin-quick [data-pq]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.pq;
    boxes.forEach((x) => { x.checked = k === 'all' || x.dataset.role === k; });
    sync();
  }));
  $('#pin-send').onclick = () => {
    const to = boxes.filter((b) => b.checked).map((b) => b.value);
    if (!to.length) { $('#pin-err').hidden = false; return; }
    const note = $('#pin-note').value;
    const id = me.id.slice(0, 12) + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    closeModal();
    send('pin', { id, p: [+ll[0].toFixed(7), +ll[1].toFixed(7)], note, to, all: to.length === boxes.length && boxes.length > 1 });
    playSend(); buzz(15);
    toast(`Pin sent to ${to.length === boxes.length ? 'everyone' : to.length === 1 ? esc(P(to[0])?.name || '1 player') : to.length + ' players'}`, '', 'pin');
  };
}
$('#btn-pin').addEventListener('click', () => { unlockAudio(); startPinMode(); });
document.addEventListener('click', (e) => { const b = e.target.closest('[data-pin-go]'); if (b) { e.stopPropagation(); b.closest('.toast')?.remove(); showPin(b.dataset.pinGo); } });

// ---------------- modal ----------------
function modal(html) {
  const m = $('#modal');
  $('.modal-card', m).innerHTML = html;
  m.hidden = false;
}
function closeModal() { $('#modal').hidden = true; }
$('#modal').addEventListener('click', (e) => {
  const pv = e.target.closest('[data-pref] [data-v]');
  if (pv) { const box = pv.parentElement; setPref(box.dataset.pref, pv.dataset.v); for (const b of box.children) b.classList.toggle('on', b === pv); return; }
  if (e.target.closest('[data-act="setFilm"]')) { closeModal(); $('#btn-film').click(); return; }
  if (e.target.closest('[data-act="setKey"]')) { closeModal(); showMapKey(); return; }
  if (e.target.closest('[data-act="setPass"]')) { passModal(); return; }
  if (e.target.closest('[data-act="setPwAdd"]')) { pwAddModal(); return; }
  const cp = e.target.closest('[data-act="copyUser"], [data-act="copyPw"]');
  if (cp) { const t = cp.dataset.act === 'copyPw' ? pwSaved() : acctUser(); if (t != null) copyText(t).then((ok) => { cp.textContent = ok ? 'Copied' : 'Hold to copy'; setTimeout(() => { cp.textContent = 'Copy'; }, 1500); }); return; }
  if (e.target.closest('[data-act="setBack"]')) { settingsModal(); return; }
  if (e.target.id === 'modal' || e.target.closest('[data-act="closeModal"]')) closeModal(); else if (e.target.closest('[data-act="allowGeo"]')) retryGeo(true);
});
function pwAddModal() {
  if (!acct || !authClient) return;
  modal(`<h3>Show your password</h3>
    <p>This phone signed in before it could keep a copy. Type your password once and it will show in Settings from now on.</p>
    <form id="pwa-form" class="acct-form">
      <input type="text" autocomplete="username" value="${esc(acctUser())}" hidden>
      <input id="pwa-pw" type="text" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="Your password" required>
      <p id="pwa-err" class="err" hidden></p>
      <button class="btn primary big" type="submit" style="width:100%">Save on this phone</button>
    </form>
    <button class="btn ghost" data-act="setPass" style="width:100%">Forgot it? Set a new password</button>
    <button class="btn ghost" data-act="setBack" style="width:100%">Back to settings</button>`);
  $('#pwa-form').onsubmit = async (e) => {
    e.preventDefault();
    const err = $('#pwa-err'), btn = $('#pwa-form button[type=submit]'), pw = $('#pwa-pw').value;
    const show = (t) => { err.textContent = t; err.hidden = !t; };
    btn.disabled = true; show('');
    try {
      const chk = await authClient.auth.signInWithPassword({ email: acct.user.email || acctEmail(acctUser()), password: pw });
      if (chk.error) { btn.disabled = false; show("That isn't your password. Forgot it? Set a new one below."); return; }
    } catch { btn.disabled = false; show('No connection. Try again.'); return; }
    pwKeep(acctUser(), pw); settingsModal();
  };
  $('#pwa-pw').focus();
}
function passModal() {
  if (!acct || !authClient) return;
  modal(`<h3>${pwSaved() != null ? 'Change password' : 'Set a new password'}</h3>
    <p>Signed in as <b>${esc(acctUser())}</b>. You don't need your old password.</p>
    <form id="pw-form" class="acct-form">
      <input type="text" autocomplete="username" value="${esc(acctUser())}" hidden>
      <input id="pw-new" type="text" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="New password (6+ characters)" minlength="6" required>
      <input id="pw-new2" type="text" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="New password again" minlength="6" required>
      <p id="pw-err" class="err" hidden></p>
      <button class="btn primary big" type="submit" style="width:100%">Save new password</button>
    </form>
    <button class="btn ghost" data-act="setBack" style="width:100%">Back to settings</button>`);
  $('#pw-form').onsubmit = async (e) => {
    e.preventDefault();
    const err = $('#pw-err'), btn = $('#pw-form button[type=submit]');
    const show = (t) => { err.textContent = t; err.hidden = !t; };
    const nw = $('#pw-new').value;
    if (nw.length < 6) { show('Use at least 6 characters.'); return; }
    if (nw !== $('#pw-new2').value) { show("The new passwords don't match."); return; }
    btn.disabled = true; show('');
    try {
      const r = await authClient.auth.updateUser({ password: nw });
      if (r.error) { btn.disabled = false; show(/different from the old/i.test(r.error.message) ? "That's already your password." : r.error.message || 'Could not change it. Try again.'); return; }
    } catch { btn.disabled = false; show('No connection. Try again.'); return; }
    pwKeep(acctUser(), nw);
    settingsModal(); toast('Password saved. Tap Copy to copy it.', 'good', 'check');
  };
  $('#pw-new').focus();
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch {}
  try { const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch { return false; }
}
$('#modal').addEventListener('change', (e) => { const t = e.target; if (t.matches('input[type=checkbox][data-pref]')) setPref(t.dataset.pref, t.checked); });

function inviteUrl() { return location.origin + location.pathname + '?room=' + S.code; }

// ---------------- input handling ----------------
sheet.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'INPUT' || el.tagName === 'FORM') return;
  act(el.dataset.act, el);
});
sheet.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.act === 'radius' && zoneDraft) { zoneDraft.r = +el.value; drawDraft(); const n = el.parentElement.querySelector('.note'); const lbl = sheet.querySelector('.row .note'); if (lbl) lbl.textContent = 'Radius ' + G.fmtDist(zoneDraft.r); }
  if (el.dataset.act === 'replaySeek' && replay) { replay.pos = +el.value / 1000; replay.playing = false; renderReplay(); }
});
sheet.addEventListener('change', (e) => {
  const el = e.target;
  const key = el.dataset.set;
  if (!key || !isHost()) return;
  const val = el.type === 'checkbox' ? el.checked : isNaN(+el.value) ? el.value : +el.value;
  hostApply((s) => {
    s.settings[key] = val;
    if (key === 'infection' && val) s.settings.jail = false; // caught players can't both join the seekers and sit in jail
    if (key === 'jail' && val) s.settings.infection = false;
  });
});
sheet.addEventListener('submit', (e) => {
  e.preventDefault();
  const inp = $('#chat-in');
  if (!inp || !chatConv) return;
  const text = inp.value.trim();
  if (!text) return;
  sendChat(chatConv, { text });
  inp.value = ''; $('#im-bar')?.classList.remove('typing');
  inp.blur(); // sending closes the keyboard; tap the field to type again
});
sheet.addEventListener('input', (e) => {
  if (e.target.id === 'chat-in') $('#im-bar')?.classList.toggle('typing', !!e.target.value.trim());
  if (e.target.id === 'to-in') filterContacts(e.target.value);
});
// hold the mic to record, let go to send, slide away to cancel
sheet.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('#im-mic'); if (!b || !chatConv) return;
  e.preventDefault();
  try { b.setPointerCapture(e.pointerId); } catch {}
  rec.x0 = e.clientX; rec.y0 = e.clientY; rec.away = false; rec.held = true;
  unlockAudio();
  recStart(chatConv);
});
sheet.addEventListener('pointermove', (e) => {
  if (!rec.held) return;
  const away = rec.x0 - e.clientX > 90 || rec.y0 - e.clientY > 90;
  if (away !== rec.away) { rec.away = away; $('#im-bar')?.classList.toggle('cancel', away); }
});
window.addEventListener('pointerup', () => { if (rec.held) recStop(rec.away); });
window.addEventListener('pointercancel', () => { if (rec.held) recStop(rec.away); }); // iPhones can cancel a long hold: still send unless they slid away
sheet.addEventListener('contextmenu', (e) => { if (e.target.closest('#im-mic')) e.preventDefault(); });

function act(a, el) {
  const p = mine();
  if (/^(togglePU|toggleMore|toggleShop|endMore)$/.test(a)) sheetEnter();
  switch (a) {
    case 'toggleSheet': sheetCollapsed = !sheetCollapsed; sheet.classList.toggle('collapsed', sheetCollapsed); { const g = $('.grab-t', sheet); if (g) g.textContent = sheetCollapsed ? 'Show panel ▴' : 'See more map ▾'; } document.documentElement.style.setProperty('--sheet-h', (window.innerWidth < 720 ? sheet.offsetHeight : 0) + 'px'); break;
    case 'allowGeo': retryGeo(true); break;
    case 'togglePlayers': playersOpen = !playersOpen; renderSheet(); break;
    case 'toggleRules': if (isHost()) { rulesOpen = !rulesOpen; renderSheet(); } break;
    case 'toggleExtras': moreOpen = !moreOpen; sheetEnter(); renderSheet(); break;
    case 'modeInfo': modeInfoModal(); break;
    case 'core': { const k = el.dataset.k; if (isHost()) hostApply((st) => { st.settings.infection = k === 'infection'; st.settings.jail = k === 'jail'; st.settings.fugitive = k === 'fugitive'; }); break; }
    case 'togglePU': L_.showPU = !L_.showPU; if (L_.showPU) L_.showMore = L_.showShop = false; renderSheet(); break;
    case 'toggleMore': L_.showMore = !L_.showMore; if (L_.showMore) L_.showPU = L_.showShop = false; renderSheet(); break;
    case 'endMore': endMore = !endMore; renderSheet(); break;
    case 'modeMap': stopPlaying(); chatOpen = false; chatCompose = false; renderSheet(); updateChatBadges(); break;
    case 'modeChat': chatOpen = true; chatCompose = false; if (el.dataset.conv) openConv(el.dataset.conv); else renderSheet(); break;
    case 'openConv': openConv(el.dataset.conv); break;
    case 'showPin': showPin(el.dataset.pin); break;
    case 'chatBack': stopPlaying(); chatConv = null; chatCompose = false; renderChat(); break;
    case 'compose': chatCompose = true; renderChat(); setTimeout(() => $('#to-in')?.focus(), 50); break;
    case 'composeCancel': chatCompose = false; renderChat(); break;
    case 'playAud': playAudioMsg(+el.dataset.cid); break;
    case 'leave': if (!S || S.phase === 'lobby' || S.phase === 'ended' || confirm('Leave this game?')) leave(); break;
    case 'share': {
      const url = inviteUrl();
      if (navigator.share) navigator.share({ title: 'Ghostline', text: `Join my Ghostline game. Code ${S.code}`, url }).catch(() => {});
      else navigator.clipboard?.writeText(url).then(() => toast('Invite link copied', 'good', 'check'), () => toast(url));
      break;
    }
    case 'qr': {
      modal(`<h3>Scan to join ${esc(S.code)}</h3><div class="qr" id="qr"></div><button class="btn dark" data-act="closeModal" style="width:100%">Done</button>`);
      try { const q = qrcode(0, 'M'); q.addData(inviteUrl()); q.make(); $('#qr').innerHTML = q.createSvgTag({ cellSize: 6, margin: 0, scalable: true }); } catch { $('#qr').textContent = inviteUrl(); }
      break;
    }
    case 'kick': if (isHost() && confirm('Remove ' + P(el.dataset.id)?.name + '?')) hostApply((s) => { delete s.players[el.dataset.id]; s.kicked.push(el.dataset.id); }); break;
    case 'zoneHere': if (myPos) { mapView = true; hostApply((s) => { s.zone = { type: 'circle', c: myPos.p, r: 300 }; }); setMapBtn(); requestAnimationFrame(() => fitZone(S.zone)); } break;
    case 'drawCircle': zoneDraft = { type: 'circle', c: null, r: 300 }; toast('Tap the map to set the center'); setMapView(true); break;
    case 'drawPoly': zoneDraft = { type: 'poly', pts: [] }; toast('Tap the map to add corners'); setMapView(true); break;
    case 'openMap': setMapView(true); break;
    case 'mapDone': setMapView(false); break;
    case 'zoneUndo': zoneDraft.pts.pop(); drawDraft(); renderSheet(); break;
    case 'zoneCancel': zoneDraft = null; drawDraft(); renderSheet(); break;
    case 'zoneSave': {
      const z = zoneDraft.type === 'circle' ? { type: 'circle', c: zoneDraft.c, r: zoneDraft.r } : { type: 'poly', pts: zoneDraft.pts.slice() };
      zoneDraft = null; drawDraft();
      hostApply((s) => { s.zone = z; });
      fitZone(z);
      break;
    }
    case 'start': startRound(); break;
    case 'pick': if (isHost()) hostApply((s) => {
      const kind = pickKind(s), id = el.dataset.id;
      const cur = s.picks && s.picks.kind === kind ? s.picks.ids.filter((x) => s.players[x]) : [];
      const ids = kind === 'run' ? (cur.includes(id) ? [] : [id]) : cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      s.picks = { kind, ids };
    }); break;
    case 'again': hostApply((s) => { s.phase = 'lobby'; s.events = []; s.results = null; for (const x of Object.values(s.players)) { x.role = 'hider'; x.caughtAt = null; x.inv = {}; x.fx = {}; x.extracted = null; x.mission = null; } s.drops = []; s.flags = []; s.jail = null; s.potato = null; s.sprint = null; s.treasure = null; s.wire = null; s.duel = null; for (const x of Object.values(s.players)) x.live = false; }); break;
    case 'endNow': if (confirm('End this round now?')) hostApply((s) => endRound(s, 'host')); break;
    case 'duelOpen': openDuel(); break;
    case 'dealPick': dealPickModal(false); break;
    case 'fence': if (!myPos) { toast('No location yet. Wait for GPS.', '', 'fence'); break; } send('fence', { p: myPos.p }); break;
    case 'dealShow': dealCodeModal(); break;
    case 'dealEnter': dealEnterModal(); break;
    case 'dealCancel': { const d = myDeal(); if (d) send('dealCancel', { id: d.id }); break; }
    case 'dropPotato': if (myPos && S.potato && S.potato.holder === me.id) { send('potatoDrop', { p: myPos.p, acc: myPos.acc }); toast('You dropped the hot potato.', 'hider', 'potato'); } break;
    case 'snap': { const fi = $('#snap-in'); if (fi) { fi.value = ''; fi.click(); } break; }
    case 'ruleCatch': {
      const hs = Object.entries(S.players).filter(([, x]) => x.role === 'hider' && !x.caughtAt);
      modal(`<h3>Rule a catch</h3><p>Who got caught?</p><div class="stack">${hs.map(([id, x]) => `<button class="btn" data-act2="ruleWho" data-id="${id}">${avatar(x, roleCls(x.role))}${esc(x.name)}</button>`).join('') || '<p>No hiders left.</p>'}<button class="btn ghost" data-act="closeModal">Cancel</button></div>`);
      break;
    }
    case 'tag': {
      if (S.phase !== 'hunting') return;
      const butter = ((p.fx || {}).butterUntil || 0) - hostNow();
      if (butter > 0) { toast(`Butterfingers! You can't tag for ${Math.ceil(butter / 1000)} s.`, 'seeker', 'butter'); return; }
      if ((S.settings.tagMode || 'gps') !== 'gps') { pickTarget((target) => sendTagReq(target, null)); return; }
      if (!myPos) return;
      if (Date.now() < L_.tagCooldown) { toast('Tag recharging…'); return; }
      L_.tagCooldown = Date.now() + 3000;
      send('tag', { p: myPos.p, acc: myPos.acc });
      buzz(40);
      if (myPos.acc > GPS_POOR) toast(`Weak GPS (±${myPos.acc} m): close tags may not count.`, 'seeker', 'alert');
      toast(`TAG sent (${S.settings.tagRadiusM} m).`, 'seeker', 'tag');
      break;
    }
    case 'item': {
      const item = el.dataset.item;
      if (!ITEM_INFO[item] || (((p.inv && p.inv[item]) || 0) < 1 && !(item === 'decoy' && L_.placingDecoy))) return;
      if (item === 'decoy') { L_.placingDecoy = !L_.placingDecoy; renderSheet(); if (L_.placingDecoy) toast('Tap the map inside the zone to place your decoy', 'hider', 'decoy'); return; }
      if (item === 'jammer') { if (L_.jamArmed) return; L_.jamArmed = true; send('useItem', { item }); toast('Jammer armed. Your next ping is blocked.', 'hider', 'jammer'); }
      if (item === 'swarm') { if (L_.swarmArmed) return; L_.swarmArmed = true; send('useItem', { item }); toast('Swarm armed. Your next ping shows 4 spots.', 'hider', 'swarm'); }
      if (ITEM_INFO[item].aim) { L_.aimPick = L_.aimPick === item ? null : item; renderSheet(); return; } // pick who first
      if (['sonar', 'ghost', 'shield', 'blackout', 'xray', 'tracker', 'cloak', 'peek', 'trail', 'lockdown'].includes(item) || SABOTAGE_DIRECT.includes(item)) send('useItem', { item });
      if (item === 'radar') { send('useItem', { item }); toast('Radar sweep. Every hider pings now.', 'seeker', 'radar'); }
      fx(item, ITEM_INFO[item].name, ITEM_INFO[item].role === 'seeker' ? 'blue' : '');
      setTimeout(renderSheet, 50);
      break;
    }
    case 'buy': send('buy', { k: el.dataset.k, opt: el.dataset.opt }); break;
    case 'toggleShop':
      if (inGame()) { L_.showShop = !L_.showShop; shopOpen = L_.showShop; if (L_.showShop) L_.showPU = L_.showMore = false; }
      else shopOpen = !shopOpen;
      renderSheet(); break;
    case 'spotTarget': { const item = L_.aimPick; L_.aimPick = null; if (!item) return; send('useItem', { item, target: el.dataset.id }); fx(item, ITEM_INFO[item].name, ITEM_INFO[item].role === 'seeker' ? 'blue' : ''); setTimeout(renderSheet, 50); break; }
    case 'spotCancel': L_.aimPick = null; renderSheet(); break;
    case 'selfCaught': {
      const seekers = Object.entries(S.players).filter(([, x]) => x.role === 'seeker');
      modal(`<h3>Who caught you?</h3><p>Be honest. It gives them the points.</p><div class="stack">${seekers.map(([id, x]) => `<button class="btn" data-act2="caughtBy" data-id="${id}">${avatar(x, roleCls(x.role))}${esc(x.name)}</button>`).join('')}<button class="btn ghost" data-act="closeModal">Never mind</button></div>`);
      break;
    }
    case 'replay': startReplay(); break;
    case 'replayClose': if (replay) { replay.playing = false; replay = null; layers.replay.clearLayers(); renderEnded(); } break;
    case 'replayPlay': if (replay) { if (replay.playing) { replay.playing = false; renderEnded(); } else { if (replay.pos >= 1) replay.pos = 0; startReplayLoop(); } } break;
    case 'closeChat': stopPlaying(); chatOpen = false; chatCompose = false; renderSheet(); setMapBtn(); updateChatBadges(); break;
  }
}
function startReplayLoop() {
  replay.playing = true; renderEnded();
  const step = () => {
    if (!replay || !replay.playing) return;
    replay.pos = Math.min(1, replay.pos + 1 / 600);
    if (replay.pos >= 1) replay.playing = false;
    renderReplay();
    const sl = $('[data-act="replaySeek"]'); if (sl) sl.value = Math.round(replay.pos * 1000);
    if (replay.playing) setTimeout(step, 33); else renderEnded();
  };
  step();
}
$('#modal').addEventListener('click', (e) => {
  const b = e.target.closest('[data-act2]');
  if (!b) return;
  const a = b.dataset.act2, d = b.dataset;
  closeModal();
  if (a === 'caughtBy') send('caught', { who: me.id, by: d.id, how: 'self', p: myPos?.p || null });
  if (a === 'pick' && pickCb) { const f = pickCb; pickCb = null; f(d.id); }
  if (a === 'ruleWho') {
    const ss = Object.entries(S.players).filter(([, x]) => x.role === 'seeker');
    modal(`<h3>Who caught ${nm(d.id)}?</h3><div class="stack">${ss.map(([id, x]) => `<button class="btn" data-act2="ruleBy" data-who="${d.id}" data-id="${id}">${avatar(x, roleCls(x.role))}${esc(x.name)}</button>`).join('')}<button class="btn ghost" data-act2="ruleBy" data-who="${d.id}" data-id="">Nobody / not sure</button></div>`);
  }
  if (a === 'ruleBy' || a === 'ruleYes') { send('caught', { who: d.who, by: d.id || null, how: 'host', p: null }); if (d.req) delete hostPending[d.req]; nextHostRuling(); }
  if (a === 'ruleNo') { if (d.req) { hostPending[d.req] && (hostPending[d.req].status = 'done'); send('ruling', { reqId: d.req, by: d.by, target: d.who, counted: false }); } nextHostRuling(); }
  if (a === 'confirmYes') { const r = incoming[d.req]; if (r) { send('caught', { who: me.id, by: r.by, how: r.kind, p: myPos?.p || null }); delete incoming[d.req]; } nextIncoming(); }
  if (a === 'confirmNo') { const r = incoming[d.req]; if (r) { send('tagDenied', { reqId: d.req, by: r.by, target: me.id }); delete incoming[d.req]; } nextIncoming(); }
});

// ---------- honor and photo tags ----------
let pickCb = null;
const incoming = {};      // tag requests aimed at me, waiting for my answer
const hostPending = {};   // host: open tag requests that may need a ruling
const validImg = (u) => typeof u === 'string' && u.length < 400000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u);
function pickTarget(cb, title = 'Who did you tag?') {
  const latest = {};
  for (const x of L_.pings) if (x.p) latest[x.id] = x;
  const hs = Object.entries(S.players).filter(([, x]) => x.role === 'hider' && !x.caughtAt)
    .map(([id, x]) => ({ id, x, d: myPos && latest[id] ? G.dist(myPos.p, latest[id].p) : Infinity })).sort((a, b) => a.d - b.d);
  if (!hs.length) { toast('No hiders left to tag'); return; }
  pickCb = cb;
  modal(`<h3>${title}</h3><div class="stack">${hs.map(({ id, x, d }) => `<button class="btn" data-act2="pick" data-id="${id}">${avatar(x, 'hider')}${esc(x.name)}${isFinite(d) ? `<span class="sub">last ping ${G.fmtDist(d)}</span>` : ''}</button>`).join('')}<button class="btn ghost" data-act="closeModal">Cancel</button></div>`);
}
function sendTagReq(target, img) {
  if (Date.now() < L_.tagCooldown) { toast('Tag recharging…'); return; }
  L_.tagCooldown = Date.now() + 3000;
  const reqId = 'r' + Math.random().toString(36).slice(2, 9);
  send(img ? 'photoTag' : 'tagReq', { reqId, target, img: img || undefined });
  buzz(40);
  toast(`${img ? 'Photo' : 'Tag'} sent to <b>${nm(target)}</b>. Waiting…`, 'seeker', img ? 'camera' : 'tag');
}
async function shrinkImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const sc = Math.min(1, 560 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * sc)); c.height = Math.max(1, Math.round(img.height * sc));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.6);
  } finally { URL.revokeObjectURL(url); }
}
sheet.addEventListener('change', async (e) => {
  if (e.target.id !== 'snap-in' || !e.target.files || !e.target.files[0]) return;
  let img;
  try { img = await shrinkImage(e.target.files[0]); } catch { toast('Could not read that photo'); return; }
  pickTarget((target) => sendTagReq(target, img), 'Who is in the photo?');
});
function nextIncoming() {
  const r = Object.entries(incoming)[0];
  if (!r) return;
  const [reqId, q] = r;
  modal(`<h3>${q.kind === 'photo' ? `${nm(q.by)} snapped you?` : `${nm(q.by)} says they tagged you`}</h3>
    ${q.img ? `<img src="${q.img}" alt="Tag photo" style="width:100%;border-radius:12px;margin-bottom:10px">` : ''}
    <p>${q.kind === 'photo' ? 'Is this you? Be honest.' : 'Did they really get you? Be honest.'}</p>
    <div class="stack"><button class="btn danger" data-act2="confirmYes" data-req="${reqId}">${q.kind === 'photo' ? "Yes, that's me" : 'Yes, they got me'}</button><button class="btn" data-act2="confirmNo" data-req="${reqId}">${q.kind === 'photo' ? 'Not me' : 'No, they missed'}</button></div>`);
}
function nextHostRuling() {
  if (!isHost()) return;
  const r = Object.entries(hostPending).find(([, q]) => q.status === 'disputed' || q.status === 'timeout');
  if (!r) return;
  const [reqId, q] = r;
  q.status = 'shown';
  modal(`<h3>Your call, host</h3>
    ${q.img ? `<img src="${q.img}" alt="Tag photo" style="width:100%;border-radius:12px;margin-bottom:10px">` : ''}
    <p>${q.why === 'timeout' ? `${nm(q.target)} hasn't answered ${nm(q.by)}'s ${q.img ? 'photo' : 'tag'}.` : `${nm(q.target)} says ${nm(q.by)}'s ${q.img ? 'photo' : 'tag'} doesn't count.`} Does it count?</p>
    <div class="stack"><button class="btn danger" data-act2="ruleYes" data-req="${reqId}" data-who="${q.target}" data-id="${q.by}">Count it: ${nm(q.target)} is caught</button><button class="btn" data-act2="ruleNo" data-req="${reqId}" data-who="${q.target}" data-by="${q.by}">No catch</button></div>`);
}
function hostRulingsTick() {
  if (!isHost()) return;
  const now = Date.now();
  for (const q of Object.values(hostPending)) {
    if (q.status === 'open' && now - q.t > 45000) { q.status = 'timeout'; q.why = 'timeout'; }
    if (q.status !== 'done' && S.players[q.target]?.caughtAt) q.status = 'done';
  }
  if ($('#modal').hidden) nextHostRuling();
}

map.on('click', (e) => {
  if (Date.now() - markTapAt < 600) return; // that tap opened a map mark
  const ll = [e.latlng.lat, e.latlng.lng];
  if (chatOpen) return; // chat covers the controls, so a stray tap shouldn't drop a point
  if (zoneDraft && isHost() && S.phase === 'lobby') {
    if (!mapView) return;
    if (zoneDraft.type === 'circle') zoneDraft.c = ll; else zoneDraft.pts.push(ll);
    drawDraft(); renderSheet();
    return;
  }
  if (placingPin) { setPinMode(false); pinSendModal(ll); return; }
  if (L_.placingDecoy) {
    const z = currentZone();
    if (z && !G.inZone(ll, z)) { toast('Decoy has to be inside the zone'); return; }
    L_.placingDecoy = false;
    L_.decoyArmed = ll;
    send('useItem', { item: 'decoy' });
    toast('Decoy set. Your next ping shows there.', 'hider', 'decoy');
    renderSheet(); renderMarks();
  }
});
function drawDraft() {
  layers.draft.clearLayers();
  if (!zoneDraft) return;
  if (zoneDraft.type === 'circle' && zoneDraft.c) L.circle(zoneDraft.c, { radius: zoneDraft.r, color: '#111111', weight: 2, dashArray: '6 6', fillOpacity: .06 }).addTo(layers.draft);
  if (zoneDraft.type === 'poly') {
    zoneDraft.pts.forEach((p) => L.circleMarker(p, { radius: 5, color: '#111111', fillColor: '#007aff', fillOpacity: 1 }).addTo(layers.draft));
    if (zoneDraft.pts.length > 1) L.polygon(zoneDraft.pts, { color: '#111111', weight: 2, dashArray: '6 6', fillOpacity: .06 }).addTo(layers.draft);
  }
}

$('#btn-fit').addEventListener('click', () => {
  if (!S || !S.zone) { toast('No play area yet'); return; }
  if (S.phase !== 'lobby' && (L_.showPU || L_.showMore || sheetCollapsed === false)) { L_.showPU = false; L_.showMore = false; renderSheet(); }
  map.invalidateSize(); fitZone(S.zone);
});
$('#btn-back').addEventListener('click', () => act('leave'));
$('#btn-gear').addEventListener('click', () => { unlockAudio(); settingsModal(); });
$('#home-gear').addEventListener('click', () => { unlockAudio(); settingsModal(); });
$('#btn-north').addEventListener('click', () => setBearing(mapBear % 90 === 0 ? mapBear + 90 : 0));
$('#btn-key').addEventListener('click', showMapKey);
function showMapKey() {
  const row = (sym, t, d) => `<div class="key-row"><span class="key-sym">${sym}</span><span><b>${t}</b>${d ? `<small>${d}</small>` : ''}</span></div>`;
  const dot = (c, sq) => `<span class="key-dot ${sq ? 'sq' : ''}" style="background:${c}"></span>`;
  modal(`<div class="sheet-h"><h2>Map key</h2><button class="icon-btn" data-act="closeModal" aria-label="Close">${ic('close')}</button></div>
    <div class="key">
      ${row(`<span class="key-me"><span class="me-cone"></span>${dot('#111')}</span>`, 'You', 'The blue beam shows which way your phone is facing. Round dot = hider, diamond = seeker.')}
      ${row(dot(ROLE_INK.hider), 'Hider ping', "A hider's rough spot, in their color. The time says how old it is. The circle is how far off it could be. Tap any mark on the map to see what it is.")}
      ${row(dot(ROLE_INK.seeker, true), 'Seeker', 'Where a seeker is (only shown to teammates, or with Sonar/Peek).')}
      ${row(`<span class="key-tag">LIVE</span>`, 'Red label', 'Exact spot: out of zone, screen off, snitched, X-ray or Live Wire.')}
      ${row(`<span class="key-line"></span>`, 'Blue line', 'The play zone. Stay inside it.')}
      ${row(`<span class="key-pin">${ic('caught')}</span>`, 'Caught', 'Where someone got tagged.')}
      ${row(`<span class="key-pin upin-key">${ic('pin')}</span>`, 'Player pin', 'A spot someone dropped and sent you. Tap it to see the note, or drop your own with the pin button.')}
      ${row(`<span class="key-pin">${ic('treasure')}</span>`, 'Pins with a dashed ring', 'Treasure, supply drops, flags, jail and missions. Walk into the ring to use them.')}
    </div>
    <p class="note" style="margin-top:12px">Buttons on the right: see the whole zone, turn the map (or twist with two fingers), drop a pin, and jump to you.</p>
    <button class="btn primary" data-act="closeModal" style="width:100%;margin-top:10px">Got it</button>`);
}
$('#btn-locate').addEventListener('click', () => { if (myPos) map.setView(myPos.p, Math.max(map.getZoom(), 17)); else toast('No location yet'); });
$('#btn-chat').addEventListener('click', () => { chatOpen = !chatOpen; chatCompose = false; if (chatOpen) renderChat(); else { stopPlaying(); renderSheet(); } setMapBtn(); updateChatBadges(); });
$('#btn-map').addEventListener('click', () => setMapView(!(mapView && !chatOpen)));

// ---------------- home screen ----------------
const inName = $('#in-name'), inCode = $('#in-code');
inName.value = me.name || '';
if (params.get('room')) inCode.value = params.get('room').toUpperCase().slice(0, 4);
inCode.addEventListener('input', () => { inCode.value = inCode.value.toUpperCase().replace(/[^A-Z]/g, ''); });
// how-to-play film (made with HyperFrames, see motion/)
const film = $('#film'), filmVid = $('#film-video'), heroVid = $('#hero-video');
function closeFilm() { film.hidden = true; try { filmVid.pause(); } catch {} }
$('#btn-film').addEventListener('click', () => { film.hidden = false; try { filmVid.currentTime = 0; filmVid.play().catch(() => {}); } catch {} });
$('#film-x').addEventListener('click', closeFilm);
film.addEventListener('click', (e) => { if (e.target === film) closeFilm(); });
filmVid.addEventListener('ended', closeFilm);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !film.hidden) closeFilm(); });
// the hero loop only plays while the home screen is showing
new MutationObserver(() => { try { if ($('#home').hidden) heroVid.pause(); else heroVid.play().catch(() => {}); } catch {} }).observe($('#home'), { attributes: true, attributeFilter: ['hidden'] });
if (!prefs.motion || matchMedia('(prefers-reduced-motion: reduce)').matches) { heroVid.removeAttribute('autoplay'); heroVid.pause(); }
function showHomeErr(t) { const e = $('#home-err'); e.textContent = t; e.hidden = !t; }
function setHomeBusy(b) { $('#btn-create').disabled = b; $('#btn-join').disabled = b; }
function takeName() {
  const n = inName.value.trim();
  if (!n) { showHomeErr('Pick a name first.'); inName.focus(); return null; }
  me.name = n.slice(0, 16); saveMe(); showHomeErr('');
  if (acct && acct.profile.name !== me.name) acctSave({ name: me.name });
  unlockAudio();
  loadAlarm();
  return n;
}
$('#btn-create').addEventListener('click', () => { if (takeName()) connect(newCode(), true); });
$('#btn-join').addEventListener('click', () => {
  if (!takeName()) return;
  const c = inCode.value.trim().toUpperCase();
  if (c.length !== 4) { showHomeErr('Enter the 4-letter code.'); return; }
  connect(c, false);
});
inCode.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btn-join').click(); });

// Invite links (?room=CODE): a dedicated landing (not the home screen) asks for a name and location, then joins.
{
  const invited = (params.get('room') || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (invited.length === 4) {
    inCode.value = invited;
    const inv = $('#invite'), nm = $('#inv-name'), geoBtn = $('#inv-geo'), err = $('#inv-err');
    $('#inv-code').textContent = invited;
    nm.value = me.name || '';
    $('#home').hidden = true; inv.hidden = false;
    const setErr = (t) => { err.textContent = t; err.hidden = !t; };
    geoBtn.addEventListener('click', () => {
      unlockAudio();
      if (!navigator.geolocation) { setErr('This browser has no location support.'); return; }
      navigator.geolocation.getCurrentPosition(() => { geoBtn.textContent = 'Location on \u2713'; geoBtn.classList.add('ok'); setErr(''); },
        (e) => { if (e.code === 1) setErr('Location is blocked. You can still join, then turn it on in your phone settings.'); else { geoBtn.textContent = 'Location on \u2713'; geoBtn.classList.add('ok'); } },
        { enableHighAccuracy: true, timeout: 15000 });
    });
    const go = async () => {
      const n = nm.value.trim();
      if (!n) { setErr('Enter your name first.'); nm.focus(); return; }
      me.name = n.slice(0, 16); saveMe(); setErr('');
      if (acct && acct.profile.name !== me.name) acctSave({ name: me.name });
      unlockAudio(); loadAlarm();
      $('#inv-join').disabled = true;
      const ok = await connect(invited, false);
      $('#inv-join').disabled = false;
      if (ok) inv.hidden = true; else { const h = $('#home-err'); setErr(h.textContent || 'Could not connect.'); }
    };
    $('#inv-join').addEventListener('click', go);
    nm.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  }
}

// ---------------- accounts (optional) ----------------
// Guests play exactly as before. Signed-in players keep their points and badge between games.
const authClient = (() => {
  const c = window.GHOSTLINE_CONFIG || {};
  if (!window.supabase || !c.supabaseUrl || params.get('net') === 'relay') return null;
  try { return window.supabase.createClient(c.supabaseUrl, c.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'gl-auth' } }); } catch { return null; }
})();
function acctHello() {
  const owned = cleanOwned([...myOwned, ...((acct && acct.profile.owned) || [])]);
  return acct ? { pts: acct.profile.points || 0, icon: acct.profile.icon || myLook, owned } : { icon: myLook, owned };
}
async function loadProfile(user) {
  let { data, error } = await authClient.from('ghostline_profiles').select('name,icon,points,owned').eq('user_id', user.id).maybeSingle();
  if (error) { console.warn(error); return; }
  if (!data) {
    data = { name: (me.name || (user.user_metadata && user.user_metadata.username) || '').slice(0, 16), icon: null, points: 0, owned: [] };
    const r = await authClient.from('ghostline_profiles').insert({ user_id: user.id, name: data.name });
    if (r.error) console.warn(r.error);
  }
  acct = { user, profile: data };
  // characters bought on this phone before signing in join the account, and the account's show up here
  const all = cleanOwned([...(data.owned || []), ...myOwned]);
  keepOwned(all);
  if (all.length !== cleanOwned(data.owned).length) acctSave({ owned: all });
  if (data.name) { me.name = data.name; saveMe(); inName.value = data.name; const iv = $('#inv-name'); if (iv) iv.value = data.name; }
  renderAcct();
}
let saveT = 0, savePatch = {};
function acctSave(patch) {
  if (!acct || !authClient) return;
  Object.assign(acct.profile, patch); Object.assign(savePatch, patch);
  clearTimeout(saveT);
  saveT = setTimeout(async () => {
    const body = { ...savePatch, updated_at: new Date().toISOString() }; savePatch = {};
    const { error } = await authClient.from('ghostline_profiles').update(body).eq('user_id', acct.user.id);
    if (error) console.warn('profile save failed', error);
  }, 800);
}
// keep the saved points, look and characters in step with the game
setInterval(() => {
  const mp = S && S.players[me.id];
  if (mp) { keepOwned(mp.owned); keepLook(mp.icon); }
  if (!acct || !S || acctGame !== S.code) return;
  const pts = (S.wallet || {})[me.id], p = S.players[me.id];
  const patch = {};
  if (Number.isFinite(pts) && pts !== acct.profile.points) patch.points = Math.max(0, Math.floor(pts));
  if (p && p.icon && p.icon !== acct.profile.icon) patch.icon = p.icon;
  const owned = cleanOwned([...(acct.profile.owned || []), ...((p && p.owned) || [])]);
  if (owned.length !== cleanOwned(acct.profile.owned).length) patch.owned = owned;
  if (Object.keys(patch).length) acctSave(patch);
}, 2000);

// accounts are a username + password: the username maps to an address that never gets mail
const ACCT_DOMAIN = 'players.ghostline.invalid';
const acctUser = () => { const u = acct && acct.user; return (u && u.user_metadata && u.user_metadata.username) || ((u && u.email) || '').replace('@' + ACCT_DOMAIN, ''); };
const acctEmail = (u) => u.includes('@') ? u : `${u.toLowerCase()}@${ACCT_DOMAIN}`;
// The account server can't give a password back, so this phone keeps its own copy (from signing in or
// changing it here) to show in Settings. It's removed on sign out.
const pwKeep = (user, pw) => { try { localStorage.setItem('gl:pw', JSON.stringify({ u: String(user).toLowerCase(), p: pw })); } catch {} };
const pwForget = () => { try { localStorage.removeItem('gl:pw'); } catch {} };
const pwSaved = () => { const v = loadLocal('gl:pw', null); return v && acct && v.u === acctUser().toLowerCase() ? v.p : null; };
function acctBadge() {
  const pr = acct.profile;
  return `<span class="av acct-av ${charOf(pr.icon) ? 'has-ch' : ''}">${lookHtml(pr.icon) || esc(Array.from(pr.name || acctUser() || '?')[0] || '?')}</span>`;
}
function renderAcct() {
  for (const box of [$('#acct-box'), $('#inv-acct')]) {
    if (!box) continue;
    if (!authClient) { box.hidden = true; continue; }
    box.hidden = false;
    box.innerHTML = acct
      ? `<div class="acct-in">${acctBadge()}<div class="acct-tx"><b>${esc(acct.profile.name || acctUser())}</b><span>${acct.profile.points || 0} pts saved</span></div><button class="acct-link" data-acct="out">Sign out</button></div>`
      : `<div class="acct-out"><div class="acct-tx"><b>Playing as a guest</b><span>Make an account to keep your points and badge.</span></div><button class="btn small" data-acct="open">Sign in</button></div>`;
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-acct]'); if (!b || !authClient) return;
  if (b.dataset.acct === 'out') { authClient.auth.signOut().then(() => { pwForget(); acct = null; renderAcct(); if ($('.modal-card .set-acct')) settingsModal(); toast('Signed out. You are playing as a guest.'); }); }
  if (b.dataset.acct === 'open') acctModal('in');
});
function acctModal(mode) {
  const up = mode === 'up';
  modal(`<h3>${up ? 'Create an account' : 'Sign in'}</h3>
    <p>${up ? 'Your points and badge get saved, so you keep them next game.' : 'Welcome back. Your saved points come with you.'}</p>
    <form id="acct-form" class="acct-form">
      <input id="acct-email" type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="Username${up ? ' (letters, numbers, _)' : ''}" maxlength="${up ? 16 : 80}" required>
      <input id="acct-pass" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" placeholder="Password${up ? ' (6+ characters)' : ''}" minlength="6" required>
      <p id="acct-err" class="err" hidden></p>
      <button class="btn primary big" type="submit" style="width:100%">${up ? 'Create account' : 'Sign in'}</button>
    </form>
    <button class="btn ghost" id="acct-swap" style="width:100%">${up ? 'Have an account? Sign in' : 'New here? Create an account'}</button>
    <button class="btn ghost" data-act="closeModal" style="width:100%">Keep playing as a guest</button>`);
  $('#acct-swap').onclick = () => acctModal(up ? 'in' : 'up');
  $('#acct-email').focus();
  $('#acct-form').onsubmit = async (e) => {
    e.preventDefault();
    const err = $('#acct-err'), btn = $('#acct-form button[type=submit]');
    const user = $('#acct-email').value.trim(), password = $('#acct-pass').value;
    const show = (t) => { err.textContent = t; err.hidden = !t; };
    if (up && !/^[A-Za-z0-9_]{3,16}$/.test(user)) { show('Usernames are 3 to 16 letters, numbers or _'); return; }
    btn.disabled = true; show('');
    if (up) {
      // made on the server already confirmed, so no email is ever sent
      let res = null;
      try {
        const c = window.GHOSTLINE_CONFIG || {};
        const resp = await fetch(c.supabaseUrl + '/functions/v1/ghostline-signup', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: c.supabaseKey, Authorization: 'Bearer ' + c.supabaseKey }, body: JSON.stringify({ username: user, password }) });
        res = await resp.json().catch(() => ({}));
        if (!resp.ok) { btn.disabled = false; show(res.error || 'Could not create the account. Try again.'); return; }
      } catch { btn.disabled = false; show('No connection. Try again.'); return; }
    }
    const r = await authClient.auth.signInWithPassword({ email: acctEmail(user), password });
    btn.disabled = false;
    if (r.error) { show(/invalid login/i.test(r.error.message) ? 'Wrong username or password.' : r.error.message); return; }
    pwKeep(user, password);
    closeModal(); toast(up ? 'Account created. Your points will be saved.' : 'Signed in', 'good', 'check');
  };
}
if (authClient) {
  authClient.auth.onAuthStateChange((ev, session) => {
    // run outside the callback so supabase-js isn't re-entered
    setTimeout(() => {
      if (session && session.user) { if (!acct || acct.user.id !== session.user.id) loadProfile(session.user); }
      else if (acct) { acct = null; renderAcct(); }
    }, 0);
  });
}
renderAcct();

function enterGameUI() {
  $('#home').hidden = true;
  $('#hud').hidden = false;
  renderSheet();
  setTimeout(() => map.invalidateSize(), 50);
}
function leave(msg) {
  try { net && net.close(); } catch {}
  releaseWake();
  net = null; S = null; code = null; prevPhase = null; prevRound = 0; zoneDraft = null; replay = null; fittedZone = false;
  processed.clear(); chat.length = 0; resetLocal();
  pins.clear(); hiddenPins.clear(); setPinMode(false); layers.pins.clearLayers();
  layers.zone.clearLayers(); layers.marks.clearLayers(); layers.replay.clearLayers(); layers.draft.clearLayers();
  mapView = false; $('#home').hidden = false; $('#hud').hidden = true; sheet.hidden = true; document.body.classList.remove('chat-full'); banner(null);
  $('#blindfold')?.remove();
  history.replaceState(null, '', location.pathname);
  if (msg) showHomeErr(msg);
}

setInterval(() => { try { alarmTick(); } catch (e) { console.error(e); } clientTick(); const u = $('#last-up'); if (u && !u.hidden) showLastUp(); }, 500);

// test and debug hooks
window.__gl = {
  get S() { return S; }, get map() { return map; }, get bear() { return mapBear; }, feed: () => chat.map((c) => (c.sys ? c.html : c.text)).join('\n'), setBearing, get me() { return me; }, get peers() { return [...peers]; }, get local() { return L_; },
  get myPos() { return myPos; }, get pins() { return [...pins.values()]; }, get alarmOn() { return alarm.on; }, get alarmVia() { return !alarm.on ? null : media.mode === 'alarm' && !media.el.paused ? 'media' : audioOk() ? 'web' : null; }, cutAudio: () => { actx.onstatechange = null; return actx.suspend(); }, get awake() { return !!wakeLock || !!(wakeVideo && !wakeVideo.paused); }, hostNow, currentZone,
  ...(DEBUG ? {
    setPos, act, send, feedFix: (lat, lng, acc) => onPos({ coords: { latitude: lat, longitude: lng, accuracy: acc } }),
    setSettings: (o) => hostApply((s) => { Object.assign(s.settings, o); if (o.jail) s.settings.infection = false; if (o.infection) s.settings.jail = false; }),
    setZone: (z) => hostApply((s) => { s.zone = z; }),
    tapMap: (lat, lng) => map.fire('click', { latlng: L.latLng(lat, lng) }),
    give: (id, item) => hostApply((s) => { const q = s.players[id]; q.inv = q.inv || {}; q.inv[item] = (q.inv[item] || 0) + 1; }),
    spawnDrop: () => hostApply((s) => spawnDrop(s)),
    audio: () => actx && actx.state, startDuel: (a, b, game, ms) => hostApply((s) => startDuelIn(s, a, b, game, Date.now(), ms || 45000)), duelSubmit,
    spawnTreasure: (pt) => hostApply((s) => { s.treasure = { id: 'tx' + Date.now(), p: pt }; }),
    setWire: (id, ms) => hostApply((s) => { s.wire = id ? { holder: id, until: Date.now() + ms, from: null, at: Date.now() } : null; s.nextWireAt = Infinity; if (id) s.events.push({ id: evId(), k: 'wire', who: id, t: Date.now() }); }),
    setWallet: (id, n) => hostApply((s) => { s.wallet = s.wallet || {}; s.wallet[id] = n; }),
    endFence: () => hostApply((s) => { if (s.fence) s.fence.until = Date.now(); }),
    ageDeal: (son, ms) => hostApply((s) => { if (s.deals && s.deals[son]) s.deals[son].at -= ms; }),
    openExtraction: () => hostApply((s) => { if (s.sprint) s.sprint.at = Date.now(); }),
  } : {}),
};
