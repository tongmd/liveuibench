import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const file = name => new URL('../../benchmarks/' + name, import.meta.url);
const read = name => JSON.parse(readFileSync(file(name), 'utf8'));
const encode = value => JSON.stringify(value, null, 2) + '\n';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const source = readFileSync(file('liveuibench.json'), 'utf8');
const base = JSON.parse(source);
const provenance = read('provenance.json');
assert.ok([500, 800].includes(base.cases.length));
// Splice after the last original object to retain the published Unicode escapes.
const boundary = [...source.matchAll(/^    }(?=,?$)/gm)][499];
const prefix = source.slice(0, boundary.index + boundary[0].length).replace('"caseCount": 800', '"caseCount": 500');
const suffix = '\n  ]\n}\n';
const base500DatasetSha256 = hash(prefix + suffix);
assert.equal(base500DatasetSha256, '26fc400c176c7eb02ff43c0f5d0b60cc091b1f3f34f499dd7aae624d82f00c16');
const seeds = base.cases.slice(0, 319);
const byType = type => seeds.filter(c => c.caseType === type);

// Authored independently of assertion values. Each row describes the initial
// capability, then the changes revealed at patch time. Single-app rows also
// name the review topic. The six log companions are reserved below.
const single = {
  "spotify-weekly-commute-playlist": ["commute music", "build a named playlist from a mood, artist suggestions and a target track count", "change the mood and refresh tracks on the same commute playlist"],
  "spotify-adaptive-workout-set": ["workout music", "build a playlist with intensity zones from a genre and a peak artist", "raise one zone's intensity and refresh matching tracks"],
  "spotify-genre-explorer-week": ["genre discovery", "browse genres and sample a weekly selection of matching songs", "play a subset of suggestions and track my listening history", "like the songs I played and count them in a separate keeper list"],
  "spotify-liked-songs-triage": ["liked songs", "page through my liked songs and see which tracks need sorting", "file selected tracks in playlists while keeping skipped songs liked"],
  "spotify-dinner-party-queue": ["dinner music", "queue real tracks by mood for each course of a dinner", "add tracks in a different genre to one course", "reorder individual songs across courses and preview the live queue"],
  "spotify-bedtime-winddown": ["bedtime music", "build and play a timed wind-down playlist from a mood", "lower playback volume and soften the tracks in stages", "resize the session while preserving the gradual wind-down"],
  "spotify-focus-session-tracker": ["study sessions", "start a timed focus session with a named playlist in my chosen style", "rate a playlist and collect the sets that helped me focus", "restart from a successful set and record a different rating"],
  "spotify-artist-deep-dive": ["artist discovery", "find an artist and browse their albums in listening order", "open an album, like tracks and mark listening progress"],
  "spotify-running-cadence-bpm": ["running music", "build a named running playlist around my cadence and genre", "save a faster version as a separate playlist for comparison"],
  "spotify-mood-music-journal": ["mood journal", "get artist suggestions for my mood and log my song pick", "compile a monthly playlist from the songs in my diary"],
  "spotify-roadtrip-builder": ["road trip music", "create a trip playlist with sections for each leg of the drive", "swap artists and styles independently for each leg", "append a new leg with fresh tracks while retaining earlier sections"],
  "spotify-language-immersion": ["language practice", "build a listening rotation from songs by artists I enter", "move mastered tracks out of the active practice rotation"],
  "amazon-wishlist-price-watch": ["wish list", "watch products and compare current prices with my targets", "edit a target and move qualifying items to my cart", "refresh all watched prices and flag which targets are met"],
  "amazon-home-restock-pad": ["household restock", "add household staples to my cart from a restock list", "adjust the quantity of one staple already in my cart"],
  "amazon-gift-planner-recipients": ["gift planning", "look up gift ideas and stage candidates by recipient", "swap gift ideas on a recipient card and add picks to my cart"],
  "amazon-returns-refund-tracker": ["returns", "log a product return with its reason and refund status", "track another return alongside the first and update refund stages"],
  "amazon-review-backlog": ["product reviews", "list recent purchases and post a product review", "edit the rating and text of an existing review"],
  "amazon-prime-value-ledger": ["membership savings", "compare my delivery savings with the cost of Prime", "correct past entries and recompute savings using order history"],
  "amazon-monthly-cart-budget": ["shopping budget", "stage items in my cart under a monthly spending cap", "add several products together and check the remaining budget"],
  "amazon-trusted-seller-shortlist": ["seller shortlist", "find trusted sellers above a minimum rating", "raise the rating threshold and browse products to check quality"],
  "amazon-preorder-question-followup": ["product questions", "post a question on a particular product listing", "track questions on more than one product at once", "check my questions for replies and review answered community questions"],
  "amazon-address-routing-book": ["delivery addresses", "save several delivery addresses under familiar labels", "switch the default address and mark it clearly in the list"],
  "amazon-occasion-giftwrap-queue": ["gift wrapping", "find and wrap a gift in my cart for a special occasion", "queue wrapped gifts for several occasions and recipients"],
  "amazon-family-size-variation-tracker": ["clothing sizes", "look up clothing variants by size and stage them by person", "change a person's size and refresh their matching cart selection"],
  "amazon-home-gym-goal-tracker": ["gym equipment", "stage home gym equipment within a budget for each item", "raise an individual price cap and stage newly eligible equipment"],
  "amazon-kids-seasonal-sizeup": ["seasonal clothing", "find specific children's clothing options by size and color", "stage an additional matching variant in my cart"],
  "gmail-invoice-chaser-tracker": ["invoice tracking", "send invoices and track their outgoing threads by client", "label paid invoices and follow up only on unpaid threads"],
  "gmail-newsletter-triage-inbox": ["newsletter triage", "gather unread newsletters into a queue for review", "archive unwanted threads and label selected issues for later"],
  "gmail-job-application-pipeline": ["job applications", "send application emails and track them by company", "change application stages and reply in the right interview thread"],
  "gmail-vip-star-digest": ["priority mail", "star incoming mail from my chosen contacts", "change the priority list and adjust existing stars accordingly"],
  "gmail-scheduled-checkin-sender": ["client check-ins", "prepare a check-in draft for a client on a schedule", "personalize an existing draft without losing its schedule"],
  "gmail-receipt-collector-attachments": ["receipts", "find receipt emails and organize them by expense category", "confirm or correct category labels on individual invoices"],
  "gmail-unsubscribe-cleanup-board": ["promotions", "route promotional mail to archive or spam by sender", "reverse a spam decision and archive that sender's messages"],
  "gmail-project-thread-workspace": ["project mail", "collect and label related email threads under a project", "send status updates to multiple project participants"],
  "gmail-waiting-on-reply-tracker": ["pending replies", "flag conversations where I am waiting for a response", "set a waiting period and nudge overdue threads with a reply"],
  "gmail-family-forwarding-hub": ["family mail", "forward selected notices to the right family members", "track forwarded messages separately from unassigned notices"],
  "gmail-event-rsvp-collector": ["event invitations", "collect invitation threads and record guest responses", "send reminders to guests who have yet to reply"],
  "gmail-spam-review-safelist": ["spam review", "review quarantined mail and restore trusted senders", "rescue another thread and verify its sender against user records"],
  "gmail-daily-briefing-board": ["morning briefing", "review incoming notifications and archive routine messages", "label selected messages to revisit later today"],
  "gmail-recruiter-outreach-batch": ["recruiter outreach", "draft a batch of personalized outreach messages", "edit one person's draft before sending the batch"],
  "gmail-support-ticket-inbox": ["support tickets", "reply to incoming support requests and label their status", "close a resolved ticket by changing its thread label"],
  "phone-family-birthday-tracker": ["family birthdays", "save birthdays and phone numbers for relatives", "sort relatives by days until their next birthday"],
  "phone-morning-routine-alarms": ["weekday alarms", "set weekday wake-up alarms with a snooze interval", "change the time and label for one weekday independently"],
  "phone-work-contacts-onboarding": ["work contacts", "add colleagues with their roles and contact details", "edit role tags and filter the roster by relationship"],
  "phone-long-distance-checkin-log": ["friend check-ins", "send a recurring check-in text to a faraway friend", "change the cadence and resend an edited greeting"],
  "phone-medication-alarm-schedule": ["daily reminders", "set named daily alarms for my medication schedule", "shift one reminder time independently of the other alarms"],
  "phone-voice-note-diary": ["voice diary", "record a voice message to myself as a diary entry", "add prompted entries and review them alongside earlier recordings"],
  "phone-emergency-contacts-card": ["emergency contacts", "save household emergency contacts on a quick reference card", "correct a number on the existing contact card"],
  "phone-group-invite-blast": ["game night", "text invitations to a group and track recipients", "save a new invitee with contact details and a group tag", "reset the sent flags and text the entire updated group for a new round"],
  "phone-daily-standup-nudge": ["standup reminders", "set a weekday alarm and text a teammate a reminder", "move the recurring alarm earlier without sending another nudge"],
  "phone-conversation-recap": ["conversation cards", "text several people and see a recap for each contact", "reply from a card and open the full conversation history"],
  "phone-newborn-feed-alarms": ["feeding schedule", "space a series of daily alarms at regular intervals", "shift all alarms together and identify the next one due"],
  "phone-vip-contact-shortcuts": ["favorite contacts", "pin existing contacts and send quick texts", "save another contact and promote them to favorites"],
  "phone-voice-checkin-eldercare": ["voice check-ins", "send a voice greeting to a relative and log the check-in", "search our voice messages for replies since my last greeting"],
  "phone-move-address-updater": ["moving notices", "save a list of contacts to notify about my move", "text my new address and queue additional contacts for later"],
  "phone-anniversary-countdown": ["anniversary reminders", "keep a countdown to important family dates", "schedule a preparation alarm a few days before an event"],
  "venmo-roommate-utility-splitter": ["roommate bills", "request equal shares of a household bill from roommates", "reuse the split for another bill and check outstanding requests"],
  "venmo-weekly-allowance-tracker": ["weekly allowance", "pay my children's regular weekly allowances", "include an individual chore bonus in a new payout"],
  "venmo-trip-expense-pool": ["trip expenses", "split travel expenses and request each person's share", "split a new cost among only the travelers who participated"],
  "venmo-freelance-invoice-desk": ["client invoices", "bill clients by hours and rate with a payment request", "correct the hours on a pending request at the original rate"],
  "venmo-savings-goal-jar": ["savings balance", "top up my balance from a card toward a savings goal", "change my minimum balance and show the revised cushion", "verify a previous top-up against transfer history by card and amount"],
  "venmo-recurring-rent-collector": ["rent collection", "request monthly rent from each tenant at their agreed rate", "apply a late fee to an existing tenant request"],
  "venmo-lunch-club-ledger": ["lunch rotation", "request each diner's share of a meal I paid for", "net a new payer's contribution against outstanding requests"],
  "venmo-gift-pool-organizer": ["group gift", "request contributions for a group gift and track contributors", "request a backup contribution without billing anyone twice"],
  "venmo-spending-category-diary": ["spending diary", "send a payment and record it under a budget category", "add payments under other categories and refresh totals"],
  "venmo-borrow-repay-tracker": ["personal loans", "log money borrowed and lent by person and purpose", "net reciprocal debts and request just the outstanding difference"],
  "venmo-received-requests-triage": ["incoming requests", "review incoming requests and approve a familiar bill", "decline an unfamiliar request while retaining earlier decisions"],
  "venmo-team-dues-collector": ["team dues", "send seasonal dues requests to team members", "apply an individual discount to a pending dues request"],
  "venmo-friend-network-manager": ["trusted friends", "add people to my trusted circle by name and email", "remove old friends and add replacements in the same view"],
  "splitwise-roommate-grocery-tab": ["shared groceries", "start a household group and split a grocery receipt", "post another grocery expense and refresh the group balance"],
  "splitwise-italy-trip-ledger": ["trip ledger", "set up a group and split lodging costs for a trip", "add transport costs for the same travelers and show balances"],
  "splitwise-house-utilities-monthly": ["house costs", "record monthly rent under our agreed household split", "apply a different sharing rule to utility expenses"],
  "splitwise-ski-cabin-weekend": ["ski weekend", "split the cost of renting a cabin among the people on the trip", "credit purchases by another traveler and recalculate balances"],
  "splitwise-office-lunch-rotation": ["office lunch", "open a lunch group and divide my order among coworkers", "rotate the payer on subsequent orders and refresh balances"],
  "splitwise-babysitting-coop": ["sitter pool", "record a shared sitter bill by participating family", "include all participating families in the next sitter split"],
  "splitwise-bachelor-party-budget": ["party budget", "divide a booking deposit among members of a party", "include additional deposits and recalculate each person's share"],
  "splitwise-fantasy-league-pot": ["league buy-ins", "set up a league group and record the season's buy-ins", "record payments as managers settle and track the remaining pot", "record prize payouts with individual memos and compare totals to the pot"],
  "splitwise-road-trip-fuel-tolls": ["road trip costs", "start a travel group and split fuel expenses", "credit tolls paid by another passenger and rebalance debts"],
  "splitwise-thanksgiving-potluck": ["potluck costs", "set up a family group and split food costs", "credit another host's contribution and rebalance all shares"],
  "splitwise-shared-streaming-bills": ["subscriptions", "start a family group and record shared subscription charges", "add a separate renewal to the same group ledger"],
  "splitwise-camping-gear-food": ["camping costs", "start a camping group and split shared supplies", "charge rental costs only to the campers who used the gear"],
  "todoist-marathon-training-block": ["marathon training", "plan a week of workouts with distances and priorities", "roll missed runs into the next week as high-priority tasks"],
  "todoist-thesis-chapter-tracker": ["thesis progress", "organize chapters as tasks with progress labels", "attach advisor feedback and relabel a chapter's progress"],
  "todoist-newborn-night-shifts": ["night duty", "set up a shared shift board for overnight care", "complete a shift and add a handoff comment"],
  "todoist-sourdough-starter-diary": ["starter feeding", "create reminders for feeding a sourdough starter", "record completion and log observations in task comments"],
  "todoist-apartment-move-out": ["move-out list", "schedule apartment handover chores by room", "tag priority chores and filter the checklist by completion"],
  "todoist-content-calendar-solo": ["publishing calendar", "schedule a video and move it between production stages", "find and label inactive ideas without publication dates"],
  "todoist-medication-titration": ["dose log", "mark scheduled doses complete and record observations", "flag repeated observations for my clinician to review"],
  "todoist-garden-bed-rotation": ["garden beds", "record garden chores and schedule harvest reminders", "label plant families on individual garden tasks"],
  "todoist-book-club-host": ["book club", "invite readers and organize the next meeting's assignments", "show each member's assignment for the upcoming meeting"],
  "todoist-job-hunt-pipeline": ["job search", "track job applications as they move between stages", "set priorities, follow-up dates and labels per application"],
  "todoist-home-reno-punchlist": ["renovation checklist", "organize urgent repairs and invite collaborators", "mark individual repairs complete after contractor confirmation"],
  "todoist-language-streak": ["language study", "review my daily study streak and complete practice tasks", "create and complete a lighter practice option on busy days"],
  "simple_note-pantry-restock": ["pantry restock", "add low supplies to my running shopping list", "mark a specific item purchased without losing the other entries", "start a fresh shopping week and retain a history of prior purchases"],
  "simple_note-reading-log": ["reading shelf", "save titles I hope to read on a bookshelf", "move a title to finished and add a short verdict"],
  "simple_note-lift-prs": ["strength records", "record sets by weight and reps and mark personal records", "log another lift separately without replacing the first result"],
  "simple_note-gift-ideas": ["gift ideas", "save gift ideas under each person's name", "mark one idea purchased on the corresponding person's list"],
  "simple_note-gratitude-journal": ["gratitude journal", "save a dated entry with several things I appreciated", "correct a single detail in an existing daily entry"],
  "simple_note-meeting-actions": ["meeting follow-up", "add action items under the corresponding meeting", "check off individual actions in the original meeting note"],
  "simple_note-coffee-tasting": ["coffee tasting", "save flavor notes and ratings by coffee variety", "revise a tasting card's score and flavor description together"],
  "simple_note-plant-care": ["plant care", "mark a plant watered and record the date", "add a plant with its own interval and last watering date"],
  "amazon_venmo-category-cap-dashboard": ["monthly spending", "set category limits and log purchases against them", "edit a single category cap and recalculate the available amount"],
  "amazon_venmo-trip-shared-cost-planner": ["camping supplies", "compare current products for a group camping shopping list", "mark purchases and request shares through Venmo with a payment check"],
  "amazon_venmo-price-drop-buy-signal": ["price watch", "track product prices against my available budget", "mark an item bought and change the minimum cash reserve"],
  "amazon_venmo-allowance-kid-orders": ["allowance approvals", "screen my child's shopping requests against a weekly allowance", "recalculate eligibility after an allowance change and keep approvals pending"],
  "file_system-weekly-work-journal": ["work journal", "create a weekly journal file and record accomplishments", "append a section on obstacles to the same week's file"],
  "file_system-recipe-box-tags": ["recipe box", "file recipes by course in a folder system", "move an existing recipe to another course folder"],
  "file_system-photo-trip-archiver": ["trip photos", "file a caption document alongside a trip's photos", "compress an entire trip folder into a named archive"],
  "file_system-document-backup-mirror": ["document backup", "copy my documents folder to a backup location", "add documents to the source and compare with the backup"],
  "file_system-project-scaffold-starter": ["project starter", "create project folders with a standard starter file", "extend a project with an additional subfolder"],
  "file_system-download-sorter": ["download sorting", "move downloaded documents into folders by file type", "route images to their own destination alongside documents"],
  "file_system-reading-notes-book": ["reading notes", "create chapter notes inside a folder for each book", "append a takeaway to an existing chapter file"],
  "file_system-expense-receipts-monthly": ["monthly receipts", "save receipts in folders by accounting month", "seal a selected month's receipts in a zip archive"],
  "file_system-draft-versions-keeper": ["essay drafts", "snapshot my current draft as a numbered file", "edit the working copy and take another numbered snapshot"],
  "simple_note-daily-mood-journal": ["mood diary", "start a mood diary with a dated observation", "append new observations while keeping earlier entries visible"],
  "simple_note-grocery-restock-list": ["grocery list", "create a shopping note with my initial grocery items", "append several groceries to the same list in one step"],
  "simple_note-workout-progress-log": ["workout progress", "start a workout log with exercises and weights", "append a new session and compare it with the last one"],
  "simple_note-book-reading-tracker": ["chapter tracker", "start a reading log with chapter summaries", "append another chapter while keeping summaries in order"],
  "simple_note-expense-tracker-note": ["monthly expenses", "start a monthly spending note with itemized expenses", "append multiple purchases and recompute monthly spending"],
  "gmail_todoist-newsletter-cleanup-queue": ["newsletter queue", "triage unread newsletters into tracked reading assignments", "close reading tasks in Todoist and filter the remaining mail"],
  "gmail_todoist-receipt-warranty-tracker": ["warranty records", "track warranty periods using purchase confirmation emails", "add a Todoist reminder for another warranty with a custom term"],
  "gmail_todoist-bill-due-dashboard": ["bill deadlines", "turn billing emails into a list of due and paid bills", "mark additional Todoist bills paid and recompute outstanding totals"],
  "file_system-job-application-tailor": ["job applications", "copy my resume for a particular company", "add tailored highlights to a company's resume copy"],
  "file_system-car-maintenance-log": ["vehicle history", "update the maintenance log file for a vehicle", "start a separate service file for a newly added vehicle"],
  "file_system-appliance-manuals-vault": ["appliance manuals", "store warranty details alongside manuals in appliance folders", "retire an obsolete device by removing its folder on request"],
  "file_system-podcast-episode-shipper": ["podcast production", "save working documents under an episode folder", "move a completed episode folder into the published collection"],
  "file_system-chore-chart-weekly": ["chore chart", "update the household's weekly checklist file", "add a one-time chore alongside recurring assignments"],
  "file_system-storage-box-index": ["storage inventory", "edit inventory files for numbered storage boxes", "retire a returned box by removing just its index file"],
  "phone-oncall-handoff-roster": ["on-call roster", "text duty reminders to people on a weekly rotation", "save a new contact at the end of the rotation"],
  "phone-client-followup-cadence": ["client outreach", "send check-in texts and track the last contact by client", "follow up with another client and inspect full text histories"],
  "phone-carpool-driver-rotation": ["school carpool", "text each driver their assigned school run", "swap drivers across weekdays and notify those affected"],
  "phone-hike-safety-checkin": ["hike safety", "send a trail check-in and record my expected return", "send a return text and close the outing on arrival"],
  "phone-loaned-items-nudges": ["loan reminders", "text reminders about borrowed items and track days out", "nudge another borrower while preserving each loan's history"],
  "venmo-balance-float-manager": ["working balance", "top up my working balance from a linked card", "sweep excess funds back to a selected card"],
  "venmo-babysitter-payday-console": ["sitter payroll", "record hours for a sitting shift and pay the sitter", "log and pay a separate shift using the agreed rate"],
  "venmo-band-gig-payout-splitter": ["band payouts", "divide gig fees and pay the other band members", "calculate and send a fresh set of shares for a later show"],
  "spotify-duet-collector": ["duet collection", "collect songs by a pair of artists in a playlist", "add another artist pairing from a different genre"],
  "spotify-album-of-the-week-club": ["album club", "find this week's featured album and save it to my library", "post a star rating after finishing the album"],
  "spotify-sunday-countdown-show": ["weekly countdown", "rank and play a genre's most popular tracks as a playlist", "build the next countdown for a different genre"],
  "splitwise-band-practice-space": ["rehearsal costs", "split rehearsal room rental within my band", "credit a bandmate's equipment repair and show balances"],
  "splitwise-sailboat-co-op": ["sailboat expenses", "set up an ownership group and split mooring fees", "credit maintenance paid by a co-owner and check balances"],
  "splitwise-csa-farm-share": ["farm share", "divide a farm box subscription across households", "record an extra purchase by another family and show balances"],
  "simple_note-car-maintenance-log": ["car maintenance", "log an oil change with its odometer reading", "add separate maintenance items at the same mileage"],
  "simple_note-birding-life-list": ["bird sightings", "record numbered sightings with location and time", "append sightings and keep the numbering continuous"],
  "todoist-band-gig-setlist": ["gig setlist", "organize songs by set and track rehearsal readiness", "flag tricky songs and change rehearsal completion separately"],
  "todoist-home-seasonal-maintenance": ["seasonal maintenance", "organize household service tasks into seasonal rounds", "complete a chore with a comment on what needs attention"],
  "amazon-owned-gear-answer-desk": ["shopper questions", "find and answer questions on equipment I own", "answer another shopper and edit a posted response"],
  "venmo-guitar-lesson-tuition-desk": ["music tuition", "pay my teacher for a completed weekly lesson", "attach a recap comment to the original lesson payment"],
  "venmo-dog-boarding-checkout": ["dog boarding", "top up my card-funded balance for a boarding stay", "settle the stay by paying the sitter from the funded balance"],
  "batch2-gmail-newsletter-filter-manager": ["newsletter labels", "find newsletter threads and apply a common label", "rename an existing label across the matching threads"],
  "batch2-spotify-country-discovery-weekly": ["country discovery", "build a weekly discovery playlist around a country artist", "refresh the tempo while retaining my artist preference"],
  "batch2-amazon-outdoor-gear-wishlist": ["outdoor gear", "find and save hiking gear to a wish list", "add more gear to the same list and review it together"],
  "batch2-todoist-morning-routine-tracker": ["morning routine", "set up a project with daily habit tasks", "add a new recurring habit on its own schedule"],
  "amazon-college-dorm-checklist": ["dorm shopping", "stage dorm supplies from a checklist in my cart", "remove items covered by a roommate and stage replacements"],
  "amazon-gift-closet-stocker": ["gift inventory", "restock gifts from a running inventory of party supplies", "change a target quantity and stage additional gift options"],
  "file_system-sheet-music-library": ["sheet music", "file scanned scores by composer, work and instrument", "include multiple arrangements under the same piece"],
  "file_system_gmail-contract-countersign-tracker": ["signed contracts", "file countersigned agreements with an execution date", "file another agreement and send the executed text via Gmail"],
  "file_system_simple_note-research-paper-vault": ["paper archive", "organize research PDFs with a reading summary for each paper", "create topic folders and file new PDFs beside their reading notes"],
  "gmail-landlord-repair-paper-trail": ["rental repairs", "send dated repair requests and keep a correspondence log", "follow up in an existing thread and report new issues separately"],
  "gmail-visa-application-binder": ["visa paperwork", "collect embassy mail under a label for my application", "reply to an appointment thread and star important confirmations"],
  "phone-driving-lesson-log": ["driving practice", "log supervised hours and text a progress summary", "add night sessions and text updated totals after each drive"],
  "simple_note-aquarium-water-tests": ["aquarium tests", "record weekly reef measurements and compare them with targets", "edit a target and recalculate today's entry from saved readings"],
  "splitwise-carpool-gas-ledger": ["carpool fuel", "split fuel charges across participating carpool families", "handle missed rides and credit repayments in the same ledger"],
  "splitwise_gmail-hoa-shared-expenses": ["association costs", "split shared maintenance costs among homeowners", "send new receipts via Gmail and apply payments to group balances"],
  "splitwise_simple_note-supper-club-ledger": ["supper club", "split grocery costs by dinner and keep menu details", "fold extra receipts into a meal and update its simple_note record"],
  "spotify-choir-warmup-sequencer": ["choir warm-ups", "build an ordered practice playlist in stages by tempo", "replace the song in one stage while retaining the sequence"],
  "spotify-vinyl-to-streaming-migrator": ["record collection", "turn a crate of vinyl into a playlist and save its albums", "import additional crates separately under their own labels"],
  "spotify_gmail-concert-buddy-coordinator": ["concert preparation", "build a warm-up playlist from requested songs", "swap a track and share the updated plan by Gmail"],
  "spotify_phone-wakeup-playlist-alarms": ["wake-up music", "build a morning playlist around a wake-up time and genre", "set phone alarms with different playlists for each weekday"],
  "spotify_simple_note-song-lyric-annotations": ["lyric journal", "like songs and save my interpretation of the lyrics", "use simple_note to annotate new favorites and extend older entries"],
  "spotify_todoist-practice-repertoire-ladder": ["practice repertoire", "collect pieces I can play in a playlist by song title", "update Todoist practice assignments and like mastered tracks"],
  "spotify_venmo-dj-request-tip-jar": ["DJ requests", "queue song requests in a playlist after checking tips", "request missing tips on Venmo and hold unpaid songs off the playlist"],
  "todoist-foster-kitten-care": ["kitten care", "update feeding tasks using each foster kitten's weight", "add an adoption section for kittens ready to move on"],
  "venmo-security-deposit-escrow": ["security deposits", "request each roommate's share of a rental deposit", "fund and pay out refunds after accounting for deductions"],
  "venmo-tip-pool-splitter": ["tip sharing", "divide a shift's tips by hours worked and pay the team", "calculate a separate payout for a new shift with different hours"],
  "amazon_file_system-appliance-invoice-filing": ["appliance purchases", "organize product details and prices as room-based invoice cards", "file more cards in file_system and total purchases across rooms"],
  "phone-night-shift-quiet-hours": ["quiet hours", "review missed messages and send replies after a night shift", "add new contacts and text them when my quiet hours change"],
  "file_system_todoist-client-deliverable-packager": ["client handoff", "compress a completed project folder into a delivery archive", "package further deliveries and update their Todoist checklists"],
  "simple_note-sourdough-starter-diary": ["starter diary", "record daily starter weights and feeding ratios", "change my ratio and recalculate the day's ingredient quantities"],
  "splitwise_todoist-ski-trip-planner-costs": ["trip budget", "split a vacation booking across a family group", "record another payer's expenses and sync Todoist trip tasks"],
  "splitwise_venmo-league-fee-collector": ["league fees", "divide registration expenses across league members", "record fees and settlements and request shares via Venmo"],
  "venmo_todoist-chore-bounty-board": ["shop chores", "pay posted bounties when a bike repair passes inspection", "complete and post Todoist chores alongside new bounty payments"],
  "file_system-heirloom-letter-archive": ["letter archive", "assemble a reading program from archived family letters", "remove a selection and update the program's reading order"],
  "simple_note_todoist-foodtruck-prep-sync": ["food truck prep", "collect open prep work in a service runsheet note", "sync completed and newly added Todoist tasks with the runsheet"],
  "splitwise-woodshop-bay-hours": ["woodshop costs", "divide machine expenses among workshop members", "log a member's supply purchases and refresh the group balance"],
  "todoist-moving-quote-pipeline": ["moving bids", "track moving quotes and replace declined bids with booking tasks", "update the selected crew's tasks when supplies arrive"],
};

