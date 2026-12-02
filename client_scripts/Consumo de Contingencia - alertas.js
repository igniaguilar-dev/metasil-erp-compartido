// METASIL · Contingencia en el libro de control (MS-PMO-PR-02-F-02 §12) · 2026-11-17
// La autoriza y registra la PMO; alerta a Gerencia General al 50 % consumido; por encima de lo disponible exige la aprobación de Gerencia General.
frappe.ui.form.on('Consumo de Contingencia', {
  async validate(frm) {
    const d = frm.doc; if (!d.ot) return;
    const c = flt(d.contingencia), disp = flt(d.disponible_antes), m = flt(d.monto);
    if (c > 0) {
      const consumida = (c - disp + m) / c;
      if (m > disp + 0.005 && !d.autorizado_gg) { frappe.msgprint({ title: 'Contingencia agotada', indicator: 'red', message: 'Este consumo (' + m.toFixed(2) + ') supera lo disponible (' + disp.toFixed(2) + '). Todo uso adicional lo aprueba Gerencia General: marca «Aprobado por Gerencia General».' }); frappe.validated = false; return; }
      if (consumida >= 0.5) frappe.show_alert({ message: 'Con este consumo la contingencia queda consumida al ' + (consumida * 100).toFixed(1) + ' %: la PMO alerta a Gerencia General con la proyección al cierre.', indicator: 'orange' }, 10);
    }
  }
});
