// Runs after `expo export -p web`: turns dist/index.html into an installable PWA page
// (manifest, home screen icons, iOS standalone mode). Used by the Vercel build (vercel.json).
import { readFileSync, writeFileSync } from "node:fs";

const file = process.argv[2] ?? "dist/index.html";
let html = readFileSync(file, "utf8");

const head = `
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="icon" type="image/png" href="/favicon.png" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <meta name="theme-color" content="#000000" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="GymIo" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
`;

if (!html.includes('rel="manifest"')) {
  html = html.replace("</head>", `${head}  </head>`);
}
html = html
  .replace('<html lang="en">', '<html lang="fr">')
  .replace("httpEquiv=", "http-equiv=")
  // viewport-fit=cover lets the app use the full screen under the iPhone notch in standalone mode.
  .replace(
    'content="width=device-width, initial-scale=1, shrink-to-fit=no"',
    'content="width=device-width, initial-scale=1, viewport-fit=cover"'
  );

writeFileSync(file, html);
console.log(`PWA tags injected into ${file}`);
