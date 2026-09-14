# Love Arcade artwork

All image assets are local. Fonts are bundled using `@fontsource/nunito` and `@fontsource/press-start-2p`; Lucide supplies interface icons. The app icon is a code-native pixel-heart mark rendered by `scripts/prepare-assets.mjs`.

## Generated illustrations

Created using the built-in image-generation tool, then visually inspected. The originals remain in the Codex generated-images directory; project copies live here:

- `public/art/picnic.png`: original picnic illustration.
- `public/art/picnic.webp`: optimized hero illustration, approximately 235 KB.
- `public/og.png`: complete, personalized social-sharing card, sized to 1200 × 630 pixels.

### Picnic prompt

Use case: illustration-story. Create one exquisite landscape 3:2 raster illustration for the hero of a romantic personal gift web app called Love Arcade. This is a bespoke 16-bit pixel-art scene, a pastel pink Hello Kitty and friends garden picnic floating on fluffy white clouds. Include recognizable Hello Kitty with her pink bow, My Melody with pink rabbit hood, Cinnamoroll with very long white ears, and Kuromi with black jester ears and pink skull, all cute cheerful and celebrating with pink hearts. Characters are accurate to their familiar cute cartoon appearance translated into beautiful crisp pixel art. Center the four full-body characters in a close group, holding a small heart and enjoying a strawberry cake on a gingham picnic blanket. Background blush pink sky, pixel stars, cherries, strawberry plants, fluffy clouds, tiny sparkles, pink arched rainbow. Palette strawberry #ef5b92, candy pink #ffd9e8, pale blush #fff5f8, lavender #d9c8ff, pistachio accents and butter yellow. Polished game-art asset, charming airy composition, clearly stepped pixel edges at a consistent resolution, rich little details, soft but legible outlines. No text, no lettering, no logos, no borders, no watermark. Actual 1536 by 1024 landscape image. Save image for use in the current project's public/art directory.

### Social card prompt

Reference: the completed picnic illustration above.

Create a new complete social link-preview card for the Love Arcade web app, using this supplied pixel-art picnic image as the visual reference. Output a beautiful landscape card at 1536 by 800, approximately 1.91:1, that will be displayed at 1200x630. Compose the artwork on the RIGHT 55 percent showing all four characters Hello Kitty, My Melody, Cinnamoroll and Kuromi celebrating in their pink cloud picnic. LEFT 45 percent a very pale pink #fff4f8 background, subtle pixel stars and hearts, with excellent generous padding and impeccable legible typography. Text EXACTLY: top small pixel lettering 'LOVE ARCADE'; center large rounded dark berry bold title on three lines 'A little world.' 'All for you,' 'My Angel.' with My Angel in rich strawberry pink. Bottom small rounded text 'Little moments. Lots of love.' Add a small pink pixel heart next to brand, decorative dotted pixel border framing entire card, soft pink offset shadow. Polished editorial kawaii game interface look, only these texts, correct spelling and no other text or watermarks. All text must fit on LEFT and be very legible at mobile link preview sizes. Cohesive complete card, not a screenshot of a webpage.

## Sanrio character portraits

Sources discovered through [Sanrio's character directory](https://www.sanrio.com/pages/characters). Local PNG versions are used in the app; the supplied SVG originals are preserved for reproducible rasterization.

- Hello Kitty: https://www.sanrio.co.jp/wp-content/uploads/2022/06/mv-hellokitty.png — the high-resolution transparent character art from [her official character profile](https://www.sanrio.co.jp/characters/hellokitty/).
- My Melody: https://cdn.shopify.com/s/files/1/0416/8083/0620/files/Navigation_ICON_11062020_MyMelody.svg?v=1604696827
- Cinnamoroll: https://cdn.shopify.com/s/files/1/0416/8083/0620/files/Navigation_ICON_11062020_Cinnamoroll.svg?v=1604696827
- Kuromi: https://cdn.shopify.com/s/files/1/0416/8083/0620/files/Navigation_ICON_11062020_Kuromi.svg?v=1604696827

Character names and depictions belong to Sanrio. Source-code licensing does not cover this third-party artwork. This implementation is a personal fan gift.

## Rebuild optimized assets

`node scripts/prepare-assets.mjs` rasterizes character SVGs, encodes the picnic as WebP, and regenerates the icon sizes. It does not replace the social card with placeholder artwork.
