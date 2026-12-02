
// PR-02: costo del mantenimiento y efecto en el equipo
function ms_tot(frm){
  let rep=0; (frm.doc.repuestos||[]).forEach(r=>{ const t=Math.round((flt(r.cantidad)*flt(r.costo_unitario))*100)/100; if(flt(r.costo_total)!==t) frappe.model.set_value(r.doctype,r.name,'costo_total',t); rep+=t; });
  frm.set_value('costo_repuestos',rep);
  frm.set_value('costo_total',Math.round((rep+flt(frm.doc.costo_mano_obra)+flt(frm.doc.costo_servicio))*100)/100);
}
frappe.ui.form.on('Mantenimiento de Equipo',{
  costo_mano_obra:ms_tot, costo_servicio:ms_tot,
  validate(frm){ ms_tot(frm);
    if(frm.doc.estado==='Cerrado' && !frm.doc.estado_final) frappe.throw('Indique el estado del equipo al cerrar.');
    if(frm.doc.tipo==='Correctivo' && !frm.doc.falla) frappe.throw('Describa la falla reportada.');
  },
  async after_save(frm){
    const d=frm.doc; const up={};
    if(d.estado!=='Cerrado'){ if(d.tipo==='Correctivo'){ up.estado='En mantenimiento'; up.etiqueta='Roja'; } }
    else { up.estado=d.estado_final; up.etiqueta=d.estado_final==='Operativo'?'Verde':'Roja';
      if(d.tipo==='Preventivo'){ up.ultimo_preventivo=d.fecha; if(flt(d.horometro)) up.horometro_ultimo_prev=d.horometro; }
      if(flt(d.horometro)){ const e=await frappe.db.get_value('Equipo Propio',d.equipo,'horometro_actual'); if(flt(d.horometro)>flt(e.message&&e.message.horometro_actual)){ up.horometro_actual=d.horometro; up.horometro_fecha=d.fecha; } } }
    if(Object.keys(up).length){ await frappe.xcall('frappe.client.set_value',{doctype:'Equipo Propio',name:d.equipo,fieldname:up}); frappe.show_alert({message:'Equipo '+d.equipo+' actualizado',indicator:'green'}); }
  },
  refresh(frm){
    if(!frm.is_new() && (frm.doc.repuestos||[]).some(r=>r.item && !r.requerimiento)) frm.add_custom_button('Pedir repuestos (requerimiento)',()=>{
      const rows=(frm.doc.repuestos||[]).filter(r=>r.item && !r.requerimiento);
      frappe.model.with_doctype('Material Request',()=>{ const mr=frappe.model.get_new_doc('Material Request'); mr.material_request_type='Purchase'; mr.schedule_date=frappe.datetime.add_days(frappe.datetime.get_today(),3);
        rows.forEach(r=>{ const it=frappe.model.add_child(mr,'items'); it.item_code=r.item; it.item_name=r.descripcion; it.qty=r.cantidad||1; it.schedule_date=mr.schedule_date; it.description='Repuesto para '+frm.doc.name+' · equipo '+frm.doc.equipo; });
        frappe.set_route('Form','Material Request',mr.name); });
    });
  }
});
frappe.ui.form.on('Repuesto de Mantenimiento',{ cantidad:ms_tot, costo_unitario:ms_tot, repuestos_remove:ms_tot });
