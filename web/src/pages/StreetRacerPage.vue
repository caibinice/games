<script setup>
import { computed, onMounted, onBeforeUnmount, ref, shallowRef } from 'vue';
import { makeStreetScene } from '../street/scene.mjs';
import {
  newStreetRun,
  stepStreet,
  courseAt,
  CHECKPOINTS,
  place,
} from '../../../games/racer/public/street-engine.mjs';
import { createPresentation } from '../street/presentation.mjs';
import { htmlVoice, cueUrl, playbackSession, retryOnGesture } from '../../audio-compat.mjs';
const offAudio = retryOnGesture(() => {
  if (sound.value && run?.phase === 'running' && motor?.paused) {
    playbackSession();
    void motor.play().catch(() => {});
  }
});
const presentation = createPresentation();
const canvas = ref(),
  screen = ref(),
  status = ref('正在编译港湾地图…'),
  error = ref(''),
  loaded = ref(false);
const choose = ref('race'),
  sound = ref(true),
  hud = ref({
    phase: 'ready',
    speed: 0,
    nitro: 100,
    time: 0,
    checkpoints: 0,
    cooldown: 0,
    position: 4,
    jet: 0,
    progress: 0,
    hits: 0,
  }),
  notice = ref('');
const layout = shallowRef(null),
  clock = (n) => Math.floor(n / 60) + ':' + (n % 60).toFixed(2).padStart(5, '0');
const best = ref(null),
  economy = ref(false);
function toggleQuality() {
  economy.value = !economy.value;
  world?.economy(economy.value);
  try {
    localStorage.setItem('monaco-economy', economy.value ? '1' : '0');
  } catch {}
}
const keys = new Set(),
  blocked = new Set([
    'KeyW',
    'KeyS',
    'KeyA',
    'KeyD',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Space',
    'ShiftLeft',
    'ShiftRight',
    'KeyE',
    'KeyR',
    'KeyC',
    'KeyP',
    'KeyF',
  ]);
const mapping = {
  gas: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  boost: ['ShiftLeft', 'ShiftRight'],
  drift: ['Space'],
};
const has = (action) => mapping[action].some((k) => keys.has(k));
const assets = '/games/racer/assets/audio/';
let world,
  run,
  frame,
  stamp = 0,
  dtLeft = 0,
  hudAt = 0,
  jet = false,
  dead = false,
  toastTimer;
let motor,
  effectsPrimed = false;
