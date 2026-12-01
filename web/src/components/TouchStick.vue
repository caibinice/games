<script setup>
import { ref, reactive, watch, onBeforeUnmount } from 'vue';
const props = defineProps({ rotated: Boolean, fourWay: Boolean, disabled: Boolean });
const emit = defineEmits(['change']);
const zone = ref(),
  pressed = ref(false),
  base = reactive({ x: 82, y: 82 }),
  thumb = reactive({ x: 0, y: 0 });
let pointer = null,
  rect,
  origin,
  lastMask = 0;
function point(e) {
  return props.rotated
    ? { x: e.clientY - rect.top, y: rect.right - e.clientX }
    : { x: e.clientX - rect.left, y: e.clientY - rect.top };
}
function update(e) {
  const p = point(e),
    dx = p.x - origin.x,
    dy = p.y - origin.y,
    d = Math.hypot(dx, dy),
    limit = 44;
  thumb.x = dx * Math.min(1, limit / (d || 1));
  thumb.y = dy * Math.min(1, limit / (d || 1));
  let x = d > 9 ? dx / (d || 1) : 0,
    y = d > 9 ? dy / (d || 1) : 0;
  if (props.fourWay) {
    if (Math.abs(x) > Math.abs(y)) y = 0;
    else x = 0;
  }
  const mask = (x < -0.35 ? 1 : 0) | (x > 0.35 ? 2 : 0) | (y < -0.35 ? 4 : 0) | (y > 0.35 ? 8 : 0);
  if (mask === lastMask) return;
  lastMask = mask;
  emit('change', { left: !!(mask & 1), right: !!(mask & 2), up: !!(mask & 4), down: !!(mask & 8) });
}
function down(e) {
  if (props.disabled || pointer !== null) return;
  e.preventDefault();
  pointer = e.pointerId;
  zone.value.setPointerCapture(pointer);
  rect = zone.value.getBoundingClientRect();
  origin = point(e);
  const fit = (pos, extent) =>
    Math.min(Math.max(pos, Math.min(55, extent / 2)), Math.max(extent - 55, extent / 2));
  base.x = fit(origin.x, zone.value.clientWidth);
  base.y = fit(origin.y, zone.value.clientHeight);
  pressed.value = true;
  update(e);
}
function move(e) {
  if (e.pointerId === pointer) {
    e.preventDefault();
    update(e);
  }
}
function release(e) {
  if (e && e.pointerId !== pointer) return;
  pointer = null;
  pressed.value = false;
  thumb.x = thumb.y = 0;
  if (lastMask) {
    lastMask = 0;
    emit('change', {});
  }
}
onBeforeUnmount(() => release());
watch(
  () => props.rotated,
  () => release(),
);
watch(
  () => props.disabled,
  (v) => {
    if (v) release();
  },
);
</script>
<template>
  <div
    ref="zone"
    class="floating-stick-zone"
    data-joystick
    aria-label="移动摇杆"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="release"
    @pointercancel="release"
    @lostpointercapture="release"
  >
    <div
      class="floating-stick"
      :class="{ pressed }"
      :style="pressed ? { left: base.x + 'px', top: base.y + 'px' } : {}"
    >
      <span class="stick-directions">✥</span
      ><span
        class="stick-thumb"
        :style="{ transform: `translate(${thumb.x}px,${thumb.y}px)` }"
      ></span>
    </div>
    <small v-if="!pressed">拖动摇杆</small>
  </div>
</template>
<style>
.floating-stick-zone {
  position: absolute;
  left: 0;
  bottom: 0;
  width: 39%;
  height: 66%;
  z-index: 22;
  touch-action: none;
  user-select: none;
}
.floating-stick {
  position: absolute;
  width: 110px;
  height: 110px;
  left: 82px;
  top: calc(100% - 84px);
  transform: translate(-50%, -50%);
  border: 2px solid #ffffff45;
  border-radius: 50%;
  background: radial-gradient(circle, #0a152025, #11212d45);
  box-shadow:
    inset 0 0 24px #fff1,
    0 3px 20px #0004;
  pointer-events: none;
  display: grid;
  place-items: center;
}
.stick-thumb {
  width: 49px;
  height: 49px;
  background: linear-gradient(145deg, #ffffff6b, #a2d8ed36);
  border: 2px solid #e1f7ff9c;
  box-shadow: 0 4px 12px #0005;
  border-radius: 50%;
}
.stick-directions {
  position: absolute;
  color: #ffffff30;
  font-size: 72px;
}
.floating-stick.pressed {
  border-color: #a7efffb3;
  background: #1d597542;
}
.floating-stick-zone > small {
  position: absolute;
  left: 57px;
  bottom: 12px;
  font-size: 10px;
  color: #d1edf8a6;
  pointer-events: none;
}
body:not(.immersive) .floating-stick-zone {
  height: 160px;
  width: 49%;
  position: fixed;
}
</style>
