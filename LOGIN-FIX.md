# V6.1.2 login diagnostics patch

Extract this flat archive into a separate folder. Keep existing .env.local and offline records. Copy a known-working environment configuration only for authentication checks; it may point to production. Never test payments against production. Restart Next after environment changes.

Changes: reject example credentials and malformed URL, support legacy anon environment variable, handle client initialization and session/profile/auth exceptions, show diagnostic messages and session reload option. No role or SQL changes. No password reset performed. No version bump (staging patch).

Validation: 41/41 node tests passed using globally installed TypeScript via NODE_PATH. Three changed TypeScript files passed syntax transpilation. Full typecheck, build, browser and live authentication not run. Root cause of user's specific failure is not verified. Legacy anon JWT roles are not inspected; never use a service-role key in public configuration.
