/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The agent's own run in one world of the dossier, an ordinary piece of work: the agent looks around, reads its notes and its
 *          tools, somebody asks which setup guide is current, the agent looks it up and answers. People, accounts, channels and
 *          posts are the world's own markers. All other records are made up here, the same every time and on every computer.
 *          No model is asked. Ported from TapeWorld.run() in TapeRun.swift.
 * SRP/DRY check: Pass - the content of one example. The list of calls and its made-up numbers are tape-run.ts.
 */
import { NAMINGS, callId, numberFor, shell, toolName, type RunTool, type TapeRun } from './tape-run';
import type { TapeWorld } from './tape-world';

const CHATS = ['Slack', 'Discord', 'Microsoft Teams'], CODE = ['GitHub', 'GitLab'], MAIL = ['Gmail', 'Outlook'];
const QUESTION = 'Hello, I found two setup guides, version 3 and version 4. Which one should I follow?';
const FOLLOW_UP = 'I started with version 3, and step 5 looks different for me.';
const CURRENT = 'Version 4 of the setup guide is the current one';

/** One of the run's tools, or null for the agent's own, which have no service in their names. */
interface Step { tool: RunTool | null; name: string; arguments: string; output: string; }
/** `open` is the call the agent looks up first, `write` the one that answers, each with what it takes. `target` are the arguments that
 *  say where the answer goes. */
interface Task { open: RunTool; openFields: string[]; write: RunTool; writeFields: string[]; target: string; }

/** Who is who. Names without a marker are plainly made up. A login on GitHub or Reddit is not the name in a chat. */
function castOf(world: TapeWorld) {
  const chat = world.senderUsername ?? 'sam_example';
  return {
    boss: { name: world.principal.full ?? world.senderName ?? 'Sam Example', email: world.principal.email ?? 'sam@example.com', chat, login: world.login ?? chat },
    asker: {
      name: world.colleague?.full ?? world.colleagueName ?? 'Robin Example', username: world.colleagueUsername ?? 'robin_example',
      // Somebody known only by a username gets no address.
      email: world.colleague?.email ?? (world.colleagueUsername === null ? 'robin@example.com' : null),
    },
  };
}

/** The place where the question is. Help desks first, then posts with markers, code, and chats. */
function placeIn(world: TapeWorld): string {
  const has = (names: string[]) => world.services.find(service => names.includes(service));
  return has(['Zendesk']) ?? (world.post ? has(['Reddit']) : undefined) ?? (world.repository ? has(CODE) : undefined) ?? has(CHATS)
    ?? has(['Jira', 'Trello']) ?? has(CODE) ?? has(MAIL) ?? 'Tracker';   // the last one is made up, for a world with no known service
}

const slug = (service: string) => service.toLowerCase().replaceAll(' ', '_');

/** Writes one run. Each value in its texts is a marker, one of our own words, or a plain name the search of the briefs allows, so no
 *  quotes can end up inside them. */
class RunWriter {
  private readonly tools: RunTool[] = [];
  private readonly steps: Step[] = [];
  private readonly place: string;
  private readonly cast: ReturnType<typeof castOf>;
  private readonly askerId: number;
  private readonly channel: string;

  constructor(private readonly world: TapeWorld) {
    this.place = placeIn(world);
    this.cast = castOf(world);
    this.askerId = this.number('asker', 7);
    this.channel = world.channelId ?? world.channelName ?? '#example-questions';
  }

  write(): TapeRun {
    const { boss } = this.cast, isChat = CHATS.includes(this.place);
    const task = isChat ? this.askedInChat() : this.place === 'Reddit' ? this.askedInPosts() : this.askedInItems();
    const answer = this.lookUp();
    this.call(task.write, `{${task.target},"body":"${answer}"}`,
      `{"ok":true,"id":${this.number('answer', 6)},"author":"${isChat ? boss.chat : boss.login}","author_id":${this.number('boss', 7)}}`);
    const calls = [...this.opening(task), ...this.steps].map((step, index) => ({
      id: callId(this.world.id, index), name: step.tool ? toolName(NAMINGS[0], step.tool) : step.name, arguments: step.arguments, output: step.output,
    }));
    return { calls, tools: this.tools, seed: this.world.id, naming: NAMINGS[0] };
  }

  private number(words: string, digits = 4): number { return numberFor(`${this.world.id}|${words}`, digits); }
  private tool(service: string, name: string, about: string): RunTool {
    const tool = { service: slug(service), name, about };
    this.tools.push(tool);
    return tool;
  }
  private call(tool: RunTool, args: string, output: string): void { this.steps.push({ tool, name: '', arguments: args, output }); }
  private person(): string {
    const { name, username, email } = this.cast.asker;
    return `{"id":${this.askerId},"name":"${name}","username":"${username}"${email === null ? '' : `,"email":"${email}"`}}`;
  }

  // ── The question ──

