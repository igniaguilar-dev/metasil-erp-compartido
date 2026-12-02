# ERP METASIL — personalizaciones (copia para desarrollo)

Copia del código y de la configuración propia del ERP METASIL (ERPNext v16 en Frappe Cloud).
Solo incluye la configuración. Los datos (propuestas, OT, personal, escalafón, tarifas) siguen en el ERP y no están aquí.

## Carpetas

| Carpeta | Contenido |
|---|---|
| `bloques_html/` | Módulos METASIL (Comercial, Oficina Técnica, Proyectos, PMO, Almacén, Fabricación, Ingeniería, RRHH, Cotizaciones, Status de Procura): `script.js`, `html.html`, `style.css` y `meta.json` de cada Custom HTML Block |
| `client_scripts/` | Reglas de formularios (`.js`) y su configuración (`.json`) |
| `doctypes/` | DocTypes del módulo METASIL |
| `workspaces/` | Pantallas de inicio de cada módulo |
| `campos_personalizados/` | Custom Fields, por DocType |
| `property_setters/` | Ajustes a campos estándar, por DocType |
| `permisos_personalizados/` | Custom DocPerm, por DocType |
| `formatos_impresion/` | Print Formats propios |
| `notificaciones/`, `dock/`, `roles.json` | Notificaciones, barra de íconos y roles |

## Cómo se actualiza

Se exporta desde el ERP con `frappe.client` y se divide en archivos. Cada exportación es un commit: el historial de git reemplaza a las copias «(respaldo AAAA-MM-DD)» del ERP, que aquí no se incluyen.

Copia de solo lectura para el desarrollador del ERP, generada desde el repositorio principal (exportación del 02/12/2026). Los cambios se proponen con un *pull request*; no subir datos de personal ni del escalafón.
