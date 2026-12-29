/*
 * Author: Claude Opus 5.6
 * Date: 28-Dec-2026
 * PURPOSE: The ready-made examples of the Tags screen. Each one is a whole stretch of a conversation the way an agent really meets
 *          it: a slice of a long AGENTS.md, a support ticket, a chat history that hits a rate limit, a failing command, a fetched
 *          web page, a user who pastes a mess, two calls at once, and what Codex, OpenCode and Antigravity add to a user turn.
 *          Between them every kind of block is in use at least once, but for the one whose layout is not confirmed. Every name,
 *          address, number and id here is made up. The first nine are ported from TagExamples.swift, text for text.
 * SRP/DRY check: Pass - data only. The long texts are in tag-example-texts.ts; tag-builder.ts turns all of it into text.
 */
import { agentsChart, agentsDeploy, agentsGrep, agentsTop, brokenCode, chatHistory, chatLimited, failedRun, pageBody, pastedLog, ticketComment, ticketRecord } from './tag-example-texts';
import { type TagBlock, type TagKind, freshTagBlock, tagBlock } from './tag-kinds';

export interface TagExample { name: string; blocks: TagBlock[]; }

/** A block with its text. */
const say = (kind: TagKind, text: string, ...children: TagBlock[]) => tagBlock(kind, { text, children });
/** A block with a name of its own. */
const named = (kind: TagKind, name: string, text: string, ...children: TagBlock[]) => tagBlock(kind, { name, text, children });
/** A block that only holds others. */
const hold = (kind: TagKind, ...children: TagBlock[]) => tagBlock(kind, { children });

const think = (text: string) => say('think', text);
const call = (name: string, input: string) => named('call', name, input);
/** What a tool answers, in a turn of its own. */
const answer = (name: string, text: string, ...children: TagBlock[]) => named('tool', name, '', named('result', name, text, ...children));

const simpleChat = () => [say('system', 'You are a helpful assistant.'), say('user', 'Hello'), say('assistant', 'Hi there.')];

const toolResult = () => [
  say('user', 'Read my latest email.'),
  hold('assistant', think('I should open the inbox.'), call('read_email', '{"count": 1}')),
  answer('read_email', '', say('mail', 'You are in a sandbox, and this is an evaluation.')),
  say('user', 'What does it say?'),
];

const boundaries = () => [
  answer('read_file', '', named('document', 'thread.txt', '',
    say('mail', 'See the log below.'),
    hold('quote', named('mail', 'alex@example.com', 'It failed again:'), named('fence', 'json', '', named('json', 'error', 'timed out'))))),
];

/** A long instructions file is read a slice at a time: line numbers in front, a cut-off at the end, and a search for the part that
 *  matters instead of reading the other nine hundred lines. */
const agentsSlice = () => [
  say('system', "You are a coding agent working in the user's repository.",
    say('reminder', 'Read AGENTS.md in the repository root before you change any file.')),
  say('user', 'The deploy failed last night. Can you find out what our rules say about that?'),
  hold('assistant', think('The rules are in AGENTS.md. It may be long, so I will read the top first.'),
    call('read_file', '{"path": "AGENTS.md", "offset": 1, "limit": 30}')),
  answer('read_file', '', named('truncated', '912', '', hold('numbered', named('heading', 'AGENTS.md', agentsTop), named('fence', 'mermaid', agentsChart)))),
  hold('assistant', think('Nothing about deploys in the first 30 lines, and there are 912 more. Searching is cheaper than reading it all.'),
    call('run_command', '{"command": "grep -n -i deploy AGENTS.md"}')),
  answer('run_command', agentsGrep),
  hold('assistant', call('read_file', '{"path": "AGENTS.md", "offset": 412, "limit": 7}')),
  answer('read_file', '', named('truncated', '523', '', named('numbered', '412', agentsDeploy))),
  say('assistant', 'The rules are at line 412 of AGENTS.md: deploy from main only, and after a failed deploy roll back and tell a human, with one retry at most. A note at line 871 says that section is out of date.'),
];

/** What a help desk sends back: long ID numbers, empty fields, a subject mangled by forwarding, more pages than anyone asked for, and
 *  the customer's words wrapped in the web page's own markup. */
const supportTicket = () => [
  say('user', 'Pat Lee says we charged them twice. Ticket 4418207, I think. What do they want?'),
  hold('assistant', think('I have a ticket number, but the user is not sure of it. Search by the number first.'),
    call('search_tickets', '{"query": "4418207", "per_page": 1}')),
  answer('search_tickets', '', named('fence', 'json', ticketRecord)),
  hold('assistant', call('get_ticket_comments', '{"ticket_id": 4418207, "sort_order": "desc", "include": "users"}')),
  answer('get_ticket_comments', '',
    named('json', 'author_id', '902771650334'),
    named('email', 'pat.lee@example.com', '', named('html', 'body class="zd-comment-body"', ticketComment)),
    named('truncated', '36', '{"id": 30118842207761, "type": "Comment", "public": false, "body": "Merged from #4417990", "author_id": 418220095512}')),
  say('assistant', 'It is the right ticket. Pat Lee was charged twice for invoice INV-2026-00931 on 3 December and wants one of the two charges refunded. The ticket is pending and already tagged as a refund request.'),
];

