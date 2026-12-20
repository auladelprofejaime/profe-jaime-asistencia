# Control de baño — 3.º A vespertino

Terminal independiente: instalar desde Safari con Añadir a pantalla de inicio. En App Docente, abrir Seguimiento 3.º A → Control de baño → Configuración y autorización. Generar código de un solo uso, válido por diez minutos, e introducirlo en el iPhone. Activar sonidos y captura antes de activar Acceso guiado. Comenzar la jornada desde el panel.

La terminal usa el ID textual existente de students (no matrícula ni conversiones numéricas), una credencial de dispositivo independiente, un padrón mínimo sincronizado, IndexedDB y una cola idempotente. No se muestra información de calificaciones. La jornada debe iniciarse y terminarse desde el panel. No se inventan regresos.

Los cambios de esquema están registrados en Supabase (isolated_bath_control_3a). Los trabajos exclusivos bath-control-monitor y bath-control-push-dispatch ejecutan alertas y despacho de avisos. Solo el titular recibe notificaciones y solo una terminal autorizada puede registrar eventos. Los avisos de tiempo excedido se posponen cuando hay indicios de desconexión para evitar avisos de un regreso aún no sincronizado. No se generan sanciones.

Para suspender sin pérdida de historial: desactivar la terminal en el panel (sincronizar antes los pendientes), finalizar jornada y, si es necesario, revocar. Para revertir el frontend, revertir exclusivamente el commit de integración; conservar las tablas y movimientos de Supabase. No borrar el almacenamiento del iPhone si hay pendientes. El cron de push no hace solicitudes cuando no existen notificaciones pendientes.

Pruebas físicas necesarias: Safari/iOS, lector HID y terminador Enter/Tab, audio con volumen y gaveta cerrada, acceso guiado, conexión Bluetooth, recepción push real, pérdida y recuperación de red. El navegador web no puede confirmar el estado físico del Bluetooth.
