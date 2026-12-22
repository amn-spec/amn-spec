# Brand images

Pictures that are uploaded to GitHub by hand. GitHub does not read them from the repository.

| File | Used for | Upload at |
| --- | --- | --- |
| `avatar.png` (1000 x 1000) | Picture of the `amn-spec` organisation | Organisation settings, "Profile picture" |
| `social-preview.png` (1280 x 640) | Card shown when the repository is shared as a link | Repository settings, "Social preview" |

The sources are `avatar.svg` and `social-preview.html`. After changing one, run `node tools/brand/render.cjs` (needs Playwright with Chromium, and the Inter font) and upload the new picture. GitHub's limit for both is 1 MB.

The mark is the same one the website uses, `MARK` in `site/build.mjs`. The website has its own share image, `site/src/assets/og.png`.
