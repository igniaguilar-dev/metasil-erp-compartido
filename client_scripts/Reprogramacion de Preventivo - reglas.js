
frappe.ui.form.on('Reprogramacion de Preventivo',{
  validate(frm){ if(frm.doc.nueva_fecha && frm.doc.vencia && frm.doc.nueva_fecha<=frm.doc.vencia) frappe.throw('La nueva fecha debe ser posterior a la fecha en que vencía.'); },
  refresh(frm){
    if(frm.doc.estado==='Pendiente' && !frm.is_new() && (frappe.user.has_role('Gerencia Fabricacion')||frappe.user.has_role('System Manager'))){
      ['Aprobada','Rechazada'].forEach(dec=>frm.add_custom_button(dec==='Aprobada'?'Aprobar':'Rechazar',()=>{
        frappe.prompt([{fieldname:'c',fieldtype:'Small Text',label:'Comentario',reqd:dec==='Rechazada'?1:0}],async(x)=>{ await frm.set_value({estado:dec,aprobado_por:frappe.session.user,fecha_decision:frappe.datetime.now_datetime(),comentario:x.c||''}); await frm.save(); },dec);
      },'Jefatura de Fabricación'));
    }
  }
});
