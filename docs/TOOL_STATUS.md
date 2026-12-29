# UTILITYX tool status

Generated from the central registry (`src/lib/tools/registry.ts`). **157 tools across 15 categories.**

## Status legend

Registry status (`ToolDef.status`):

- **Published** — the tool is complete and available to every verified user.
- **Requires key** — the tool is implemented but needs a server API key (`OPENAI_API_KEY`). Without it, the tool reports this clearly instead of faking output.

Verification level in this build:

- **Tested (server)** — the real processor was exercised end-to-end against a running production build in `scripts/smoke.sh` with real input files (PDF, PNG, MP3, MP4, CSV, ZIP).
- **Tested (logic)** — the underlying compute/text/writing function is covered by Vitest unit tests; the UI is bundled and typechecked but was not clicked through in a browser here.
- **Built** — implementation exists, is typechecked and bundled; it was not exercised automatically in this environment.

> No tool in this table is marked "Published" while having placeholder behavior. Tools whose behavior depends on an external service or browser API state that dependency in their description and page.

## Summary by category

| Category | Tools | Server | Browser |
| --- | ---: | ---: | ---: |
| PDF Tools | 13 | 13 | 0 |
| Image Tools | 11 | 0 | 11 |
| Video & Audio | 11 | 7 | 4 |
| Text & Writing | 11 | 0 | 11 |
| AI Tools | 11 | 3 | 8 |
| Calculators | 12 | 0 | 12 |
| Developer Utilities | 11 | 2 | 9 |
| Security | 10 | 0 | 10 |
| Education | 10 | 0 | 10 |
| Social Media | 8 | 0 | 8 |
| Finance & Business | 10 | 0 | 10 |
| Date & Time | 8 | 0 | 8 |
| Generators | 8 | 0 | 8 |
| File Conversion | 13 | 4 | 9 |
| Everyday Tools | 10 | 0 | 10 |
| **Total** | **157** | **29** | **128** |

## PDF Tools (13)

| Tool | ID | Runtime | Engine / op | Status | Verification |
| --- | --- | --- | --- | --- | --- |
| Add Page Numbers to PDF | `pdf-page-numbers` | server | server:pdf:page-numbers | Published | Tested (server) |
| Compress PDF | `pdf-compress` | server | server:pdf:compress | Published | Tested (server) |
| JPG to PDF | `jpg-to-pdf` | server | server:pdf:from-images | Published | Tested (server) |
| Merge PDF | `pdf-merge` | server | server:pdf:merge | Published | Tested (server) |
| PDF to Excel | `pdf-to-excel` | server | server:pdf:to-excel | Published | Tested (server) |
| PDF to JPG | `pdf-to-jpg` | server | server:pdf:to-jpg | Published | Tested (server) |
| PDF to Text | `pdf-to-text` | server | server:pdf:to-text | Published | Tested (server) |
| PDF to Word | `pdf-to-word` | server | server:pdf:to-word | Published | Tested (server) |
| Protect PDF | `pdf-protect` | server | server:pdf:protect | Published | Tested (server) |
| Rotate PDF | `pdf-rotate` | server | server:pdf:rotate | Published | Tested (server) |
| Split PDF | `pdf-split` | server | server:pdf:split | Published | Tested (server) |
| Unlock PDF | `pdf-unlock` | server | server:pdf:unlock | Published | Tested (server) |
| Word to PDF | `word-to-pdf` | server | server:office:word-to-pdf | Published | Tested (server) |

## Image Tools (11)

| Tool | ID | Runtime | Engine / op | Status | Verification |
| --- | --- | --- | --- | --- | --- |
| Blur Image | `image-blur` | client | image:blur | Published | Built |
| Color Picker from Image | `color-picker-from-image` | client | image:color-picker | Published | Built |
| Compress Image | `image-compress` | client | image:compress | Published | Built |
| Convert Image Format | `image-convert` | client | image:convert | Published | Built |
| Crop Image | `image-crop` | client | image:crop | Published | Built |
| Enhance Image | `image-enhance` | client | image:enhance | Published | Built |
| Image Editor | `image-editor` | client | image:editor | Published | Built |
| Meme Maker | `meme-maker` | client | image:meme | Published | Built |
| Remove Image Background | `image-remove-bg` | client | image:remove-bg | Beta | Built |
| Resize Image | `image-resize` | client | image:resize | Published | Built |
| Watermark Image | `image-watermark` | client | image:watermark | Published | Built |

