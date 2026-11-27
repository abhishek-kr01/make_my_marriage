# Make My Marriage repository guidance

- Consult the [design documents](docs/) and [approved clarifications](docs/APPROVED_CLARIFICATIONS.md) for product rules. Discuss conflicting requirements before implementing a change.
- Check the local design inventory and latest relevant desktop and mobile frames in the Make My Marriage Stitch project before building or changing UI or UX. Use the newest available designs for visual details and adapt established patterns where variants are missing. Follow approved product and security requirements for behavior.
- Keep all private design references local under `docs/design/`, including prompts, inventories, exports, screenshots, generated source and visual review records. Preserve the local files, exclude them from repository-wide checks, and never stage, commit, force-add or push them. Before any authorized commit, inspect staged files for design references, archives, screenshots and secrets.
- Update [Project status](docs/PROJECT_STATUS.md) in the same change whenever you complete a major feature or milestone. Record the date, what shipped, and any remaining work that affects its status. Update an existing entry when its status changes.
- Keep a single npm-managed Next.js App Router application. Keep Route Handlers thin and put business rules in feature services. Add dependencies and directories when code uses them.
- Follow the folder responsibilities in [System design §4.3](docs/SYSTEM_DESIGN.md#43-proposed-repository-layout) and use versioned [database migrations](docs/DATABASE_DESIGN.md#122-index-and-migration-workflow) for production indexes.
- For framework-specific behavior, consult the Next.js documentation for the installed version. Use the bundled guides in `node_modules/next/dist/docs/` when available.
- Default to Server Components. Keep integrations, credentials, persistence, and authorization server-only. Use explicit DTOs and validation at input boundaries.
- Derive wedding scope from trusted access context. Check current session and membership or the relevant guest credential, and apply the resulting wedding scope to reads, writes, aggregates, and relationship checks. Preserve the last-Admin and one-active-membership invariants.
- Use kebab-case filenames, relative imports within a feature, and `@/` across directories. Keep the interface light-only and use the semantic brand tokens in `src/app/globals.css`.
- Keep `package-lock.json` synchronized. Before handing off a change, run the relevant validation commands from the README.
