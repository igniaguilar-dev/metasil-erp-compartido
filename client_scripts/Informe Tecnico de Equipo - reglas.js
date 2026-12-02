
frappe.ui.form.on('Informe Tecnico de Equipo',{
  costo_reparacion(frm){ frm.trigger('calc'); }, valor_reposicion(frm){ frm.trigger('calc'); },
  calc(frm){ const v=flt(frm.doc.valor_reposicion); frm.set_value('pct_reposicion', v? Math.round(flt(frm.doc.costo_reparacion)/v*10000)/100 : 0); },
  async equipo(frm){ if(!frm.doc.equipo) return;
    const m=await frappe.xcall('frappe.client.get_list',{doctype:'Mantenimiento de Equipo',filters:{equipo:frm.doc.equipo},fields:['costo_total'],limit_page_length:0});
    frm.set_value('costo_acumulado', m.reduce((t,x)=>t+flt(x.costo_total),0));
    const e=await frappe.db.get_value('Equipo Propio',frm.doc.equipo,'valor_reposicion'); if(e.message && !frm.doc.valor_reposicion) frm.set_value('valor_reposicion',e.message.valor_reposicion); },
  refresh(frm){
    if(frm.is_new() && frm.doc.equipo && !frm.doc.costo_acumulado) frm.trigger('equipo');
    if(frm.doc.estado==='Enviado a Gerencia General' && (frappe.user.has_role('Gerencia General')||frappe.user.has_role('System Manager'))){
      ['Aprobado','Rechazado'].forEach(dec=>frm.add_custom_button(dec==='Aprobado'?'Aprobar':'Rechazar',()=>{
        frappe.prompt([{fieldname:'c',fieldtype:'Small Text',label:'Comentario',reqd:dec==='Rechazado'?1:0}],async(x)=>{
          await frm.set_value({estado:dec,aprobado_por:frappe.session.user,fecha_decision:frappe.datetime.now_datetime(),comentario_gg:x.c||''}); await frm.save();
          if(dec==='Aprobado' && frm.doc.recomendacion==='Dar de baja') await frappe.xcall('frappe.client.set_value',{doctype:'Equipo Propio',name:frm.doc.equipo,fieldname:{estado:'Dado de baja',etiqueta:'Roja'}});
        },dec==='Aprobado'?'Aprobar informe':'Rechazar informe');
      },'Gerencia General'));
    }
    if(frm.doc.estado==='Borrador' && !frm.is_new()) frm.add_custom_button('Enviar a Gerencia General',async()=>{ await frm.set_value('estado','Enviado a Gerencia General'); await frm.save(); });
  }
});
