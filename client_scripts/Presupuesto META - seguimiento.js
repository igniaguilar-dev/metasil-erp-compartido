// Presupuesto META: totales, filtros y seguimiento contra lo real
const META_KEY = r => [r.item_ot, r.fase, r.partida].join('|');

function meta_totales(frm) {
	let t = { meta: 0, com: 0, mo: 0, eje: 0, fac: 0 };
	(frm.doc.lineas || []).forEach(r => {
		r.moneda = frm.doc.moneda;
		t.meta += flt(r.monto_meta);
		t.com += flt(r.comprometido);
		t.mo += flt(r.mano_obra);
		t.eje += flt(r.ejecutado);
		t.fac += flt(r.facturado);
	});
	frm.doc.total_meta = t.meta;
	frm.doc.total_comprometido = t.com;
	frm.doc.total_mano_obra = t.mo;
	frm.doc.total_ejecutado = t.eje;
	frm.doc.total_facturado = t.fac;
	frm.doc.total_saldo = t.meta - t.com - t.mo;
	frm.doc.pct_ejecutado = t.meta ? Math.round((t.eje / t.meta) * 1000) / 10 : 0;
	frm.refresh_fields();
}

async function meta_leer(doctype, parent, amount, ot, extra) {
	const filters = [["docstatus", "=", 1], ["project", "=", ot]].concat(extra || []);
	const r = await frappe.call({
		method: "frappe.client.get_list",
		args: {
			doctype, parent, filters, limit_page_length: 0,
			fields: ["item_ot", "fase_de_ejecucion", "partida_de_control", amount + " as monto"],
		},
	});
	const m = {};
	(r.message || []).forEach(x => {
		const k = [x.item_ot, x.fase_de_ejecucion, x.partida_de_control].join("|");
		m[k] = (m[k] || 0) + flt(x.monto);
	});
	return m;
}

async function meta_actualizar(frm) {
	const ot = frm.doc.ot;
	const [oc, sal, fac, mo] = await Promise.all([
		meta_leer("Purchase Order Item", "Purchase Order", "base_net_amount", ot),
		meta_leer("Stock Entry Detail", "Stock Entry", "amount", ot, [["t_warehouse", "is", "not set"]]),
		meta_leer("Purchase Invoice Item", "Purchase Invoice", "base_net_amount", ot),
		meta_leer("Timesheet Detail", "Timesheet", "base_costing_amount", ot),
	]);
	const usadas = new Set();
	(frm.doc.lineas || []).forEach(r => {
		const k = META_KEY(r);
		usadas.add(k);
		r.comprometido = oc[k] || 0;
		r.mano_obra = mo[k] || 0;
		r.ejecutado = (sal[k] || 0) + r.mano_obra;
		r.facturado = fac[k] || 0;
		r.saldo = flt(r.monto_meta) - r.comprometido - r.mano_obra;
		r.pct_ejecutado = r.monto_meta ? Math.round((r.ejecutado / r.monto_meta) * 1000) / 10 : 0;
	});
	const fuera = [];
	new Set([...Object.keys(oc), ...Object.keys(sal), ...Object.keys(fac), ...Object.keys(mo)]).forEach(k => {
		if (!usadas.has(k)) {
			fuera.push(k.replace(/\|/g, " · ") + ": OC " + format_currency(oc[k] || 0, frm.doc.moneda)
				+ ", salidas " + format_currency(sal[k] || 0, frm.doc.moneda)
				+ ", mano de obra " + format_currency(mo[k] || 0, frm.doc.moneda));
		}
	});
	frm.doc.fuera_meta = fuera.length ? fuera.join("\n") : "Ninguno";
	frm.doc.ultima_actualizacion = frappe.datetime.now_datetime();
	meta_totales(frm);
	frm.dirty();
	await frm.save(frm.doc.docstatus === 1 ? "Update" : "Save");
	frappe.show_alert({ message: "Seguimiento actualizado", indicator: "green" });
}

frappe.ui.form.on("Presupuesto META", {
	setup(frm) {
		frm.set_query("item_ot", "lineas", () => ({ filters: { ot: frm.doc.ot } }));
	},
	refresh(frm) {
		if (!frm.is_new() && frm.doc.ot) {
			frm.add_custom_button("Actualizar seguimiento", () => meta_actualizar(frm));
		}
		const p = flt(frm.doc.pct_ejecutado);
		frm.dashboard.clear_headline();
		if (frm.doc.total_meta) {
			frm.dashboard.set_headline(
				`META ${format_currency(frm.doc.total_meta, frm.doc.moneda)} · comprometido ${format_currency(frm.doc.total_comprometido, frm.doc.moneda)} · mano de obra ${format_currency(frm.doc.total_mano_obra, frm.doc.moneda)} · ejecutado ${p.toFixed(1)} %`,
				p > 100 ? "red" : p > 80 ? "orange" : "blue"
			);
		}
	},
	moneda: meta_totales,
	validate: meta_totales,
});

frappe.ui.form.on("Presupuesto META Linea", {
	monto_meta: meta_totales,
	lineas_remove: meta_totales,
});
