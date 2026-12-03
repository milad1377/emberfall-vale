// Emberfall Vale — boot and the main loop: title, playing, paused, won and lost.
// Wires input, world, creatures, crafting, sound and rendering together.

import { WORLD_W, WORLD_H, DAYS_TO_WIN, DAY_SECONDS } from './config.js';
import { createWorld, tickWorld, isNight, phaseName } from './world.js';
import { createPlayer, tickPlayer, eatBerry, hurtPlayer, swingSpear } from './player.js';
import { createCreatures, spawnDeer, tickCreatures, spearHit, spikeDamage } from './creatures.js';
import { createStructures, tryBuild, lightsOf } from './crafting.js';
import { createSound, unlockSound, playSound, toggleMute } from './sound.js';
import { createCamera, updateCamera, drawScene } from './render.js';
import { drawHud, drawTitle, drawEndScreen, drawPaused } from './hud.js';
import { createInput, bindInput, wasPressed, endFrameInput } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261130);
const shotName = params.get('shot');
const selfTest = params.get('selftest') === '1';

const sound = createSound();
const input = createInput();

const state = {
  mode: 'title', // title | playing | paused | won | lost
  world: createWorld(seed),
  player: createPlayer(WORLD_W / 2, WORLD_H / 2 + 40),
  creatures: createCreatures(),
  structures: createStructures(),
  camera: createCamera(),
  input,
  time: 0,
  toasts: [],
  stats: { gathered: 0, built: 0, wolvesDown: 0 },
};
spawnDeer(state.creatures, state.world, 6, Math.random);

function toast(text) {
  state.toasts.push({ text, at: state.time });
  if (state.toasts.length > 3) state.toasts.shift();
  statusEl.textContent = text;
}

function onEvent(name, detail) {
  switch (name) {
    case 'gather': {
      const label = { wood: 'Wood', stone: 'Stone', berry: 'Berries', fiber: 'Fiber' }[detail.item];
      state.stats.gathered += 1;
      playSound(sound, detail.kind === 'tree' || detail.kind === 'rock' ? 'chop' : 'pickup');
      toast(`+1 ${label}`);
      break;
    }
    case 'eat': playSound(sound, 'eat'); toast('Ate berries — hunger +30'); break;
    case 'hurt': playSound(sound, 'hurt'); break;
    case 'died': playSound(sound, 'lose'); state.mode = 'lost'; break;
    case 'starving': break;
    case 'build': state.stats.built += 1; playSound(sound, 'build'); toast(detail.kind === 'campfire' ? 'Campfire built — its light holds the wolves back.' : 'Spike fence raised.'); break;
    case 'craft': playSound(sound, 'craft'); break;
    case 'spearHit': playSound(sound, 'spearHit'); break;
    case 'wolfDown': state.stats.wolvesDown += 1; playSound(sound, 'wolfDown'); toast('Gloomwolf driven off!'); break;
    case 'spikeHit': playSound(sound, 'spike'); break;
    case 'bite': playSound(sound, 'bite'); break;
    case 'howl': playSound(sound, 'howl'); break;
    default: break;
  }
}

function startGame() {
  if (state.mode === 'playing') return;
  unlockSound(sound);
  state.mode = 'playing';
  statusEl.textContent = 'Survive five days in Emberfall Vale.';
}

