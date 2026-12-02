frappe.ui.form.on('Email Account', {
	refresh(frm) {
// 		if (frm.doc.enable_outgoing) {
			site_name = window.location.hostname;
			uninstall_link = `https://cloud.frappe.io/dashboard/sites/${site_name}/apps`;
			eds_a_tag = `<a style='text-decoration: underline;' href='https://cloud.frappe.io/marketplace/apps/email_delivery_service'>Email Delivery Service</a>`;
			//make a head request to /api/method/ping and check if response has server header set as 'Frappe Cloud'
			is_frappe_cloud = fetch('/api/method/ping', { method: 'HEAD' }).then(
				(response) => {
					if (response.headers.get('server') === 'Frappe Cloud') {
						return true;
					}
					return false;
				},
			);
			uninstall_a_tag = `<a style='text-decoration: underline;' href='${uninstall_link}'>uninstall the app</a>`;
			if (!is_frappe_cloud) {
				uninstall_a_tag = 'uninstall the app';
			}
			frm.dashboard.set_headline_alert(
				__(
					`You have ${eds_a_tag} app installed due to which emails won't be sent from this account. Please ${uninstall_a_tag} to use current Email Account for sending.`,
				),
				'yellow',
			);
// 		}
	},
});
