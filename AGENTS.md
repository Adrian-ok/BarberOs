# AGENTS.md — BarberOs
proyecto de caracter educativo sobre uns web de gestión de turnos y atenciones para una barbería, destinada a clientes, barberos y administradores. 
Su objetivo es organizar las reservas, reducir los tiempos de espera y mejorar el control administrativo.
## Documento de analisis
- Puedes consultar el PDF de analisis del proyecto en `docs/BarberOs_Analisis.md`.
## Stack y estructura
- Frontend: React js, Vite, TypeScript, Tailwind css.
- Backend: Node js, Express js, Postgresql, Zod.
- El proyecto se divide en dos carpetas pricipales, frontend y backend.
## Comandos
- Levantar servidor frontend y backend con `npm run dev`
## Convenciones
- Textos de la interfaz en español.
- Código simple pero profesional, nombres descriptivos y comentarios solo donde aporten.
- Componentes pequeños y reutilizables.
- Diseño limpio y responsive; cualquier pantalla nueva debe verse bien en el móvil.
## Forma de trabajar
- Haz solo lo que se pide: no añadas funcionalidades por tu cuenta.
- Cambios pequeños y enfocados; no reescribas lo que ya funciona.
- Al terminar, resume qué has cambiado y cualquier decisión que deba revisar.
## Memoria
- Al empezar, lee `MEMORY.md` para conocer el estado del proyecto y las decisiones tomadas.
- Al terminar una tarea, actualízalo: estado actual, decisiones importantes (con su porqué) y errores a evitar.
- Mantenlo breve (máximo ~50 líneas): resume o elimina lo que ya no aporte.
- Si algo se convierte en una regla permanente, propón moverlo a `AGENTS.md` en lugar de dejarlo en la memoria.
- No guardes nunca datos sensibles (claves, tokens, datos personales).
## Límites
- ✅ Siempre: respetar las reglas de negocio, mantener los textos en español.
- ✅ Siempre: actualizar `MEMORY.md` al terminar una tarea.
- ✅ Siempre: siempre que este en modo plan, realiza las preguntas necesarias para mejorar la respuesta.
- ✅ Siempre: cuando terminas build, cierra los servidores de desarrollo backend y frontend.
- ✅ Siempre: utiliza las credenciales de acceso de AGENTS.md, para realizar pruebas.
- ⚠ Pregunta antes: crear archivos nuevos, cambiar el formato de los datos guardados.
- 🚫 Nunca: añadir dependencias, frameworks o un paso de build, sin antes consultar.
- 🚫 Nunca: crear nuevos usuarios para pruebas.
## Credenciales de acceso para pruebas.
1. Administrador:
    - Email: admin@example.com
    - Password: Admin123!
2. Barbero:
    - Email: barbero1@example.com
    - Password: Admin123!
3. Cliente:
    - Email: adrianvargasof@gmail.com
    - Password: Admin123! 

## Verificación
- No hay tests ni lint. Probar abriendo el proyecto en el navegador.