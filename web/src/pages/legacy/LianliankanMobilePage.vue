<script setup>
import {useLegacyGame} from "../../composables/useLegacyGame.mjs";
useLegacyGame("lianliankan");
</script>
<template>
<div class="mobile-shell">
    <header class="mobile-topbar">
      <a class="icon-button" href="/games/" aria-label="返回游戏大厅"><span data-icon="back"></span></a>
      <a class="mobile-brand" href="./index.html"><img src="./assets/icon.svg" width="34" height="34" alt=""><span>果趣连连看<small>A LITTLE FRUIT, A LOT OF JOY</small></span></a>
      <button class="icon-button" data-action="sound" id="sound-button" aria-label="关闭音效" aria-pressed="true"><span data-icon="sound"></span></button>
    </header>
    <main aria-label="连连看游戏">
      <div class="mobile-level-row"><button class="level-chip" data-action="levels"><span data-icon="grid"></span><span id="mobile-level">第 01 关 · 阳光果园</span><small>⌄</small></button><button class="icon-button" data-action="help" aria-label="玩法说明"><span data-icon="help"></span></button></div>
      <div class="mobile-preferences"><div class="mode-options" aria-label="玩法模式"><button data-mode="timed">计时挑战</button><button data-mode="zen">自在慢玩</button></div><select id="difficulty-select" aria-label="选择难度"><option value="easy">悠闲</option><option value="normal">经典</option><option value="hard">挑战</option></select></div>
      <div class="stats-bar"><div class="stat"><span>得分</span><strong id="score">0</strong></div><div class="stat"><span>剩余水果</span><strong id="remaining">48<small> 颗</small></strong></div><div class="stat timer-stat"><span id="timer-label">剩余时间</span><strong id="timer">03:00</strong></div></div>
      <section class="board-card">
        <div class="board-heading"><span id="combo">把好心情，一对对连起来</span><div class="board-actions"><button class="icon-button" id="pause-button" data-action="pause" aria-label="暂停游戏"><span data-icon="pause"></span></button><button class="icon-button" data-action="restart" aria-label="重新开始"><span data-icon="restart"></span></button></div></div>
        <div class="board-frame" id="board-frame"><div class="board" id="board" role="group" aria-label="水果棋盘"></div><svg id="connection" class="connection" aria-hidden="true"></svg><div class="board-overlay" id="board-overlay"><div class="overlay-content" id="overlay-content"></div></div></div>
        <div class="board-footer"><span id="board-message" role="status">相同水果，最多转弯 2 次</span><span id="completion-label">0%</span></div><div class="harvest-track"><span id="harvest-fill"></span></div>
      </section>
      <div class="toolbelt" aria-label="游戏道具"><button data-action="hint" id="hint-button"><span class="tool-symbol" data-icon="hint"></span><strong>提示</strong><b id="hint-count">3</b></button><button data-action="shuffle" id="shuffle-button"><span class="tool-symbol" data-icon="shuffle"></span><strong>洗牌</strong><b id="shuffle-count">3</b></button><button data-action="extend" id="extend-button"><span class="tool-symbol" data-icon="plus"></span><strong>加时</strong><b id="extend-count">2</b></button></div>
      <div class="mobile-bottom-row"><span>最高分 <strong id="best-score">0</strong></span><a href="./pc.html">电脑版 ↗</a></div>
    </main>
    <footer class="mobile-footer">不赶时间，也不打扰。<small>FISH'S PLAYGROUND · 进度仅保存在本机</small></footer>
  </div>
  <div id="toast" class="toast" role="status" aria-live="polite"></div>
  <dialog id="help-dialog" class="modal"><button class="modal-close icon-button" data-close="help-dialog" aria-label="关闭说明"><span data-icon="close"></span></button><span class="eyebrow">A SWEET LITTLE GUIDE</span><h2>很简单，快乐也是。</h2><div class="rule-illustration" id="rule-illustration" aria-hidden="true"></div><ol><li><strong>轻点两颗相同的水果</strong><p>连线最多转弯 2 次，不穿过其他水果。也可以绕到棋盘外圈。</p></li><li><strong>全部消除，即可过关</strong><p>快速配对会连击加分；计时模式每对 +2 秒。无可连时免费自动洗牌。</p></li><li><strong>道具给你一点小灵感</strong><p>每局 3 次提示、3 次洗牌、2 次加时，每次加时 30 秒。离开页面会自动暂停。</p></li></ol><p class="modal-note">选择「自在慢玩」，没有倒计时。PC 和手机拥有独立棋盘与存档。</p><button class="primary-button" data-close="help-dialog">知道啦，开始收获</button></dialog>
  <dialog id="levels-dialog" class="modal levels-modal"><button class="modal-close icon-button" data-close="levels-dialog" aria-label="关闭关卡"><span data-icon="close"></span></button><span class="eyebrow">60 ORCHARD CHALLENGES</span><h2>我的小果园</h2><p class="modal-note">每 5 关一座新果园；31 关起进入异形棋盘。每种难度与模式单独记录。</p><div id="level-grid" class="level-grid"></div></dialog>
  <dialog id="confirm-dialog" class="modal confirm-modal"><span class="eyebrow">A FRESH START</span><h2>开启新的一局？</h2><p id="confirm-message" class="modal-note">本局进度会重新开始，已解锁关卡和最高分保留。</p><div class="dialog-buttons"><button class="soft-button" data-close="confirm-dialog">继续本局</button><button class="primary-button" data-action="confirm">开启新一局</button></div></dialog>
</template>