## Video & Audio (11)

| Tool | ID | Runtime | Engine / op | Status | Verification |
| --- | --- | --- | --- | --- | --- |
| Audio Converter | `audio-converter` | server | server:media:audio-convert | Published | Tested (server) |
| Audio Cutter | `audio-cutter` | server | server:media:audio-trim | Published | Tested (server) |
| Audio Merger | `audio-merger` | server | server:media:audio-merge | Published | Tested (server) |
| Speech to Text | `speech-to-text` | client | speech-to-text:speech-to-text | Beta | Built |
| Text to Speech | `text-to-speech` | client | tts:text-to-speech | Published | Built |
| Video Compressor | `video-compress` | server | server:media:video-compress | Published | Tested (server) |
| Video Frame Extractor | `video-thumbnail-maker` | client | video-thumbnail:video-thumbnail-maker | Published | Built |
| Video to GIF | `video-to-gif` | server | server:media:video-to-gif | Published | Tested (server) |
| Video to MP3 | `video-to-mp3` | server | server:media:video-to-mp3 | Published | Tested (server) |
| Video Trimmer | `video-trimmer` | server | server:media:video-trim | Published | Tested (server) |
| Voice Recorder | `audio-recorder` | client | audio-recorder:audio-recorder | Published | Built |

## Text & Writing (11)

| Tool | ID | Runtime | Engine / op | Status | Verification |
| --- | --- | --- | --- | --- | --- |
| Case Converter | `case-converter` | client | text:case-converter | Published | Tested (logic) |
| Character Counter | `character-counter` | client | text:character-counter | Published | Built |
| Fancy Text Generator | `fancy-text-generator` | client | text:fancy-text | Published | Built |
| Grammar Checker | `grammar-checker` | client | writing:grammar | Published | Built |
| Line Break Remover | `line-break-remover` | client | text:line-break-remover | Published | Built |
| Lorem Ipsum Generator | `lorem-ipsum-generator` | client | text:lorem-ipsum | Published | Built |
| Paraphraser | `paraphraser` | client | writing:paraphrase | Beta | Built |
| Remove Duplicate Lines | `duplicate-line-remover` | client | text:duplicate-line-remover | Published | Tested (logic) |
| Text Comparison | `text-comparison` | client | text:compare | Published | Built |
| Text Summarizer | `text-summarizer` | client | writing:summarize | Published | Built |
| Word Counter | `word-counter` | client | text:word-counter | Published | Tested (logic) |

## AI Tools (11)

| Tool | ID | Runtime | Engine / op | Status | Verification |
| --- | --- | --- | --- | --- | --- |
| AI Chatbot | `ai-chatbot` | server | chatbot:ai-chatbot | Requires key | Built — returns 503 without OPENAI_API_KEY (verified) |
| Cover Letter Writer | `ai-cover-letter-writer` | client | writing:cover-letter | Published | Built |
| Email Writer | `ai-email-writer` | client | writing:email | Published | Built |
| Essay Summarizer | `ai-essay-summarizer` | client | writing:essay-summary | Published | Built |
| Image Generator | `ai-image-generator` | client | image-generator:ai-image-generator | Published | Built |
| Meeting Summarizer | `ai-meeting-summarizer` | client | writing:meeting | Published | Built |
| Presentation Maker | `ai-presentation-maker` | server | presentation-maker:ai-presentation-maker | Published | Tested (server) |
| Question Generator | `ai-question-generator` | client | writing:questions | Published | Built |
| Resume Analyzer | `ai-resume-analyzer` | client | writing:resume | Published | Built |
| Study Assistant | `ai-study-assistant` | client | writing:study | Published | Built |
| Translator | `ai-translator` | server | translator:ai-translator | Published | Tested (server, external MyMemory API) |

## Calculators (12)

