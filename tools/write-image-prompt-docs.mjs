// Generates documentation from the same prompt text shown in the card editor.
import { writeFileSync } from "node:fs";
import { STORAGE_GUIDE, HOUSE_IMAGE_PROMPT, CAR_IMAGE_PROMPT, PACK_FILENAMES } from "../src/image-pack-help.js";

writeFileSync(new URL("../docs/image-prompts.md", import.meta.url), `# Create your own image packs

These prompts are also available, with Copy buttons, in the card editor under
**Image pack storage, standard and AI generation prompts**.
The card does not submit them or upload any photographs.

## Storage and standard

\`\`\`text
${STORAGE_GUIDE}
\`\`\`

## House prompt

Upload a photograph to an image-capable LLM yourself, then paste:

\`\`\`text
${HOUSE_IMAGE_PROMPT}
\`\`\`

## Car prompt

\`\`\`text
${CAR_IMAGE_PROMPT}
\`\`\`

## Quality check before installing

- Ask for one master reference first and approve it.
- Use images you own or have permission to use. Consider photo-provider privacy.
- Inspect every variant for geometry drift and changed windows/roof/vehicle position.
- Check actual file encoding; changing a filename extension is not conversion.
- Verify alpha transparency for cars (not a painted checkerboard).
- Check dimensions and exact case-sensitive filenames.
- Do not assume a model can create a ZIP, 30 files or WebP unless its tools support it.
- Register the actual folder/layout/format in your local catalogue after uploading.
- Choosing an image pack does not reposition equipment and energy lines.

Full standard filename list:

\`\`\`text
${PACK_FILENAMES.join("\n")}
\`\`\`
`);
console.log("Updated docs/image-prompts.md from editor prompt constants.");
