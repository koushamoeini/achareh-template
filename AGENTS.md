# Marketplace migration

Use the [clean-coding skill](.agents/skills/clean-coding/SKILL.md) when refactoring or porting workflows.

Keep the existing API contracts, Persian copy, design and user data intact. Next.js owns page delivery and SEO, Django owns migrated API routes, and PostgreSQL stores data owned by Django. Express and SQLite still own all unmigrated workflows. See the [migration guide](docs/STACK-MIGRATION.md) for running both stacks and cutover criteria.