| Tool | ID | Runtime | Engine / op | Status | Verification |
| --- | --- | --- | --- | --- | --- |
| Age Calculator | `age-calculator` | client | form:age | Published | Built |
| BMI Calculator | `bmi-calculator` | client | form:bmi | Published | Built |
| Currency Converter | `currency-converter` | client | form:currency | Published | Built |
| Date Difference Calculator | `date-difference-calculator` | client | form:date-difference | Published | Built |
| EMI Calculator | `emi-calculator` | client | form:emi | Published | Built |
| FD Calculator | `fd-calculator` | client | form:fd | Published | Built |
| GST Calculator | `gst-calculator` | client | form:gst | Published | Built |
| Loan Calculator | `loan-calculator` | client | form:loan | Published | Built |
| Percentage Calculator | `percentage-calculator` | client | form:percentage | Published | Built |
| Scientific Calculator | `scientific-calculator` | client | form:scientific | Published | Built |
| SIP Calculator | `sip-calculator` | client | form:sip | Published | Built |
| Time Calculator | `time-calculator` | client | form:time | Published | Built |

## Developer Utilities (11)

| Tool | ID | Runtime | Engine / op | Status | Verification |
| --- | --- | --- | --- | --- | --- |
| Base64 Encoder / Decoder | `base64-encoder-decoder` | client | code:base64 | Published | Built |
| CSS Minifier | `css-minifier` | server | code:minify-css | Published | Tested (server) |
| HTML Formatter | `html-formatter` | client | code:html-format | Published | Built |
| JavaScript Minifier | `js-minifier` | server | code:minify-js | Published | Tested (server) |
| JSON Formatter | `json-formatter` | client | code:json-format | Published | Built |
| JSON Validator | `json-validator` | client | code:json-validate | Published | Built |
| JWT Decoder | `jwt-decoder` | client | code:jwt | Published | Built |
| Markdown Preview | `markdown-preview` | client | code:markdown | Published | Built |
| Regex Tester | `regex-tester` | client | code:regex | Published | Built |
| URL Encoder / Decoder | `url-encoder-decoder` | client | code:url | Published | Built |
| UUID Generator | `uuid-generator` | client | code:uuid | Published | Built |

## Security (10)

| Tool | ID | Runtime | Engine / op | Status | Verification |
| --- | --- | --- | --- | --- | --- |
| API Key Generator | `random-key-generator` | client | form:api-key | Published | Built |
| Checksum Verifier | `checksum-verifier` | client | checksum:checksum-verifier | Published | Built |
| File Encryptor | `file-encryptor` | client | file-encryptor:file-encryptor | Published | Built |
| Hash Generator | `hash-generator` | client | hash-generator:hash-generator | Published | Built |
| Metadata Remover | `metadata-remover` | client | metadata:remove | Published | Built |
| Metadata Viewer | `metadata-viewer` | client | metadata:view | Published | Built |
| Password Generator | `password-generator` | client | password-generator:password-generator | Published | Built |
| Password Strength Checker | `password-checker` | client | password-checker:password-checker | Published | Built |
| QR Code Generator | `qr-code-generator` | client | qr-generator:qr-code-generator | Published | Built |
| QR Code Scanner | `qr-code-scanner` | client | qr-scanner:qr-code-scanner | Published | Built |

## Education (10)

| Tool | ID | Runtime | Engine / op | Status | Verification |
| --- | --- | --- | --- | --- | --- |
| Attendance Calculator | `attendance-calculator` | client | form:attendance | Published | Built |
| CGPA Calculator | `cgpa-calculator` | client | form:cgpa | Published | Built |
| Citation Generator | `citation-generator` | client | form:citation | Published | Built |
| Flashcards | `flashcards` | client | flashcards:flashcards | Published | Built |
| GPA Calculator | `gpa-calculator` | client | form:gpa | Published | Built |
| Marks Percentage Calculator | `marks-calculator` | client | form:marks | Published | Built |
| Notes | `notes` | client | notes:notes | Published | Built |
| Quiz Maker | `quiz-maker` | client | quiz-maker:quiz-maker | Published | Built |
| Timetable Maker | `timetable-maker` | client | timetable:timetable-maker | Published | Built |
| Unit Converter | `unit-converter` | client | unit-converter:unit-converter | Published | Built |

