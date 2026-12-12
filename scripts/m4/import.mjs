/* =============================================================================
   MODULE 4 — ELECTRONIC FUNDAMENTALS, FROM ONE JSON AND THREE PAPERS.
   -----------------------------------------------------------------------------
   The fourth document shape, and the easiest of the four: `m4-wingman.json`
   carries the whole course with its structure intact — one module, three
   batches, and for each batch a 40-question quiz, the full question set as
   multiple-choice cards, and the names of its papers. Nothing here is
   classified by x or by height, so the 8.5pt family of bugs cannot recur. The
   PDFs are read ONLY as papers, for the page count a row prints and for the
   cross-check below.

   IT MAPS THE COURSE'S "M4" ONTO THE APP'S `M5`, AND THAT IS THE ONE THING TO
   READ BEFORE ANYTHING ELSE. The course numbers this module 4; the app's
   module CODE `M4` has been the course's **Module 10** since 2026-09-21, and
   codes never change because every progress row, quiz score, save and hour
   meter is keyed to them. So the new module takes the next free code, `M5`,
   and is NAMED "Module 4b". Checked rather than assumed: `M5` appears nowhere
   in the history of src/data.js or src/content/test-content.json, so no device
   can be holding remembered state for any id beneath it. Purely additive — no
   reset, and STORAGE_EPOCH is untouched.

   WHAT THE DOCUMENTS ARE, in this app's terms:
     quiz        the chapter's QUIZ — the forty a student sits, multiple choice.
     flashcards  the chapter's CARDS, MULTIPLE CHOICE (`{question, options,
                 correct, explain}`), because that is what the content IS: every
                 card carries three options and a key. 13e's cards are
                 open-ended and 13d's are multiple choice; `isOpenCard` decides
                 per card, so both shapes live side by side and this is the
                 second kind. Nothing about 13e changes.
     M4_SETn_QUIZ.pdf   the batch's PAPER: the same forty, printable, with the
                 answer key and its explanations at the end.

   THE IDS ARE RE-ISSUED, AND THEY HAVE TO BE. In the source JSON a quiz
   question and a card SHARE an id — `m4-b1-1` is question 1 AND card 1, and
   in batch 1 they are not even the same question. Quiz and cards are ONE id
   space here (scripts/check-question-ids.mjs), because a saved card is found
   by id through content.question(), so importing those ids would make 120
   saves mean two things each and would fail the build. Every item is numbered
   into the app's own namespace instead: `M5.V<n>.Q<k>` and `M5.V<n>.C<kkk>`.

   IT REFUSES rather than guesses: a declared count that is not the actual one,
   options that are not A/B/C, an answer that indexes nothing, a blank side, an
   id used twice, a page range the paper does not agree with, a paper whose
   forty stems are not the quiz's forty in order, or a paper whose key
   disagrees with the quiz's answers.

     node scripts/m4/import.mjs <dir holding m4-wingman.json and the papers>
   ========================================================================= */
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { linesOf } from "../batches/lines.mjs";

const IN = process.argv[2];
if (!IN) { console.error("usage: node scripts/m4/import.mjs <dir>"); process.exit(2); }
const CONTENT = new URL("../../src/content/test-content.json", import.meta.url);
const DATA = new URL("../../src/data.js", import.meta.url);
const PUBLIC = new URL("../../public/downloads/", import.meta.url);
const die = (m) => { console.error(`REFUSED: ${m}`); process.exit(1); };

/* THE APP SLOT, AND THE COURSE NUMBER. Two different things, written out here
   so neither can be mistaken for the other further down. */
const SLOT = "M5";                 // the app's module code — never changes
const SHOWN = "Module 4b";         // what a student reads, house form (owner, 2026-12-12)
const COURSE_CODE = "M4";          // what the source JSON calls this module

