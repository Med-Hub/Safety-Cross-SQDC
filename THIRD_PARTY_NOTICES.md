# Third-party notices

Safety Cross & SQDC is written from scratch by Veilig Starten. It is not based on another visual.

## Included in the published package

| Component | Version | Licence | Use |
| --- | --- | --- | --- |
| powerbi-visuals-utils-formattingmodel (Microsoft) | 5.0.0 | MIT (licence file in the package; its package.json says ISC) | Builds the Format pane model |
| powerbi-visuals-api (Microsoft) | 5.11.1 | MIT | Type definitions only; no runtime code is taken from it |

Both are Copyright (c) Microsoft Corporation. Their licence texts are in `node_modules/<package>/LICENSE` after `npm install`.

MIT License: Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Used to build and test only (not shipped)

powerbi-visuals-tools, TypeScript, ESLint, eslint-plugin-powerbi-visuals, @typescript-eslint/parser, globals, jszip, and for the browser tests Python with Playwright and Pillow. Their licences are listed in `package-lock.json` and in each package.

## Not included

No fonts, images, icon sets, analytics or advertising code from third parties. The icon and the marketplace logo are drawn by the build scripts. The colour-blind-safe palette uses the published Okabe-Ito colour values. No Microsoft endorsement is claimed.
