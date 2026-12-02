function rhTarifa(b){const h=flt(b.horas_base)||1;return b.familia==='CC'?(flt(b.referencia)*flt(b.factor)+flt(b.monto_fijo_dia))/h:flt(b.referencia)*flt(b.factor)/h;}
function rhCalc(frm,cdt,cdn){const b=locals[cdt][cdn];frappe.model.set_value(cdt,cdn,'tarifa_hora',rhTarifa(b));}
frappe.ui.form.on('Banda de Escalafon',{referencia:rhCalc,factor:rhCalc,monto_fijo_dia:rhCalc,horas_base:rhCalc,familia:rhCalc});
frappe.ui.form.on('Revision de Escalafon',{
  refresh(frm){
    if(['Aprobada','Reemplazada'].includes(frm.doc.estado)&&!frappe.user.has_role('System Manager')){frm.set_read_only();frm.disable_save();frm.set_intro('Revisión aprobada: no se edita. Crea una nueva revisión desde el módulo Recursos Humanos.','blue');}
    frm.add_custom_button('Ir al módulo Recursos Humanos',()=>frappe.set_route('recursos-humanos'));
  },
  validate(frm){(frm.doc.bandas||[]).forEach(b=>{b.tarifa_hora=rhTarifa(b);});}
});