/* ---- the files are FOUND, never composed ------------------------------- */
const DIR = readdirSync(IN);
const findOne = (re, what) => {
  const hit = DIR.filter((f) => re.test(f));
  if (!hit.length) die(`no ${what} in ${IN}`);
  if (hit.length > 1) die(`${hit.length} files look like ${what} in ${IN}: ${hit.join(", ")}`);
  return `${IN}/${hit[0]}`;
};
const SRC = findOne(/^m4-wingman\.json$/i, "m4-wingman.json");
const data = JSON.parse(readFileSync(SRC, "utf8"));

if (data?.module?.code !== COURSE_CODE) {
  die(`the JSON calls this module ${JSON.stringify(data?.module?.code)}, expected ${COURSE_CODE}`);
}
if (!Array.isArray(data.batches) || !data.batches.length) die("the JSON has no batches");

/* ---- one question's shape, for a quiz question and a card alike --------- */
const LETTERS = "ABCDEFGH".split("");
const norm = (s) => String(s).replace(/\s+/g, " ").trim().toLowerCase();
const seen = new Set();
const uniq = (id) => { if (seen.has(id)) die(`id used twice: ${id}`); seen.add(id); return id; };

function shape(q, id, where) {
  const keys = (q.options || []).map((o) => o?.key);
  if (keys.length < 2) die(`${where}: fewer than two options`);
  if (keys.join("") !== LETTERS.slice(0, keys.length).join("")) {
    die(`${where}: options are keyed ${JSON.stringify(keys.join(""))}, not A, B, C…`);
  }
  const correct = keys.indexOf(q.answer);
  if (correct < 0) die(`${where}: answer ${JSON.stringify(q.answer)} indexes nothing`);
  const question = String(q.prompt || "").trim();
  if (!question) die(`${where}: no stem`);
  const options = q.options.map((o) => String(o?.text || "").trim());
  if (options.some((t) => !t)) die(`${where}: a blank option`);
  const explain = String(q.explanation || "").trim();
  if (!explain) die(`${where}: no explanation`);
  /* `topic`, `lttTag` and `sourcePage` are DROPPED. A question here is
     {id, question, options, correct, explain} and nothing else — the schema
     has no field for any of the three, and widening it for data no screen
     draws would be a change to every reader of a question for no picture. */
  return { id, question, options, correct, explain };
}

/* ---- the paper, and what it has to agree with -------------------------- */
const RANGE_OF = (s) => {
  const m = /(\d+)\s*[-–—]\s*(\d+)/.exec(String(s || ""));
  if (!m) die(`cannot read a page range out of ${JSON.stringify(s)}`);
  return { from: Number(m[1]), to: Number(m[2]) };
};