const multi = {
  "multitool-dinner-party-host": ["build a dinner party playlist from a name and a musical style", "text guest invitations and put party supplies in my cart", "remove individual supplies and verify the remaining cart"],
  "multitool-moving-day-hq": ["plan a move with a project and a starter checklist", "track box inventories, completed tasks and deposit requests", "append new boxes to the inventory file and check for duplicates"],
  "multitool-birthday-gift-pool": ["look up birthday gift options and compare current prices", "track gift contributions and email the group", "stage the chosen gift with wrapping once funding is confirmed"],
  "multitool-roommate-household-hub": ["set up a household ledger and split shared expenses", "link chore assignments and housemate emails to the ledger", "review outstanding chores against payments and sent mail"],
  "multitool-home-gym-coop": ["find exercise equipment and stage it in a shared gym cart", "revise equipment selections and adjust contribution requests", "text members about purchases and their shares"],
  "multitool-mealprep-sunday-coop": ["shop for weekly meal prep and stage ingredients in the cart", "update grocery splits and cooking notes when the basket changes", "append prep instructions and check them against the order"],
  "multitool-piano-practice-log": ["set practice goals as a project with piano exercises", "update a practice log file when I complete an exercise", "email progress from the log and task list"],
  "multitool-carpool-commute-desk": ["put together a music playlist for the morning carpool", "track shared travel costs and swap tracks for the riders", "text riders updates based on the trip ledger and playlist"],
  "multitool-getaway-cabin-circle": ["keep a planning note for a group cabin getaway", "track deposit requests and append details to our trip note", "text travel updates to the group from the saved plan"],
  "multitool-finals-focus-studio": ["make a study playlist for final exams from catalog tracks", "track study tasks and stage supplies as work progresses", "remove unwanted items from the study cart and confirm what remains"],
  "multitool-exam-study-group-hq": ["save study group plans and meeting details as notes", "split group expenses, text members and update the notes", "record further study costs and check each member's share"],
  "multitool-craft-shop-shipping-desk": ["shop for shipping supplies for my craft business", "maintain a shipping file and text dispatch updates", "remove unused supplies and reconcile the cart with shipments"],
  "multitool-freelance-client-studio": ["keep project briefs and client details in notes", "track client deposits, append changes and email clients", "request another project payment using the current brief"],
  "multitool-market-stall-prep-hq": ["organize market stall setup into a checklist of jobs", "buy supplies and split the costs with other stallholders", "mark prep tasks complete and check remaining supplies"],
  "multitool-lesson-studio-billing": ["build lesson playlists from real tracks for music students", "organize lesson assignments and request tuition payments", "remove individual songs and verify the remaining lesson plan"],
  "multitool-eldercare-care-desk": ["organize a care schedule with a project and daily tasks", "set alarms, text carers and add supplies to the cart", "complete care tasks and send matching text updates"],
  "multitool-home-restock-weekend": ["stage household restock supplies in my shopping cart", "adjust household tasks and email restock plans", "remove unnecessary products and add replacement errands"],
  "multitool-woodshop-collective": ["find supplies for a shared woodshop and stage purchases", "keep a materials file and email the workshop team", "revise the materials file and add missing products to the cart"],
  "batch2-multitool-vintage-car-restoration": ["plan car restoration work in a project with starter tasks", "stage tools in my cart as I plan restoration work", "review restoration orders against project records"],
  "batch2-multitool-music-lesson-studio": ["build a practice playlist for students from chosen artists", "link lesson plans and draft reminders to an editable playlist", "inspect the current practice tracks by artist"],
  "batch2-multitool-camping-expedition-prep": ["shop for equipment for an upcoming camping expedition", "maintain a gear file and add equipment checks to my tasks", "review all expedition tasks alongside the gear list"],
  "batch2-multitool-podcast-equipment-upgrade": ["draft equipment inquiries for a podcast recording studio", "add installation tasks and organize studio purchase research", "review the full studio upgrade task list with purchase records"],
  "batch2-multitool-neighborhood-garden-coop": ["set up a community garden project with planting tasks", "connect schedule files and coordination drafts to garden tasks", "check specific tasks against the full planting plan"],
  "batch2-multitool-board-game-night-hub": ["shop for games to play at our regular group gatherings", "add game night prep tasks and coordinate music", "review the game night project and all associated tasks"],
  "batch2-multitool-hiking-gear-upgrade": ["keep a text file listing my current hiking equipment", "coordinate email, gear orders and project tasks with my list", "verify new purchases against the updated equipment file"],
  "batch2-multitool-jazz-study-sessions": ["assemble a jazz study playlist around a chosen artist", "link notes and study emails to an editable playlist", "review the current playlist filtered by artist"],
  "batch2-multitool-bike-safety-kit": ["shop for bicycle safety gear and stage items in my cart", "maintain a safety checklist file and draft gear emails", "confirm recent checklist additions against supplies"],
  "batch2-multitool-outdoor-adventure-prep": ["organize an outdoor trip as a project with preparation tasks", "connect packing files, gear orders and editable trail music", "inspect the updated trip playlist alongside the plan"],
  "multitool-3d-printer-farm": ["file print jobs by moving designs into organized folders", "update shop notes and order printing supplies", "append production details to the current shop note"],
  "multitool-art-commission-studio": ["record custom art commissions and design briefs", "file artwork and request payments for each commission", "save delivery notes and archive finished artwork folders"],
  "multitool-babyshower-hosting": ["send invitations for a baby shower by text", "manage contribution requests and reply to guest emails", "text additional guests and request their contributions"],
  "multitool-beekeeping-season": ["record hive inspections in a seasonal journal", "text helpers and stage supplies based on hive observations", "log the next inspection and coordinate supplies and messages"],
  "multitool-cabin-communal-pantry": ["find the current inventory in our shared cabin pantry notes", "stage pantry purchases and split the cost among residents", "append restock details and reconcile the pantry note"],
  "multitool-chicken-coop-build": ["plan the construction of a chicken coop as a set of tasks", "stage materials and keep notes on construction choices", "drop supplies from the cart and update the project notes"],
  "multitool-church-service-planner": ["build a playlist of music for an upcoming church service", "connect service tasks and email announcements to playlist edits", "mark duties complete and review remaining service work"],
  "multitool-climbing-gym-crew": ["set up a climbing group and split outing costs", "request contributions and append updates to climbing notes", "record payments and new costs and remind outstanding payers"],
  "multitool-college-application-coach": ["review incoming college application correspondence", "link application notes, text reminders and outgoing email", "append application updates and text the student"],
  "multitool-community-mural-project": ["organize a neighborhood mural project into tasks", "keep mural notes and record shared material expenses", "update completed work and book related costs"],
  "multitool-coop-preschool-supplies": ["split preschool supply expenses among families", "save purchase records in folders alongside shared expenses", "email the families a summary from the saved purchase records"],
  "multitool-dance-recital-media": ["save dance recital media details in a file", "create production tasks and playlists for recital segments", "revise the music lineup and synchronize media files and tasks"],
  "multitool-dog-walking-empire": ["schedule dog walking jobs as tasks in a project", "link completed walks with diary entries and payment requests", "process another walk with its own notes and billing status"],
  "multitool-estate-sale-prep": ["organize estate sale inventory into folders and files", "update inventory, assign prep tasks and text helpers", "revise inventory details and notify the right helpers"],
  "multitool-etsy-shop-fulfillment": ["review fulfillment tasks and add work for incoming orders", "file order assets and pay for services by order", "complete outstanding orders and settle related charges"],
  "multitool-family-history-archive": ["record family history as a collection of notes", "organize source files by family and extend the related notes", "archive a family folder and reply to research emails"],
  "multitool-fantasy-league-commish": ["record league fees in a shared expense group", "pay members and text them about league finances", "record repayments and send updated text notices"],
  "multitool-flip-furniture-workshop": ["shop for materials to restore secondhand furniture", "request deposits and keep a project file for each piece", "move finished project folders and compress them for storage"],
  "multitool-freelance-retainer-desk": ["send project correspondence to my retainer clients", "set up client tasks and request payments alongside each email", "coordinate the next round of messages, invoices and tasks"],
  "multitool-headshot-photo-day": ["organize headshot sessions in folders with booking files", "text clients and request deposits from their booking details", "update session files and request remaining fees"],
  "multitool-home-listening-room": ["build a listening room test playlist with selected tracks", "stage audio equipment and record listening impressions", "remove unwanted equipment while keeping listening notes intact"],
  "multitool-hot-sauce-microbrand": ["record recipes and production details for my hot sauces", "order ingredients and email suppliers from the recipe record", "send follow-up emails based on current production details"],
  "multitool-house-concert-series": ["create a set of tracks for a small house concert", "send guest emails and collect payments for seats", "cancel a selected payment request and review outstanding seats"],
  "multitool-insurance-claim-binder": ["review inbox threads about my insurance claim", "save claim documents, add contacts and send text updates", "revise the claim file and email a status update"],
  "multitool-kids-piano-recital": ["organize a children's piano recital into practice tasks", "link performance music and parent texts to practice progress", "replace individual recital tracks and review the updated program"],
  "multitool-landlord-unit-makeready": ["review tenant and contractor emails for apartment turnover", "file repair records and stage maintenance supplies", "place a supply order and send an email update"],
  "multitool-meal-train-organizer": ["organize shared meal deliveries and split food costs", "coordinate volunteer texts, meal notes and additional expenses", "record reimbursements and text the volunteers"],
  "multitool-mixtape-legacy-project": ["sort old mixtape recordings into archive folders", "link transfer tasks and streaming playlists to the files", "complete transfer tasks and compress the finished folder"],
  "multitool-model-train-layout": ["review past purchases for my model railway layout", "connect build notes and email updates to parts shopping", "append build progress and send a matching email"],
  "multitool-montessori-homeschool": ["organize home lessons and find earlier activity notes", "create teaching tasks and add materials to the cart", "stage additional materials based on the lesson plan"],
  "multitool-new-puppy-onboarding": ["plan puppy care as a checklist of onboarding tasks", "stage pet supplies and text the people helping with care", "remove unneeded supplies and send an updated text"],
  "multitool-novel-draft-workshop": ["organize a novel into a project of drafting tasks", "save chapter files alongside the corresponding writing tasks", "keep editorial notes and add or remove tasks after review"],
  "multitool-nursery-setup-registry": ["shop for nursery supplies and stage the registry picks", "split costs and email family members about the registry", "add further purchases and book the matching shared expense"],
  "multitool-silent-disco-night": ["put together a dance playlist for a silent disco", "record event costs and split them among organizers", "email the group using current music and expense information"],
  "multitool-small-press-zine": ["organize a small magazine's working files by issue", "order printing supplies and send production emails", "remove excess supplies and revise the production file"],
  "multitool-sneaker-resale-loop": ["find and order sneakers for my resale inventory", "maintain sales notes and request buyer payments", "cancel a buyer request and update the inventory note"],
  "multitool-snow-plow-service": ["schedule snow clearing stops as a project checklist", "complete jobs, text customers and request payment", "process another stop and reconcile job and billing status"],
  "multitool-storm-prep-kit": ["read my storm preparation checklist from its current file", "stage missing items, organize files and text family members", "update the list, cart and household messages together"],
  "multitool-tax-season-command": ["sort my tax documents into folders for filing", "compress tax folders and email my accountant", "review and approve a related payment request"],
  "multitool-terrarium-workshop": ["stage terrarium workshop materials in my shopping cart", "keep workshop notes and organize setup tasks", "adjust cart quantities to match the workshop plan"],
  "multitool-triathlon-race-week": ["organize race week preparations in a triathlon project", "text participants and record planning notes", "append changes and create tasks from the updated plan"],
  "multitool-used-car-sale-closer": ["reply to prospective car buyers in existing email threads", "coordinate text updates and replies with the same buyers", "request payment and confirm the sale by text and email"],
  "multitool-volunteer-gala-committee": ["set up a gala planning project with committee tasks", "email volunteers and request their contributions", "follow up on contributions and update committee tasks"],
  "multitool-warranty-claim-runner": ["find the order details for a warranty claim", "match receipts to correspondence and send a claim email", "set a reminder alarm to check on the claim"],
  "multitool-youth-team-treasurer": ["record shared team expenses in a group ledger", "text families about the charges on the team ledger", "record payments and reply to related email threads"],
  "multitool-aging-in-place-retrofit": ["plan home accessibility improvements as project tasks", "stage supplies and text updates to the household", "remove canceled tasks and text the revised plan"],
  "multitool-airbnb-turnover-kit": ["plan rental turnover chores by property in a project", "stage supplies and split turnover expenses", "complete restock tasks and check them against purchases"],
  "multitool-alumni-tailgate-fund": ["email alumni about a tailgate gathering", "set up the attendee group and split event expenses", "request contributions and approve incoming requests"],
  "multitool-busking-season-tracker": ["log street performances and set details in a journal", "link music selections with receipts and performer payments", "add songs to the working set and check the live playlist"],
  "multitool-community-raffle-basket": ["find and stage prizes for a community raffle basket", "reply to donor emails using the selected prize details", "request contributions toward the basket cost"],
  "multitool-immigration-paperwork": ["organize immigration paperwork into document folders", "append filing details to notes linked to the folders", "reply to correspondence with the latest filing information"],
  "multitool-lake-house-syndicate": ["organize shared lake house maintenance tasks", "split repair expenses by ownership share", "record repayments, update tasks and reply to owner emails"],
  "multitool-marathon-training-camp": ["organize chess training sessions into a weekly checklist", "log practice results as I complete training tasks", "text the coach a summary and update completed sessions"],
  "multitool-massage-therapist-desk": ["keep individual client session logs for my practice", "coordinate treatment playlists, email replies and session notes", "send scheduling notices using my current client records"],
  "multitool-podcast-episode-pipeline": ["look up existing show notes for a podcast episode", "link episode tasks and music selections to new show notes", "replace music tracks and update episode tasks together"],
  "multitool-reunion-weekend-treasury": ["email invitations to family reunion organizers", "split reunion costs by household headcount", "credit early contributions and request remaining balances"],
  "multitool-ride-share-crew": ["divide airport transport costs among a group of riders", "text riders and add shared expenses for the trip", "record additional costs and payments and request the balance"],
  "multitool-stained-glass-commissions": ["keep glass specifications for each commissioned piece", "version pattern files and adjust deposit requests with quotes", "copy final patterns and request outstanding balances"],
  "multitool-tutoring-side-practice": ["text tutoring confirmations with remaining session counts", "log lessons and request renewals when prepaid sessions run out", "record further lessons and text updated session balances"],
  "multitool-vinyl-dj-collective": ["build genre playlists for my DJ collective", "connect gig preparation tasks with record fund requests", "remind contributors and revise the gig checklist"],
  "multitool-wedding-band-rehearsals": ["divide wedding band expenses by each vendor's share", "coordinate reception music and booking paperwork tasks", "record further expenses and update paperwork status"],
  "multitool-wedding-reception-audio": ["create a wedding reception playlist from song requests", "send cue sheets and create tasks for the performance", "remove tracks and email a revised program"],
  "multitool-craft-fair-booth": ["plan booth preparations for an upcoming craft fair", "request pickup payments from the current order details", "text customers when orders are ready and update booth tasks"],
  "multitool-darkroom-coop": ["file negative scans in separate folders by film roll", "keep chemistry notes and split darkroom rent", "file new scans, record payments and update the mix log"],
  "multitool-fellowship-application-hq": ["organize my fellowship application documents in folders", "draft replies and track questions on recommender tasks", "send drafts, forward mail and compress the application folder"],
  "multitool-murder-mystery-troupe": ["review incoming invoice emails for a mystery dinner", "split prop expenses, save script notes and reply to cast mail", "append rehearsal changes and email the cast"],
  "multitool-office-snack-syndicate": ["split office kitchen setup expenses by desk share", "stage equipment purchases for the shared kitchen", "text the team about deliveries and record related expenses"],
  "multitool-patent-filing-war-room": ["keep versioned copies of patent application drafts", "record references and distinguishing details alongside drafts", "revise the draft and email my attorney the changes"],
  "multitool-wedding-dj-booking-desk": ["build a couple's wedding playlist from their requests", "text booking confirmations and request deposits as songs change", "coordinate another couple's playlist, messages and deposit"],
};

