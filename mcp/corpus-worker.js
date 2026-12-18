import { fileText, measurePaper } from "./corpus.js";

process.once("disconnect", () => process.exit(1));
try {
  const text = await fileText(process.argv[2]);
  if (!text.trim()) throw new Error("No extractable text");
  const extractionPeakKiB = process.resourceUsage().maxRSS;
  const m = measurePaper(text);
  process.send({ m, extractionPeakKiB, workerPeakKiB: process.resourceUsage().maxRSS });
} catch (error) {
  process.send({ error: String(error.message).slice(0, 400) });
}
process.removeAllListeners("disconnect");
process.disconnect();
