import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

// Fastest bulk IBAN checksum validator.
//
// One pass over the raw input bytes: no UTF-8 decoding, no per-line
// strings, no regex, no BigInt. A 256-entry table maps each byte to
//   0..9   digit value
//   10..35 letter value (A/a=10 .. Z/z=35, so upper-casing is free and
//          the country byte is value + 55)
//   36     space (stripped)
//   37     LF (end of line)
//   38     anything else (punctuation, non-ASCII bytes, ...): invalid
//
// The rearranged IBAN is body (chars 5..) followed by the first four
// chars, which expand to exactly 6 decimal digits, so
//   total = body * 10^6 + head,  10^6 mod 97 = 27
// and only the body needs a running remainder. The body accumulator is
// a plain JS number: acc = acc * (10 or 100) + value, reduced mod 97
// only once it reaches 9e13. Entering a step acc < 9e13, so after the
// step acc < 9e15 < 2^53 and every integer stays exact. That is one
// mod operation per ~12 digits or ~6 letters instead of one per char.
//
// The first four characters are parsed in their own small loop so the
// body loop stays tight. As soon as a line is known invalid (bad
// leading letters, a letter in the check digits, punctuation or a
// non-ASCII byte inside, a 35th character) its answer is already
// decided, so the rest of the line is skipped with Buffer.indexOf
// (native memchr) instead of the JS byte loop. Answers are written as
// bytes into a preallocated buffer; nothing is allocated per line.

const table = new Uint8Array(256).fill(38);
for (let d = 0; d < 10; d++) table[48 + d] = d;
for (let l = 0; l < 26; l++) {
  table[65 + l] = 10 + l;
  table[97 + l] = 10 + l;
}
table[32] = 36;
table[10] = 37;

function run(): void {
  const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  const names = readdirSync(inDir);
  let name = names[0];
  for (let k = 0; k < names.length; k++) {
    if (names[k].endsWith('.in')) { name = names[k]; break; }
  }
  let buf = readFileSync(inDir + '/' + name);
  // The tests end every line with LF; append one if absent so the
  // inner loops need no end-of-buffer check.
  if (buf.length > 0 && buf[buf.length - 1] !== 10) {
    buf = Buffer.concat([buf, Buffer.from([10])]);
  }
  const n = buf.length;
  const T = table;

  let out = Buffer.allocUnsafe(n > 65536 ? n : 65536);
  let p = 0;
  let i = 0;

  while (i < n) {
    let pos = 0;      // non-space characters seen on this line
    let acc = 0;      // body value accumulator (exact integer)
    let head = 0;     // first four chars as 6 decimal digits
    let c0 = 88;      // 'X'
    let c1 = 88;      // 'X'
    let bad = false;
    let done = false; // line ended inside the head loop

    while (pos < 4) {
      const v = T[buf[i++]];
      if (v < 36) {
        if (pos === 0) {
          if (v < 10) { bad = true; break; }
          c0 = v + 55;
          head = v * 10000;
        } else if (pos === 1) {
          if (v < 10) { c0 = 88; bad = true; break; }
          c1 = v + 55;
          head += v * 100;
        } else if (pos === 2) {
          if (v >= 10) { bad = true; break; }
          head += v * 10;
        } else {
          if (v >= 10) { bad = true; break; }
          head += v;
        }
        pos++;
      } else if (v === 36) {
        // space: stripped
      } else if (v === 37) {
        done = true;
        break;
      } else {
        if (pos < 2) { c0 = 88; c1 = 88; }
        bad = true;
        break;
      }
    }

    if (!bad && !done) {
      for (;;) {
        const v = T[buf[i++]];
        if (v < 36) {
          if (pos === 34) { bad = true; break; }
          acc = acc * (v < 10 ? 10 : 100) + v;
          if (acc >= 90000000000000) acc %= 97;
          pos++;
        } else if (v === 36) {
          // space: stripped
        } else if (v === 37) {
          break;
        } else {
          bad = true;
          break;
        }
      }
    }

    if (bad) {
      // Answer decided; skip the rest of the line natively.
      const nl = buf.indexOf(10, i);
      i = nl === -1 ? n : nl + 1;
    }
    if (pos < 2) { c0 = 88; c1 = 88; }

    if (p + 11 > out.length) {
      const bigger = Buffer.allocUnsafe(out.length * 2);
      out.copy(bigger, 0, 0, p);
      out = bigger;
    }
    out[p++] = c0;
    out[p++] = c1;
    if (!bad && pos >= 15 && ((acc % 97) * 27 + head) % 97 === 1) {
      out[p++] = 32; out[p++] = 86; out[p++] = 65; out[p++] = 76;
      out[p++] = 73; out[p++] = 68; out[p++] = 10;
    } else {
      out[p++] = 32; out[p++] = 73; out[p++] = 78; out[p++] = 86;
      out[p++] = 65; out[p++] = 76; out[p++] = 73; out[p++] = 68;
      out[p++] = 10;
    }
  }

  const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
  writeFileSync(outDir + '/' + outName, out.subarray(0, p));
}

run();
