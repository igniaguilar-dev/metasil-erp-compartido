// METASIL · Lecciones aprendidas (MS-PMO-PR-01-F-08) · 2026-11-17
frappe.ui.form.on('Leccion Aprendida', { validate(frm) { const d = frm.doc; const e = []; const len = (x) => String(x || '').trim().length;
  if (len(d.que_paso) < 20) e.push('Qué pasó: mínimo 20 caracteres.'); if (len(d.causa) < 10) e.push('Causa: mínimo 10 caracteres.'); if (len(d.que_hacer) < 20) e.push('Qué se hace distinto: mínimo 20 caracteres.');
  if (d.estado === 'Incorporada' && (!d.fecha_estado || !d.evidencia)) e.push('Incorporada: fecha y evidencia (documento y revisión).');
  if (d.estado === 'Descartada' && (!d.fecha_estado || !d.razon_descarte)) e.push('Descartada: fecha y razón.');
  if (!d.registrada_por) d.registrada_por = frappe.session.user;
  if (e.length) { frappe.msgprint({ title: 'Revisa la lección', indicator: 'red', message: e.join('<br>') }); frappe.validated = false; } } });