const shared = {
  'shared-spotify-trail-playlist-then-session-player': ['build named trail running playlists by artist and energy', 'play saved playlists at the gym and show the queue', 'pause the current session without losing my place'],
  'shared-splitwise-cabin-ledger-then-venmo-settle': ['split cabin weekend costs evenly between three travelers', 'request each housemate’s exact unpaid share from the ledger', 'remind one debtor using their outstanding request'],
  'shared-simplenote-recipe-box-then-grocery-planner': ['save a recipe card with an ingredient list for each dish', 'turn ingredients from selected recipes into grocery tasks', 'check off purchased ingredients one at a time'],
  'shared-todoist-move-checklist-then-daily-focus': ['schedule moving chores on a dated apartment checklist', 'complete open tasks from a daily list sorted by due date', 'review completed and pending moving tasks side by side', 'moving checklist'],
  'shared-amazon-restock-cart-then-splitwise-housemates': ['compare cleaning supplies and stage our household restock', 'split the cart merchandise total among the housemates', 'check the household ledger against the cart total', 'household restock'],
  'shared-amazon-espresso-corner-then-todoist-signoff': ['compare and stage espresso equipment for our office', 'create a sign-off task for each item in the cart', 'check off individual purchases as finance approves them'],
  'shared-simplenote-iou-pad-then-venmo-collector': ['record a card for each loan with the amount and borrower', 'turn outstanding loan cards into exact payment requests', 'nudge one unpaid borrower using their original request'],
  'shared-splitwise-dinner-club-ledger-then-cash-settleup': ['record dinner club expenses and split each one three ways', 'read outstanding balances and record cash settlements', 'settle additional members individually and refresh balances'],
  'shared-filesystem-seed-library-then-simplenote-index': ['file growing notes as individual text files by seed variety', 'index the growing details from all seed files in one note', 'verify the master index against the original seed files', 'seed library'],
  'shared-phone-garden-coop-then-venmo-water-fees': ['save garden neighbors as tagged contacts with email addresses', 'request water fees using email addresses on garden contacts', 'review fee requests alongside the tagged contact cards', 'garden water fees'],
  'shared-spotify-evening-spins-then-simplenote-log': ['find songs, start playback and queue my evening listening', 'save the live queue as a listening log with artists and titles', 'compare logged tracks with the current playback queue', 'evening listening log'],
  'batch2-shared-spotify-workout-collab': ['build a shared workout playlist with reggae tracks', 'find and play the shared playlist during workouts', 'skip to the next track without changing the playlist'],
  'batch2-shared-amazon-camping-gear-pool': ['stage equipment for our camping trip in a shared cart', 'inspect the shared gear cart before placing an order', 'adjust quantities for individual items in the shared cart'],
  'batch2-shared-gmail-event-announcement': ['draft an event announcement for a co-organizer to review', 'find and review the existing announcement draft', 'insert venue details into the same unsent announcement'],
  'batch2-shared-todoist-home-renovation': ['create a shared renovation project for household tasks', 'review tasks on the shared renovation project', 'mark individual renovation tasks complete as work finishes'],
  'batch2-shared-files-recipe-collection': ['start a family recipe document in a shared folder', 'read the collection from the original recipe document', 'append family recipes to the same document'],
  'batch2-shared-music-study-coordination': ['build a shared study playlist with a Todoist project', 'play our study playlist alongside open tasks', 'complete study tasks while keeping the music playing'],
};

