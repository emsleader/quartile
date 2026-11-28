import { z } from "zod";
import { parseFile, parseText } from "../core/text/parse.js";
import H from "../core/style/house.js";
export default {
  name: "house_style",
  title: "House style check (opt-in profile)",
  description: "Checks a text against an opt-in house style profile. alavi-editor is the style of S. M. Alavi's editor, taken by the author from the editor's text and edits to SLR1: no stock connectives (However, Moreover, Furthermore, Thus), the serial comma, no spaced dashes, British spelling, '&' inside and 'and' outside citations, numbers in words at the start of a sentence and from one to ten, show/find/support/suggest instead of prove/demonstrate, and a short blacklist of words. Also reports mean sentence length against the profile (about 25 words, usually 14 to 32) and semicolons per 1,000 words. These rules are not part of the default rulebook. action guide returns the profile and its rules.",
  inputSchema: { action: z.enum(["check", "guide"]).default("check"), text: z.string().max(2000000).optional(), path: z.string().max(1000).optional(), profile: z.string().max(80).default("alavi-editor") },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  async handler({ action = "check", text, path, profile = "alavi-editor" }) {
    try {
      if (action === "guide") return { profiles: H.profiles() };
      if (!text && !path) return { error: "Give text or path." };
      const doc = text ? parseText(text) : await parseFile(path);
      return H.houseCheck(doc, { profile });
    } catch (e) { return { error: e.message }; }
  },
};