const streetEffects = htmlVoice();
function primeEffects() {
  if (!effectsPrimed) {
    effectsPrimed = true;
    streetEffects.play(cueUrl('tap'), 0.25);
  }
}
const total = computed(() => layout.value?.course.length || 0);
const point = computed(() => {
  if (!layout.value) return null;
  const { course, project } = layout.value;
  const p = courseAt(course, hud.value.progress * course.length);
  return project(p);
});
function makeAudio(file, loop = false) {
  const a = new Audio(assets + file);
  a.loop = loop;
  a.preload = 'auto';
  return a;
}
function volume(v) {
  sound.value = v;
  if (v) {
    playbackSession();
    primeEffects();
  } else streetEffects.stop();
  if (!v) motor?.pause();
  else if (run?.phase === 'running') motor?.play().catch(() => {});
}
function display() {
  const d = run;
  hud.value = {
    phase: d.phase,
    speed: Math.round(d.speed * 3.6),
    nitro: d.nitro,
    time: d.time,
    checkpoints: d.checkpoints,
    cooldown: d.cooldown,
    position: place(d),
    jet: d.jetY,
    progress: d.s / world.course.length,
    hits: d.hits,
    heading: d.heading,
    offset: d.offset,
    slip: d.heading - d.travel,
    drift: d.drift,
  };
}
function syncBest() {
  try {
    const v = Number(localStorage.getItem('monaco-harbor-v1:' + choose.value));
    best.value = v > 0 ? v : null;
  } catch {
    best.value = null;
  }
}
function begin() {
  if (!loaded.value) return;
  if (sound.value) {
    playbackSession();
    primeEffects();
  }
  if (run.phase !== 'paused' || run.mode !== choose.value) {
    run = newStreetRun(world.course, choose.value);
    world.snap();
    notice.value = '';
  }
  run.phase = 'running';
  keys.clear();
  jet = false;
  dtLeft = 0;
  presentation.reset(run);
  stamp = performance.now();
  if (sound.value) motor?.play().catch(() => {});
  display();
  canvas.value.focus({ preventScroll: true });
}
function pause() {
  if (run?.phase !== 'running') return;
  run.phase = 'paused';
  keys.clear();
  jet = false;
  motor?.pause();
  display();
}
function setMode(mode) {
  choose.value = mode;
  syncBest();
  if (run?.phase !== 'running' && world) {
    run = newStreetRun(world.course, mode);
    display();
  }
}
function toast(message) {
  notice.value = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (notice.value = ''), 1700);
}
function action(event) {
  if (!event) return;
  const text = {
    jet: '喷气升空',
    land: '已着陆',
    rail: '擦到护栏 · 减速',
    collision: '撞上障碍 · 减速',
    contact: '与对手接触',
    checkpoint: '检查点 · 氮气 +10%',
    finish: '冲线',
  };
  toast(text[event]);
  if (sound.value) {
    const clip =
      event === 'jet'
        ? 'thruster'
        : ['rail', 'collision', 'contact'].includes(event)
          ? 'impact'
          : null;
    if (clip) {
      streetEffects.play(assets + clip + '.mp3', clip === 'thruster' ? 0.39 : 0.36);
    }
  }
  if (event === 'finish') {
    motor?.pause();
    if (!best.value || run.time < best.value) {
      best.value = run.time;
      try {
        localStorage.setItem('monaco-harbor-v1:' + choose.value, run.time);
      } catch {}
    }
  }
}
function tick(time) {
  if (dead) return;
  const dt = Math.min(0.05, Math.max(0, (time - (stamp || time)) / 1000));
  stamp = time;
  const command = Object.fromEntries(Object.keys(mapping).map((k) => [k, has(k)]));
  if (run.phase === 'running') {
    dtLeft += dt;
    while (dtLeft >= 1 / 90 && run.phase === 'running') {
      presentation.capture(run);
      stepStreet(world.course, run, { ...command, jet }, 1 / 90);
      dtLeft -= 1 / 90;
      jet = false;
      if (run.event) action(run.event);
    }
    if (motor) {
      motor.playbackRate = 0.68 + Math.min(1, run.speed / 50) * 0.65;
      motor.volume = (command.gas ? 0.26 : 0.13) + Math.min(0.18, run.speed * 0.0025);
    }
  }
  world.frame(run.phase === 'running' ? presentation.sample(run, dtLeft * 90) : run, dt, command);
  if (time - hudAt >= 75) {
    hudAt = time;
    display();
  }
  frame = requestAnimationFrame(tick);
}
function fullscreen() {
  if (!document.fullscreenElement) void screen.value?.requestFullscreen?.().catch(() => {});
  else void document.exitFullscreen().catch(() => {});
}
function key(e) {
  if (!blocked.has(e.code) || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.type === 'keyup') {
    keys.delete(e.code);
    return;
  }
  if (e.target.tagName === 'BUTTON' && e.code === 'Space') return;
  e.preventDefault();
  const once = !e.repeat && !keys.has(e.code);
  keys.add(e.code);
  if (!once) return;
  switch (e.code) {
    case 'KeyF':
      fullscreen();
      break;
    case 'KeyP':
      if (run?.phase === 'paused') begin();
      else pause();
      break;
    case 'KeyR':
      if (loaded.value) {
        run = newStreetRun(world.course, choose.value);
        begin();
      }
      break;
    case 'KeyC':
      world?.camera();
      break;
    case 'KeyE':
      if (run?.phase === 'running') jet = true;
      break;
  }
}
onMounted(async () => {
  try {
    if (!canvas.value) return;
    const instance = await makeStreetScene(canvas.value, (s) => (status.value = s));
    if (dead) {
      instance.dispose();
      return;
    }
    world = instance;
    try {
      economy.value = localStorage.getItem('monaco-economy') === '1';
    } catch {}
    if (economy.value) world.economy(true);
    run = newStreetRun(world.course);
    const points = world.course.samples.filter((_, i) => i % 7 === 0),
      xs = points.map((p) => p.x),
      zs = points.map((p) => p.z);
    const x0 = Math.min(...xs),
      z0 = Math.min(...zs),
      x1 = Math.max(...xs),
      z1 = Math.max(...zs),
      scale = Math.min(130 / (x1 - x0), 103 / (z1 - z0));
    const project = ({ x, z }) => [
      (x - x0) * scale + (164 - (x1 - x0) * scale) / 2,
      (z - z0) * scale + (127 - (z1 - z0) * scale) / 2,
    ];
    layout.value = {
      course: world.course,
      project,
      path: points
        .map((p) =>
          project(p)
            .map((n) => n.toFixed(1))
            .join(','),
        )
        .join(' '),
    };
    motor = makeAudio('engine.mp3', true);
    motor.volume = 0.15;
    syncBest();
    loaded.value = true;
    display();
    frame = requestAnimationFrame(tick);
  } catch (e) {
    error.value = '赛道载入失败。请刷新，或检查浏览器是否启用了硬件加速。';
    console.error(e);
  }
  window.addEventListener('keydown', key);
  window.addEventListener('keyup', key);
  window.addEventListener('blur', pause);
});
onBeforeUnmount(() => {
  offAudio();
  dead = true;
  cancelAnimationFrame(frame);
  clearTimeout(toastTimer);
  world?.dispose();
  streetEffects.dispose();
  for (const a of [motor])
    if (a) {
      a.pause();
      a.removeAttribute('src');
    }
  window.removeEventListener('keydown', key);
  window.removeEventListener('keyup', key);
  window.removeEventListener('blur', pause);
});
</script>