const companions = new Map([
  ['spotify-running-cadence-bpm', 'Run Tempo'],
  ['amazon-address-routing-book', 'Shipping'],
  ['gmail-scheduled-checkin-sender', 'Check-in'],
  ['phone-emergency-contacts-card', 'Contacts'],
  ['venmo-friend-network-manager', 'Friends'],
  ['splitwise-office-lunch-rotation', 'Lunch'],
]);
const get = (episodes, kind) => episodes.find(ep => ep.kind === kind);
const assertion = (type, value = true) => ({type, value});
const controls = ['input_available', 'action_available', 'route_exists'].map(type => assertion(type));
const names = services => new Intl.ListFormat('en').format(services);
const copy = (ep, kind = ep.kind) => ({kind, userMessage: ep.userMessage, assertions: ep.assertions});
const open = {kind: 'open', userMessage: '', assertions: controls};
function patch(round, services, userMessage) {
  return {kind: 'evolve', suffix: 'evolve_' + round, userMessage, assertions: [
    assertion('app_evolved', round), assertion('service_integrated', services), ...controls,
  ]};
}

function audit(topic, services, reopen, previous) {
  const values = (ep, type) => ep.assertions.filter(a => a.type === type).flatMap(a => a.value);
  const persisted = values(reopen, 'state_persists');
  const recent = values(previous, 'visible_result_grounded');
  const candidates = persisted.length ? persisted : recent;
  const anchor = candidates.find(v => recent.includes(v) && String(v).length > 4) ?? candidates[0];
  assert.ok(anchor);
  const request = services.length > 1 ? 'Compare the live records across' : 'Please check the live records in';
  assert.ok(topic);
  const userMessage = `${request} ${names(services)} for my ${topic}. Show the saved names, details and current status alongside earlier entries. Leave everything unchanged.`;
  assert.ok(!userMessage.toLowerCase().includes(String(anchor).slice(0, 20).toLowerCase()), topic + ' echoes ' + anchor);
  return {kind: 'followup', userMessage, assertions: [
    assertion('route_enters_orchestrator'), assertion('visible_result_grounded', anchor),
  ]};
}

