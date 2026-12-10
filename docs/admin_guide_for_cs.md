# Admin guide for the CS team

Short, non-technical how-tos for the CS team using the admin site.

## Managing the knowledge with your CSV

**Your CSV is the master copy of what the bot knows.** Whenever you change the
knowledge, edit your sheet and upload it again. The bot only uses the rules from
your sheets (the old manuals are kept in storage as *Archived* and are not used).

### Rule IDs — please read this first

Every row needs a **Rule ID**: a topic code (**2–4 capital letters**) followed by
**3–4 numbers**, for example **DR001**, **ESP001** or **CN0001**. Letters and numbers
only. Capital or small letters don't matter (esp001 is the same as ESP001). Each ID
can appear only once in a file.

The topic code decides **which chat topic the bot uses the rule for**, so pick
the code that matches the topic:

| Code | Topic | Used on these chat topics |
|---|---|---|
| IN | Internet / connection | Both Internet tiles |
| APN | APN setup | Both Internet tiles |
| PY | Payment & monthly bill | Payment |
| LS | Lost SIM or device | Lost / damaged |
| CN | Cancellation | Cancellation, Deposit refund |
| RT | Returning SIM / device | Returning |
| RP | Replacement / change plan | Replacement |
| RI | Re-issue | Lost / damaged |
| RF | Refund / cashback | Deposit refund |
| DR | Deposit refund | Deposit refund |
| PL | Plans & requirements | Plans (the bot never gives monthly prices or discount amounts) |
| GP | Gifts, promotions & referral discounts | Discounts and promotions |
| HPD | Holiday plan discount | Holiday plans |
| GN | General — used on every topic | All topics |
| OT | Other | Only when a customer asks under "Others" |

**You can start a new topic code yourself** (for example **ESP** for eSIM) — no
need to ask us. The rules are imported straight away. Until the code is linked to a
chat tile, the preview shows a yellow note and the bot uses those rules only under
"Something else" and in its full-manual search. To link it: open **Topics**, edit the topic and tick the code under
**Knowledge** (or open **Topic codes**, tick the tiles the code belongs to, and press **Save** — both
screens change the same thing). The same screen
shows every code, how many rules use it, and which tiles use it.

**Always keep the same ID for the same rule.** If you change the wording of DR003,
keep it DR003 — do not give it a new number, and never reuse an old number for a
different rule. Then the **Change history** shows the whole story of that rule
(who changed what, and when). For a brand-new rule, use the next free number
(e.g. DR016).

The **Topic** column is just a label for you — write it however you like.

### Updating the knowledge

1. Open **Knowledge** and click **Upload CSV**, then pick your file.
2. Choose how to apply it (you can switch in the window — the preview updates):
   - **Add / update only** (the normal choice): rows in your file are added or
     updated. Rules that are not in your file stay as they are.
   - **Replace all**: makes the bot's knowledge exactly your file. Rules that are
     not in your file are **archived** (kept in storage, not deleted, and can be
     brought back). To confirm, you must type **REPLACE**.
3. Check the preview — **nothing changes yet.** It shows how many rules will be
   updated, added and (for Replace all) archived, and how many rules the bot will
   be able to use afterwards. If that number would be 0, a red warning appears.
4. Click the button at the bottom to apply. Everything is applied together in one
   step: the bot never sees a half-updated knowledge base.

### If some rows are skipped

Rows with a problem are listed in the preview and skipped; the good rows still
go through. Each message says what to fix, for example:

| Message starts with | What to do |
|---|---|
| "This row has no Rule ID" | Add an ID such as DR016. |
| "… is not in the expected format" | Use 2–4 capital letters + 3–4 numbers, e.g. DR001, ESP001 or CN0001. |
| "Answer text is a spreadsheet error (#NAME?)" | The cell starts with "-", "+" or "=" so the spreadsheet turned it into a broken formula. Retype the answer (e.g. start the list with "•") and export again. |
| "… appears more than once" | Keep one row per Rule ID (dr001 and DR001 count as the same). |
| "This new rule has no Topic" | Fill in the Topic column. |
| "… still contains an unfilled placeholder / a spreadsheet formula" | Replace it with the final text. |

### Archive, disable or activate only some rules