<template>
  <div
    ref="screen"
    class="street-shell"
    :data-phase="hud.phase"
    :data-speed="hud.speed"
    :data-heading="hud.heading"
    :data-offset="hud.offset"
    :data-slip="hud.slip"
    :data-drift="hud.drift"
    :data-jet="hud.jet.toFixed(2)"
    :data-progress="hud.progress.toFixed(5)"
  >
    <canvas
      ref="canvas"
      class="street-canvas"
      tabindex="0"
      aria-label="摩纳哥港湾三维赛道"
    ></canvas>
    <div class="street-screen-shade"></div>
    <header class="street-head">
      <a href="./pc.html" class="street-back">← <span>经典躲障</span></a>
      <div class="street-wordmark"><i></i> RIVIERA <em>STREET SERIES</em></div>
      <div class="street-tools">
        <button @click="toggleQuality" :aria-pressed="economy">
          画质：{{ economy ? '流畅' : '标准' }}
        </button>
        <button @click="volume(!sound)" :aria-pressed="sound">声音 {{ sound ? '开' : '关' }}</button
        ><button @click="fullscreen">⛶ 全屏</button>
      </div>
    </header>
    <aside v-if="loaded" class="street-ranking">
      <div class="street-label">
        <span class="street-dot"></span> {{ choose === 'race' ? '港湾竞速' : '港湾计时' }}
        <span>MC · 01</span>
      </div>
      <div class="street-race-metrics">
        <div>
          <label>{{ choose === 'race' ? '名次' : '检查点' }}</label
          ><strong
            >{{ choose === 'race' ? hud.position : hud.checkpoints
            }}<sub>/ {{ choose === 'race' ? 4 : CHECKPOINTS }}</sub></strong
          >
        </div>
        <div>
          <label>用时</label><strong>{{ clock(hud.time) }}</strong>
        </div>
      </div>
      <div class="street-progress" aria-hidden="true">
        <b :style="{ width: hud.progress * 100 + '%' }"></b>
      </div>
    </aside>
    <div v-if="notice && hud.phase === 'running'" class="street-toast" role="status">
      {{ notice }}
    </div>
    <section v-if="hud.phase !== 'running'" class="street-menu">
      <div class="street-menu-index"><i></i> RIVIERA SERIES / NO. 01</div>
      <h1 v-if="hud.phase === 'finish'">冲线<span>！</span></h1>
      <h1 v-else-if="hud.phase === 'paused'">比赛暂停<span>.</span></h1>
      <h1 v-else>摩纳哥<span>港湾</span></h1>
      <p v-if="hud.phase === 'finish'">
        {{ choose === 'race' ? '第 ' + hud.position + ' 名 · ' : '' }}用时 {{ clock(hud.time) }} ·
        碰撞 {{ hud.hits }} 次
      </p>
      <p v-else>海港窄弯、滨海长直线与灯光隧道。入弯前收油，遇到路障按 E 喷气腾空。</p>
      <div v-if="loaded && hud.phase !== 'paused'" class="street-options">
        <button :class="{ current: choose === 'race' }" @click="setMode('race')">
          01 <span>四车竞速</span>
        </button>
        <button :class="{ current: choose === 'time' }" @click="setMode('time')">
          02 <span>单车计时</span>
        </button>
      </div>
      <button v-if="loaded" class="street-start" @click="begin">
        {{ hud.phase === 'paused' ? '继续比赛' : hud.phase === 'finish' ? '再跑一圈' : '发车' }}
        <span>↗</span>
      </button>
      <div v-else class="street-load" role="status">{{ error || status }}</div>
      <div class="street-course-meta">
        <span>{{ (total / 1000).toFixed(2) }} KM</span><span>8 CHECKPOINTS</span
        ><span v-if="best !== null">最好 {{ clock(best) }}</span>
      </div>
    </section>
    <div v-if="loaded" class="street-bottom">
      <div class="street-map">
        <svg viewBox="0 0 164 127" aria-label="真实赛道小地图">
          <polygon
            :points="layout.path"
            fill="none"
            stroke="#a7d2d783"
            stroke-width="2.7"
            stroke-linejoin="round"
          />
          <circle
            v-if="point"
            :cx="point[0]"
            :cy="point[1]"
            r="4.2"
            fill="#ffb25b"
            stroke="#ffefbd"
          /></svg
        ><span>MONACO / PORT HERCULE</span>
      </div>
      <div class="street-dash">
        <div class="street-telemetry">
          {{ hud.drift > 0.3 && Math.abs(hud.slip) > 0.05 ? '漂移 / DRIFT' : 'PORT HERCULE' }}
          <span> / MC</span>
        </div>
        <div class="street-speed">
          <strong>{{ hud.speed }}</strong
          ><b>KM/H</b>
        </div>
        <div class="street-jet">
          <span>JET</span
          ><b>{{
            hud.jet > 0 ? '空中' : hud.cooldown > 0 ? hud.cooldown.toFixed(1) + ' S' : 'READY'
          }}</b>
        </div>
        <div class="street-fuel" aria-label="氮气储量">
          <b :style="{ width: hud.nitro + '%' }"></b>
        </div>
      </div>
    </div>
    <footer class="street-footer">
      <div>
        <kbd>A / D</kbd> 转向 <kbd>W / S</kbd> 油门 / 刹车 <kbd>空格 + 方向</kbd> 漂移
        <kbd>Shift</kbd> 氮气 <kbd>E</kbd> 腾空 <kbd>C</kbd> 视角 <kbd>P</kbd> 暂停
        <kbd>R</kbd> 重开
      </div>
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer"
        >© OpenStreetMap contributors · ODbL</a
      >
    </footer>
  </div>