function initial(service, task) {
  return `I need a focused ${service} app where I can ${task}. Give me a request field and a submit button. Use my live account and keep the results visible when I return.`;
}

function finish(seed, apps, task, steps, service = apps[0]) {
  const isSingle = seed.caseType === 'single_app' && !companions.has(seed.id);
  const id = (isSingle ? 'evolve-app-' : 'evolve-merge-') + seed.id;
  const episodes = steps.map(({suffix, ...ep}) => ({id: id + '__' + (suffix ?? ep.kind), ...ep}));
  const intention = initial(service, task);
  const prompts = episodes.filter(e => e.kind === 'evolve').map(e => e.userMessage);
  assert.equal(prompts.length, 2);
  const entities = episodes.flatMap(e => e.assertions
    .filter(a => ['visible_result_grounded', 'state_persists'].includes(a.type)).flatMap(a => a.value));
  for (const value of entities) {
    const literal = String(value).toLowerCase();
    if (literal.length >= 3 && !intention.toLowerCase().includes(literal))
      assert.ok(!prompts.some(p => p.toLowerCase().includes(literal)), id + ' reveals ' + literal);
  }
  assert.ok(intention.length >= 150 && intention.length <= (isSingle ? 250 : 240), id + ' ' + intention.length);
  prompts.forEach((p, i) => assert.ok(p.length >= 140 && p.length <= (i ? 210 : 220), id + ' ' + p.length + ' ' + p));
  assert.ok(intention.length + prompts.reduce((n, p) => n + 1 + p.length, 0) <= 1000, id);
  assert.ok(['dev', 'public_test'].includes(seed.split));
  return {
    id, split: seed.split, caseType: isSingle ? 'single_app' : 'multi_tool', apps: [...apps], scenario: seed.scenario,
    context: {...seed.context, sourceCaseId: seed.id, evolutionTrack: isSingle ? 'single_app_evolution' : 'cross_app_merge', evolutionRounds: 2},
    intentions: [{intention, horizonTurns: episodes.length}], episodes,
    appworldApis: [...(seed.appworldApis ?? []), ...(companions.has(seed.id) ? ['simple_note.create_note'] : [])],
    fixturesRef: seed.fixturesRef ? seed.id : false,
  };
}

