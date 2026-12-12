/* 中国战场卡牌悬停信息层
 * 独立于 UI 主文件：只负责把一段 HTML 放到触发元素旁边，不维护游戏状态。
 * 用法：
 *   var hover = ChinaCardHover.create(document.getElementById('card-hover-layer'));
 *   hover.show(cardElement, html);
 *   hover.hide();
 */
(function (root) {
  'use strict';

  function create(layer) {
    if (!layer) return { show: function () {}, hide: function () {}, position: function () {} };

    function hide() {
      layer.classList.remove('is-visible');
      layer.innerHTML = '';
    }

    function position(anchor) {
      var panel = layer.querySelector('.card-hover-panel');
      if (!anchor || !anchor.getBoundingClientRect || !panel) return;
      var ar = anchor.getBoundingClientRect();
      var pr = panel.getBoundingClientRect();
      var gap = 12;
      var isHand = !!(anchor.closest && anchor.closest('.hand-card'));
      var left;
      var top;
      if (isHand) {
        // 手牌信息向上展开，避免盖住刚抽到的手牌。
        left = ar.left + ar.width / 2 - pr.width / 2;
        top = ar.top - pr.height - gap;
        if (top < gap) top = ar.bottom + gap;
      } else {
        left = ar.right + gap;
        if (left + pr.width > window.innerWidth - gap) left = ar.left - pr.width - gap;
        if (left < gap) left = Math.max(gap, Math.min(window.innerWidth - pr.width - gap, ar.left));
        top = ar.top;
        if (top + pr.height > window.innerHeight - gap) top = ar.bottom - pr.height;
      }
      left = Math.max(gap, Math.min(window.innerWidth - pr.width - gap, left));
      top = Math.max(gap, Math.min(window.innerHeight - pr.height - gap, top));
      panel.style.left = Math.round(left) + 'px';
      panel.style.top = Math.round(top) + 'px';
    }

    function show(anchor, html) {
      if (!html) { hide(); return; }
      layer.innerHTML = '<div class="card-hover-panel"><div class="card-hover-inner">' + html + '</div></div>';
      layer.classList.add('is-visible');
      position(anchor);
    }

    return { show: show, hide: hide, position: position };
  }

  root.ChinaCardHover = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
