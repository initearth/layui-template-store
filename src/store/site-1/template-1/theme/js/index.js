layui.config({
  base: '/store/site-1/template-1/theme/addons/modules/'
}).extend({
  admin: 'admin/index'
});

layui.use(['layer', 'admin'], function () {
  var layer = layui.layer;
  var admin = layui.admin;

  var msgButton = document.getElementById('demo-msg');
  var moduleButton = document.getElementById('demo-module');
  var result = document.getElementById('module-result');

  if (msgButton) {
    msgButton.addEventListener('click', function () {
      layer.msg('template-1 已加载');
    });
  }

  if (moduleButton) {
    moduleButton.addEventListener('click', function () {
      result.textContent = admin.init();
    });
  }
});
