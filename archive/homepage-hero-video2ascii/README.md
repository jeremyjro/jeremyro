# Archived homepage hero: video2ascii

The previous jeremyro.com homepage hero, archived on **Dec 31, 2026**, when the homepage switched to the Ruggiero ASCII hero. It played four videos as animated ASCII and displayed the AVDE·SEMEL / "Fortune favors the bold" text.

This folder is outside Next.js routing and is excluded from TypeScript and the site build. The videos here are not served publicly. Files are stored under their original repository paths. There is no public route for this hero.

The git tag `archive/homepage-hero-2026-12-31` marks the commit immediately before archiving (6bd21b8). The `video2ascii` 1.1.1 dependency remains in `package.json`, and `postinstall` applies the archived patch from this folder so the dependency remains ready to restore.

## Restore

To restore just the old homepage while keeping later changes, run this from the repository root:

```sh
A=archive/homepage-hero-video2ascii
rm app/page.tsx app/page.module.css
git mv "$A"/app/* app/
git mv "$A"/public/* public/
mkdir -p patches scripts
git mv "$A"/patches/* patches/
git mv "$A"/scripts/* scripts/
```

Then set `"postinstall": "patch-package"` in `package.json` and run `npm ci`. If video2ascii has since been removed, also run `npm install --save-exact video2ascii@1.1.1` first. The regenerated shader script in `scripts/` expects to be run from its restored location. Delete this README if the archive is no longer needed, then run `npm run build`.

You can also inspect the original version with `git show archive/homepage-hero-2026-12-31`.
