import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";

import { HomeBrand } from "./home-brand";
import { HomeGuestOnly, HomePlanningLink } from "./home-session";
import { RsvpPreview } from "./rsvp-preview";
import { TemplatePreview } from "./template-preview";

const highlights = [
  "Everything in one workspace",
  "Plan together with family",
  "No guest accounts required",
  "Made for every wedding tradition",
];

const themes = [
  {
    name: "Royal Traditional",
    description:
      "Champagne accents, a framed monogram, and an Indian-inspired ceremony layout.",
    style: "border-accent/60 bg-accent/15 text-primary-hover",
    photo: "ceremony",
    monogram: "A&M",
    intro: "14 JANUARY 2027 · UDAIPUR",
    previewLinks: ["Mehendi · 12 Jan", "Wedding · 14 Jan"],
    event: "Wedding ceremony · 14 January, 7:00 PM",
  },
  {
    name: "Modern Minimal",
    description:
      "Clean lines, generous whitespace, and a schedule that is easy to scan.",
    style: "border-border bg-background text-foreground",
    photo: "stationery",
    monogram: "AM",
    intro: "14.01.2027 · UDAIPUR",
    previewLinks: ["Schedule", "Venue & Directions", "RSVP"],
    event: "Haldi · 13 January, 10:00 AM",
  },
  {
    name: "Floral Romance",
    description:
      "Soft rose tones and an editorial layout for a romantic invitation.",
    style: "border-primary/20 bg-primary-tint text-primary-hover",
    photo: "mehendi",
    monogram: "",
    intro: "Save the date",
    previewLinks: ["Ceremonies", "Livestream", "RSVP"],
    event: "Sangeet · 13 January, 6:00 PM",
  },
];

const steps = [
  [
    "Create your wedding",
    "Set up your workspace with your date and the ceremonies you want to plan.",
    ["Aarav & Meera", "14 Jan 2027"],
  ],
  [
    "Bring your people together",
    "Invite your partner and family organizers to help with the details.",
    ["Aarav, Meera, Rajesh & Priya", "4 organizers"],
  ],
  [
    "Plan, share, and celebrate",
    "Assign tasks, send invitations, and share what your guests need to know.",
    ["Guest responses", "248 confirmed"],
  ],
] as const;

const privacy = [
  [
    "Protected planning workspace",
    "Planning access is limited to the organizers you invite.",
  ],
  [
    "Private photo gallery",
    "Share a gallery link or QR code that organizers can revoke.",
  ],
  [
    "Personalized guest links",
    "Guests can open their invitation and RSVP without an account.",
  ],
  [
    "Website visibility controls",
    "Organizers choose when to publish and whether the wedding site is public or invitation-only.",
  ],
];

const faqs = [
  [
    "What is Make My Marriage?",
    "A shared wedding workspace for couples and families to organize ceremonies, tasks, expenses, vendors, invitations, and guests.",
  ],
  [
    "How do I start planning?",
    "Create an organizer account, then set up a wedding or join one through an invitation from its organizer.",
  ],
  [
    "Can my partner and family help plan?",
    "Your partner and family can be invited as organizers. Admin and Manager roles give the wedding team appropriate access.",
  ],
  [
    "Do guests need an account?",
    "Guests can open a personalized invitation and RSVP without creating an account.",
  ],
  [
    "Can we plan several ceremonies?",
    "Yes. The workspace is designed for ceremonies such as Mehendi, Haldi, and Sangeet, as well as celebrations you name yourself.",
  ],
  [
    "Can we create a wedding website?",
    "The wedding website builder offers Royal Traditional, Modern Minimal, and Floral Romance themes, with public or invitation-only visibility.",
  ],
  [
    "How will guests share photos?",
    "Organizers can enable guest uploads and share a gallery link or QR code. Guests can then upload through that link.",
  ],
  [
    "Who can see the wedding photos?",
    "A private gallery is shared through its access link. Anyone with that link can open it while it is active, so organizers can revoke or replace it when needed.",
  ],
  [
    "Does it work on a phone?",
    "The homepage and its previews adapt to smaller screens. The organizer and guest experiences are also designed for mobile use.",
  ],
];

const qrPreview = [
  "1111101011111",
  "1000100010001",
  "1010101110101",
  "1000100010001",
  "1111101011111",
  "0000010100000",
  "1101011011011",
  "0010100010110",
  "1111101101001",
  "1000110110100",
  "1010101101110",
  "1000101001001",
  "1111100110010",
].join("");

