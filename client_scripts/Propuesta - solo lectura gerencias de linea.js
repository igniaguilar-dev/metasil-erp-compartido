// METASIL · las gerencias de línea (Fabricación, Ingeniería) no editan la propuesta: aprueban u observan su hija desde su módulo. Oficina Técnica corrige y reenvía.
(function(){
const EDITAN=['System Manager','Oficina Tecnica','Jefatura Oficina Tecnica','Projects Manager','Projects User','Accounts Manager'];
const soloRevisa=()=>{const r=frappe.user_roles||[];return (r.includes('Gerencia Fabricacion')||r.includes('Gerencia Ingenieria'))&&!EDITAN.some(x=>r.includes(x));};
const modulo=()=>(frappe.user_roles||[]).includes('Gerencia Ingenieria')?['/desk/metasil/ingenieria?v=aprob','Ingeniería']:['/desk/metasil/fabricacion?v=aprob','Fabricación'];
frappe.ui.form.on('Propuesta',{
  refresh(frm){ if(!soloRevisa()) return; frm.disable_form(); frm.disable_save();
    const m=modulo(); frm.set_intro('Solo consulta: Oficina Técnica modifica la propuesta. Su hija se aprueba u observa desde el módulo '+m[1]+'.','blue');
    frm.add_custom_button('Aprobar u observar en '+m[1],()=>{window.location.href=m[0];}); },
  validate(){ if(soloRevisa()) frappe.throw('Solo Oficina Técnica modifica la propuesta. Si algo debe cambiar, observe la hija desde su módulo.'); },
});
})();
