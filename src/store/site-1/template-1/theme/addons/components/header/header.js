layui.define([], function (exports) {
  var header = {
    id: 'component-header',
    render: function (selector) {
      var host = document.querySelector(selector);
      if (!host) return false;
      host.innerHTML = '<div class="store-header"><div class="store-header-logo">Template Store</div><div class="store-header-menu">首页 / 模板 / 组件</div></div>';
      return true;
    }
  };

  exports('component-header', header);
});