const sectionWidth = "public-container";
const sectionSpace = "py-10 md:py-16";
const headingStyle =
  "section-title max-w-[30ch] font-medium tracking-tight text-balance";
const detailStyle = "mt-3 public-lead text-pretty text-muted-foreground";

function FeatureCard({
  label,
  title,
  className,
  children,
}: {
  label: string;
  title: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <article
      className={"min-w-0 rounded-xl border bg-card p-5 sm:p-6 " + className}
    >
      <p className="text-sm font-semibold text-primary">{label}</p>
      <h3 className="card-title mt-2 font-editorial font-medium">{title}</h3>
      <div className="mt-5">{children}</div>
    </article>
  );
}

function Features() {
  return (
    <section
      id="features"
      tabIndex={-1}
      aria-labelledby="features-heading"
      className={"border-y bg-secondary/35 " + sectionSpace}
    >
      <div className={sectionWidth}>
        <h2 id="features-heading" className={headingStyle}>
          Every detail, thoughtfully organized.
        </h2>
        <p className={detailStyle}>
          A closer look at planning Aarav and Meera’s wedding. All records below
          are examples.
        </p>

        <div className="mt-8 grid gap-6 md:mt-12 md:grid-cols-12">
          <FeatureCard
            label="Events and scheduling"
            title="A plan for every celebration."
            className="md:col-span-7"
          >
            <ul className="divide-y rounded-lg border bg-background px-4">
              {[
                ["Mehendi", "12 Jan · 11:00 AM", "Courtyard Lawn"],
                ["Haldi", "13 Jan · 10:00 AM", "Poolside Terrace"],
                ["Sangeet", "13 Jan · 6:00 PM", "Grand Ballroom"],
              ].map(([name, schedule, venue]) => (
                <li
                  key={name}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div>
                    <p className="font-semibold">{name}</p>
                    <p className="mt-0.5 text-muted-foreground">{venue}</p>
                  </div>
                  <p className="text-muted-foreground">{schedule}</p>
                </li>
              ))}
            </ul>
          </FeatureCard>

          <FeatureCard
            label="Tasks and checklists"
            title="From to-do to done."
            className="md:col-span-5"
          >
            <ul className="grid gap-2.5">
              {[
                ["Send digital invitations", "Aarav", "Pending"],
                ["Finalize catering menu", "Meera", "In progress"],
                ["Book photographer", "Riya", "Completed"],
              ].map(([task, owner, status]) => (
                <li
                  key={task}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background px-3 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-medium">{task}</p>
                    <p className="text-muted-foreground">{owner}</p>
                  </div>
                  <span className="rounded-full bg-primary/8 px-2.5 py-1 font-medium text-primary">
                    {status}
                  </span>
                </li>
              ))}
            </ul>
          </FeatureCard>

          <FeatureCard
            label="Expense tracking"
            title="Know where every rupee goes."
            className="md:col-span-5"
          >
            <div className="rounded-lg border bg-background p-4">
              <p className="text-sm text-muted-foreground">
                Total recorded expenses
              </p>
              <p className="mt-1 font-editorial text-3xl">₹4,85,000</p>
              <dl className="mt-4 grid gap-3 text-sm">
                {[
                  ["Venue and hospitality", "₹1,80,000"],
                  ["Catering and sweets", "₹1,25,000"],
                  ["Photography and film", "₹95,000"],
                  ["Decor and sound", "₹85,000"],
                ].map(([category, amount]) => (
                  <div
                    key={category}
                    className="flex flex-wrap justify-between gap-2"
                  >
                    <dt className="text-muted-foreground">{category}</dt>
                    <dd className="shrink-0 font-medium tabular-nums">
                      {amount}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </FeatureCard>

          <FeatureCard
            label="Guests and RSVP"
            title="Know who’s coming."
            className="md:col-span-7"
          >
            <div className="rounded-lg border bg-background px-4">
              <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">
                  Sample guest groups and confirmed attendees
                </caption>
                <thead className="text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-3 font-medium">
                      Invitation
                    </th>
                    <th scope="col" className="py-3 pr-2 font-medium">
                      RSVP
                    </th>
                    <th scope="col" className="py-3 text-right font-medium">
                      Guests
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y border-t">
                  {[
                    ["Rohan’s family", "Accepted", "3"],
                    ["Ananya", "Accepted", "2"],
                    ["Vikramjit", "Pending", "—"],
                    ["Neha", "Declined", "0"],
                  ].map(([group, status, guests]) => (
                    <tr key={group}>
                      <th scope="row" className="py-3.5 pr-2 font-medium">
                        {group}
                      </th>
                      <td className="py-3.5 pr-2 text-muted-foreground">
                        {status}
                      </td>
                      <td className="py-3.5 text-right font-medium tabular-nums">
                        {guests}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </FeatureCard>

          <FeatureCard
            label="Vendor management"
            title="Keep the right people organized."
            className="md:col-span-6"
          >
            <ul className="divide-y rounded-lg border bg-background px-4 text-sm">
              {[
                ["Saffron & Sage Catering", "Catering", "Confirmed"],
                ["Lumiere Studio", "Photography", "Confirmed"],
                ["Marigold Florals", "Decor", "Shortlisted"],
              ].map(([name, category, status]) => (
                <li
                  key={name}
                  className="flex flex-wrap items-center justify-between gap-2 py-3.5"
                >
                  <div>
                    <p className="font-medium">{name}</p>
                    <p className="text-muted-foreground">{category}</p>
                  </div>
                  <span className="text-primary">{status}</span>
                </li>
              ))}
            </ul>
          </FeatureCard>

          <FeatureCard
            label="Family collaboration"
            title="Good things come together."
            className="md:col-span-6"
          >
            <ul className="divide-y rounded-lg border bg-background px-4 text-sm">
              {[
                ["Aarav", "Admin"],
                ["Meera", "Admin"],
                ["Riya", "Manager"],
              ].map(([name, role]) => (
                <li
                  key={name}
                  className="flex min-h-14 items-center justify-between gap-3 py-2.5"
                >
                  <span className="flex items-center gap-2.5 font-medium">
                    <span
                      aria-hidden="true"
                      className="grid size-8 place-items-center rounded-full bg-secondary text-primary"
                    >
                      {name[0]}
                    </span>
                    {name}
                  </span>
                  <span className="text-muted-foreground">{role}</span>
                </li>
              ))}
            </ul>
          </FeatureCard>
        </div>
      </div>
    </section>
  );
}

function WebsiteTemplates() {
  return (
    <section
      id="templates"
      tabIndex={-1}
      aria-labelledby="templates-heading"
      className={sectionWidth + " " + sectionSpace}
    >
      <h2 id="templates-heading" className={headingStyle}>
        A website as personal as your wedding.
      </h2>
      <p className={detailStyle}>
        Explore three sample themes for sharing your story and ceremony
        schedule.
      </p>
      <div className="mt-8 grid gap-6 md:mt-12 md:grid-cols-3">
        {themes.map(
          ({
            name,
            description,
            style,
            photo,
            monogram,
            intro,
            event,
            previewLinks,
          }) => (
            <article
              key={name}
              className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-4 lg:p-6"
            >
              <div className={`overflow-hidden rounded-xl border ${style}`}>
                <div className="flex items-center gap-2 border-b bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
                  <span className="flex gap-1" aria-hidden="true">
                    <span className="size-2 rounded-full bg-border" />
                    <span className="size-2 rounded-full bg-border" />
                    <span className="size-2 rounded-full bg-border" />
                  </span>
                  /w/aarav-meera
                </div>
                <div className="relative aspect-[2/1] border-b">
                  <Image
                    src={`/wedding-editorial/${photo}.webp`}
                    alt=""
                    fill
                    sizes="(min-width: 1440px) 390px, (min-width: 768px) 30vw, (min-width: 480px) 85vw, 90vw"
                    className="object-cover"
                  />
                </div>
                <div
                  className={`flex min-h-44 flex-col justify-center p-3 lg:min-h-48 lg:p-4 ${name === "Modern Minimal" ? "text-left" : "text-center"}`}
                >
                  {monogram && (
                    <p
                      className={
                        name === "Modern Minimal"
                          ? "text-xs font-semibold"
                          : "mx-auto mb-2 grid size-10 place-items-center rounded-full border border-accent font-editorial text-sm whitespace-nowrap"
                      }
                    >
                      {monogram}
                    </p>
                  )}
                  <p className="mt-2 text-xs">{intro}</p>
                  <p
                    className={`mt-2 text-2xl ${name === "Modern Minimal" ? "font-semibold tracking-tight" : "font-editorial"} ${name === "Floral Romance" ? "italic" : ""}`}
                  >
                    Aarav &amp; Meera
                  </p>
                  {name === "Floral Romance" && (
                    <p className="mt-1 text-xs">12–14 January 2027 · Udaipur</p>
                  )}
                  <div className="mt-3 flex flex-wrap justify-between gap-2 border-t pt-2 text-xs">
                    {previewLinks.map((label) => (
                      <span key={label}>{label}</span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="grow">
                <h3 className="text-xl font-semibold tracking-tight">{name}</h3>
                <p className="mt-2 text-sm/6 text-muted-foreground">
                  {description}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 border-t pt-2">
                <TemplatePreview name={name} event={event} style={style} />
                <span className="text-xs text-muted-foreground">
                  Customizable
                </span>
              </div>
            </article>
          ),
        )}
      </div>
    </section>
  );
}

function GuestExperience() {
  return (
    <section
      aria-labelledby="guests-heading"
      className={"border-y bg-card " + sectionSpace}
    >
      <div
        className={
          sectionWidth +
          " grid grid-cols-1 items-center gap-8 lg:grid-cols-2 lg:gap-16"
        }
      >
        <div>
          <h2 id="guests-heading" className={headingStyle}>
            Your guests came to celebrate. Give them one place for the details.
          </h2>
          <p className={detailStyle}>
            Send a personal invitation with the events each guest is invited to.
            They can view the details and reply without an account.
          </p>
          <ul className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {[
              [
                "Personalized invitations",
                "Share ceremony details through a dedicated guest link.",
              ],
              [
                "Login-free RSVP",
                "Guests can respond and include additional guests within the organizer’s limit.",
              ],
              [
                "Schedules and directions",
                "Keep venue details and ceremony times together.",
              ],
              [
                "YouTube livestreams",
                "Share supported livestream embeds with guests when available.",
              ],
            ].map(([title, description]) => (
              <li key={title} className="border-t py-2">
                <p className="font-semibold">{title}</p>
                <p className="mt-0.5 leading-6 text-muted-foreground">
                  {description}
                </p>
              </li>
            ))}
          </ul>
        </div>
        <RsvpPreview />
      </div>
    </section>
  );
}

function GalleryPreview() {
  return (
    <section
      aria-labelledby="gallery-heading"
      className={sectionWidth + " " + sectionSpace}
    >
      <h2 id="gallery-heading" className={headingStyle}>
        All the little moments. All in one place.
      </h2>
      <p className={detailStyle}>
        Preview how organizers could collect and organize photos from their
        wedding celebrations.
      </p>
      <div className="mt-8 grid gap-6 md:mt-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="rounded-2xl border bg-card p-4 sm:p-6">
          <h3 className="text-xl font-semibold">Private wedding gallery</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Illustrated sample albums from Aarav and Meera’s wedding
          </p>
          <ul
            aria-label="Sample album names"
            className="mt-4 flex flex-wrap gap-2 text-xs"
          >
            {["All moments", "Mehendi", "Haldi", "Sangeet", "Ceremony"].map(
              (album, index) => (
                <li
                  key={album}
                  className={`rounded-full border px-3 py-1.5 ${index === 0 ? "border-primary/20 bg-primary-tint font-semibold text-primary" : "bg-background text-muted-foreground"}`}
                >
                  {album}
                </li>
              ),
            )}
          </ul>
          <div className="mt-4 rounded-xl border border-dashed bg-background p-3 text-center">
            <p className="text-sm font-medium">Guest photo upload preview</p>
            <label
              htmlFor="sample-gallery-upload"
              className="mt-1 block text-sm text-muted-foreground"
            >
              Sangeet album · 4 sample photos · 78%
            </label>
            <progress
              id="sample-gallery-upload"
              className="mt-2 h-2 w-full max-w-xs appearance-none overflow-hidden rounded-full bg-secondary [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-secondary [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary"
              value={78}
              max={100}
            />
          </div>
          <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Mehendi", "24 sample photos", "mehendi"],
              ["Haldi", "18 sample photos", "haldi"],
              ["Sangeet", "32 sample photos", "sangeet"],
              ["Ceremony", "46 sample photos", "ceremony"],
            ].map(([name, count, photo]) => (
              <li
                key={name}
                className="overflow-hidden rounded-md border bg-background"
              >
                <div className="relative aspect-[4/3] bg-secondary">
                  <Image
                    src={`/wedding-editorial/${photo}.webp`}
                    alt=""
                    fill
                    sizes="(min-width: 1440px) 205px, (min-width: 1024px) 15vw, (min-width: 640px) 23vw, 43vw"
                    className="object-cover"
                  />
                </div>
                <div className="p-2.5 text-sm">
                  <p className="font-semibold">{name}</p>
                  <p className="mt-0.5 text-muted-foreground">{count}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col justify-center rounded-2xl border bg-card p-5 sm:p-7">
          <figure className="mb-5 w-fit">
            <div
              aria-hidden="true"
              className="grid w-fit grid-cols-[repeat(13,8px)] rounded-lg border bg-card p-3"
            >
              {[...qrPreview].map((pixel, index) => (
                <span
                  key={index}
                  className={
                    pixel === "1" ? "size-2 bg-primary-hover" : "size-2"
                  }
                />
              ))}
            </div>
            <figcaption className="mt-2 text-sm font-medium text-muted-foreground">
              Illustrative QR preview
            </figcaption>
          </figure>
          <h3 className="text-xl font-semibold">Shared gallery QR code</h3>
          <p className="mt-3 text-base/7 text-muted-foreground">
            When guest uploads are enabled, guests can open the shared gallery
            and add their photos. Organizers can revoke or replace the link.
          </p>
          <p className="mt-4 rounded-lg bg-primary-tint p-3 text-sm font-medium text-primary-hover">
            Scan the code, open the gallery, and share photos.
          </p>
        </div>
      </div>
    </section>
  );
}

export function HomepageSections() {
  return (
    <>
      <div className="border-y bg-card">
        <ul
          className={
            sectionWidth +
            " grid grid-cols-2 gap-x-3 gap-y-4 py-5 text-sm font-medium text-foreground md:py-6 lg:grid-cols-4"
          }
        >
          {highlights.map((highlight) => (
            <li key={highlight} className="flex items-center gap-2">
              <svg
                aria-hidden="true"
                className="size-5 shrink-0 text-primary"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="m8 12 2.5 2.5 5.5-5.5" />
              </svg>
              {highlight}
            </li>
          ))}
        </ul>
      </div>

      <GuestExperience />
      <WebsiteTemplates />
      <Features />
      <GalleryPreview />

      <section
        id="how-it-works"
        tabIndex={-1}
        aria-labelledby="steps-heading"
        className={"border-y bg-card " + sectionSpace}
      >
        <div className={sectionWidth}>
          <h2 id="steps-heading" className={headingStyle}>
            From “we’re getting married” to “we’ve got this.”
          </h2>
          <p className={detailStyle}>
            Here’s how the wedding workspace is designed to work.
          </p>
          <ol className="mt-8 grid list-none gap-6 md:mt-12 md:grid-cols-3">
            {steps.map(([title, description, [sample, value]], index) => (
              <li
                key={title}
                className="flex flex-col rounded-2xl border bg-background p-5 sm:p-6"
              >
                <span
                  aria-hidden="true"
                  className="text-sm font-semibold text-primary"
                >
                  Step {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="mt-4 font-editorial text-2xl">{title}</h3>
                <p className="mt-2 text-base/7 text-muted-foreground">
                  {description}
                </p>
                <div className="mt-auto pt-4">
                  <div className="flex flex-wrap justify-between gap-x-2 gap-y-1 rounded-xl border bg-card p-3 text-sm">
                    <span className="font-medium">{sample}</span>
                    <span className="text-muted-foreground">{value}</span>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section
        aria-labelledby="privacy-heading"
        className={"border-y bg-card " + sectionSpace}
      >
        <div className={sectionWidth}>
          <h2 id="privacy-heading" className={headingStyle}>
            Your wedding is personal. Your data should stay that way.
          </h2>
          <p className={detailStyle}>
            Choose what guests can see when you share an invitation, a wedding
            website or a gallery link.
          </p>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 md:mt-12 lg:grid-cols-4">
            {privacy.map(([title, description]) => (
              <article
                key={title}
                className="rounded-2xl border bg-background p-5"
              >
                <h3 className="text-base font-semibold">{title}</h3>
                <p className="mt-2 text-base/7 text-muted-foreground">
                  {description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        id="faqs"
        tabIndex={-1}
        aria-labelledby="faqs-heading"
        className={sectionWidth + " public-faq " + sectionSpace}
      >
        <h2 id="faqs-heading" className={headingStyle}>
          A few things you might be wondering.
        </h2>
        <div className="mt-6 divide-y border-y md:mt-8">
          {faqs.map(([question, answer], index) => (
            <details
              key={question}
              name="homepage-faq"
              open={index === 0}
              className="group"
            >
              <summary className="my-1 flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded py-2 text-base font-medium [&::-webkit-details-marker]:hidden">
                {question}
                <svg
                  aria-hidden="true"
                  className="size-5 shrink-0 text-muted-foreground group-open:rotate-180"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </summary>
              <p className="reading-measure pb-5 text-base/7 text-muted-foreground">
                {answer}
              </p>
            </details>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="closing-heading"
        className={sectionWidth + " pb-14 md:pb-20"}
      >
        <div className="rounded-[1.25rem] border border-primary/10 bg-primary-tint px-5 py-10 text-center sm:py-14">
          <div>
            <h2 id="closing-heading" className={headingStyle + " mx-auto"}>
              Less managing. More celebrating.
            </h2>
            <p className="public-lead mx-auto mt-4 text-muted-foreground">
              See how your ceremonies, people, and plans can come together in
              one wedding workspace.
            </p>
            <a
              href="#sample-wedding"
              className="mt-6 inline-flex min-h-12 items-center justify-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Explore the sample workspace
            </a>
          </div>
        </div>
      </section>
    </>
  );
}

export function HomeFooter() {
  return (
    <footer className="border-t bg-background wrap-anywhere">
      <div className="public-container py-10 md:py-12">
        <div className="grid grid-cols-2 gap-x-5 gap-y-7 border-b pb-8 md:grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(0,1fr))] xl:gap-x-7">
          <div className="col-span-2 md:col-span-1">
            <HomeBrand />
            <p className="mt-3 text-sm text-muted-foreground">
              Plan together. Celebrate together.
            </p>
          </div>
          <nav
            aria-label="Product"
            className="grid content-start gap-2 text-sm text-muted-foreground"
          >
            <p className="font-semibold text-foreground">Product</p>
            <Link href="/sample-wedding" className="rounded hover:text-primary">
              Wedding dashboard demo
            </Link>
            <a href="#features" className="rounded hover:text-primary">
              Features
            </a>
            <a href="#how-it-works" className="rounded hover:text-primary">
              How it works
            </a>
            <a href="#templates" className="rounded hover:text-primary">
              Wedding website templates
            </a>
          </nav>
          <nav
            aria-label="Account"
            className="grid content-start gap-2 text-sm text-muted-foreground"
          >
            <p className="font-semibold text-foreground">Account</p>
            <HomePlanningLink className="rounded hover:text-primary" />
            <HomeGuestOnly>
              <Link href="/login" className="rounded hover:text-primary">
                Sign in
              </Link>
            </HomeGuestOnly>
          </nav>
          <nav
            aria-label="Company and help"
            className="grid content-start gap-2 text-sm text-muted-foreground"
          >
            <p className="font-semibold text-foreground">
              Company &amp; support
            </p>
            <a href="#faqs" className="rounded hover:text-primary">
              FAQs
            </a>
            <Link href="/about" className="rounded hover:text-primary">
              About
            </Link>
            <Link href="/support" className="rounded hover:text-primary">
              Help &amp; Support
            </Link>
          </nav>
          <div className="grid content-start gap-2 text-sm text-muted-foreground">
            <p className="font-semibold text-foreground">Legal</p>
            <Link href="/privacy" className="rounded hover:text-primary">
              Privacy notice
            </Link>
            <Link href="/terms" className="rounded hover:text-primary">
              Terms of use
            </Link>
          </div>
        </div>
        <div className="flex flex-wrap justify-between gap-2 pt-5 text-xs text-muted-foreground">
          <p>© Make My Marriage</p>
          <p>Sample workspace data shown for illustration.</p>
        </div>
      </div>
    </footer>
  );
}