Tick the box at the start of each rule you want (the box in the header ticks or
clears every rule in the current view; "Select all … in this view" does the same
from the bar). A bar appears at the top: **Archive selected**, **Disable selected**,
**Activate selected**, **Clear**. You are asked to confirm with the number of
rules. A backup is saved first, so you can **Undo** from the message that appears
or later from **Bulk actions → Backups**; every change is in **Change history**.
Activating a rule that is *Internal* or *Bot may use = No* switches it on, but the
bot still never uses it.

### Undo

Right after applying, click **Undo** in the message at the bottom of the screen.
Later, use **Bulk actions → Backups…** (a full copy is saved before every upload).

### Downloading the current knowledge

**Download CSV** (what you are looking at) or **Download all** gives you a file in
the same format. The first data row is an EXAMPLE row and is ignored on upload.
Japanese, Vietnamese and Nepali text open correctly in Excel.

## Emptying the knowledge (Archive all)

To start again from nothing, open **Knowledge → Bulk actions → Archive all…**,
type **ARCHIVE** and confirm. Every rule is moved to storage (*Archived*) — not
deleted — and can be brought back with **Undo** or **Backups**.

Until you upload a new sheet, the bot has no rules and passes every question to
staff (the Dashboard shows a red warning). Usually it is easier to just upload
your new sheet with **Replace all**: it swaps the knowledge in one step, with no
empty period in between.

### Deleting archived rules for good (you will normally not need this)

At the very bottom of **Bulk actions** (in red) is **Delete archived rules
permanently…**. It deletes only rules that are already *Archived* — rules the bot
is using are never touched — and their change history is kept. Type **DELETE**
to confirm.

A copy is saved first, so it can still be undone from **Backups**, but only the
latest 5 copies are kept: after 5 more bulk changes, deleted rules cannot come
back. If in doubt, leave archived rules where they are — they do no harm.

## Turning off a group of rules

1. On **Knowledge**, pick a topic and/or type a search so the list shows only the
   rules you want to turn off.
2. Click **Bulk actions → Disable all in this view…**. The window tells you exactly
   how many rules will be turned off.
3. Click **Disable**. The rules stay in the list as *Disabled* and the bot stops using them.

## Getting things back (Backups)

Before every **CSV upload** and every **Disable all**, a full copy of the knowledge base
is saved automatically. The latest 5 copies are kept.

- Right after the change, click **Undo** in the message at the bottom of the screen.
- Later, open **Bulk actions → Backups…**:
  - **Undo this change** — puts back only the rules that change touched.
  - **Restore everything** — puts every rule back to how it was at that time
    (changes made after that time are undone too; the current state is saved first).

Every bulk change, undo and restore is shown in **Change history**, and a message
is posted in Slack so the team knows.

## Adding a new topic to the chat (step by step)

Use this when customers need a new button in the chat menu — for example
"Holiday plans". You can do every step yourself. Plan about 30 minutes.

**Before you start:** decide a short **topic code** for the new topic: 2–4
capital letters that no other topic uses (for example **HPD** for Holiday plan
discount). Every rule of the new topic will start with this code.

### Step 1 — Write the rules in your sheet

1. In your knowledge sheet, add one row per answer the bot may give. Give each
   row a Rule ID made of your new code and a number: **HPD001**, **HPD002**, …
2. Write each answer the way you want customers to read it.
3. **Money:** the bot never tells customers a discount amount in yen or a price
   after a discount. Write conditions, who can get it, how to apply, and discount
   rates (for example "30% off") in their own rows, and keep yen amounts out of
   those rows. A row with a yen discount amount will be held for review and the
   bot will not use it.
4. Notes that are only for the bot (for example "never promise the discount") do
   **not** belong in the sheet — the bot does not read rows marked as staff-only.
   Write them in Step 4 instead.

> [Screenshot placeholder: the sheet with new HPD rows]

### Step 2 — Upload the sheet

1. Open **Knowledge** → **Upload CSV**, choose your file, keep **Add / update only**,
   and check the preview (see "Updating the knowledge" above).
2. The preview shows a yellow note for the new code ("not linked to a topic yet").
   This is expected — Step 3 links it.
3. Press **Apply changes**.

> [Screenshot placeholder: import preview with the yellow "new code" note]

### Step 3 — Create the topic button