function restart() {
  state.world = createWorld(seed + Math.floor(Math.random() * 100000));
  state.player = createPlayer(WORLD_W / 2, WORLD_H / 2 + 40);
  state.creatures = createCreatures();
  state.structures = createStructures();
  state.toasts = [];
  state.stats = { gathered: 0, built: 0, wolvesDown: 0 };
  spawnDeer(state.creatures, state.world, 6, Math.random);
  state.mode = 'playing';
  unlockSound(sound);
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

bindInput(input, canvas, {
  onKey(code) {
    if (code === 'Enter' && state.mode === 'title') startGame();
    if (code === 'KeyR' && (state.mode === 'won' || state.mode === 'lost')) restart();
    if (code === 'KeyP' && state.mode === 'playing') { state.mode = 'paused'; return; }
    if (code === 'KeyP' && state.mode === 'paused') { state.mode = 'playing'; return; }
    if (code === 'KeyM') { const m = toggleMute(sound); toast(m ? 'Sound muted' : 'Sound on'); }
    if (code === 'Digit3' && state.mode === 'playing') eatBerry(state.player, onEvent);
    if (code === 'KeyF' && state.mode === 'playing') toast(tryBuild(state.player, state.structures, 'campfire', onEvent));
    if (code === 'KeyT' && state.mode === 'playing') toast(tryBuild(state.player, state.structures, 'torch', onEvent));
    if (code === 'KeyG' && state.mode === 'playing') toast(tryBuild(state.player, state.structures, 'spear', onEvent));
    if (code === 'KeyV' && state.mode === 'playing') toast(tryBuild(state.player, state.structures, 'spikes', onEvent));
  },
  onClick() {
    if (state.mode === 'title') startGame();
  },
});

function attack() {
  if (state.mode !== 'playing' || state.player.dead) return;
  if (swingSpear(state.player)) {
    playSound(sound, 'spear');
    spearHit(state.creatures, state.player, onEvent);
  }
}

function update(dt) {
  if (state.mode !== 'playing') return;
  const phase = tickWorld(state.world, dt);
  if (phase === 'night') { playSound(sound, 'howl'); toast('Night falls — stay near the fire.'); }
  if (phase === 'dawn') { playSound(sound, 'dawn'); toast(`Dawn of day ${state.world.day}.`); }
  if (phase === 'dusk') { playSound(sound, 'dusk'); toast('Dusk — the wolves will come soon.'); }
  tickPlayer(state.player, input, state.world, state.structures, dt, onEvent);
  tickCreatures(state.creatures, state.world, state.player, state.structures, dt, onEvent);
  spikeDamage(state.creatures, state.structures, dt, onEvent);
  if (input.attack) attack();
  if (state.player.dead) state.mode = 'lost';
  if (state.world.day > DAYS_TO_WIN && !state.player.dead) {
    state.mode = 'won';
    playSound(sound, 'win');
  }
  state.toasts = state.toasts.filter((t) => state.time - t.at < 3.2);
}

let last = performance.now();
let selfTestDone = false;

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  state.time += dt;
  const viewW = window.innerWidth;
  const viewH = window.innerHeight;

  update(dt);
  updateCamera(state.camera, state.player, viewW, viewH, dt);
  drawScene(ctx, state, viewW, viewH);
  if (state.mode === 'playing' || state.mode === 'paused') drawHud(ctx, state, viewW, viewH);
  if (state.mode === 'title') drawTitle(ctx, viewW, viewH, state.time);
  if (state.mode === 'paused') drawPaused(ctx, viewW, viewH);
  if (state.mode === 'won') drawEndScreen(ctx, state, viewW, viewH, true);
  if (state.mode === 'lost') drawEndScreen(ctx, state, viewW, viewH, false);

  endFrameInput(input);
  requestAnimationFrame(frame);
}

if (shotName && stageShot(state, shotName)) {
  state.mode = 'playing';
  state.camera.x = state.player.x;
  state.camera.y = state.player.y;
  document.title = `Emberfall Vale — ${shotName}`;
} else if (selfTest) {
  // Headless self-test: play a scripted minute, then report in the title.
  state.mode = 'playing';
  runSelfTest();
}

requestAnimationFrame(frame);

/** Drive the game without a human: step the real update loop and report. */
function runSelfTest() {
  const log = [];
  const check = (name, ok) => log.push(`${ok ? 'PASS' : 'FAIL'} ${name}`);
  const step = (seconds) => {
    const n = Math.ceil(seconds * 60);
    for (let i = 0; i < n; i++) { state.time += 1 / 60; update(1 / 60); }
  };
  // Walk to the nearest tree and gather it.
  const tree = state.world.resources.find((r) => r.kind === 'tree');
  state.player.x = tree.x + 40; state.player.y = tree.y + 18;
  input.gather = true;
  step(1.2);
  input.gather = false;
  check('gather wood', state.player.inv.wood >= 1);
  // Give resources and build everything.
  state.player.inv = { wood: 20, stone: 10, berry: 4, fiber: 3 };
  toast(tryBuild(state.player, state.structures, 'campfire', onEvent));
  toast(tryBuild(state.player, state.structures, 'torch', onEvent));
  toast(tryBuild(state.player, state.structures, 'spear', onEvent));
  toast(tryBuild(state.player, state.structures, 'spikes', onEvent));
  check('campfire built', state.structures.some((s) => s.kind === 'campfire'));
  check('torch carried', state.player.hasTorch);
  check('spear carried', state.player.hasSpear);
  check('spikes built', state.structures.some((s) => s.kind === 'spikes'));
  // Night: spawn a wolf beside Wren and strike it twice.
  state.world.time = 0.8;
  state.creatures.wolves.push({
    x: state.player.x + 50, y: state.player.y, hp: 50, biteTimer: 0,
    stalk: 0, s: 1, state: 'hunt', dir: Math.PI,
  });
  state.player.facing = 1;
  attack();
  check('spear hit wolf', state.creatures.wolves[0].hp < 50);
  step(0.5);
  state.creatures.wolves[0].x = state.player.x + 50;
  state.creatures.wolves[0].y = state.player.y;
  attack();
  step(0.2);
  check('wolf died to spear', state.creatures.wolves.length === 0);
  state.player.hunger = 60;
  eatBerry(state.player, onEvent);
  check('eat berry', state.player.hunger === 90);
  check('player alive', !state.player.dead);
  check('lights exist', lightsOf(state.player, state.structures).length >= 2);
  check('day phase name', ['Day', 'Dawn', 'Dusk', 'Night'].includes(phaseName(state.world)));
  document.title = `SELFTEST ${log.every((l) => l.startsWith('PASS')) ? 'PASS' : 'FAIL'} :: ${log.join(' | ')}`;
  selfTestDone = true;
}