## Social Media (8)

| Tool | ID | Runtime | Engine / op | Status | Verification |
| --- | --- | --- | --- | --- | --- |
| Caption Generator | `caption-generator` | client | writing:caption | Published | Built |
| Hashtag Generator | `hashtag-generator` | client | writing:hashtags | Published | Built |
| Instagram Bio Generator | `instagram-bio-generator` | client | writing:bio | Published | Built |
| Product Description Generator | `description-generator` | client | writing:description | Published | Built |
| Profile Picture Editor | `profile-picture-editor` | client | image:pfp | Published | Built |
| Social Post Designer | `post-designer` | client | image:post | Published | Built |
| Username Generator | `username-generator` | client | writing:username | Published | Built |
| YouTube Thumbnail Maker | `youtube-thumbnail-maker` | client | image:youtube-thumbnail | Published | Built |

## Finance & Business (10)

| Tool | ID | Runtime | Engine / op | Status | Verification |
| --- | --- | --- | --- | --- | --- |
| Break-Even Calculator | `break-even-calculator` | client | form:break-even | Published | Built |
| Budget Calculator | `budget-calculator` | client | form:budget | Published | Built |
| Business Name Generator | `business-name-generator` | client | writing:business-name | Published | Tested (logic) |
| Discount Calculator | `discount-calculator` | client | form:discount | Published | Built |
| Expense Tracker | `expense-tracker` | client | expense-tracker:expense-tracker | Published | Built |
| Income Tax Calculator | `income-tax-calculator` | client | form:income-tax | Published | Built |
| Invoice Generator | `invoice-generator` | client | invoice:invoice-generator | Published | Built |
| Profit Margin Calculator | `profit-margin-calculator` | client | form:profit-margin | Published | Built |
| Receipt Generator | `receipt-generator` | client | receipt:receipt-generator | Published | Built |
| Salary Calculator | `salary-calculator` | client | form:salary | Published | Built |

## Date & Time (8)

| Tool | ID | Runtime | Engine / op | Status | Verification |
| --- | --- | --- | --- | --- | --- |
| Birthday Countdown | `birthday-countdown` | client | form:birthday | Published | Built |
| Calendar | `calendar` | client | calendar:calendar | Published | Built |
| Countdown Timer | `countdown-timer` | client | countdown:countdown-timer | Published | Built |
| Online Alarm Clock | `alarm` | client | alarm:alarm | Published | Built |
| Stopwatch | `stopwatch` | client | stopwatch:stopwatch | Published | Built |
| Timezone Converter | `timezone-converter` | client | timezone-converter:timezone-converter | Published | Built |
| Working Days Calculator | `working-days-calculator` | client | form:working-days | Published | Built |
| World Clock | `world-clock` | client | clock:world-clock | Published | Built |

## Generators (8)

| Tool | ID | Runtime | Engine / op | Status | Verification |
| --- | --- | --- | --- | --- | --- |
| Barcode Generator | `barcode-generator` | client | barcode:barcode-generator | Published | Built |
| Color Palette Generator | `color-palette-generator` | client | color-palette:color-palette-generator | Published | Built |
| CSS Gradient Generator | `gradient-generator` | client | gradient:gradient-generator | Published | Built |
| Decision Wheel | `decision-picker` | client | wheel:decision-picker | Published | Built |
| Random Name Generator | `random-name-generator` | client | writing:names | Published | Built |
| Random Number Generator | `random-number-generator` | client | form:random-number | Published | Built |
| Random Team Picker | `team-picker` | client | form:team-picker | Published | Built |
| Test Data Generator | `test-data-generator` | client | test-data:test-data-generator | Published | Built |

## File Conversion (13)