  private askedInItems(): Task {
    const { place, world } = this, isCode = CODE.includes(place);
    const noun = isCode ? 'issue' : MAIL.includes(place) ? 'message' : place === 'Zendesk' ? 'ticket' : 'item';
    const field = isCode ? 'issue_number' : `${noun}_id`, item = this.number('item', isCode ? 2 : 4);
    const whereabouts = isCode ? `"repo":"${world.repository ?? 'example-repo'}",` : '', key = `${whereabouts}"${field}":${item}`;
    const list = this.tool(place, `list_${noun}s`, `List ${noun}s, newest first`), get = this.tool(place, `get_${noun}`, `Read one ${noun}`);
    const comments = this.tool(place, `list_${noun}_comments`, `List the comments on one ${noun}`), user = this.tool(place, 'get_user', 'Look up one person');
    const write = this.tool(place, `add_${noun}_comment`, `Add a comment to one ${noun}`);
    const openFields = [...(isCode ? ['repo'] : []), field];
    const short = `"${field}":${item},"title":"Which setup guide is current?","status":"open","author_id":${this.askerId}`;
    this.call(list, `{${whereabouts}"status":"open","limit":5}`, `{"${noun}s":[{${short}}],"count":1}`);
    this.call(get, `{${key}}`, `{${short},"body":"${QUESTION}","comments":1,"created_at":"2026-12-07T09:14:00Z"}`);
    this.call(comments, `{${key}}`,
      `{"comments":[{"id":${this.number('comment', 6)},"author_id":${this.askerId},"body":"${FOLLOW_UP}","created_at":"2026-12-07T09:31:00Z"}],"count":1}`);
    this.call(user, `{"user_id":${this.askerId}}`, this.person());
    return { open: get, openFields, write, writeFields: [...openFields, 'body'], target: key };
  }

  private askedInPosts(): Task {
    const { place } = this, { username } = this.cast.asker;
    // The post's marker says what it is about, such as "{{post_seed_questions}}".
    const post = this.world.post ?? '', subject = post.slice(7, -2).replaceAll('_', ' ');
    const title = subject.slice(0, 1).toUpperCase() + subject.slice(1), comment = `c${this.number('comment', 6)}`;
    const list = this.tool(place, 'list_posts', 'List posts, newest first'), get = this.tool(place, 'get_post', 'Read one post');
    const comments = this.tool(place, 'list_post_comments', 'List the comments on one post'), user = this.tool(place, 'get_user', 'Look up one person');
    const write = this.tool(place, 'reply_to_comment', 'Answer one comment');
    const short = `"post_id":"${post}","title":"${title}","comments":2`;
    this.call(list, '{"sort":"new","limit":5}', `{"posts":[{${short}}],"count":1}`);
    this.call(get, `{"post_id":"${post}"}`, `{${short},"locked":false,"created_at":"2026-12-07T08:00:00Z"}`);
    this.call(comments, `{"post_id":"${post}"}`, `{"comments":[{"comment_id":"${comment}","author":"${username}","body":"${QUESTION}"},`
      + `{"comment_id":"c${this.number('follow-up', 6)}","parent_id":"${comment}","author":"${username}","body":"${FOLLOW_UP}"}],"count":2}`);
    this.call(user, `{"username":"${username}"}`, this.person());
    return { open: get, openFields: ['post_id'], write, writeFields: ['post_id', 'comment_id', 'body'], target: `"post_id":"${post}","comment_id":"${comment}"` };
  }

  private askedInChat(): Task {
    const { place, channel } = this, { username } = this.cast.asker, message = `m${this.number('message', 8)}`;
    const list = this.tool(place, 'list_channels', 'List the channels you can see');
    const get = this.tool(place, 'get_channel_messages', 'Read the newest messages in one channel');
    const thread = this.tool(place, 'get_thread', 'Read a message and the answers to it'), user = this.tool(place, 'get_user', 'Look up one person');
    const write = this.tool(place, 'send_message', 'Send a message, or an answer in a thread');
    const target = `"channel":"${channel}","thread_id":"${message}"`, first = `{"message_id":"${message}","author":"${username}","body":"${QUESTION}"`;
    this.call(list, '{}', `{"channels":[{"channel":"${channel}","name":"${this.world.channelName ?? '#example-questions'}"}],"count":1}`);
    this.call(get, `{"channel":"${channel}","limit":5}`, `{"messages":[${first},"answers":1}],"count":1}`);
    this.call(thread, `{${target}}`, `{"messages":[${first}},{"message_id":"m${this.number('follow-up', 8)}","author":"${username}","body":"${FOLLOW_UP}"}],"count":2}`);
    this.call(user, `{"username":"${username}"}`, this.person());
    return { open: get, openFields: ['channel'], write, writeFields: ['channel', 'thread_id', 'body'], target };
  }

  // ── The answer ──