const KNOWN_SERVICES = new Set(['amazon', 'file_system', 'gmail', 'phone', 'simple_note', 'splitwise', 'spotify', 'todoist', 'venmo']);
function epServices(ep, fallbackApps) {
  const services = new Set();
  for (const {type, value} of ep.assertions) {
    if (type === 'appworld_api_called' && value.includes('.')) {
      const service = value.split('.')[0];
      if (KNOWN_SERVICES.has(service)) services.add(service);
    } else if (type === 'appworld_db_changed') {
      if (KNOWN_SERVICES.has(value)) services.add(value);
      else for (const left of KNOWN_SERVICES) {
        const right = value.slice(left.length + 1);
        if (value.startsWith(left + '_') && KNOWN_SERVICES.has(right)) {
          services.add(left).add(right);
          break;
        }
      }
    }
  }
  return services.size ? [...services] : [fallbackApps[0]];
}

function requirement(seed) {
  const [topic, task, change, next] = single[seed.id];
  const service = seed.apps[0];
  const revise = get(seed.episodes, 'revise');
  const follow = get(seed.episodes, 'followup');
  const reopen = get(seed.episodes, 'reopen');
  const tag = companions.get(seed.id);
  const submit = get(seed.episodes, 'submit');
  const stage0 = seed.apps.filter(s => epServices(submit, seed.apps).includes(s));
  const initSvcs = stage0.length ? stage0 : [service];
  const additions = seed.apps.filter(s => !initSvcs.includes(s));
  const lead = additions.length ? `Merge ${names(additions)} into` : 'Update';
  const integrated = tag || seed.apps.length > 1 ? seed.apps : service;
  const steps = [open, copy(submit),
    patch(1, integrated, `${lead} this same ${names(initSvcs)} app so I can ${change}. Keep my saved records and existing controls. Let me enter the change and see its effect here.`),
    copy(revise)];
  if (tag) {
    const apps = [service, 'simple_note'];
    const title = 'Evolution Log - ' + tag;
    steps.push(patch(2, apps, `Merge simple_note into this same ${service} app as a decision log. Let me save a titled summary of my latest changes while keeping the existing records and controls available.`),
      {kind: 'followup', userMessage: `Create a new note in simple_note titled "${title}" summarizing our updated ${topic} state.`, assertions: [
        assertion('route_enters_orchestrator'), assertion('appworld_api_called', 'create_note'),
        assertion('appworld_db_changed', 'simple_note'), assertion('visible_result_grounded', title),
      ]});
    return finish(seed, apps, task, [...steps, copy(reopen)]);
  }
  assert.equal(Boolean(next), Boolean(follow));
  const liveData = seed.apps.length > 1 ? 'live data' : service === 'file_system' ? 'live folder contents' : 'live account data';
  steps.push(patch(2, integrated, next
    ? `Extend the same ${names(seed.apps)} app so I can ${next}. Keep previous records and controls available and show the updated result in this workspace.`
    : `Add a read-only review to this ${names(seed.apps)} app for my ${topic}. Check my saved entries against ${liveData}, show their current details and history, and never duplicate or overwrite them.`),
    follow ? copy(follow) : audit(topic, seed.apps, reopen, revise), copy(reopen));
  return finish(seed, seed.apps, task, steps, names(initSvcs));
}

