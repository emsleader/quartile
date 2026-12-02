// Office Math extraction on a synthetic .docx: fractions, powers, subscripts, radicals, delimiters, n-ary sums,
// functions, inequalities and context; extracted equations start unverified.
import assert from "node:assert/strict";
import JSZip from "jszip";
const O = (await import("../../core/docx/omml.js")).default, M = (await import("../../core/adversarial/math.js")).default;
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
const r = t => `<m:r><m:t>${t}</m:t></m:r>`, sub = (e, s) => `<m:sSub><m:e>${r(e)}</m:e><m:sub>${r(s)}</m:sub></m:sSub>`;
const eq1 = `<m:oMath>${r("V=")}<m:f><m:num>${r("v−")}${sub("c", "f")}</m:num><m:den><m:sSup><m:e><m:d><m:e>${r("1+r")}</m:e></m:d></m:e><m:sup>${sub("t", "f")}</m:sup></m:sSup></m:den></m:f></m:oMath>`;
const eq2 = `<m:oMathPara><m:oMath>${r("P≤")}<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${r("p·q")}</m:e></m:rad></m:oMath></m:oMathPara>`;
const eq3 = `<m:oMath><m:nary><m:naryPr><m:chr m:val="∑"/></m:naryPr><m:sub>${r("i=1")}</m:sub><m:sup>${r("n")}</m:sup><m:e>${sub("w", "i")}</m:e></m:nary>${r("=1")}<m:func><m:fName>${r("ln")}</m:fName><m:e>${r("x")}</m:e></m:func></m:oMath>`;
const doc = `<?xml version="1.0"?><w:document ${W}><w:body><w:p><w:r><w:t xml:space="preserve">The present value is </w:t></w:r>${eq1}<w:r><w:t xml:space="preserve"> for the fast route.</w:t></w:r></w:p><w:p>${eq2}</w:p><w:p><w:r><w:t>Weights: </w:t></w:r>${eq3}</w:p><w:p><w:r><w:t>Plain text x = 2 is not OMML.</w:t></w:r></w:p></w:body></w:document>`;
const z = new JSZip(); z.file("word/document.xml", doc); z.file("[Content_Types].xml", "<Types/>");
const res = await O.extractEquations(await z.generateAsync({ type: "nodebuffer" }));
assert.equal(res.count, 3);
assert.equal(res.equations[0].linear, "V=(v−c_f)/((1+r)^t_f)");
assert.equal(res.equations[0].normalised, "V=(v-c_f)/((1+r)^t_f)");
assert.match(res.equations[0].context, /The present value is ⟨EQ⟩ for the fast route\./);
assert.equal(res.equations[1].display, true); assert.equal(res.equations[1].normalised, "P<=sqrt(p*q)");
assert.equal(res.equations[2].linear, "sum_{i=1}^{n}(w_i)=1ln(x)");
assert.ok(res.equations.every(e => e.status === "unverified"));
// the right-hand side of a transcribed equation parses for the counterexample search
assert.ok(M.parse(res.equations[0].normalised.split("=")[1]));
console.log("OMML extraction: ok");
// an extracted equation is not stress-tested until its transcription is verified
{
  const A = (await import("../../core/adversarial/index.js")).default;
  const claim = { id: "EQ-001 claim", lhs: "(v - c_f)/(1+r)^t_f", relation: ">", rhs: "0", domain: { v: [50, 100], c_f: [0, 40], r: [0, 0.1], t_f: [0, 1] }, source_eq: "EQ-001" };
  const un = await A.review({ text: "Title\n\n1. Introduction\n\nA model.", claims: [claim] });
  assert.equal(un.math_stress_tests[0].status, "untestable"); assert.match(un.math_stress_tests[0].reason, /not yet verified/);
  const ok = await A.review({ text: "Title\n\n1. Introduction\n\nA model.", claims: [{ ...claim, verified: true }] });
  assert.equal(ok.math_stress_tests[0].status, "no_counterexample_found");
  console.log("unverified transcriptions are not tested: ok");
}
