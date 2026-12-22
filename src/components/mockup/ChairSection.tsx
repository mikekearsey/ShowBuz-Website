import { FeatureList, type Feature } from "./MockupChrome";
import { SHOW_PRICING } from "./pricing";
import {
  clashShot,
  createShowShot,
  datesShot,
  morningShot,
  sendCardShot,
  ticksShot,
} from "./shots";

const chairFeatures: Feature[] = [
  {
    title: "Your schedule's already in there.",
    body: "Search for your show once and the full published schedule lands in your diary. It's kept up to date every day, in town or on tour.",
    shot: createShowShot,
  },
  {
    title: "Scroll the whole run at once.",
    body: "The Dates grid puts every curtain and every dep on one screen. Blue means you're waiting to hear. Amber means they're holding it. Green means they're confirmed.",
    shot: datesShot,
  },
  {
    title: "Check every message before it goes.",
    body: "ShowBuz composes every message and shows a preview, then it’s just one simple tap to send.",
    shot: sendCardShot,
  },
  {
    title: "Know they've seen it.",
    body: "Send & read receipts so you can see the message status.",
    shot: ticksShot,
  },
  {
    title: "Peace of mind on the day.",
    body: "On the morning of a show you’ve booked a dep for ShowBuz will automatically send out a message to re-confirm them. You’ll see that they’ve responded in the app. There’s an alert if they haven't replied by 11am so there's plenty of time to sort it.",
    shot: morningShot,
  },
  {
    title: "See how the year is going.",
    body: "Stats shows what you played, what a dep covered, sick days, holiday, and whether you are inside the deputy limit.",
  },
  {
    title: "Works with the calendar you already use.",
    body: "Every show and every cover appears in Apple or Google Calendar. If something clashes, ShowBuz tells you.",
    shot: clashShot,
  },
];

const pricingFeature: Feature = {
  title: "Simple pricing.",
  body: "Try ShowBuz free for 30 days, then pay a small monthly fee for your chair.",
};

export function ChairSection() {
  const features = SHOW_PRICING
    ? [...chairFeatures, pricingFeature]
    : chairFeatures;

  return (
    <section id="chairs" className="scroll-mt-phi-89 border-t border-line">
      <div className="mx-auto max-w-6xl px-phi-21 py-phi-55 sm:px-phi-34 lg:py-phi-89">
        <p className="mb-phi-13 text-sm font-semibold tracking-widest text-buzz uppercase">
          For chair-holders
        </p>
        <h2 className="max-w-3xl font-display text-3xl font-extrabold tracking-tight text-balance sm:text-4xl lg:text-5xl">
          See the status of any date at a glance
        </h2>
        <FeatureList features={features} />
      </div>
    </section>
  );
}