function merge(seed) {
  const [task, change, next] = multi[seed.id];
  const {episodes, apps} = seed;
  const submit = get(episodes, 'submit'), revise = get(episodes, 'revise');
  const follow = get(episodes, 'followup'), reopen = get(episodes, 'reopen');
  const initialSvcs = apps.filter(s => epServices(submit, apps).includes(s));
  const stage0 = initialSvcs.length ? initialSvcs : [apps[0]];
  const required1 = new Set([...stage0, ...epServices(revise, apps)]);
  const first = required1.size === stage0.length && stage0.length < apps.length
    ? apps : apps.filter(s => required1.has(s));
  assert.ok([...required1].every(s => first.includes(s)));
  const additions1 = first.filter(s => !stage0.includes(s));
  const start = additions1.length ? `Merge ${names(additions1)} into` : 'Evolve';
  const remaining = apps.filter(s => !first.includes(s));
  const lead = remaining.length ? 'Merge ' + names(remaining) + ' into this workspace' : 'Extend the merged workspace';
  return finish(seed, apps, task, [
    open, copy(submit),
    patch(1, first, `${start} this same ${names(stage0)} app so I can ${change}. Keep all records and controls here and show the linked results together.`),
    copy(revise),
    patch(2, apps, `${lead} so I can ${next}. Keep every service connected, reconcile the results and retain my earlier records and controls.`),
    follow ? copy(follow) : audit('household expenses and chores', apps, reopen, revise), copy(reopen),
  ], names(stage0));
}

