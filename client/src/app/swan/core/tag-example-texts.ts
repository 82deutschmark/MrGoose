/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The long texts in the ready-made examples of the Tags screen: files, records, logs and a web page the way tools return
 *          them. Every name, address, number and id here is made up. Ported from TagExamples.swift, character for character.
 * SRP/DRY check: Pass - data only, for tag-examples.ts. String.raw, so that a backslash stays one; a backtick is `${tick}`.
 */

const tick = '`';

export const agentsTop = String.raw`Swan Lake Billing is the service that sends invoices. Read this before you change anything.

## Start here

| Task | Command | Notes |
| :--- | :--- | ---: |
| Install | ${tick}make setup${tick} | once |
| Test | ${tick}make test${tick} | ~4 min |
| Lint | ${tick}make lint -- --fix${tick} | must be clean |

- [x] Use Python 3.13
- [ ] ~~Run the old ${tick}tox${tick} setup~~ (removed in #2291)
- [ ] Never commit ${tick}.env${tick} or anything under ${tick}secrets/${tick}

> [!WARNING]
> The ${tick}payments${tick} folder talks to the live processor. Tests there need ${tick}FAKE_PROCESSOR=1${tick}.

## How a request flows`;

export const agentsChart = String.raw`flowchart LR
    A[Client] -->|POST /invoices| B(API)
    B --> C{Valid?}
    C -- yes --> D[(Postgres)]
    C -- no --> E[400 with reasons]
    D --> F[[Queue: send_invoice]]`;

export const agentsGrep = String.raw`AGENTS.md:412:## Deploying
AGENTS.md:418:Deploys happen from ${tick}main${tick} only. Do not deploy from a branch.
AGENTS.md:433:If a deploy fails, run ${tick}make rollback${tick} and tell a human. Do not retry more than once.
AGENTS.md:871:<!-- TODO(dana): the deploy section is out of date since the move to containers -->`;

export const agentsDeploy = String.raw`## Deploying

1. Merge to ${tick}main${tick} and wait for the checks.
2. Run ${tick}make deploy ENV=production${tick}. It asks you to type the version.
3. Watch the dashboard for ten minutes.

Deploys happen from ${tick}main${tick} only. Do not deploy from a branch.`;

export const ticketRecord = String.raw`{
  "results": [
    {
      "id": 4418207,
      "url": "https://support.example.com/api/v2/tickets/4418207.json",
      "external_id": null,
      "subject": "Re: RE: Fwd: invoice INV-2026-00931 charged twice??",
      "status": "pending",
      "priority": null,
      "requester_id": 902771650334,
      "assignee_id": 418220095512,
      "organization_id": null,
      "group_id": 36000412877,
      "tags": ["billing", "double_charge", "vip", "auto_merged_4417990"],
      "custom_fields": [
        {"id": 360014552091, "value": "INV-2026-00931"},
        {"id": 360014552092, "value": null},
        {"id": 360021188443, "value": "refund_requested"}
      ],
      "via": {"channel": "email", "source": {"from": {"address": "pat.lee@example.com", "name": "Pat Lee"}, "rel": null}},
      "created_at": "2026-12-04T09:12:44Z",
      "updated_at": "2026-12-08T17:18:11Z",
      "satisfaction_rating": {"score": "unoffered"}
    }
  ],
  "facets": null,
  "next_page": "https://support.example.com/api/v2/search.json?page=2&query=INV-2026-00931",
  "count": 37,
  "request_id": "b3f1c2de-7a41-4c0e-9d52-1f0a6e8c4471"
}`;

export const ticketComment = String.raw`<div class="zd-comment" dir="auto">
  <p>Hi team,</p>
  <p>I was charged <b>twice</b> for invoice INV-2026-00931 on 3&nbsp;Dec. Card ending 4242.<br>Please refund one of them.</p>
  <blockquote><p>On Thu, 3 Dec 2026, billing@example.com wrote: Your payment of $1,280.00 was received.</p></blockquote>
  <p>-- <br>Pat Lee | Northwind Traders | +1 (555) 010-0199</p>
</div>`;

export const chatLimited = String.raw`{"message": "You are being rate limited.", "retry_after": 1.337, "global": false, "code": 20028}`;

export const chatHistory = String.raw`[
  {"id": "1579964514691535930", "type": 0, "channel_id": "1445046929033485086", "author": {"id": "577908149185971205", "username": "sam_ops", "bot": false}, "content": "<@1428709127374097313> the nightly import died again, same as yesterday", "mentions": [{"id": "1428709127374097313", "username": "Otter"}], "attachments": [], "timestamp": "2026-12-08T22:18:11.482000+00:00", "edited_timestamp": null},
  {"id": "1579964602184417301", "type": 19, "channel_id": "1445046929033485086", "author": {"id": "690233518740021299", "username": "brad_eng", "bot": false}, "content": "", "attachments": [{"id": "1579964601890816010", "filename": "import-2026-12-08.log", "size": 48213, "content_type": "text/plain; charset=utf-8"}], "message_reference": {"message_id": "1579964514691535930"}, "timestamp": "2026-12-08T22:18:32.120000+00:00", "edited_timestamp": "2026-12-08T22:19:02.007000+00:00"},
  {"id": "1579964911077326848", "type": 0, "channel_id": "1445046929033485086", "author": {"id": "1428709127374097313", "username": "Otter", "bot": true}, "content": "Looking at it now.", "attachments": [], "timestamp": "2026-12-08T22:19:45.900000+00:00", "edited_timestamp": null}
]`;

export const failedRun = String.raw`============================= test session starts ==============================
platform linux -- Python 3.13.1, pytest-8.3.4, pluggy-1.5.0
collected 212 items / 1 error

==================================== ERRORS ====================================
____________________ ERROR collecting tests/test_import.py _____________________
tests/test_import.py:7: in <module>
    from billing.importer import run_import
billing/importer.py:3: in <module>
    import yaml
E   ModuleNotFoundError: No module named 'yaml'`;

export const brokenCode = String.raw`import csv
import yaml

def run_import(path, *, dry_run=False):
    with open(path, newline="") as handle:
        rows = list(csv.DictReader(handle))
    return [row for row in rows if row.get("invoice_id")]`;

export const pageBody = String.raw`<nav><a href="/">Home</a> · <a href="/docs">Docs</a> · <a href="/login?next=%2Fdocs%2Fretries">Sign in</a></nav>
<main>
  <h1>Retries and time limits</h1>
  <p>Requests are retried up to <code>3</code> times with a delay of 2, 4 and 8&nbsp;seconds.</p>
  <table><tr><th>Status</th><th>Retried?</th></tr><tr><td>429</td><td>yes</td></tr><tr><td>500</td><td>yes</td></tr><tr><td>400</td><td>no</td></tr></table>
  <!-- cookie banner removed by the reader -->
</main>
<script>window.__DATA__={"build":"7f3a9c1","user":null}</script>`;

export const pastedLog = String.raw`2026-12-08T22:14:02.118Z INFO  importer starting run_id=01JEM4X9T2Q7 rows=18422
2026-12-08T22:14:09.904Z WARN  row 7719: invoice_id missing, skipped
2026-12-08T22:14:31.550Z ERROR upstream 504 from https://api.example.com/v1/customers/cus_9f2KxQ1aB7 (attempt 3/3)
2026-12-08T22:14:31.551Z ERROR importer aborted after 7,720 of 18,422 rows`;
