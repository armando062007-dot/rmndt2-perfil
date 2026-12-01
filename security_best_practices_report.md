# Revisión de seguridad de RMNDT2

Fecha: 30 de noviembre de 2026 (Ciudad de México).
Sitio autorizado: https://rmndt2.freeddns.org/

## Resumen

Se corrigieron tres puntos: validación insuficiente del cuerpo de solicitudes, ausencia de un límite de escrituras y falta de cabeceras defensivas en el documento público. Las correcciones están publicadas y se comprobaron mediante HTTP. No se demostró ejecución de código, acceso administrativo, lectura de archivos privados ni inyección SQL en las pruebas realizadas. Esto no equivale a certificar que nunca exista otra vulnerabilidad.

La página no implementa cuentas ni un panel de administración propio. La publicación depende del proveedor de alojamiento; no se atacaron sus cuentas, contraseñas ni controles internos. Tampoco se hicieron pruebas de carga, DDoS, fuerza bruta o ataques contra Instagram, GitHub u otros terceros.

Las pruebas que insertan registros usan SQLite en memoria. En producción se hicieron lecturas y peticiones deliberadamente inválidas, rechazadas antes de insertar visitas o votos. No se borraron ni reiniciaron los registros reales. Los totales pueden cambiar por visitas legítimas mientras se verifica la página.

## Hallazgos corregidos

### SEC-01 — Validación incompleta de solicitudes (media, corregido)

- Ubicación: `worker/index.mjs`, `readJsonBody` (línea 67) y validación de POST (líneas 159–172; los números pueden variar con cambios posteriores).
- Evidencia anterior: `Content-Type.startsWith('application/json')` aceptaba `application/json-evil`; el endpoint de visitas no leía el cuerpo. En una base aislada, JSON mal formado, campos inesperados y un cuerpo de más de 1 KiB sin longitud declarada producían HTTP 200 y una visita.
- Impacto: solicitudes que debían rechazarse podían escribir en el contador. No se observó que esos contenidos se ejecutaran ni llegaran a una consulta SQL sin parametrizar.
- Corrección: comparación exacta del tipo MIME, lectura por fragmentos limitada a 1 KiB, JSON válido y estructura estricta antes de cualquier escritura. Se conserva la compatibilidad de visitas con un cuerpo vacío; votos requieren exclusivamente `vote: up|down`.
- Verificación: los casos anteriores ahora devuelven 415/400 y no alteran las tablas de visitantes o votos. En producción se confirmaron 400 para JSON inválido y 415 para tipo MIME falso.
- Falsos positivos: no se presenta como un acceso de administrador ni como inyección SQL; su impacto probado es validación y consistencia del contador.

### SEC-02 — Escrituras públicas sin límite de frecuencia (media, mitigado)

- Ubicación: `worker/index.mjs`, `limitWrites` (línea 84); esquema en `drizzle/0002_request_limits.sql`.
- Evidencia anterior: cada POST válido podía alcanzar D1, sin un límite de peticiones en la aplicación. Un cliente que inventaba UUID podía sumar visitas distintas.
- Impacto: facilitar ráfagas automatizadas, consumo de operaciones y manipulación de la métrica. No se saturó el servicio real para comprobarlo.
- Corrección: límite compartido de 30 POST por IP en 60 segundos para visitas y votos, mediante una actualización atómica persistente; devuelve 429 y `Retry-After`. La identidad del limitador es una HMAC con clave privada de servidor, no una IP en claro.
- Verificación aislada: 35 solicitudes simultáneas desde una dirección producen 30 respuestas 200 y 5 respuestas 429; otra dirección conserva acceso. Las lecturas GET siguen disponibles y las ventanas vencidas se recuperan. No hay duplicación de votos bajo concurrencia.
- Retención: se eliminan hasta 16 entradas inactivas de más de 24 horas en cada POST válido; sin tráfico no hay tarea periódica de borrado.
- Límites: las redes compartidas comparten cuota. La IP debe venir correctamente del borde Cloudflare, no de un proxy que confíe en cabeceras del visitante. Este control no bloquea abuso lento/distribuido, rotación de IP ni DDoS, y no limita GET. Para protección volumétrica hace falta control en el proveedor.

### SEC-03 — Documento sin protección contra enmarcado (baja, corregido para el HTML)

