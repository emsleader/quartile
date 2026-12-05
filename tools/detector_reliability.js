// Alias of detector_reliability_audit, kept for one release (D5). Same inputs and outputs, plus a deprecation note.
import A, { audit, schema } from "./detector_reliability_audit.js";
import { err } from "./_author.js";
export default {
  name: "detector_reliability",
  title: "Detector reliability (alias of detector_reliability_audit)",
  description: "Deprecated alias of detector_reliability_audit, kept for one release. " + A.description,
  inputSchema: schema,
  annotations: A.annotations,
  async handler(a) { try { return { ...(await audit(a)), deprecated: "Use detector_reliability_audit; this alias will be removed in the next release." }; } catch (e) { return err(e); } },
};