1. Open **Topics** in the left menu and press **Add topic**.
2. **Button text:** write the English text (required). Fill the other four
   languages yourself, or press **Translate empty languages from English** and
   check the result. An empty language shows the English text.
3. **Icon:** pick a picture for the button.
4. **Knowledge:** tick your new code (for example **HPD**). Keep **GN** (general)
   ticked. Each code shows how many rules the bot can use. If the codes you
   ticked have no usable rule, a yellow warning says that **every customer who
   taps this topic will be handed to staff** — go back to Step 2 if that is not
   what you want.
5. **Sample questions:** write 3–4 questions customers often ask, one per line.
   Customers can tap them after choosing the topic.
6. **Show in the chat:** leave it ticked to show the button. Untick it if you
   want to prepare everything first and show it later.

> [Screenshot placeholder: the "Add a topic" window, parts 1–5]

### Step 4 — Write the topic instructions

Still in the same window, write **Topic instructions**: how the bot should handle
this topic — what to ask first, what it must never do. For example:

- "First ask whether the customer is still in Japan."
- "Never promise the discount. Our support team checks and applies it."

Press **Add topic** (or **Save**). The button is saved. The instructions are saved
as a **draft**.

> [Screenshot placeholder: the Topic instructions box]

### Step 5 — Publish

1. Back on the Topics page, a yellow box says the topic instructions are not live
   yet. Press **Publish**.