- Ubicación: `worker/index.mjs`, `securityHeaders` (línea 5) y entrega del documento (línea 131); `scripts/build-counter.mjs`, incorporación del HTML al Worker (líneas 11–20); `src/index.html`, política meta (línea 5).
- Evidencia: antes de los cambios, la respuesta pública de `/` carecía de CSP, `X-Frame-Options` y `X-Content-Type-Options`. Una primera publicación demostró que el alojamiento ignoraba `_headers` y no ejecutaba el Worker para HTML estático existente.
- Impacto: otros sitios podían intentar incrustar la página para engañar a visitantes al interactuar con los controles. No se construyó una campaña ni se intentó inducir votos reales.
- Corrección: el HTML editable se movió a `src/index.html` y se incorpora al Worker al construir, evitando una copia HTML estática que omita las cabeceras. El documento responde con `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'`, `nosniff`, política de referencia y bloqueo de cámara, micrófono y ubicación.
- Verificación: `/` e `/index.html` se sirven con cabeceras de protección. El diseño, música, video e iconos se conservan. El Worker generado también se prueba sin acceso a D1.
- Límite relevante: los archivos estáticos de JS/fuentes siguen siendo entregados directamente por el proveedor sin todas esas cabeceras. La página principal sí queda protegida. No se atribuye a una política meta una capacidad de impedir enmarcado: esta depende de la cabecera HTTP realmente verificada.

## Riesgos y verificaciones pendientes

### SEC-04 — Métrica anónima, no identidad verificada (baja, residual)

Ubicación: `worker/index.mjs`, generación/validación de UUID y cookie de visitante. Un visitante puede borrar todo su almacenamiento o inventar identificadores; el límite de frecuencia reduce ráfagas, no garantiza una visita por persona o dispositivo físico. No debe usarse este contador para premios, pagos o permisos. No se añadió seguimiento invasivo ni un sistema de cuentas sin pedirlo.

### SEC-05 — CSP de scripts parcial (baja, residual)

El proveedor inyecta JavaScript inline de seguridad que cambia entre respuestas: se verificaron dos huellas distintas. Bloquear todos los scripts inline mediante una política estricta rompería ese desafío. Se mantuvo intacto y no se añadió `unsafe-inline` ni `unsafe-eval` a una política de scripts. La CSP actual bloquea objetos, cambio de URL base, formularios, manejadores de eventos HTML e incrustación del documento, pero no constituye una lista estricta de scripts permitidos. Una política completa requiere integrar nonces con el proveedor. No se encontró un flujo de datos no confiables hacia `innerHTML`, `eval`, eventos HTML ni inserción dinámica de scripts en el cliente revisado.

No se automatizó un navegador real en esta revisión porque la infraestructura de control no estaba disponible. La validación de cabeceras es HTTP y la de código/DOM es estática y mediante pruebas de Node; no se presenta como una demostración completa de explotación XSS o clickjacking en navegador. No se probó el segundo factor de las cuentas del propietario. Se recomienda habilitarlo en alojamiento, dominio y GitHub, con contraseñas únicas.

## Pruebas y resultados

Ejecutar desde la raíz del repositorio, con Node.js 24 o posterior:

```sh
node scripts/build-counter.mjs
node scripts/test-security.mjs
node scripts/test-counter.mjs
node scripts/test-votes.mjs
node scripts/test-holiday.mjs
```

Resultado: las cuatro suites pasan. La suite nueva incluye 12 solicitudes adversariales: origen externo, subdominio vecino, origen con sufijo engañoso, origen opaco, tipo MIME falso, JSON inválido, campos inesperados, cuerpo sin longitud declarada excesivo, intento SQL en voto, HTML malicioso en voto, campo de prototipo y método no permitido. Además comprueba límite concurrente, recuperación, separación por IP, rechazo sin IP confiable, almacenamiento de HMAC y entrega protegida del HTML generado.

Las suites existentes verifican cookies, prioridad de identidad del servidor, deduplicación, normalización IPv4/IPv6, voto único incluso con solicitudes simultáneas, conservación de rondas del contador y compatibilidad del diseño navideño y los medios.

En el sitio público, las rutas `/.env`, `/.git/config`, `/.openai/hosting.json`, `/worker/index.mjs`, `/drizzle/0000_profile_visitors.sql`, `/api/admin` y `/api/reset` respondieron 404. Una marca de prueba en la consulta URL no se reflejó en HTML y un parámetro `next` no provocó redirección. No se detectó CORS permisivo en las respuestas consultadas. Estos son casos acotados, no un barrido exhaustivo.

La revisión preventiva del repositorio exportado comprueba patrones comunes de credenciales y archivos privados; no reemplaza un detector completo ni garantiza que todo secreto posible sea reconocible. La configuración privada del alojamiento y los datos reales no se copian al repositorio de GitHub.

## Fuentes de criterios

- [OWASP: prevención de solicitudes entre sitios](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
- [OWASP: prevención de XSS en el DOM](https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html).
- [Cloudflare: cabeceras de recursos estáticos y respuestas Worker](https://developers.cloudflare.com/workers/static-assets/headers/).
- [MDN: Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP).

Estas fuentes sirven de guía; las afirmaciones sobre este sitio se basan en su código y en las comprobaciones descritas, no en asumir que una configuración escrita llegó al navegador.
