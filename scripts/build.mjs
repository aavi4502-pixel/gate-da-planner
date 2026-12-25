import { build, transform } from "esbuild";
import {
  readFileSync as read,
  writeFileSync as write,
  mkdirSync,
} from "node:fs";
const raw = (p) => read(p, "utf8");
const data = (file, type) =>
  "data:" + type + ";base64," + read("assets/" + file).toString("base64");
const logo = data("favicon.svg", "image/svg+xml");
const result = await build({
  entryPoints: ["src/main.tsx"],
  bundle: true,
  format: "iife",
  platform: "browser",
  write: false,
  jsx: "automatic",
  minify: true,
  target: "es2020",
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "none",
});
const js = result.outputFiles[0].text
  .replaceAll("/favicon.svg", logo)
  .replace(/<\/script/gi, "<\\/script");
const css = (
  await transform(
    raw("src/globals.css")
      .replaceAll("/geist.woff2", data("geist.woff2", "font/woff2"))
      .replaceAll("/summit.svg", data("summit.svg", "image/svg+xml")),
    { loader: "css", minify: true },
  )
).code;
const notices = [
  "LICENSE",
  "assets/geist-license.txt",
  ...["react", "react-dom", "scheduler", "lucide-react", "zod"].map(
    (p) => "node_modules/" + p + "/LICENSE",
  ),
]
  .map((p) => p + "\n" + raw(p))
  .join("\n\n");
const html =
  '<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#087757"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; font-src data:; connect-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>GATE DA Planner · 2027</title><link rel="icon" href="' +
  logo +
  '"><style>' +
  css +
  '</style></head><body><div id="root"><noscript>Enable JavaScript to run this planner locally.</noscript></div><template id="licenses">' +
  notices.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
  "</template><script>" +
  js +
  "</script></body></html>";
mkdirSync("dist", { recursive: true });
write("dist/index.html", html);
write("index.html", html);
console.log(
  "Offline HTML generated. " +
    Math.round(Buffer.byteLength(html) / 1024) +
    " KiB",
);
