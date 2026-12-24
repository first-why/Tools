# LocalTool

[Download ZIP](https://github.com/first-why/Tools/raw/refs/heads/main/localtool/LocalTool.zip) · [Standalone HTML](./LocalTool.html) · [中文](./README.md)

Extract the archive and open `LocalTool.html` in a recent desktop browser such as Edge, Chrome or Firefox. Use the language icon at the top to switch to English. All 20 tools run in the browser, with no account, installation or network connection required.

| Category | Tools |
| --- | --- |
| Images | Compress by quality or target KB, convert, crop, watermark, stitch |
| PDF | Merge, split or extract selected pages, create a PDF from images |
| Text | Preview Markdown and copy rich text, remove duplicate lines, compare revisions, count characters and words |
| Developer | Format and validate JSON, convert timestamps, encode and decode Base64 or URLs |
| Everyday | Generate and read QR codes, generate passwords, convert colors |

Use Ctrl + K or ⌘ + K to search. Select a star to add a favorite. Where supported, the app stores only preferences, favorites and recent tool IDs. The standalone file embeds its code and styles, and its content security policy blocks network requests. Save your results before navigating away.

## Limits

- Batch selection accepts up to 100 files. Images are exported as stills, up to 32 megapixels and 16,384 pixels on either axis. Target-size compression can reduce dimensions. JPEG fills transparent regions with white.
- PDF input must be unencrypted. Keep original files as bookmarks, forms and signatures may be lost. Page ranges such as `5,1-3,8` retain the requested order.
- Markdown previews accept up to 300,000 characters and display alt text in place of external images. File-to-Base64 input is limited to 5 MB. Browser support for the clipboard, AVIF and WebP varies.
- Mobile file viewers may restrict JavaScript or downloads. Use a desktop browser for full functionality.

## Development

Use Node.js 22.18 or newer. From this directory, run `npm ci` and `npm run dev`. To build, run `npm run build`. It produces both the standalone HTML file and a ZIP containing the identical file.

Install a test browser with `npx playwright install chromium` or use Edge on Windows. Run `npm run check` to execute unit tests, the build and offline browser tests. For additional coverage, install Firefox and WebKit with Playwright and set `CROSS_BROWSER=1`.

[MIT](./LICENSE) applies to the original code in this directory. Third-party notices are available in the About dialog of the bundled file.