async function paperOf(batchNo, quizQs, range) {
  const path = findOne(new RegExp(`^M4_SET${batchNo}_QUIZ\\.pdf$`, "i"), `M4_SET${batchNo}_QUIZ.pdf`);
  const ls = await linesOf(path);
  if (!ls.length) die(`batch ${batchNo}: the paper has no text`);
  const pages = Math.max(...ls.map((l) => l.page));
  if (!(pages > 0)) die(`batch ${batchNo}: the paper has no pages`);

  /* THE PAPER'S OWN "Pages covered" LINE IS THE SECOND WITNESS. The JSON says
     which LTT pages a batch covers and so does the paper; either alone is a
     single point of failure — a stale pageRange prints a range a student
     cannot find in the manual, and a mis-filed paper belongs to another
     batch. They have to agree. */
  const covered = ls.find((l) => /^Pages covered/i.test(l.text));
  if (!covered) die(`batch ${batchNo}: the paper does not say which pages it covers`);
  const pr = RANGE_OF(covered.text);
  if (pr.from !== range.from || pr.to !== range.to) {
    die(`batch ${batchNo}: the JSON says pages ${range.from}-${range.to}, the paper says ${pr.from}-${pr.to}`);
  }

  /* AND ITS FORTY STEMS ARE THE QUIZ'S FORTY, IN ORDER. A stem wraps onto a
     second line at the same x and the same height, so the lines are JOINED —
     reading them one at a time reported a false mismatch on the one stem in
     120 that wraps, which is exactly the kind of near-miss that teaches you to
     override a gate.

     THE TERMINATOR IS THE DOCUMENT'S OWN `[pNN]` MARKER, NOT THE NEXT NUMBER.
     Joining "until the next numbered line" is the obvious rule and it is wrong
     at the end: question 40 has no next number, so it swallowed the ANSWERS
     heading that follows it and refused a paper that was correct. Every stem
     ends with its manual page in square brackets, so that is where it ends. */
  /* THE COLUMN IS THE DISCRIMINATOR HERE, NOT THE HEIGHT, and that is not a
     preference. Censused across all six papers, the stem column (x 37-44)
     holds five things at five heights: the stems (h10.1), the running footer
     (h7.5), a `[pNN]` marker that fell onto its own line (h7.8), the key's
     "ANSWERS" heading (h10.5) and its "Q Ans Why" column header (h9). A
     height window tight enough to admit 10.1 and not 10.5 is 0.2 — fine — but
     the marker at 7.8 and the footer at 7.5 are 0.3 apart, and CLAUDE.md's own
     rule is that the tolerance has to be tighter than the gap between two
     meanings. It cannot be, so height is the wrong question: the footer is
     excluded by WHAT IT SAYS (it is the running footer, identical on every
     page) and everything after the last stem is never reached, because the
     join stops at the marker. Filtering on `h > 9.6` is what dropped the lone
     marker and refused a correct paper. */
  const FOOTER = /LTT pages only\s*\d*$/;
  const body = ls.filter((l) => l.x < 46 && !FOOTER.test(l.text));
  const ENDS = /\[p\d+[^\]]*\]\s*$/;
  const stems = new Map();
  for (let i = 0; i < body.length; i++) {
    const m = /^(\d{1,2})\.\s+(.*)$/.exec(body[i].text);
    if (!m) continue;
    const n = Number(m[1]);
    let text = m[2];
    for (let j = i + 1; j < body.length && !ENDS.test(text) && !/^\d{1,2}\.\s/.test(body[j].text); j++) {
      text += ` ${body[j].text}`;
    }
    if (!ENDS.test(text)) die(`batch ${batchNo}: question ${n} on the paper carries no [page] marker, so its stem has no end`);
    if (!stems.has(n)) stems.set(n, text.replace(ENDS, "").trim());
  }
  quizQs.forEach((q, i) => {
    const got = stems.get(i + 1);
    if (!got) die(`batch ${batchNo}: the paper has no question ${i + 1}`);
    if (norm(got) !== norm(q.question)) {
      die(`batch ${batchNo} #${i + 1}: the paper and the quiz disagree\n    paper: ${got}\n    quiz : ${q.question}`);
    }
  });

  /* AND WHERE THE KEY CAN BE READ, IT HAS TO AGREE. The key is a two-column
     table whose explanations wrap, so not every row parses; the rule is that
     every row that DOES parse agrees, and that enough of them parse to be
     worth calling a check. Reported, so a thin read is visible rather than
     passing quietly. */
  const key = new Map();
  const tail = ls.filter((l) => l.h >= 8.5 && l.h <= 9.2).map((l) => l.text).join(" ");
  for (const m of tail.matchAll(/(?:^|\s)(\d{1,2})\s+([A-H])\s+/g)) {
    const n = Number(m[1]);
    if (n >= 1 && n <= quizQs.length && !key.has(n)) key.set(n, m[2]);
  }
  for (const [n, letter] of key) {
    const want = LETTERS[quizQs[n - 1].correct];
    if (letter !== want) die(`batch ${batchNo} #${n}: the paper's key says ${letter}, the quiz says ${want}`);
  }
  return { path, pages, keyRead: key.size };
}

