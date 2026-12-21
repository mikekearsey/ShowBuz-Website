import { ContactEmail } from "./ContactEmail";
import { PhoneFrame } from "./PhoneFrame";

type Shot = {
  src: string;
  alt: string;
  caption: string;
};

type Step = {
  text: string;
  shots?: Shot[];
  heading?: string;
};

type Guide = {
  id: string;
  where: string;
  title: string;
  steps: Step[];
  shot?: Shot;
};

function shot(file: string, alt: string, caption: string): Shot {
  return { src: `/guide/${file}`, alt, caption };
}

function step(text: string, ...shots: Shot[]): Step {
  return shots.length > 0 ? { text, shots } : { text };
}

const guides: Guide[] = [
  {
    id: "getting-started",
    where: "Start",
    title: "Getting started",
    steps: [
      step(
        "One app, one login. Chair a show, cover other people’s, or both. Jump to your part below: chair, dep, or fixer.",
      ),
      step(
        "Create an account. Under “I am a…”, pick Chair or Dep. You can add the other later.",
        shot(
          "01-you.webp",
          "Create an account. Choose Chair or Dep, with the name still empty.",
          "Chair or Dep.",
        ),
      ),
      step(
        "A chair with no show yet searches the list. Published curtains fill the diary. You don’t type the times.",
        shot(
          "03-set-up.webp",
          "An empty diary. It says no show yet, and the button is Set up your show.",
          "No show yet.",
        ),
        shot(
          "03-create-show.webp",
          "Create show, with High Tides typed in the search, and a line to add it as a new show.",
          "Find the show.",
        ),
      ),
    ],
  },
  {
    id: "chair-diary",
    where: "Chair",
    title: "Your diary",
    steps: [
      step(
        "Day, Dates, Month and List. Today sits at the bottom of every view.",
        shot(
          "05-day.webp",
          "Day view for High Tides at The Irving Theatre. Wednesday 11 November has a 14:30 curtain and a 19:30 curtain, and nobody is booked.",
          "Day.",
        ),
        shot(
          "08-month.webp",
          "Month view for November, with green, blue, amber, and red days.",
          "Month.",
        ),
        shot(
          "09-list.webp",
          "List view, a run of November curtains for High Tides.",
          "List.",
        ),
      ),
      step(
        "Dates is the grid. Key is the colour list: waiting, free, hold, booked, can’t.",
        shot(
          "06-dates.webp",
          "Dates grid. The columns are CG, LD, JT, SH, and JW. Cells show booked, asked, hold, and confirm.",
          "Dates.",
        ),
        shot(
          "07-key.webp",
          "The Key. Eight cell colours, plus the date colours for a plain day, a clash, a day off asked, and a day off confirmed.",
          "Key.",
        ),
      ),
      step(
        "A clash with your iPhone calendar is amber, bold and italic. Highlight diary clashes lives in Settings → Calendar. A matinee and an evening stay separate.",
        shot(
          "10-clash.webp",
          "Saturday 14 November, 14:30. A red lightning line says Tap to view clash.",
          "Clash.",
        ),
        shot(
          "11-clash-card.webp",
          "The clash card for Recording Session, 13:00 to 16:00, from Calendar.",
          "The other event.",
        ),
      ),
      step(
        "Bring in existing bookings from Settings, your show: phone calendar or spreadsheet. Nothing is saved until Import. Undo stays 14 days.",
      ),
    ],
  },
  {
    id: "chair-booking",
    where: "Chair",
    title: "Booking a dep",
    steps: [
      step(
        "You see the message before it goes. The plane sends. The red ✕ cancels. A dep who hasn’t sat in can still be asked to cover.",
        shot(
          "15-send-card-ask.webp",
          "A send card for one curtain. It says this dep has no app or WhatsApp. The blue plane sends. The red cross cancels.",
          "The send card.",
        ),
      ),
      step(
        "One curtain: Choose cover, then the name. Sit-in, Availability, Hold Show. Confirm Show appears only once the day off is approved.",
        shot(
          "12-choose-cover.webp",
          "Choose cover, listing Lauren Davies, Chloe Green, Sophie Harrison, Jessica Taylor, and Jack Williams.",
          "Choose cover.",
        ),
        shot(
          "13-options.webp",
          "One options box for Jack Williams: Sit-in, Availability, and Hold Show.",
          "Sit-in, Availability, Hold Show.",
        ),
        shot(
          "14-confirm-line.webp",
          "The box for Jack Williams on Thursday 26 November, a day off that is already approved. It lists Availability, Hold Show, and Confirm Show.",
          "Confirm Show, once you’re off.",
        ),
      ),
      step(
        "Several curtains: Dates, tap the cells, Check availability. Confirm stays hidden until those days off are approved. Cancel whole poll clears the lot. WhatsApp deps pick dates in Choose dates.",
        shot(
          "18-dates-selected.webp",
          "Dates with three cells selected. The bar says 3 dates selected. Check availability is ticked. Hold is not.",
          "Several dates.",
        ),
        shot(
          "19-send-card-poll.webp",
          "Check availability card to a dep who has the app. The card lists three curtains in November.",
          "Poll card.",
        ),
      ),
      step(
        "“I’m free” is not a booking. A hold stays amber until you confirm or release it. To Do shows how long it has lasted. When the curtain is 48 hours away, you get one reminder.",
        shot(
          "17-free.webp",
          "Tuesday 17 November at 19:30. The pill says Lauren is free, in a green outline.",
          "Free, not booked.",
        ),
        shot(
          "23-on-hold.webp",
          "Tuesday 10 November at 19:30. The amber pill says Lauren on hold.",
          "Lauren on hold.",
        ),
        shot(
          "22-send-card-hold.webp",
          "The send card titled Check and hold. The blue plane sends. The red cross cancels.",
          "Hold card.",
        ),
        shot(
          "24-dates-holding.webp",
          "Dates grid with an amber H on Tuesday 10 evening and Wednesday 11 matinee.",
          "Hold on Dates.",
        ),
      ),
      step(
        "After you confirm, they still accept or decline. Until then: “Confirming {Name}”. Then “{Name} Confirmed”. A no leaves them in red under Unavailable Deps. Already agreed in person? Confirm manually.",
        shot(
          "16-asked.webp",
          "Friday 6 November at 19:30. The line says Waiting for Chloe, asked 23 minutes ago, and read.",
          "Waiting for Chloe…",
        ),
        shot(
          "26-confirming.webp",
          "Wednesday 18 November at 19:30. The pill says Confirming Chloe, and the line says Waiting for Chloe, not sent.",
          "Confirming.",
        ),
        shot(
          "27-confirmed.webp",
          "Thursday 19 November at 19:30. The pill says Chloe Confirmed, in solid green.",
          "Chloe Confirmed.",
        ),
        shot(
          "28-cant.webp",
          "Choose cover. Sophie Harrison is in red under the heading Unavailable Deps.",
          "Unavailable.",
        ),
        shot(
          "20-two-dots.webp",
          "Tuesday 24 November at 19:30. The line says Waiting for Jessica. Choose cover has two small dots.",
          "Two dots.",
        ),
      ),
      step(
        "A sit-in is a separate ask, for a curtain you’re still playing. Same accept and decline. The pill goes from “Confirming {Name} to sit in” to “{Name} sitting in”.",
        shot(
          "32-sit-in-card.webp",
          "Send card titled Ask to sit in. Nothing is sent until the blue plane. The red cross cancels.",
          "The sit-in card.",
        ),
        shot(
          "33-sit-in-waiting.webp",
          "Friday 27 November at 19:30. The pill says Confirming Ryan to sit in, and the line says Waiting for Ryan, not sent.",
          "Sit-in waiting.",
        ),
        shot(
          "34-sitting-in.webp",
          "Saturday 28 November at 19:30. The pill says Ryan sitting in.",
          "Ryan sitting in.",
        ),
      ),
      step(
        "Withdraw an ask, Release a hold, Withdraw a booking. Each is a send card. Before they accept, the red ✕ asks “Are you sure?”",
        shot(
          "39-withdraw.webp",
          "The menu on an ask for Chloe. The rows are Mark unavailable and Withdraw request. The pill Mark Chloe Green confirmed is one line.",
          "Withdraw request.",
        ),
        shot(
          "40-release-hold.webp",
          "A Release card for a hold. The blue plane sends. The red cross cancels.",
          "Release.",
        ),
        shot(
          "41-release-booking.webp",
          "A Withdraw card for a confirmed booking. The blue plane sends. The red cross cancels.",
          "Withdraw.",
        ),
      ),
    ],
  },
  {
    id: "chair-days-off",
    where: "Chair",
    title: "Days off, sick and holiday",
    steps: [
      step(
        "Mark the curtain off before you confirm a dep onto it. On the day page that’s Request off. On Dates, select the curtains: “Request 2 shows off”.",
        shot(
          "35-request-off.webp",
          "Wednesday 2 December, 14:30 and 19:30, both empty. The buttons are Request off and Choose cover.",
          "Request off.",
        ),
        shot(
          "36-dates-off.webp",
          "Two curtains selected on Dates. The button says Request 2 shows off.",
          "Request 2 shows off.",
        ),
      ),
      step(
        "On that card, Sick is the medical case and Holiday is the plane. Only one can be on. The card then says “as sick” or “as holiday”. Marks save when you send. A holiday day keeps a plane in the corner. A past Confirmed off can still be marked. Reset show clears the day off.",
      ),
      step(
        "Settings → Email to fixer is the day-off letter. Slot words stay in capitals: CHAIR HOLDER, FIXER, SHOW, DEP, PHONE, DATES. Example of new template fills them with this show’s real names.",
      ),
    ],
  },
  {
    id: "chair-deps",
    where: "Chair",
    title: "Deps, Stats and the 09:00 check",
    steps: [
      step(
        "Deps is To Do, Dep list, and Stats. To Do is holds, clashes, and days off that still need a cover.",
      ),
      step(
        "Add to Dep List is someone who already covers: marked sat in, no invite. Invite new dep & save details sends the show, and needs a mobile. People you can’t reach stay off the list.",
        shot(
          "43-import-contact.webp",
          "Import contact, listing six demo people. The phone numbers are the drama range used for examples, and the emails are example addresses.",
          "Import contact.",
        ),
      ),
      step(
        "Open a dep: Edit on the card, then Save. Sat-in? is the tick. A linked dep has a bee on the name card. Call and message circles appear only on the curtain day.",
      ),
      step(
        "Stats: Performances to date (Played, Deputy, Sick, Holiday), the limit bar, Actual attendance, and the holiday year. Sick and holiday are not deputies. Agreement settings holds start date, deputy limit and holiday year.",
      ),
      step(
        "Day-of reminders, in Settings → Messaging, is the 09:00 check. The booked dep is asked if they’re still OK. One answer covers both curtains. Until they reply the pill is “Re-confirming {Name}”.",
        shot(
          "29-reconfirming.webp",
          "The pill says Re-confirming Chloe, with a tick, before they answer on the day.",
          "Re-confirming Chloe.",
        ),
        shot(
          "30-chloe-confirmed.webp",
          "Friday 6 November at 19:30. After the dep says yes, the pill says Chloe Confirmed, in solid green.",
          "Chloe Confirmed.",
        ),
      ),
    ],
  },
  {
    id: "chair-invoices",
    where: "Chair",
    title: "Fees, invoices you receive, export",
    steps: [
      step(
        "The invoice arrives by email, PDF attached, from the dep’s name as “{Name} via ShowBuz”. ShowBuz doesn’t mark it paid. You pay from your own bank.",
      ),
      step(
        "Fees sit on the show: Settings, the show, Invoicing. Fee per show, Onstage fee, Costume fee. Sundays and bank holidays pay 2× the show fee. Onstage and costume are not doubled. “For VAT-registered deps” can hold different fees. Fill Fixer, Fixer email and Fixer phone if invoices should go there.",
      ),
      step(
        "Who gets the invoice is worked out for you. Tick “Send all dep invoices to the fixer / production company” to send every dep invoice there. Leave it off: deps invoice you, unless you’re not VAT registered and they are — then they invoice the fixer.",
      ),
      step(
        "Export is Settings → Payment & Invoicing. Chair only: Export Show Data. Chair and dep: Export Data. Data Type: Depped Dates, Dep Invoices, or My Invoices. Invoice types can go to Xero, with the PDFs.",
      ),
    ],
  },
  {
    id: "dep-covering",
    where: "Dep",
    title: "Covering",
    steps: [
      step(
        "No app needed. On WhatsApp, Available or Unavailable. Free is not a booking.",
      ),
      step(
        "With the app, asks live in Messages → Requests, plus a phone alert. After the chair confirms you, a green tick and a red ✕. Decline asks “Are you sure?” A sit-in uses the same buttons. On the day: Still OK, or Can’t make it. Request history is what’s finished.",
      ),
      step(
        "If you only cover, Diary is your covers. If you also chair, Diary is the show you run, and asks stay under Messages → Requests. Covering two chairs on one show labels the curtain, such as Sinatra Trombone 1. Call and message circles show only on the curtain day.",
      ),
      step(
        "Settings → Shows is poster cards. Edit show holds your own details for that show. A pad link is a globe and “Tap here for Pad & Videos”. A linked show has a bee on the poster.",
      ),
      step(
        "When a chair connects, Chairs connected says they already have your name and number. No address or bank details are shared. Settings → Privacy → Connected chairs: Disconnect sends that chair’s asks back to WhatsApp. Reconnect later if you want.",
      ),
      step(
        "Add the shows you cover from Settings → Shows → Add show. That list does not copy a chair’s diary. If they already have you as a dep, a join request goes. A matched curtain can say “Added from your external diary”.",
      ),
    ],
  },
  {
    id: "dep-invoices",
    where: "Dep",
    title: "Invoices",
    steps: [
      step(
        "Invoices stay off until Settings → Payment & Invoicing → Create invoices for me. That starts from your next curtain. Finished curtains are left out.",
      ),
      step(
        "Payment Details: VAT Registered if you charge VAT, Individual or Company, then the bank. Invoice details is Prefix, Next number, Digits, Pay within. Invoice details has its own Save.",
      ),
      step(
        "The Invoices tab lists a poster per show. Two chairs on one show means two cards. A show still to invoice has a green name and a count. Outstanding, then Generate invoice. Sunday (2×) and Bank holiday (2×) double the show fee. VAT, if you charge it, is 20% on the VAT line.",
      ),
      step(
        "Review & Send. Addressed to follows VAT and the chair’s tickbox. Edit the Note, or add line for extras. Preview before sending, then Send. The email is “{Name} via ShowBuz”. Going back before send throws the draft away.",
      ),
      step(
        "Invoice history: date, number, amount. The eye opens the PDF. Download offers Save to phone or Email to me. A gold CN is a credit note. Issue full credit note for the total, then preview and send the same way. One invoice, one full credit note. Resend email if a send failed.",
      ),
      step(
        "If you only cover, Export sits on the Invoices page. If you also chair, export lives in Settings → Payment & Invoicing instead.",
      ),
    ],
  },
  {
    id: "for-fixers",
    where: "Fixer",
    title: "For fixers",
    steps: [
      step(
        "Fixers use the website, not the iPhone app. After email and password you enter the 6-digit code from your authenticator for ShowBuz Fixer. First time, set that up under Two-step sign-in.",
      ),
      step(
        "Home, Workbook, Schedule, Orch, Deps, Players, Alerts, Rules, Stats, Settings. Workbook holds the production, including your Phone. Schedule is the draft diary: Save changes and send, or Save without sending. Day-offs are approved from the show.",
      ),
      step(
        "Dep invoices that come to you arrive by email, PDF attached, from the dep’s name as “{Name} via ShowBuz”. Stats → Invoices due is the list of what’s still open.",
      ),
    ],
  },
  {
    id: "settings-widget",
    where: "Everyone",
    title: "Settings, widget, messages",
    steps: [
      step(
        "Appearance: West-End is the dark look, and the default. Paper is light. Contrast is the third. Change Password is Settings → Account.",
      ),
      step(
        "Messaging: Direct messaging on means ShowBuz sends the booking. Off means you still book in the diary, and nothing is sent. Show messages before sending is on by default. Day-of reminders is the 09:00 check, per show.",
        shot(
          "54-settings-messaging.webp",
          "Messaging settings. Direct messaging is off. Show messages before sending is on. Day-of reminders is off.",
          "Messaging.",
        ),
      ),
      step(
        "Messages is one conversation per person. Each curtain is a heading. A dep’s reply lands here. The bell is alerts you haven’t opened.",
        shot(
          "51-messages.webp",
          "Messages with Chloe Green. The heading is High Tides, Friday 6 November, 7:30pm. One reply is in the thread.",
          "Messages.",
        ),
      ),
      step(
        "Home screen widget: ShowBuz. Chair sees the next curtain; dep sees the next cover. A red number is unread.",
        shot(
          "53-widget.webp",
          "The iPhone home screen. The small ShowBuz widget shows High Tides on Friday 6 November, the 14:30 and 19:30 curtains, and Chloe G. under the times.",
          "Widget.",
        ),
      ),
    ],
  },
];

