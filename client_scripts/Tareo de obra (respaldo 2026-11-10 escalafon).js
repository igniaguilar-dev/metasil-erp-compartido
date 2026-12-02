// Tareo de obra: costo HH por trabajador y código de cargo por línea
function tareo_defaults(frm, row) {
	if (frm.doc.metasil_ot && !row.project) frappe.model.set_value(row.doctype, row.name, "project", frm.doc.metasil_ot);
	if (frm.doc.metasil_fecha && !row.from_time) {
		frappe.model.set_value(row.doctype, row.name, "from_time", frm.doc.metasil_fecha + " 07:30:00");
	}
	if (!row.hours) frappe.model.set_value(row.doctype, row.name, "hours", 8);
}

frappe.ui.form.on("Timesheet", {
	setup(frm) {
		frm.set_query("item_ot", "time_logs", (doc, cdt, cdn) => {
			const row = locals[cdt][cdn];
			return { filters: { ot: row.project || doc.metasil_ot } };
		});
		frm.set_query("metasil_trabajador", "time_logs", () => ({ filters: { status: "Active" } }));
		frm.set_query("metasil_ot", () => ({ filters: { status: "Open" } }));
	},
	refresh(frm) {
		frm.set_intro(frm.doc.docstatus === 0
			? "Tareo diario: elige OT y fecha, luego una línea por trabajador y frente. El costo HH se toma de la ficha del trabajador."
			: "");
		const hh = (frm.doc.time_logs || []).reduce((a, r) => a + flt(r.hours), 0);
		const co = (frm.doc.time_logs || []).reduce((a, r) => a + flt(r.costing_amount), 0);
		frm.dashboard.clear_headline();
		if (hh) frm.dashboard.set_headline(`${(frm.doc.time_logs || []).length} líneas · ${hh} HH · costo ${format_currency(co, frm.doc.currency)}`, "blue");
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
		const e = (await frappe.db.get_value("Employee", row.metasil_trabajador,
			["metasil_categoria", "metasil_costo_hh", "metasil_regimen_laboral"])).message || {};
		tareo_defaults(frm, row);
		if (e.metasil_categoria) await frappe.model.set_value(cdt, cdn, "activity_type", e.metasil_categoria);
		if (!row.partida_de_control) {
			await frappe.model.set_value(cdt, cdn, "partida_de_control",
				e.metasil_categoria === "Ingeniero residente" ? "1001" : "1002");
		}
		// después de activity_type, para que no lo pise la tarifa estándar
		setTimeout(() => frappe.model.set_value(cdt, cdn, "costing_rate", flt(e.metasil_costo_hh)), 400);
	},
});
