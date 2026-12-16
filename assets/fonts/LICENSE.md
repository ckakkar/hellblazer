# Share card fonts

Static cuts for the share cards and the link preview
(`src/lib/share-card-fonts.ts`): the image renderer reads neither woff2 nor
variable fonts. The app itself loads the same families through `next/font`.

- `ChakraPetch-Medium.ttf` (500) and `ChakraPetch-Bold.ttf` (700): Chakra
  Petch, as served by Google Fonts.
  Copyright 2018 The Chakra Petch Project Authors (https://github.com/m4rc1e/Chakra-Petch).
- `JetBrainsMono-SemiBold.ttf` (600): a static instance of JetBrains Mono's
  variable font at weight 600 (fontTools `varLib.instancer`).
  Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono).

Both are licensed under the SIL Open Font License, Version 1.1:
https://openfontlicense.org