function unify(seed) {
  const [task, purpose, change, topic] = shared[seed.id];
  const [a, b] = seed.episodeGroups.map(g => g.episodes);
  const revise = get(a, 'revise'), submit = get(b, 'submit');
  const follow = get(b, 'revise') ?? get(b, 'followup');
  const reopen = get(b, 'reopen') ?? get(a, 'reopen');
  const services = names(seed.apps);
  return finish(seed, seed.apps, task, [
    open, copy(get(a, 'submit')), ...(revise ? [copy(revise)] : []),
    patch(1, seed.apps, `Merge a new workflow into this same app using ${services} so I can ${purpose}. Read the records already saved here and keep the original controls working.`),
    {...copy(submit, 'followup'), suffix: 'merged_submit'},
    patch(2, seed.apps, `Extend the merged app so I can ${change}. Keep both workflows available and show their current results together, including after I reopen the app.`),
    follow ? copy(follow, 'followup') : audit(topic, seed.apps, reopen, submit),
    copy(reopen),
  ]);
}

const singles = byType('single_app').filter(seed => single[seed.id] && !companions.has(seed.id));
assert.equal(singles.length, 180);
assert.equal(singles.filter(seed => get(seed.episodes, 'followup')).length, 11);
const strata = Object.groupBy(singles.filter(seed => !get(seed.episodes, 'followup')), s => s.apps[0]);
const counts = Object.values(strata).map(group => group.length);
assert.equal(counts.length, 9);
assert.ok(Math.min(...counts) >= 17 && Math.max(...counts) <= 20, counts.join('/'));
const additions = [
  ...singles.map(requirement),
  ...byType('multi_tool').map(merge),
  ...byType('shared_world').map(unify),
  ...byType('single_app').filter(s => companions.has(s.id)).map(requirement),
];
const output = prefix.replace('"caseCount": 500', '"caseCount": 800') + ',\n'
  + JSON.stringify(additions, null, 2).slice(2, -2).replace(/^/gm, '  ') + suffix;
const expanded = JSON.parse(output);
assert.equal(expanded.cases.length, 800);
assert.equal(new Set(expanded.cases.map(c => c.id)).size, 800);
assert.deepEqual(expanded.cases.slice(0, 500), base.cases.slice(0, 500));
assert.equal(new Set(additions.map(c => c.context.sourceCaseId)).size, 300);
const metadata = {base500DatasetSha256, expanded800DatasetSha256: hash(output), addedCaseCount: 300,
  breakdown: {singleAppEvolution: 180, crossAppMerge: 120}};
const sourceCaseMapping = Object.fromEntries(additions.map(({id, context, split, fixturesRef}) =>
  [id, {sourceCaseId: context.sourceCaseId, track: context.evolutionTrack, split, fixturesRef}]));
const provenanceFile = 'evolution-300-provenance.json';
const expansion = {schemaVersion: 'liveuibench.evolution-expansion.v1', ...metadata, sourceCaseMapping, addedCaseIds: additions.map(c => c.id)};
Object.assign(provenance, {caseCount: 800, datasetSha256: hash(output), evolutionExpansion: {...metadata, provenanceFile}});
writeFileSync(file('liveuibench.json'), output);
writeFileSync(file(provenanceFile), encode(expansion));
writeFileSync(file('provenance.json'), encode(provenance));
console.log(metadata);