2. The bot answers 5 test questions to check your text is safe (this uses 5 of
   today's AI requests). If every check passes, customers get the new
   instructions straight away. If a check fails, nothing changes and the page
   says what to fix.
3. If the box says other unpublished changes in AI behaviour will also go live,
   check those first in **AI behaviour**.

> [Screenshot placeholder: the Publish box and a passed safety check]

### Step 6 — Check it

1. Open the customer chat, choose a language and find your new button. Saved
   changes appear for customers within about a minute.
2. Tap it and ask one of the sample questions. You can also test in **AI
   behaviour → Try it** without using the customer chat.

> [Screenshot placeholder: the new button in the customer chat]

### Changing or hiding a topic later

- **Edit** a topic on the Topics page to change its text, icon, knowledge, sample
  questions or instructions.
- Use the **↑ ↓** buttons to change the order. "Something else" is always last.
- To remove a topic from the chat, untick **Show in the chat**. Nothing is
  deleted, and you can show it again at any time.
- Every change is listed in **Change history → Topic changes** and posted in Slack.

## Changing how the bot talks (AI behaviour)

Open **AI behaviour** in the left menu (admins only). It has three parts:

- **① Safety rules (fixed)** — rules the bot always follows, such as never giving
  monthly plan or COD prices, never giving a discount amount in yen or a price after
  a discount (it may explain a campaign's conditions, who can get it, how to apply,
  and a discount rate such as "30% off"), never mentioning internal tools or staff
  names, and always replying in the customer's language. You can read them but
  not change them. They always win over anything written below.
- **② Common behaviour** — how the bot talks on every topic (tone, asking one
  question at a time, …). It starts with your *Core_System_Prompt* sheet.
- **③ Topic instructions** — extra guidance for one topic only (for example, which
  facts to ask for, in order). Cancellation, Returning, Deposit refund and
  Replacement start with your topic sheets.

The counter under each box shows its length. Very long text makes the bot slower,
so try to stay under the recommended size.

### Try before you publish
Under **Try it**, pick a topic, type a customer question and click **Try it**. You
see how the bot would answer with the text in the boxes right now — even before
saving. Customers are not affected. When the bot asks a question back, tap one of its options (or type a reply and press **Send**) to continue the conversation, just like a customer would. **Start over** clears it. Try it works exactly like the customer chat: if the question belongs to another topic, the bot moves there and says so. Each reply uses 1–2 AI requests.

### Save and publish
1. **Save draft** keeps your changes as a new version. Customers do not see it yet.
2. **Publish** first asks the bot 5 test questions with your text and checks that:
   it does not give a monthly price, it does not give a discount amount in yen, it gives the lost-SIM fee, it never mentions
   internal words or staff names, its replies are in the right format, and it
   answers an Indonesian question in Indonesian.
3. If every check passes, your version goes live straight away and a message is
   posted in Slack. If any check fails, **nothing is published**: the page lists
   what failed and shows the start of the bot's reply, so you can fix the text
   and try again.

Each test question and each **Try it** uses some of the bot's daily allowance,
which is shared with customers — avoid publishing many times in one day.

### Going back to an earlier version
Under **Versions**, click **View changes** to see what changed in a version
(added lines in green, removed lines crossed out), or **Restore this version** to
make that text live again. Restoring runs the same safety checks first.

## How many AI answers are left today

The **Dashboard** card **AI requests today** shows how many times the bot has
used the AI today, how many are left, and when the count resets (shown in Japan
time). Since 1 Dec 2026 the bot uses a **paid Google plan**: up to **10,000 AI
requests a day** and **1,000 a minute** — far more than the old free plan's 20 a day.
The AI is paid from **prepaid credit** bought by the back office. If the credit runs
out, the bot passes every question to staff (customers see the "a member of our
support team will help you" message) until the credit is topped up.

The number is counted by the bot itself, so it is a close estimate; Google's own
page has the official figure. The **AI behaviour** page also shows how many are
left before you click **Publish** (uses 5) or **Try it** (uses 1).


## AI request limits (Google paid plan, since 1 Dec 2026)

- The whole company shares **10,000 AI requests a day** and **1,000 a minute**
  (the old free plan allowed 20 a day and 5 a minute). The Dashboard shows both:
  "AI requests (whole company) n / 10,000" and "AI requests this minute n / 1,000"
  (orange near the limit, red at it), plus a small chart of the last hour.
- Every request costs a little of the **prepaid credit**, so you no longer need to
  save requests for customers — but please still avoid pointless repeats (for
  example, publishing many times in a row). Google's day restarts at 17:00 Japan time (16:00 in summer).
- Customer chats, Translate, AI draft, Try it and the Publish safety tests all
  count. **AI diagnostics → AI requests by purpose** shows what used them and how
  many requests one customer question takes on average.
- When a limit is hit, customers are never left without an answer: they see "We're
  receiving a lot of questions right now, so a member of our support team will help
  you directly", and the chat is passed to staff as usual. In AI diagnostics these
  show as "Busy right now (per-minute limit)" or "Daily limit reached".
- **Translate** now translates the whole conversation with one request and keeps
  the result, so opening the conversation again costs nothing.

## Customers: "New chat"

Customers can tap **New chat** at the top of the chat to clear the screen and start
over (they are asked first). A finished (resolved or closed) conversation is no
longer reopened when the customer comes back on the same phone; the link in our
reply email still opens the conversation.

## Choosing which pages a staff member can open (admins)

1. Open **Staff** and click the person (or **Add staff**).
2. Under **Pages they can open**, tick the pages they need — for example **Inbox** and
   **Knowledge**. Untick the ones they should not see.
3. Click **Save** (or **Send invite**). They see the change the next time they open or
   reload the admin.

Admins always see every page. **Staff** (adding and removing people) and deleting
conversations are for admins only. People added before this change can open the
Dashboard and the Inbox, as before.

<!-- Screenshot: Staff dialog with the "Pages they can open" checkboxes -->

## Deleting test conversations (admins, Inbox)

While we are testing, admins see a **Testing tools** bar at the top of the Inbox.

- To delete some conversations: tick them in the list (the box on the left of each row,
  or the box in the header for every listed row), then click **Delete selected**.
- To delete everything: click **Delete all conversations…**.

A warning shows how many conversations will be deleted. Type **DELETE** and confirm.
Their messages, contact details and form answers are deleted for good — this cannot be
undone. **Change history** (at the bottom) shows who deleted how many, and Slack gets a
message. If a new chat starts while the warning is open, nothing is deleted; close it
and try again.

<!-- Screenshot: Inbox with the Testing tools bar and ticked rows -->

## Reloading the chat starts a new chat (testing switch)

In the same **Testing tools** bar, the box **Reloading the customer chat starts a new
chat** is ticked for now. While it is ticked, reloading the chat page starts again from
the topic menu instead of showing the old conversation. The link in our reply emails
still opens the conversation. The change reaches the chat within about 30 seconds.

**Untick it before we go live**, so a customer who reloads by accident does not lose
their conversation.

## Forms in the chat

When a customer asks to change their name, address or contact details, the bot now
shows a **Personal information update** form under its answer (the customer picks how they pay — SmartPit, GMO, Stripe or Not sure — and enters
that number, then fills in only what changes; marked "Free of charge"). When a customer asks
about a missing tracking number, it shows an **Order and delivery check** form
(registered name and plan).

When the customer sends a form:

- the conversation goes to the Inbox as **Escalated** (Slack says "Form sent", without
  the customer's details);
- the details appear in the conversation as the customer's message, starting with 📝;
- for the order check, the customer is asked how we can reply (email or WhatsApp) if we
  do not have it yet.

Please update the record (or check the order) and reply as usual. The bot shows a form
only when the knowledge says these details are collected (rules CNE009, OSD004 and
OSD009). If you change those rules, the bot follows the new text.

<!-- Screenshot: the Personal information update form in the chat -->

## Japanese in the chat (since 5 Dec 2026)

The chat now also works in **Japanese (日本語)**. It is the last button on the
language screen (people whose phone is set to Japanese see it first). Menus, sample
questions, forms and the bot's answers are in Japanese.

- **Who answers Japanese customers:** open **Staff**, click a person and tick
  **日本語** under Languages. New Japanese conversations are assigned to these people.
  If nobody has Japanese ticked, Japanese conversations arrive in the Inbox unassigned.
- **Topic buttons:** every topic now has a **ja** box in **Topics** (button text and
  sample questions). We filled them in; please check the wording and change it if needed.
  **Translate with AI** also fills in Japanese.
- The Inbox has a **Japanese** language filter, and the reply templates have Japanese
  greetings and closings.

## Tutorial videos in several languages

Videos now show in the chat as a **▶ Watch the video** button (in the customer's
language) instead of a long web address.

You can keep writing the video links in the answer text, as before. The easier way is
to put them in the rule's **Links** box (or the **Links** column of your sheet), one per
line, each starting with its language code:

```
en: https://youtu.be/J93ZeoVG-9U
id: https://youtu.be/_FAZRK0a0jM
vi: https://drive.google.com/file/d/…/view
```

Codes: **en** English, **id** Indonesian, **tl** Tagalog, **ne** Nepali, **vi**
Vietnamese, **ja** Japanese. Each customer gets the video in their language plus the
English one; customers whose language has no video get the English one. A line without
a code goes to everyone. The answer text can then simply say, for example, "For
instructions on monthly payment via Smartpit, watch the tutorial video."

## New customers who want to order

When a new customer decides to go ahead with a plan, the bot shows a **New order** form
(name, and an email address or a WhatsApp / LINE / Messenger contact, plus how they want
to be contacted). The bot does not take the order: the conversation comes to the Inbox as
**Escalated** with the details starting with 📝, and you contact the customer to finish
it. The email (or the WhatsApp number, if they prefer WhatsApp) is saved as the reply
contact, so your reply in the admin also reaches them by email.

## Payment method and number

When the chat passes a question to staff, the customer can choose **how they pay**
(SmartPit, GMO, Stripe or Not sure) and then enter the matching number (for Stripe: the
Stripe number or their registered email). These show at the top of the conversation as
"Pays by" and "Payment #". The personal information update form asks the same way.

## Photos and PDFs from customers

Customers can tap 📎 in the chat to send a **photo (JPG, PNG) or a PDF**, up to 8 MB.

- The conversation comes to the Inbox as **Escalated**; Slack says "The customer sent a
  photo" — without the picture or its name.
- Open the conversation in the admin to see the file. The link works for about 5
  minutes; reload the page to open it again. Only people with **Inbox** access can open it.
- The bot **cannot see** the files. It may suggest sending a photo when that helps (for
  example a notice or an error screen), and says our staff will check it.
- Please do not download customer files to personal phones or computers, and do not
  forward them in Slack or by email. Deleting the conversation (Clear out) deletes its files.

## Adding guide images or PDFs to a rule

In **Knowledge**, edit the rule and click **Attach image or PDF** under Links (choose the
language first if the file is only for one language). The file is uploaded and its link is
added to **Links**; press **Save rule**. In the chat, images show inside the bot's answer
and PDFs show as an **Open the guide (PDF)** button.

**Anyone with the link can open these files.** Upload approved guides only — never
customer information or anything internal.

