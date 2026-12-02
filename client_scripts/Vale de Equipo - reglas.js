
// PR-02: no sale un equipo sin familia, operativo y con certificado vigente
frappe.ui.form.on('Vale de Equipo',{
  async validate(frm){
    const d=frm.doc; if(d.tipo!=='Salida') return;
    const r=await frappe.db.get_value('Equipo Propio',d.equipo,['estado','familia_tarifa','requiere_certificado','certificado_vence','etiqueta']); const e=r.message||{};
    if(e.estado!=='Operativo' || e.etiqueta==='Roja') frappe.throw('El equipo no está operativo (estado '+(e.estado||'—')+'). No sale a una orden.');
    if(!e.familia_tarifa) frappe.throw('El equipo no tiene familia de tarifa: no se asigna a una orden.');
    if(e.requiere_certificado && (!e.certificado_vence || e.certificado_vence < d.fecha)) frappe.throw('Certificado de inspección vencido o sin fecha: no sale a una orden.');
    frm.set_value('certificado_vigente', e.requiere_certificado?1:0);
  },
  async after_save(frm){
    const d=frm.doc; const up = d.tipo==='Salida' ? {ot_actual:d.ot, ubicacion:d.ot} : {ot_actual:'', ubicacion:'Taller'};
    if(flt(d.horometro)){ up.horometro_actual=d.horometro; up.horometro_fecha=d.fecha; }
    if(d.tipo==='Retorno' && d.estado_equipo==='Dañado'){ up.estado='Inoperativo'; up.etiqueta='Roja'; }
    await frappe.xcall('frappe.client.set_value',{doctype:'Equipo Propio',name:d.equipo,fieldname:up});
    frappe.show_alert({message:'Ubicación del equipo actualizada',indicator:'green'});
  }
});