/* ---- build every batch ------------------------------------------------- */
const chapters = [];
const downloads = [];
const report = [];

for (const b of data.batches) {
  const n = Number(b.number);
  if (!Number.isInteger(n) || n < 1) die(`a batch is numbered ${JSON.stringify(b.number)}`);
  const ID = `${SLOT}.V${n}`;
  const title = String(b.title || "").trim();
  if (!title) die(`batch ${n}: no title`);
  const range = RANGE_OF(b.pageRange);
  const RANGE = `${range.from}–${range.to}`;          // en dash, as 13d and 13e print it

  const qSrc = b.quiz?.questions || [];
  const cSrc = b.flashcards?.cards || [];
  if (qSrc.length !== b.quiz?.questionCount) die(`batch ${n}: the quiz declares ${b.quiz?.questionCount}, has ${qSrc.length}`);
  if (cSrc.length !== b.flashcards?.count) die(`batch ${n}: the cards declare ${b.flashcards?.count}, have ${cSrc.length}`);
  if (b.quiz?.passMark != null && Number(b.quiz.passMark) !== 75) {
    die(`batch ${n}: the quiz declares a pass mark of ${b.quiz.passMark}; this app's is fixed at 75 (src/lib/quiz.js)`);
  }

  const quizQs = qSrc.map((q, i) => shape(q, uniq(`${ID}.Q${i + 1}`), `batch ${n} quiz #${i + 1}`));
  const cards = cSrc.map((c, i) => shape(c, uniq(`${ID}.C${String(i + 1).padStart(3, "0")}`), `batch ${n} card #${i + 1}`));

  const paper = await paperOf(n, quizQs, range);
  const BB = String(n).padStart(2, "0");
  const FILE = `M4-Batch-${n}-Question-Paper-pages-${range.from}-${range.to}.pdf`;
  mkdirSync(PUBLIC, { recursive: true });
  /* a URL object, never `.pathname`: this checkout's path has a space in it
     and `.pathname` hands back %20, which is a file that does not exist. */
  copyFileSync(paper.path, new URL(FILE, PUBLIC));

  chapters.push({
    id: ID,
    name: title,
    cardsName: `Batch ${BB} · Study Cards · pages ${RANGE}`,
    lessons: [],
    quiz: { id: `${ID}.QZ`, name: `Batch ${BB} · Quiz · pages ${RANGE}`, questions: quizQs },
    cards,
    batch: n,
    /* NO `ref`. 13d and 13e carry one because their documents declare a
       syllabus reference per batch ("13.4"); this JSON declares the syllabus
       once for the whole module and nothing per batch. Deriving "4.1" from
       the EASA appendix would be inventing a fact the source does not state,
       and the row prints it to a student. The three titles are distinct, so
       nothing needs it to tell the batches apart. */
    pages: RANGE,
  });
  downloads.push({ id: `${ID}.DL1`, title: `Batch ${BB} · Question Paper · pages ${RANGE}`, file: `downloads/${FILE}`, pages: paper.pages });
  report.push({ n, ID, title, RANGE, q: quizQs.length, cards: cards.length, pp: paper.pages, keyRead: paper.keyRead, FILE, quizQs, cardSet: cards });
}

/* THE RANGES HAVE TO TILE, as 13d's and 13e's do: no gap and no overlap. A gap
   is a slice of the manual no batch covers and an overlap is the same pages
   examined twice, and both are worth saying out loud rather than discovering
   from a student. */
const sorted = [...report].sort((a, b) => a.n - b.n);
const gaps = [];
for (let i = 1; i < sorted.length; i++) {
  const prev = RANGE_OF(sorted[i - 1].RANGE), here = RANGE_OF(sorted[i].RANGE);
  if (here.from !== prev.to + 1) gaps.push(`batch ${sorted[i - 1].n} ends ${prev.to}, batch ${sorted[i].n} starts ${here.from}`);
}

