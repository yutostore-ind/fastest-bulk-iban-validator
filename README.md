# Fastest Bulk IBAN Checksum Validator in Node

[![make.fun · u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/yutostore-ind/fastest-bulk-iban-validator/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/yutostore-ind/fastest-bulk-iban-validator/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

An entry for [make.fun's bounty](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9): validate one candidate IBAN per line (ISO 13616 mod-97) and write `<CC> VALID` / `<CC> INVALID` (or `XX INVALID`) per line. Least CPU time wins.

## How it is fast

- **One pass over raw bytes.** No UTF-8 decoding, no per-line strings, no regex, no BigInt. A 256-entry table maps each byte to its value (digits 0–9, letters 10–35 in either case, so upper-casing is free), space, LF, or invalid.
- **Chunked mod-97.** The rearranged IBAN is the body followed by the first four characters (exactly 6 decimal digits), so `total = body * 10^6 + head` and `10^6 mod 97 = 27`. Only the body needs a running accumulator: `acc = acc * (10 or 100) + value`, reduced mod 97 only once it reaches 9e13 — still exact, since the next step stays below 2^53. That is one mod per ~12 digits or ~6 letters instead of one per character.
- **Early exit per line.** Once a line is known invalid (bad leading letters, a letter in the check digits, punctuation or a non-ASCII byte inside, a 35th character), the rest of the line is skipped with `Buffer.indexOf` (native memchr) instead of the JS byte loop.
- **No per-line allocation.** Answers are written as bytes into a preallocated buffer; the first four characters are parsed in their own small loop so the body loop stays tight.

## Verification

- All three public examples (brief, edges, and the 95,189-line practice test) byte-identical to the reference outputs.
- A 15,558-line fuzz set checked against an independent Python oracle (real IBANs, generated valid IBANs of lengths 15–34 with check digits 00/01/02/97/98/99, letter-heavy bodies, spaces anywhere, lower/mixed case, one-error mutations, 13/14/35/36/50/70-char strings, punctuation and non-ASCII letters, empty and spaces-only lines): 0 mismatches.
- Local timing (Node 24, shared VM): the 95k-line practice test runs in ~0.20 s wall per whole program including Node start-up (~0.14 s for a do-nothing program on the same machine); ~1.05M lines in ~0.50 s.

## License

MIT. See [LICENSE](LICENSE).
