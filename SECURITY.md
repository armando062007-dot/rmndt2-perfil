# Seguridad y privacidad

No publiques claves, contraseñas, cookies, credenciales del alojamiento, bases de datos ni registros de visitantes. `.gitignore` excluye los formatos más habituales; no sustituye una revisión antes de cada publicación.

El sitio no necesita secretos en el navegador. El identificador de visita no autentica usuarios ni concede permisos. Solo se muestra el total agregado; la API no expone una lista de visitantes.

## Medidas incluidas

- Consultas SQL parametrizadas y clave primaria para evitar visitas duplicadas.
- Validación de UUID y normalización de mayúsculas.
- Preferencia de la cookie del servidor frente a un identificador modificado en almacenamiento local.
- Cookies con `Secure`, `SameSite=Lax`; la cookie del servidor también es `HttpOnly`.
- Comprobación exacta del tipo JSON, origen y métodos; lectura limitada a 1 KiB incluso sin `Content-Length`, y validación de la estructura antes de escribir.
- Límite persistente y atómico de 30 peticiones POST por conexión IP cada 60 segundos entre visitas y votos, con respuesta 429 y `Retry-After`. No cambia la regla de un voto por IP. Las redes compartidas comparten este límite.
- El limitador guarda HMAC, nunca la IP en claro. La limpieza elimina hasta 16 entradas inactivas de más de 24 horas por solicitud válida; si no hay tráfico, no hay limpieza programada.
- Política de contenido que prohíbe objetos, cambio de URL base, formularios y manejadores de eventos HTML. Se declaran además protecciones contra enmarcado, detección incorrecta de tipo y uso de cámara, micrófono y ubicación, tanto en el Worker como en `_headers`; su entrega por el alojamiento debe comprobarse en producción.
- Respuestas del contador sin caché, sin detalles internos de errores y con protección de interpretación de tipo de contenido.
- Sin dependencias de JavaScript de terceros ni inserción de datos remotos mediante `innerHTML`.
- Recursos y enlaces externos explícitos; enlaces de nueva pestaña con `noopener noreferrer`.

## Límites conocidos

Los votos se deduplican por una HMAC de la IP normalizada recibida del proveedor, con clave privada en D1. Los conteos y el voto de la conexión actual son los únicos datos devueltos; no se ofrece una lista de IP ni de huellas. La unicidad es una restricción del servidor y de la base, no un bloqueo exclusivamente visual. No se acepta votar cuando falta una IP confiable.

El proveedor debe suministrar la IP original en `CF-Connecting-IP`. Un proxy mal configurado que reemplace todas las IP por la suya agruparía visitantes distintos. Las VPN, la rotación de IP y las redes compartidas limitan cualquier regla de un voto por IP.

El contador no es una barrera antifraude: un cliente puede borrar todas sus marcas o generar identificadores nuevos. El límite de solicitudes reduce ráfagas, pero no impide manipulación lenta o distribuida. Bloquear eso de forma absoluta requeriría controles adicionales, por ejemplo cuentas verificadas o protección de abuso en el proveedor. No identificamos hardware ni prometemos una persona por dispositivo. Para limitar solicitudes usamos únicamente la HMAC de la conexión.

El alojamiento inyecta un desafío de seguridad con JavaScript inline variable. No se ha desactivado: imponer `script-src 'self'` lo bloquearía. La CSP actual es parcial; una CSP estricta de scripts requiere integrar nonces desde el proveedor. La política meta de HTML no puede impedir enmarcado; esa protección requiere cabeceras reales.

El límite de la aplicación no sustituye protección de DDoS, cuotas ni rate limiting en el borde, y no limita las lecturas GET. No existe un panel de administrador en la aplicación pública; su edición y despliegue dependen de la cuenta del alojamiento. Usa una contraseña única y doble factor en esa cuenta, GitHub y el proveedor del dominio. No se probaron contraseñas ni autenticación de esos terceros.

El filtrado de bots por agente de usuario es orientativo, no una garantía. Las cookies y el almacenamiento local pueden ser bloqueados por el usuario. Los navegadores distintos del mismo dispositivo pueden aparecer como visitantes diferentes.

Si encuentras un problema, contacta de forma privada con el propietario del repositorio. No abras un issue público que contenga secretos o datos personales. Nunca se puede garantizar riesgo cero: revisa también la configuración y permisos del proveedor de alojamiento.
