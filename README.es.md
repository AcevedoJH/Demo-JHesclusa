# JHesclusa (resumen en español)

**Tu agente propone. Tú decides.** Panel que conecta un agente de IA (p. ej. Claude Code) con tus herramientas mediante
servidores [MCP](https://modelcontextprotocol.io), con **aprobación humana antes de publicar o enviar nada**.

> 🔒 **Todos los derechos reservados.** Código compartido solo para revisión y evaluación (portafolio): sin licencia
> de uso, copia ni redistribución.

- **Aplicación real:** <https://jhesclusa.acevedojavier.dev>
- **Uso real:** publica en Instagram [@recuperafit](https://www.instagram.com/recuperafit/): el agente propone la
  publicación, queda en la bandeja y una persona la revisa y aprueba.
- **Hecho con Claude Code:** yo diseñé el producto y decidí y revisé cada cambio; Claude Code escribió la mayor parte
  del código bajo esa dirección, con pruebas como red de seguridad.

## Probarlo en local

```bash
npm install
npm run demo        # la primera vez compila (unos minutos)
# abre http://localhost:3000
```

Ejecuta el **servidor real** con una base de datos embebida (PGlite) y datos de ejemplo. No sale ningún correo: los
mensajes (códigos 2FA, invitaciones…) aparecen en <http://localhost:3000/dev/correos>, junto a las cuentas de ejemplo
(`owner@demo.example`, `admin.users@…`, `admin.moderation@…`, `alice@…`, `bob@…`, `carol@…`; clave `demo-password-2026`).
Para reiniciar la demo, páralo y borra `.demo-data/`. Solo arranca en `localhost`.

Más detalle (en inglés): [`README.md`](README.md), [`ARCHITECTURE.md`](ARCHITECTURE.md), [`SECURITY.md`](SECURITY.md),
[`GLOSSARY.md`](GLOSSARY.md). Los identificadores del código están en español; el glosario los traduce.
