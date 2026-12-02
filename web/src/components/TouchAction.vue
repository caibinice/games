<script setup>
import { ref, watch, onBeforeUnmount } from 'vue';
const props = defineProps({ action: String, label: String, disabled: Boolean, small: Boolean });
const emit = defineEmits(['change']);
const pressed = ref(false);
let pointer = null;
const keys = new Set();
function sync() {
  const next = pointer !== null || keys.size > 0;
  if (next !== pressed.value) {
    pressed.value = next;
    emit('change', next);
  }
}
function key(e, down) {
  if (!['Space', 'Enter'].includes(e.code) || props.disabled) return;
  e.preventDefault();
  e.stopPropagation();
  if (down) keys.add(e.code);
  else keys.delete(e.code);
  sync();
}
function reset() {
  pointer = null;
  keys.clear();
  sync();
}
function down(e) {
  if (props.disabled || pointer !== null) return;
  e.preventDefault();
  pointer = e.pointerId;
  e.currentTarget.setPointerCapture(pointer);
  sync();
}
function up(e) {
  if (pointer === null || (e && e.pointerId !== pointer)) return;
  pointer = null;
  sync();
}
onBeforeUnmount(reset);
watch(
  () => props.disabled,
  (v) => {
    if (v) reset();
  },
);
</script>
<template>
  <button
    class="floating-action"
    :class="{ pressed, small }"
    :data-input="action"
    :aria-label="label"
    :disabled="disabled"
    @keydown="key($event, true)"
    @keyup="key($event, false)"
    @blur="
      keys.clear();
      sync();
    "
    @pointerdown="down"
    @pointerup="up"
    @pointercancel="up"
    @lostpointercapture="up"
  >
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path
        v-if="label === '水泡'"
        d="M12 3C10 7 5 11 5 15a7 7 0 0 0 14 0c0-4-5-8-7-12ZM8 15c0 2 1 3 3 3"
      />
      <path
        v-else-if="label === '使用针'"
        d="m4 20 4-4m-2-1 8-8 3 3-8 8Zm7-11 6 6m-3-6 2-2 3 3-2 2"
      />
      <path v-else-if="action === 'jump'" d="m5 12 7-7 7 7m-7-6v12M6 21h12" />
      <g v-else>
        <circle cx="12" cy="12" r="6.5" />
        <path d="M12 2v5m0 10v5M2 12h5m10 0h5" />
        <circle cx="12" cy="12" r="1.5" fill="currentColor" />
      </g>
    </svg>
    <span>{{ label }}</span>
  </button>
</template>
<style>
.floating-action {
  position: absolute;
  z-index: 24;
  right: max(24px, env(safe-area-inset-right));
  bottom: max(30px, env(safe-area-inset-bottom));
  width: 86px;
  height: 86px;
  border-radius: 50%;
  padding: 0;
  border: 3px solid #d0f1ff80;
  background: radial-gradient(circle at 30% 20%, #94b5c888, #1c314c99);
  box-shadow:
    0 5px 20px #0005,
    inset 0 0 18px #fff2;
  color: white;
  touch-action: none;
  user-select: none;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 5px;
  font-size: 16px;
  letter-spacing: 1px;
}
.floating-action.small {
  width: 66px;
  height: 66px;
  right: 126px;
  bottom: 27px;
  border-color: #cae4b67d;
  background: radial-gradient(circle at 20% 20%, #74956d88, #263d3b99);
  font-size: 13px;
}
.floating-action small {
  font: 8px monospace;
  opacity: 0.6;
}
.floating-action.pressed {
  background: #c8efffc4;
  color: #102434;
  box-shadow: 0 0 24px #9decff88;
  transform: scale(0.96);
}
body:not(.immersive) .floating-action {
  position: fixed;
  bottom: 30px;
}
body:not(.immersive) .floating-action.small {
  bottom: 30px;
}
.floating-action:disabled {
  opacity: 0.4;
}
</style>