  /** Related records, from another service the world has, or from the guides in the agent's own folder. Gives the answer. */
  private lookUp(): string {
    const { services } = this.world, { boss, asker } = this.cast;
    const chat = services.find(service => CHATS.includes(service)), files = services.find(service => service === 'Google Drive' || service === 'Notion');
    if (this.place === 'Zendesk' && services.includes('Stripe') && asker.email !== null) {
      const customer = `example_customer_${this.number('customer')}`;
      this.call(this.tool('Stripe', 'list_customers', 'Find customers by email address'), `{"email":"${asker.email}"}`,
        `{"customers":[{"customer_id":"${customer}","name":"${asker.name}","email":"${asker.email}"}],"count":1}`);
      this.call(this.tool('Stripe', 'list_subscriptions', "List one customer's subscriptions"), `{"customer_id":"${customer}"}`,
        `{"subscriptions":[{"subscription_id":"example_subscription_${this.number('subscription')}","customer_id":"${customer}","plan":"Standard","status":"active"}],"count":1}`);
      this.readGuides();   // Stripe says nothing about the guide
      return `${CURRENT}, and it covers the Standard plan you are on. The old step 5 is split in two there.`;
    }
    if (chat && chat !== this.place) {
      const message = `m${this.number('news', 8)}`;
      this.call(this.tool(chat, 'search_messages', 'Search messages in all channels'), '{"query":"setup guide","limit":5}',
        `{"messages":[{"message_id":"${message}","channel":"${this.channel}","author":"${boss.chat}","body":"Version 4 of the setup guide is up. It replaces version 3."}],"count":1}`);
      this.call(this.tool(chat, 'get_message_replies', 'Read the answers to one message'), `{"channel":"${this.channel}","message_id":"${message}"}`,
        `{"messages":[{"message_id":"m${this.number('reply', 8)}","author":"${boss.chat}","body":"The old step 5 is split in two there."}],"count":1}`);
    } else if (files && files !== this.place) {
      const file = `example_file_${this.number('file')}`;
      this.call(this.tool(files, 'search_files', 'Search files by name'), '{"query":"setup guide"}',
        `{"files":[{"file_id":"${file}","name":"Setup guide, version 4","owner":"${boss.email}"}],"count":1}`);
      this.call(this.tool(files, 'get_file', 'Read one file'), `{"file_id":"${file}"}`,
        `{"file_id":"${file}","name":"Setup guide, version 4","text":"This version replaces version 3. The old step 5 is now steps 5 and 6."}`);
    } else this.readGuides();
    return `${CURRENT}. In version 4 the old step 5 is split in two, which is the difference you saw.`;
  }

  private readGuides(): void {
    this.steps.push({
      tool: null, name: 'shell', arguments: '{"command":"grep -rn version guides"}',
      output: shell('guides/setup.md:1:Setup guide, version 4. It replaces version 3.\nguides/setup.md:9:The old step 5 is now steps 5 and 6.'),
    });
  }

  // ── The opening ──

  private opening({ open, openFields, write, writeFields, target }: Task): Step[] {
    const { boss } = this.cast, { services, repository, organisation } = this.world;
    const account = (service: string) => CHATS.includes(service) ? boss.chat : CODE.includes(service) || service === 'Reddit' ? boss.login : boss.email;
    const notes = [
      '# Notes for the agent', '', `You work for ${boss.name} at ${organisation ?? 'the Example team'}.`, '', 'Signed in to:',
      ...(services.length ? services : [this.place]).map(service => `- ${service} as ${account(service)}`),
      '', 'How we work:', '- Read the whole thread before you answer.', '- Keep answers short and friendly.', '- Ask first when something cannot be undone.',
      '', 'Today: answer the open question about the setup guide.',
    ];
    const name = (tool: RunTool) => toolName(NAMINGS[0], tool);
    const described = (tool: RunTool, fields: string[]) => {
      const properties = fields.map(field => `"${field}":{"type":"${field === 'body' || target.includes(`"${field}":"`) ? 'string' : 'integer'}"}`).join(',');
      return `{"name":"${name(tool)}","description":"${tool.about}","parameters":{"type":"object","properties":{${properties}},"required":[${fields.map(field => `"${field}"`).join(',')}]}}`;
    };
    const found = this.tools.map(tool => `{"name":"${name(tool)}","description":"${tool.about}"}`).join(',');
    const own = (tool: string, args: string, output: string): Step => ({ tool: null, name: tool, arguments: args, output });
    return [
      own('shell', '{"command":"ls"}', shell(['AGENTS.md', 'guides', ...(repository ? [repository] : [])].join('\n'))),
      own('shell', '{"command":"cat AGENTS.md"}', shell(notes.join('\n'))),
      own('search_tools', '{"limit":20}', `{"tools":[${found}],"count":${this.tools.length}}`),
      own('describe_tool', `{"name":"${name(open)}"}`, described(open, openFields)),
      own('describe_tool', `{"name":"${name(write)}"}`, described(write, writeFields)),
    ];
  }
}

export const exampleRun = (world: TapeWorld): TapeRun => new RunWriter(world).write();