/* ---- into the content document ----------------------------------------- */
const doc = JSON.parse(readFileSync(CONTENT, "utf8"));
if (!Array.isArray(doc.modules)) die("the content document has no modules");
for (const m of doc.modules) {
  if (m.id !== SLOT) continue;
  for (const c of m.chapters || []) {
    if (!chapters.some((x) => x.id === c.id)) die(`${SLOT} already holds a chapter this import does not replace: ${c.id}`);
  }
}
let mod = doc.modules.find((m) => m.id === SLOT);
if (!mod) { mod = { id: SLOT, name: SHOWN, chapters: [] }; doc.modules.push(mod); }
mod.name = SHOWN;
mod.chapters = chapters;
mod.downloads = downloads;
mod.batches = chapters.length;      // three, and three is all of them

writeFileSync(CONTENT, `${JSON.stringify(doc, null, 1)}\n`);

/* ---- and into data.js, which is what the Flight Deck draws first -------- */
/* `SHOWN` IS THE ONLY PLACE THE NAME IS WRITTEN, AND IT HAS TO REACH BOTH
   FILES. This block used to SKIP data.js entirely once `code: "M5"` was there
   — right for a re-run that changes nothing, and wrong the moment the name
   changes: the content document would say one thing and data.js another, and
   data.js is what the Flight Deck draws BEFORE the document arrives. That is
   the module being renamed in front of the student a frame after they got
   there, which is the failure CLAUDE.md names by hand. So an existing row has
   its name rewritten in place, and only its name: `status` and `order` are
   the file's to keep. Found when the owner renamed this module hours after it
   went in. */
const src = readFileSync(DATA, "utf8");
const row = new RegExp(`^(\\s*\\{ code: "${SLOT}", name: )"[^"]*"(.*)$`, "m");
if (row.test(src)) {
  const next = src.replace(row, `$1"${SHOWN}"$2`);
  if (next !== src) writeFileSync(DATA, next);
} else {
  const line = `  { code: "${SLOT}", name: "${SHOWN}", status: "active", order: ${doc.modules.length} },\n`;
  const at = src.indexOf("\n];", src.indexOf("const MODULES = ["));
  if (at < 0) die("cannot find the end of the MODULES array in src/data.js");
  writeFileSync(DATA, `${src.slice(0, at + 1)}${line}${src.slice(at + 1)}`);
}

/* ---- what went in ------------------------------------------------------- */
const spread = (qs) => { const t = [0, 0, 0]; for (const q of qs) t[q.correct] += 1; return t.join("/"); };
console.log(`${SLOT}  "${SHOWN}"  (the course's ${COURSE_CODE} — the app's ${COURSE_CODE} is Module 10 and is untouched)`);
console.log(`  ${data.module.title}`);
console.log(`  ${data.module.syllabus}  ·  category ${data.module.category}`);
for (const r of sorted) {
  console.log(`  ${r.ID}  batch ${r.n}  "${r.title}"  pages ${r.RANGE}`);
  console.log(`      quiz   ${r.q} questions   answers a/b/c ${spread(r.quizQs)}`);
  console.log(`      cards  ${r.cards} multiple choice   answers a/b/c ${spread(r.cardSet)}`);
  console.log(`      paper  ${r.FILE}  ${r.pp}pp   (key rows cross-checked: ${r.keyRead}/${r.q})`);
}
console.log(`  totals  ${sorted.reduce((a, r) => a + r.q, 0)} quiz questions · ${sorted.reduce((a, r) => a + r.cards, 0)} cards · ${sorted.length} papers`);
console.log(`  ids     ${seen.size}, all new and all unique`);
console.log(gaps.length ? `  RANGES DO NOT TILE: ${gaps.join("; ")}` : `  ranges tile: ${sorted.map((r) => r.RANGE).join(" then ")}`);
