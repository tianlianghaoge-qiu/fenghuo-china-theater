/* 同步加载 manifest 中列出的经典脚本包。
 * 该脚本必须在 window 文档解析阶段、src/web/js/china/data.js 之前执行。
 * 包文件只负责 push 到 window.ChinaCardPacks；src/web/js/china/data.js 统一合并。
 */
(function () {
  'use strict';
  var files = window.ChinaCardPackManifest || [];
  for (var i = 0; i < files.length; i++) {
    var file = String(files[i] || '').trim();
    if (!file || /^https?:/i.test(file)) continue;
    document.write('<script src="js/china/cards/' + file.replace(/"/g, '&quot;') + '"><\/script>');
  }
})();
