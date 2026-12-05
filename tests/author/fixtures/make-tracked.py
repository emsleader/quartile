# Builds tests/author/fixtures/tracked-synthetic.docx: a synthetic manuscript with Word revisions.
# Invented text and people only. Run: python3 tests/author/fixtures/make-tracked.py
import zipfile, os
W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"'
def r(t): return f'<w:r><w:t xml:space="preserve">{t}</w:t></w:r>'
def ins(t, a="Editor A"): return f'<w:ins w:id="1" w:author="{a}" w:date="2026-11-28T10:00:00Z"><w:r><w:t xml:space="preserve">{t}</w:t></w:r></w:ins>'
def dl(t, a="Editor A"): return f'<w:del w:id="2" w:author="{a}" w:date="2026-11-28T10:00:00Z"><w:r><w:delText xml:space="preserve">{t}</w:delText></w:r></w:del>'
def fmt(t): return f'<w:r><w:rPr><w:b/><w:rPrChange w:id="3" w:author="Editor A" w:date="2026-11-28T10:00:00Z"><w:rPr/></w:rPrChange></w:rPr><w:t xml:space="preserve">{t}</w:t></w:r>'
def p(inner, pid, style=None): s = f'<w:pPr><w:pStyle w:val="{style}"/></w:pPr>' if style else ""; return f'<w:p w14:paraId="{pid}">{s}{inner}</w:p>'
body = [
 p(r("2. Methodology"), "0001", "Heading1"),
 p(dl("A pilot screening was carried out before the protocol was registered.") + ins("We conducted a pilot screening before protocol registration."), "0002"),
 p(r("Following PRISMA, we ") + dl("followed backward and forward citations") + ins("conducted backward and forward citation searches") + r("."), "0003"),
 p(r("Evidence on ") + dl("timing") + ins("expected time to usable funds") + r(" is thin."), "0004"),
 p(r("Firms accept higher ") + ins("financing ") + r("costs to avoid ") + r("collateral") + ins(" requirements") + r("."), "0005"),
 p(r("The review covers leasing, trade credit") + ins(",") + r(" and owner funds."), "0006"),
 p(fmt("Formatting only paragraph."), "0007"),
 p(r("We analysed ") + dl("89") + ins("90") + r(" studies."), "0008"),
 p('<w:commentRangeStart w:id="0"/>' + r("A sentence with a comment.") + '<w:commentRangeEnd w:id="0"/>', "0009"),
 '<w:tbl><w:tr><w:tc>' + p(r("Table cell ") + ins("updated"), "0010") + '</w:tc></w:tr></w:tbl>',
 p('<w:moveFrom w:id="5" w:author="Editor A"><w:r><w:t>Moved sentence.</w:t></w:r></w:moveFrom>', "0011"),
 p('<w:moveTo w:id="6" w:author="Editor A"><w:r><w:t>Moved sentence.</w:t></w:r></w:moveTo>', "0012"),
 p(r("References"), "0013", "Heading1"),
 p(r("Smith, J. (2020). ") + dl("Title") + ins("A title") + r(". Journal, 1, 1–2."), "0014"),
]
doc = f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document {W}><w:body>{"".join(body)}</w:body></w:document>'
comments = f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:comments {W}><w:comment w:id="0" w:author="Editor A" w:date="2026-11-28T10:00:00Z"><w:p><w:r><w:t>Clarify the unit.</w:t></w:r></w:p></w:comment></w:comments>'
ct = '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/></Types>'
rels = '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
out = os.path.join(os.path.dirname(__file__), "tracked-synthetic.docx")
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for n, d in [("[Content_Types].xml", ct), ("_rels/.rels", rels), ("word/document.xml", doc), ("word/comments.xml", comments)]:
        zi = zipfile.ZipInfo(n, (2026, 11, 28, 10, 0, 0)); z.writestr(zi, d)
print(out)
