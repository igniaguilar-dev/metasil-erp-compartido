// Tareo de obra: tarifa del escalafón por cargo (misma regla que el tareo diario del bloque Proyectos)
// Cargo previsto en el APU de la partida -> precio META del artículo; si no -> tarifa del cargo según régimen de la OT ÷ tipo de cambio de la propuesta (no previsto).
function tareo_defaults(frm, row) {
	if (frm.doc.metasil_ot && !row.project) frappe.model.set_value(row.doctype, row.name, "project", frm.doc.metasil_ot);
	if (frm.doc.metasil_fecha && !row.from_time) {
		frappe.model.set_value(row.doctype, row.name, "from_time", frm.doc.metasil_fecha + " 07:30:00");
	}
	if (!row.hours) frappe.model.set_value(row.doctype, row.name, "hours", 8);
}

const TAREO_OT = {};
async function tareo_ot(ot) {
	if (TAREO_OT[ot]) return TAREO_OT[ot];
	const p = (await frappe.db.get_value("Project", ot, ["metasil_regimen", "metasil_propuesta"])).message || {};
	let tc = 0;
	if (p.metasil_propuesta) tc = flt(((await frappe.db.get_value("Propuesta", p.metasil_propuesta, "tipo_cambio")).message || {}).tipo_cambio);
	return (TAREO_OT[ot] = { reg: p.metasil_regimen || "", tc: tc || 3.75 });
}

async function tareo_tarifa(frm, cdt, cdn) {
	const row = locals[cdt][cdn];
	const ot = row.project || frm.doc.metasil_ot;
	if (!row.metasil_cargo || !ot) return;
	const o = await tareo_ot(ot);
	let a = null;
	if (row.partida_ot) {
		a = (await frappe.db.get_list("Articulo de OT", {
			filters: { partida_ot: row.partida_ot, recurso: row.metasil_cargo, es_mano_obra: 1 },
			fields: ["name", "precio_meta", "partida_control"], limit: 1,
		}))[0] || null;
	}
	let usd, soles, pc;
	if (a) { usd = flt(a.precio_meta); soles = usd * o.tc; pc = a.partida_control; }
	else {
		const it = (await frappe.db.get_value("Item", row.metasil_cargo, ["metasil_tarifa_cc", "metasil_tarifa_rg", "metasil_partida_control"])).message || {};
		const cc = flt(it.metasil_tarifa_cc), rg = flt(it.metasil_tarifa_rg);
		soles = o.reg === "CC" ? (cc || rg) : (rg || cc); usd = soles / o.tc; pc = it.metasil_partida_control;
	}
	await frappe.model.set_value(cdt, cdn, {
		articulo_ot: a ? a.name : null,
		metasil_tarifa_soles: Math.round(soles * 1e6) / 1e6,
		metasil_no_previsto: row.partida_ot && !a ? 1 : 0,
	});
	if (pc) await frappe.model.set_value(cdt, cdn, "partida_de_control", pc);
	if (!usd) frappe.show_alert({ message: "El cargo " + row.metasil_cargo + " no tiene tarifa en el escalafón.", indicator: "orange" });
	// después de activity_type, para que no lo pise la tarifa estándar
	setTimeout(() => frappe.model.set_value(cdt, cdn, "costing_rate", Math.round(usd * 1e6) / 1e6), 400);
}

frappe.ui.form.on("Timesheet", {
	setup(frm) {
		frm.set_query("item_ot", "time_logs", (doc, cdt, cdn) => {
			const row = locals[cdt][cdn];
			return { filters: { ot: row.project || doc.metasil_ot } };
		});
		frm.set_query("partida_ot", "time_logs", (doc, cdt, cdn) => {
			const row = locals[cdt][cdn];
			return { filters: { ot: row.project || doc.metasil_ot } };
		});
		frm.set_query("metasil_cargo", "time_logs", () => ({ filters: { metasil_naturaleza: "Cargo" } }));
		frm.set_query("metasil_trabajador", "time_logs", () => ({ filters: { status: "Active" } }));
		frm.set_query("metasil_ot", () => ({ filters: { status: "Open" } }));
	},
	refresh(frm) {
		frm.set_intro(frm.doc.docstatus === 0
			? "Tareo diario: elige OT y fecha, luego una línea por trabajador y partida de obra. La tarifa sale del escalafón según el cargo (la del APU si el cargo estaba previsto en la partida). Más fácil: Proyectos › ficha de la OT › Tareo diario."
			: "");
		const hh = (frm.doc.time_logs || []).reduce((a, r) => a + flt(r.hours), 0);
		const co = (frm.doc.time_logs || []).reduce((a, r) => a + flt(r.costing_amount), 0);
		frm.dashboard.clear_headline();
		if (hh) frm.dashboard.set_headline(`${(frm.doc.time_logs || []).length} líneas · ${hh} HH · costo ${format_currency(co, frm.doc.currency)}`, "blue");
	},
	validate(frm) {
		const malas = (frm.doc.time_logs || []).filter((r) => r.metasil_trabajador && !r.metasil_cargo);
		if (malas.length) frappe.throw("Falta el cargo del escalafón en las filas " + malas.map((r) => r.idx).join(", ") + ". Llénalo en la ficha del trabajador o en la fila.");
	},
	metasil_ot(frm) {
		(frm.doc.time_logs || []).forEach(r => {
			if (!r.project) frappe.model.set_value(r.doctype, r.name, "project", frm.doc.metasil_ot);
		});
	},
	metasil_fecha(frm) {
		(frm.doc.time_logs || []).forEach(r => {
			frappe.model.set_value(r.doctype, r.name, "from_time", frm.doc.metasil_fecha + " 07:30:00");
		});
	},
});

frappe.ui.form.on("Timesheet Detail", {
	time_logs_add(frm, cdt, cdn) {
		tareo_defaults(frm, locals[cdt][cdn]);
	},
	async metasil_trabajador(frm, cdt, cdn) {
		const row = locals[cdt][cdn];
		if (!row.metasil_trabajador) return;
		const e = (await frappe.db.get_value("Employee", row.metasil_trabajador, ["metasil_categoria", "metasil_cargo"])).message || {};
		tareo_defaults(frm, row);
		if (e.metasil_categoria) await frappe.model.set_value(cdt, cdn, "activity_type", e.metasil_categoria);
		if (!e.metasil_cargo) frappe.msgprint("El trabajador no tiene «Cargo del escalafón» en su ficha: elige el cargo en la fila.");
		if (e.metasil_cargo && e.metasil_cargo !== row.metasil_cargo) await frappe.model.set_value(cdt, cdn, "metasil_cargo", e.metasil_cargo);
		else await tareo_tarifa(frm, cdt, cdn);
	},
	async partida_ot(frm, cdt, cdn) {
		const row = locals[cdt][cdn];
		if (row.partida_ot) {
			const v = (await frappe.db.get_value("Partida de OT", row.partida_ot, ["ot", "item_ot", "fase"])).message || {};
			await frappe.model.set_value(cdt, cdn, { project: row.project || v.ot, item_ot: v.item_ot, fase_de_ejecucion: v.fase });
		}
		await tareo_tarifa(frm, cdt, cdn);
	},
	metasil_cargo(frm, cdt, cdn) {
		return tareo_tarifa(frm, cdt, cdn);
	},
});
