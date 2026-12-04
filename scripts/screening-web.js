// Local screening page without the MCP server: node scripts/screening-web.js [--port 8790]
// Opens the same page as the hosted server at http://localhost:<port>/screen/?t=<reviewer token>.
import express from "express";
import { mountScreening } from "../mcp/screening_web.js";
const i = process.argv.indexOf("--port"); const port = i > 0 ? +process.argv[i + 1] : (+process.env.PORT || 8790);
const app = express(); mountScreening(app, express);
app.get("/", (_, res) => res.redirect("/screen/"));
app.listen(port, "127.0.0.1", () => console.error(`Quartile screening on http://localhost:${port}/screen/ (give each reviewer their own token: ?t=<token>)`));