</template>

<style scoped>
.street-shell {
  position: relative;
  width: 100%;
  height: 100dvh;
  min-height: 450px;
  isolation: isolate;
  overflow: hidden;
  background: #131e27;
  color: #f6efdf;
  font:
    14px/1.4 'Trebuchet MS',
    system-ui,
    sans-serif;
}
.street-canvas,
.street-screen-shade {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  outline: none;
}
.street-screen-shade {
  background:
    linear-gradient(180deg, #050b117f, transparent 28%, transparent 62%, #081017d6),
    linear-gradient(90deg, #08101671, transparent 46%);
  pointer-events: none;
}
.street-shell button,
.street-shell a {
  color: inherit;
  font-family: inherit;
  text-decoration: none;
}
.street-head {
  position: absolute;
  inset: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 69px;
  padding: 0 34px;
  background: linear-gradient(180deg, #080f17d1, #080f1760);
  border-bottom: 1px solid #bfdddf36;
  gap: 15px;
}
.street-head button,
.street-back {
  padding: 7px 11px;
  background: #121f29dd;
  border: 1px solid #a9c8cc4d;
  border-radius: 3px;
  white-space: nowrap;
}
.street-tools {
  display: flex;
  gap: 8px;
}
.street-wordmark {
  font-size: 21px;
  letter-spacing: 0.16em;
  font-weight: 900;
}
.street-wordmark i,
.street-menu-index i,
.street-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  background: #ffaf57;
  transform: rotate(45deg);
  margin-right: 8px;
  box-shadow: 0 0 15px #ffb46499;
}
.street-wordmark em {
  font-size: 10px;
  color: #a9c6c9;
  font-style: normal;
  letter-spacing: 0.23em;
}
.street-ranking {
  position: absolute;
  top: 84px;
  left: 34px;
  width: 249px;
  background: #091622d9;
  border: 1px solid #96bbc04f;
  border-left: 3px solid #f1a050;
  padding: 10px 12px 12px;
}
.street-label {
  display: flex;
  align-items: center;
  letter-spacing: 1px;
  color: #efcfac;
  font-weight: 700;
  font-size: 12px;
}
.street-label span:last-child {
  margin-left: auto;
  font: 10px monospace;
  color: #9ab3bc;
}
.street-dot {
  height: 5px;
  width: 5px;
}
.street-race-metrics {
  display: flex;
  gap: 24px;
  margin: 0.45rem 0;
}
.street-race-metrics label {
  display: block;
  font-size: 10px;
  color: #bcd0d2;
}
.street-race-metrics strong {
  font: 700 23px/1.2 monospace;
}
.street-race-metrics sub {
  position: static;
  margin-left: 4px;
  font: 11px monospace;
  color: #bcd0d2;
}
.street-progress,
.street-fuel {
  height: 4px;
  background: #b6d5d82c;
  overflow: hidden;
}
.street-progress b,
.street-fuel b {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #d27340, #ffce72);
}
.street-menu {
  position: absolute;
  top: 52%;
  left: 34px;
  width: min(410px, 38vw);
  padding: 26px 26px 24px;
  transform: translateY(-41%);
  background: linear-gradient(145deg, #101923fa, #131f2ce9 58%, #112632d9);
  border: 1px solid #a1c6cc61;
  border-top: 3px solid #ffad5b;
  box-shadow: 0 18px 70px #05152280;
}
.street-menu-index {
  font: 700 11px monospace;
  letter-spacing: 0.17em;
  color: #bdd2d4;
}
.street-menu-index i {
  width: 6px;
  height: 6px;
}
.street-menu h1 {
  font-weight: 900;
  font-size: clamp(28px, 4.2vw, 64px);
  letter-spacing: -0.07em;
  line-height: 1.05;
  margin: 0.27em 0;
  color: #fff0da;
  white-space: nowrap;
}
.street-menu h1 span {
  color: #ffb765;
}
.street-menu p {
  color: #c2d3d6;
  margin: 0 0 16px;
  line-height: 1.7;
  max-width: 36em;
}
.street-options {
  display: flex;
  gap: 9px;
  margin-bottom: 10px;
}
.street-options button {
  background: #223344;
  border: 1px solid #7e9ea97a;
  padding: 8px 10px;
  color: #aec6cb;
  font: bold 11px monospace;
  text-align: left;
  flex: 1;
}
.street-options button span {
  margin-left: 4px;
  color: #ecf3ef;
  font: 700 12px system-ui;
}
.street-options .current {
  border-color: #ffb062;
  color: #ffb062;
  background: #62442155;
}
.street-start {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  background: #ffb465;
  border: 0;
  padding: 10px 13px;
  color: #171518 !important;
  font-weight: 900;
  font-size: 16px;
  cursor: pointer;
}
.street-start:hover {
  background: #ffe0a6;
}
.street-load {
  color: #ffcf9b;
  padding: 12px 0;
}
.street-course-meta {
  display: flex;
  gap: 13px;
  flex-wrap: wrap;
  margin-top: 12px;
  font: 10px monospace;
  color: #9db5bc;
  letter-spacing: 0.075em;
}
.street-bottom {
  position: absolute;
  inset: auto 32px 50px auto;
  display: flex;
  align-items: end;
  gap: 14px;
}
.street-map,
.street-dash {
  background: #101d2ce9;
  border: 1px solid #90b6bb5e;
}
.street-map {
  width: 160px;
  text-align: center;
  line-height: 1;
  font: 9px monospace;
  color: #c0d6d7;
  padding: 4px 5px 9px;
}
.street-map svg {
  width: 100%;
  height: 107px;
  display: block;
}
.street-dash {
  min-width: 178px;
  padding: 12px 13px;
}
.street-speed {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 5px;
}
.street-speed strong {
  font: italic 900 54px/0.92 monospace;
  letter-spacing: -0.1em;
  color: #fff1dc;
  text-shadow: 3px 2px 0 #0d3446;
}
.street-speed b {
  color: #bacbd0;
  font: 10px monospace;
}
.street-jet {
  display: flex;
  justify-content: space-between;
  margin: 10px 0 5px;
  font: 11px monospace;
}
.street-jet span {
  letter-spacing: 0.35em;
  color: #accfda;
}
.street-jet b {
  color: #ffd091;
}
.street-fuel b {
  background: linear-gradient(90deg, #1499b3, #94f3ff);
}
.street-toast {
  position: absolute;
  top: 17%;
  left: 50%;
  transform: translateX(-50%);
  padding: 8px 15px;
  background: #102b3dd4;
  border: 1px solid #9ecddaa0;
  color: #ffe2b7;
  font-weight: 700;
  pointer-events: none;
}
.street-footer {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  min-height: 38px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px 20px;
  align-items: center;
  justify-content: space-between;
  padding: 4px 32px;
  background: #101b25dd;
  border-top: 1px solid #5b7a8560;
  color: #ccdbdd;
  font-size: 11px;
}
.street-footer kbd {
  background: #273b48;
  padding: 2px 3px;
  color: #fff4db;
  margin-left: 4px;
  font-size: 10px;
}
.street-footer a {
  text-decoration: underline;
  color: #c6dee2;
}
/* The driving view keeps the horizon and road visible; only the readings carry a scrim. */
.street-shell[data-phase='running'] .street-screen-shade {
  background: linear-gradient(0deg, #06131c69, transparent 21%, transparent 86%, #0b182044);
}
.street-head {
  height: 54px;
  border: 0;
  background: linear-gradient(#0c1b2b8c, transparent);
}
.street-wordmark {
  font: italic 900 16px/1 system-ui;
  letter-spacing: 0.16em;
  text-shadow: 0 1px 5px #142331;
}
.street-wordmark em {
  font: 600 9px monospace;
  letter-spacing: 0.23em;
  color: #e2efed;
}
.street-wordmark i {
  height: 12px;
  width: 4px;
  transform: skew(-22deg);
  box-shadow: 5px 0 #ef6b48;
  background: #fbd4a2;
}
.street-back,
.street-tools button {
  background: #0e2834b3;
  border-color: #d2e4dc4f;
  border-radius: 20px;
}
.street-ranking {
  top: 66px;
  width: 222px;
  background: linear-gradient(115deg, #092530e8, #103240a3);
  border: 0;
  border-left: 3px solid #f6a366;
  border-radius: 0 12px 2px 0;
}
.street-bottom {
  inset: auto 30px 43px 30px;
  justify-content: space-between;
  pointer-events: none;
}
.street-map {
  width: 141px;
  background: radial-gradient(ellipse at center, #0a2736a6, #102b386e 65%, transparent 76%);
  border: 0;
  color: white;
  text-shadow: 0 1px 3px #001a24;
}
.street-dash {
  min-width: 165px;
  background: linear-gradient(120deg, #0e26358c, #0a2131e6);
  border: none;
  border-bottom: 2px solid #8adadb;
  border-radius: 13px 2px 0 2px;
}
.street-telemetry {
  font: 700 9px/1 monospace;
  letter-spacing: 0.18em;
  color: #e3f1ed;
}
.street-telemetry span {
  color: #f5b47f;
}
.street-speed {
  margin: 7px 0;
}
.street-speed strong {
  font: italic 850 58px/0.95 system-ui;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.07em;
}
.street-footer {
  min-height: 24px;
  border: 0;
  background: linear-gradient(0deg, #071a27c7, transparent);
  text-shadow: 0 1px 4px #061625;
}
.street-toast {
  top: 14%;
  border: 0;
  border-bottom: 2px solid #83e3ea;
  border-radius: 5px;
  background: #0c2b39ce;
}
@media (max-height: 670px) {
  .street-ranking {
    top: 73px;
  }
  .street-menu {
    padding: 15px;
    top: 57%;
  }
  .street-map {
    display: none;
  }
  .street-menu h1 {
    font-size: 36px;
  }
  .street-bottom {
    bottom: 44px;
  }
}
@media (max-width: 750px) {
  .street-head,
  .street-footer {
    padding-inline: 14px;
  }
  .street-wordmark em,
  .street-back span {
    display: none;
  }
  .street-ranking {
    left: 12px;
  }
  .street-menu {
    left: 12px;
    width: min(390px, calc(100vw - 80px));
    padding: 15px;
  }
  .street-bottom {
    right: 10px;
    bottom: 72px;
  }
  .street-map {
    display: none;
  }
}
</style>
