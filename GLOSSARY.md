# Glossary (Spanish identifiers → English)

The code base uses **Spanish identifiers** (file, function, table and variable names) because Spanish is the language
of the product's first users. Comments and docs are in English. Common terms:

| Spanish                           | English                         | Meaning here                                                        |
| --------------------------------- | ------------------------------- | ------------------------------------------------------------------- |
| titular                           | owner                           | The single person responsible for the service; role `owner`         |
| delegado / administrador delegado | delegated admin                 | Role `admin`; limited by permissions in `admin_grants`              |
| usuario                           | user                            | Ordinary account                                                    |
| permisos (por área y nivel)       | permissions (by area and level) | `users_*`, `moderation_*`, `invitations_*`; "manage" implies "view" |
| bandeja                           | inbox                           | List of posts proposed by the agent, waiting for approval           |
| cola                              | queue                           | The proposals as stored by the MCP server                           |
| servidor (MCP)                    | (MCP) server                    | A tool server the agent can use, e.g. an Instagram publisher        |
| externo / plataforma              | external / platform             | Server added by a user / server operated by the owner               |
| declaración de confianza          | trust declaration               | Explicit, recorded acceptance of risk for an external server        |
| pasarela / gateway                | gateway                         | The `/mcp/<slug>` door agents use                                   |
| ficha / token de gateway          | gateway token                   | Scoped credential for the agent (stored hashed)                     |
| bóveda                            | vault                           | Envelope-encryption helper holding the data key                     |
| clave de datos / clave maestra    | data key / master key           | Encrypts secrets / wraps the data key                               |
| auditoría                         | audit trail                     | Append-only record of actions                                       |
| denuncia                          | report                          | Notice of illegal content (DSA art. 16)                             |
| aviso                             | warning / notice                | Moderation warning (1–3) **or** an in-app notification, by context  |
| suspensión / bloqueo              | suspension / block              | Account states `suspended` and `blocked`                            |
| medida                            | measure                         | A moderation action recorded against an account                     |
| invitación                        | invitation                      | Registration is invitation-only                                     |
| baja                              | account deletion                | Self-service deletion with a 14-day grace period                    |
| papelera                          | trash                           | Soft-deleted items kept for a configurable period                   |
| esquema                           | schema                          | Database schema (`bd/esquema.ts`)                                   |
| manejador                         | handler                         | Function behind an API route                                        |
| enrutador / rutas                 | router / routes                 | `http/enrutador.ts`, `http/rutas.ts`                                |
| siembra / sembrar                 | seeding / to seed               | Creating the first data (owner, sample data)                        |
| pruebas                           | tests                           | `src/pruebas/`                                                      |
| correo                            | email / mail                    | `servidor/correo/`                                                  |
| buzón                             | mailbox                         | The demo's local mailbox at `/dev/correos`                          |
| datos de ejemplo / mock           | sample data / mock              | Browser-only data source for UI work; never ships to production     |