export function AppGuide() {
  return (
    <div className="app-guide">
      <div className="app-guide-wrap">
        <nav className="app-guide-toc" aria-label="On this page">
          <p>On this page</p>
          <ul>
            {guides.map((guide) => (
              <li key={guide.id}>
                <a href={`#${guide.id}`}>{guide.title}</a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="app-guide-intro">
          <h1>How to use ShowBuz</h1>
          <p className="intro">
            Chair, dep, or fixer — jump to your part. Deps without the app can
            still answer on WhatsApp. That updates the diary.
          </p>
        </div>

        <div className="app-guide-body">
          {guides.map((guide) => (
            <GuideBlock key={guide.id} guide={guide} />
          ))}

          <p className="contact">
            Questions: <ContactEmail />
          </p>
        </div>
      </div>
    </div>
  );
}

type StepGroup = {
  heading?: string;
  start: number;
  steps: Step[];
};

function groupSteps(steps: Step[]): StepGroup[] {
  const groups: StepGroup[] = [];
  for (const item of steps) {
    const current = groups[groups.length - 1];
    if (!current || item.heading) {
      const start =
        groups.reduce((count, group) => count + group.steps.length, 0) + 1;
      groups.push({ heading: item.heading, start, steps: [item] });
    } else {
      current.steps.push(item);
    }
  }
  return groups;
}

function StepsList({ steps, start }: { steps: Step[]; start: number }) {
  return (
    <ol className="steps" start={start > 1 ? start : undefined}>
      {steps.map((item) => {
        const shots = item.shots ?? [];
        return (
          <li key={item.text}>
            <div
              className={`app-guide-step${shots.length > 0 ? " has-shot" : ""}${shots.length > 1 ? " has-many" : ""}`}
            >
              <p>{item.text}</p>
              {shots.length > 0 ? (
                <div className="app-guide-shots">
                  {shots.map((itemShot) => (
                    <figure key={itemShot.src}>
                      <PhoneFrame
                        guide
                        src={itemShot.src}
                        alt={itemShot.alt}
                        width={1206}
                        height={2622}
                      />
                      <figcaption>{itemShot.caption}</figcaption>
                    </figure>
                  ))}
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function GuideBlock({ guide }: { guide: Guide }) {
  const groups = groupSteps(guide.steps);
  const hasHeadings = groups.some((group) => group.heading);
  return (
    <article
      id={guide.id}
      className={`app-guide-block scroll-mt-24${guide.shot ? " has-shot" : ""}`}
    >
      <div>
        <p className="where">{guide.where}</p>
        <h3>{guide.title}</h3>
        {hasHeadings ? (
          groups.map((group) => (
            <div key={group.heading ?? "steps"} className="app-guide-steps">
              {group.heading ? <h4>{group.heading}</h4> : null}
              <StepsList steps={group.steps} start={group.start} />
            </div>
          ))
        ) : (
          <StepsList steps={guide.steps} start={1} />
        )}
      </div>
      {guide.shot ? (
        <figure>
          <PhoneFrame
            quiet
            src={guide.shot.src}
            alt={guide.shot.alt}
            width={1206}
            height={2622}
          />
          <figcaption>{guide.shot.caption}</figcaption>
        </figure>
      ) : null}
    </article>
  );
}