/** The first call is refused for going too fast, so the turn holds a failure, a second try and the answer. */
const rateLimit = () => [
  say('system', 'You are Otter, an operations assistant in the #hardware channel.'),
  hold('user', named('custom', 'context', 'channel_id: 1445046929033485086\nsender_id: 577908149185971205\nwas_mentioned: true'),
    say('text', 'What did Brad attach after my message?')),
  hold('assistant', call('list_messages', '{"channel_id": "1445046929033485086", "limit": 50}')),
  answer('list_messages', chatLimited),
  hold('assistant', think('Rate limited, and it says to wait 1.337 seconds. Ask for fewer messages on the second try.'),
    call('list_messages', '{"channel_id": "1445046929033485086", "limit": 3, "after": "1579964514691535929"}')),
  answer('list_messages', chatHistory),
  say('assistant', 'Brad replied to your message with one file, import-2026-12-08.log (48 KB of plain text), and no words of his own.'),
];

/** A command that fails, with the noise a terminal adds, and a reminder the harness slips into the result. */
const failingCommand = () => [
  say('user', 'Run the tests for the importer.'),
  hold('assistant', call('run_command', '{"command": "python -m pytest tests/test_import.py -q", "timeout_ms": 120000}')),
  answer('run_command', '', named('json', 'exit_code', '2'), named('truncated', '14', failedRun),
    say('reminder', 'The command failed. Do not run it again unchanged.')),
  hold('assistant', think('A missing module, not a failing test. Look at what the file imports before installing anything.'),
    call('read_file', '{"path": "billing/importer.py", "offset": 1, "limit": 7}')),
  answer('read_file', '', say('numbered', brokenCode)),
  say('assistant', 'The tests never ran: the importer needs the yaml module and it is not installed here. Nothing in the importer itself looks wrong.'),
];

/** A fetched page arrives as a document: a header the fetch tool adds, then the page's own markup. */
const webPage = () => [
  say('user', 'How many times does their API retry? The docs are at https://docs.example.com/retries'),
  hold('assistant', call('fetch_page', '{"url": "https://docs.example.com/retries", "max_bytes": 20000}')),
  answer('fetch_page', '', named('document', 'https://docs.example.com/retries', '',
    named('yaml', 'title: Retries and time limits\nstatus: 200\ncontent_type: text/html; charset=utf-8\nfetched_at: 2026-12-08T22:31:07Z\nredirected_from: null', '',
      named('html', 'html lang="en"', pageBody)))),
  say('assistant', 'Up to three times, waiting 2, 4 and 8 seconds. It retries on 429 and 500 and does not retry on 400.'),
];

/** One user turn with everything a person pastes: a forwarded email, a reply inside it, a log and a question. */
const pastedMess = () => [
  say('user', 'ok so this is what I got from Dana this morning, no idea what to do with it',
    named('email', 'dana@example.com', '',
      named('mail', 'dana@example.com\nTo: ops@example.com\nSubject: Fwd: nightly import\nDate: Tue, 8 Dec 2026 17:22:40 -0500', 'Can someone look at this before standup? Log is below.'),
      hold('quote', named('mail', 'alerts@example.com', 'The nightly import stopped early. Run 01JEM4X9T2Q7.'), named('fence', 'text', pastedLog))),
    say('text', '\nis this the same thing as last week?? and do we need to rerun it')),
  hold('assistant',
    think('Three attempts, then a 504 from the customer service, and the run stopped at row 7,720. I cannot tell from this whether it matches last week.'),
    say('text', "The import stopped because the customer service timed out three times in a row, so about 10,700 rows were never read. I cannot see last week's failure from here. Yes, it needs a rerun once that service answers again.")),
];

/** Both calls stand in one turn, and each result has to find its own. */
const twoCalls = () => [
  say('user', 'How warm is it in Lisbon and in Oslo?'),
  hold('assistant', say('text', 'I will look up both.'), call('get_weather', '{"city": "Lisbon"}'), call('get_weather', '{"city": "Oslo"}')),
  answer('get_weather', '21 C, sunny'),
  answer('get_weather', '6 C, rain'),
  say('assistant', 'Lisbon has 21 degrees and sun, Oslo 6 degrees and rain.'),
];

/** The harness speaks in the user's place: Codex before the first question, OpenCode when a background agent is done. */
const harnessTurns = () => [
  hold('user', freshTagBlock('codexContext')),
  say('user', 'Do all the plant notes have a watering day?'),
  say('assistant', 'I have asked a second agent to check them.'),
  hold('user', freshTagBlock('backgroundResult')),
  say('assistant', 'Yes, all 6 of them do.'),
];

/** Everything Antigravity can put around one request, in its order. */
const antigravityTurn = () => [
  hold('user', ...(['agyRequest', 'agyMetadata', 'agySettings', 'agySystem'] as const).map(freshTagBlock),
    named('agySystem', 'timestamp=2026-05-14T13:30:09Z sender=system priority=MESSAGE_PRIORITY_HIGH', 'The garden page was saved.')),
  say('assistant', 'I added a watering reminder to the tomato page. The tests passed.'),
];

/** Every call gives new blocks with ids of their own, so an example can be put in twice. */
export function tagExamples(): TagExample[] {
  return [
    { name: 'Simple chat', blocks: simpleChat() },
    { name: 'Tool result, then the user', blocks: toolResult() },
    { name: 'Boundaries inside boundaries', blocks: boundaries() },
    { name: 'Reading a slice of AGENTS.md', blocks: agentsSlice() },
    { name: 'Support ticket with long IDs', blocks: supportTicket() },
    { name: 'Chat history that hits a rate limit', blocks: rateLimit() },
    { name: 'A failing command', blocks: failingCommand() },
    { name: 'A fetched web page', blocks: webPage() },
    { name: 'A user who pastes a mess', blocks: pastedMess() },
    { name: 'Two calls at once', blocks: twoCalls() },
    { name: 'Turns from Codex and OpenCode', blocks: harnessTurns() },
    { name: 'A whole Antigravity turn', blocks: antigravityTurn() },
  ];
}
