# Love Arcade artwork

All image assets are local. Fonts are bundled using `@fontsource/nunito` and `@fontsource/press-start-2p`; Lucide supplies interface icons. The app icon is a code-native pixel-heart mark rendered by `scripts/prepare-assets.mjs`.

## Generated illustrations

Created using the built-in image-generation tool, then visually inspected. The originals remain in the Codex generated-images directory; project copies live here:

- `public/art/picnic.png`: original picnic illustration.
- `public/art/picnic.webp`: optimized hero illustration, approximately 235 KB.

### Picnic prompt

Use case: illustration-story. Create one exquisite landscape 3:2 raster illustration for the hero of a romantic personal gift web app called Love Arcade. This is a bespoke 16-bit pixel-art scene, a pastel pink Hello Kitty and friends garden picnic floating on fluffy white clouds. Include recognizable Hello Kitty with her pink bow, My Melody with pink rabbit hood, Cinnamoroll with very long white ears, and Kuromi with black jester ears and pink skull, all cute cheerful and celebrating with pink hearts. Characters are accurate to their familiar cute cartoon appearance translated into beautiful crisp pixel art. Center the four full-body characters in a close group, holding a small heart and enjoying a strawberry cake on a gingham picnic blanket. Background blush pink sky, pixel stars, cherries, strawberry plants, fluffy clouds, tiny sparkles, pink arched rainbow. Palette strawberry #ef5b92, candy pink #ffd9e8, pale blush #fff5f8, lavender #d9c8ff, pistachio accents and butter yellow. Polished game-art asset, charming airy composition, clearly stepped pixel edges at a consistent resolution, rich little details, soft but legible outlines. No text, no lettering, no logos, no borders, no watermark. Actual 1536 by 1024 landscape image. Save image for use in the current project's public/art directory.

## Personalized social card

`src/app/og.png/route.tsx` renders the 1200 × 630 social-sharing card at build time with Next.js `ImageResponse`. It uses the same nickname configuration as the page metadata and web manifest, local Sanrio portraits, bundled Nunito and Press Start 2P fonts, and a code-native pixel heart. No external image or font requests are needed.

Set `GIFT_NAME` before building to personalize the card. The original fixed-name PNG has been replaced; the public URL remains `/og.png`. Changes to the name require a rebuild and redeployment. Owner-mode edits to the board nickname do not change the deployment's sharing configuration.

## Sanrio character portraits

Sources discovered through [Sanrio's character directory](https://www.sanrio.com/pages/characters). Local PNG versions are used in the app; the supplied SVG originals are preserved for reproducible rasterization.

- Hello Kitty: https://www.sanrio.co.jp/wp-content/uploads/2022/06/mv-hellokitty.png — the high-resolution transparent character art from [her official character profile](https://www.sanrio.co.jp/characters/hellokitty/).
- My Melody: https://cdn.shopify.com/s/files/1/0416/8083/0620/files/Navigation_ICON_11062020_MyMelody.svg?v=1604696827
- Cinnamoroll: https://cdn.shopify.com/s/files/1/0416/8083/0620/files/Navigation_ICON_11062020_Cinnamoroll.svg?v=1604696827
- Kuromi: https://cdn.shopify.com/s/files/1/0416/8083/0620/files/Navigation_ICON_11062020_Kuromi.svg?v=1604696827

Character names and depictions belong to Sanrio. Source-code licensing does not cover this third-party artwork. This implementation is a personal fan gift.

## Rebuild optimized assets

`node scripts/prepare-assets.mjs` rasterizes character SVGs, encodes the picnic as WebP, and regenerates the icon sizes. `npm run build` generates the personalized social card from its route.
