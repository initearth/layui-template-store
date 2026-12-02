layui.config({
  base: '/store/site-2/template-3/theme/addons/modules/'
});

layui.use(['form', 'layer'], function () {
  var form = layui.form;
  var layer = layui.layer;

  form.on('submit(store-form)', function (data) {
    layer.msg('表单已提交：' + JSON.stringify(data.field));
    return false;
  });
});