| Tool | ID | Runtime | Engine / op | Status | Verification |
| --- | --- | --- | --- | --- | --- |
| CSV to Excel | `csv-to-excel` | server | server:data:csv-to-excel | Published | Tested (server) |
| CSV to JSON | `csv-to-json` | client | form:csv-to-json | Published | Tested (logic) |
| Excel to CSV | `excel-to-csv` | server | server:data:excel-to-csv | Published | Tested (server) |
| File Size Converter | `file-size-converter` | client | form:file-size | Published | Built |
| HEIC to JPG | `heic-to-jpg` | client | image:heic-to-jpg | Published | Built |
| JSON to CSV | `json-to-csv` | client | form:json-to-csv | Published | Tested (logic) |
| JSON to XML | `json-to-xml` | client | form:json-to-xml | Published | Built |
| PNG to WebP | `png-to-webp` | client | image:convert | Published | Built |
| SVG to PNG | `svg-to-png` | client | image:svg-to-png | Published | Built |
| WebP to PNG | `webp-to-png` | client | image:convert | Published | Built |
| XML to JSON | `xml-to-json` | client | form:xml-to-json | Published | Built |
| ZIP Creator | `zip-creator` | server | server:archive:zip-create | Published | Tested (server) |
| ZIP Extractor | `zip-extractor` | server | server:archive:zip-extract | Published | Tested (server) |

## Everyday Tools (10)

| Tool | ID | Runtime | Engine / op | Status | Verification |
| --- | --- | --- | --- | --- | --- |
| Bill Splitter | `bill-splitter` | client | form:bill-split | Published | Built |
| Electricity Cost Estimator | `electricity-cost-estimator` | client | form:electricity | Published | Built |
| Fuel Cost Calculator | `fuel-cost-calculator` | client | form:fuel-cost | Published | Built |
| Internet Speed Test | `internet-speed-test` | client | speed-test:internet-speed-test | Published | Built |
| Measurement Converter | `measurement-converter` | client | form:measurement | Published | Built |
| Packing Checklist | `packing-checklist` | client | packing-checklist:packing-checklist | Published | Built |
| Recipe Converter | `recipe-converter` | client | form:recipe | Published | Built |
| Shopping Discount Calculator | `shopping-discount-calculator` | client | form:shopping-discount | Published | Built |
| To-Do List | `to-do-list` | client | todo-list:to-do-list | Published | Built |
| Trip Expense Calculator | `trip-expense-calculator` | client | form:trip-expense | Published | Built |

## Dependencies and honest notes

- **PDF protect / unlock / compress** need `python3` with `pikepdf` (AES-256 via qpdf). Compress falls back to pdf-lib when pikepdf is missing. In this environment pikepdf 10.19.0 was installed with pip; a fresh machine needs `pip install pikepdf`.
- **Video and audio tools** need ffmpeg at `FFMPEG_PATH` (default `/opt/freebuff/ffmpeg/bin/ffmpeg`).
- **AI Chatbot** requires `OPENAI_API_KEY` (and optionally `OPENAI_BASE_URL`, `OPENAI_MODEL`). Seen in smoke test: HTTP 503 with a clear message when the key is missing.
- **AI Translator** calls the free public MyMemory API. 500 characters per request and a shared daily quota; errors are shown honestly. The tool is not an LLM.
- **Other "AI" tools** (email writer, cover letter, summarizer, resume analyzer, study assistant, meeting summarizer, caption/question/business-name generators, presentation outline) are deterministic local algorithms in `src/lib/tools/writing.ts` — no API key, no fake "AI" claims. Presentation Maker builds a real `.pptx` with PptxGenJS.
- **AI Image Generator** is seeded procedural canvas art (documented on the page), not a diffusion model.
- **Speech to Text / Text to Speech / Audio Recorder / Video Thumbnail** depend on browser APIs (Web Speech, MediaRecorder, video decoding). Unsupported browsers are told so explicitly.
- **Internet Speed Test** measures download/upload against the UTILITYX server endpoints `/api/v1/speedtest/download` and `/upload`.
- **Server tools run synchronously**; there is no Redis/BullMQ queue in this build. Each job is recorded in `processing_jobs`.
- Every browser tool was typechecked and compiled into the production bundle; automated browser interaction tests exist in `tests/e2e/smoke.spec.ts` but were not executed here because Playwright browsers are not installed.
