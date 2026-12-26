import { LegalPage, type LegalSection } from "@/components/legal/LegalPage";
import { SITE } from "@/lib/site";

const mail = (address: string) => <a href={`mailto:${address}`}>{address}</a>;

const sections: LegalSection[] = [
  {
    id: "who-we-are",
    title: "Who we are",
    body: (
      <>
        <p>
          LearnOpto ({SITE.url}) is run by {SITE.operator}, an individual based in India. {SITE.operator} decides why and
          how your personal data is processed, which makes LearnOpto the <strong>Data Fiduciary</strong> under India's
          Digital Personal Data Protection Act, 2023 (DPDP Act), and the <strong>controller</strong> under the EU and UK
          GDPR.
        </p>
        <p>For anything about your data, write to {mail(SITE.privacyEmail)}. A person reads every message.</p>
      </>
    ),
  },
  {
    id: "what-we-collect",
    title: "What we collect",
    body: (
      <>
        <h3>When you sign in with Google or GitHub</h3>
        <ul>
          <li>Your verified email address, your name and the address of your profile picture.</li>
          <li>Which of the two you used, and your account number there (so the same account signs you in next time).</li>
        </ul>
        <p>We never see or store a password.</p>

        <h3>When you use LearnOpto</h3>
        <ul>
          <li>
            <strong>Searches:</strong> every topic you search for and when, with the results we found for it (titles,
            links, descriptions, popularity labels and their order).
          </li>
          <li>
            <strong>Your library:</strong> the resources you save.
          </li>
          <li>
            <strong>Activity:</strong> which result links you open or save, and totals built from that (number of
            searches, links opened and saved, your most-searched topic, when you were last active).
          </li>
          <li>
            <strong>Preferences:</strong> the formats you prefer (videos, podcasts, docs, courses), and whether you've
            opted in to the weekly "Learn Next" study digest.
          </li>
          <li>
            <strong>Account records:</strong> when you joined and last signed in, how many searches you've made today
            (for the daily limit), the topic suggestions we last made for you, and when we last sent you a weekly
            study digest (if you opted in).
          </li>
        </ul>

        <h3>Technical data</h3>
        <ul>
          <li>
            When you sign in for the first time, we send a welcome email. On subsequent sign-ins, we email you a sign-in
            alert showing the time, your browser and your IP address. The IP address and browser go into that email and
            are not stored in our database.
          </li>
          <li>Your IP address is used, without being stored by us, to limit how many requests one connection can make.</li>
          <li>
            Cloudflare, which runs the site, keeps technical request logs (which can include your IP address and
            browser) for up to 3 days so we can fix errors.
          </li>
        </ul>
        <p>
          We don't use advertising or analytics trackers, we don't collect your precise location, and we don't ask for
          payment details.
        </p>
      </>
    ),
  },
  {
    id: "how-we-use-it",
    title: "How we use it",
    body: (
      <>
        <ul>
          <li>
            <strong>To run LearnOpto for you:</strong> signing you in, finding resources, keeping your history and
            library, showing your stats and "learn next" suggestions, and applying the daily search limit. This is
            processing you ask for by using the service.
          </li>
          <li>
            <strong>To keep LearnOpto safe:</strong> rate limits, sign-in alerts, confirmations when you sign out of all
            devices or delete your account, notices if an account is suspended, and suspending accounts that misuse the
            service.
          </li>
          <li>
            <strong>Learning emails you choose:</strong> you can email yourself a clean copy of a search feed or your
            saved library directly from your dashboard, or turn on the optional weekly "Learn Next" study digest in{" "}
            <a href="/settings">Settings</a> (off by default, with a one-click unsubscribe link in every digest email).
          </li>
          <li>
            <strong>To build a future learning model:</strong> we keep search histories, format preferences and resource
            activity to develop a machine-learning model that adapts recommendations to how people learn. Only data still
            in your account is used. Anything you delete, and everything in a deleted account, is not used. If you don't
            want your data used this way, delete it or your account (see <a href="#your-rights">Your rights</a>). We'll
            update this page, and email you about material changes, before the model is used to make decisions about you.
          </li>
        </ul>
        <p>We don't sell, rent or trade your personal data, and we don't use it for advertising.</p>
      </>
    ),
  },
  {
    id: "who-sees-it",
    title: "Who else receives it",
    body: (
      <>
        <p>These services process data for us, only for the purposes above:</p>
        <ul>
          <li>
            <strong>Cloudflare</strong> hosts the website and API and protects them from attacks.
          </li>
          <li>
            <strong>Neon</strong> hosts the database that holds your account, history and library.
          </li>
          <li>
            <strong>Google Gemini</strong> receives the topics you search for, and your recent topics when we suggest
            what to learn next. LearnOpto uses Gemini's free tier, under which Google may use what it receives to improve
            its products and its reviewers may read it.{" "}
            <strong>Don't type personal information into the search box.</strong>
          </li>
          <li>
            <strong>Google and GitHub</strong> sign you in and share the profile details listed above.
          </li>
          <li>
            <strong>Resend</strong> delivers our transactional and opt-in emails (welcome messages, sign-in alerts with
            browser and IP details, session-revocation, suspension and account-deletion confirmations, material policy
            notices, resource lists you request to email yourself, and weekly study digests if you opt in).
          </li>
          <li>
            <strong>YouTube (Google)</strong> serves video thumbnails, and the video player once you press play on a
            video inside LearnOpto. Your browser contacts YouTube directly for these, so YouTube sees your IP address. See
            the <a href="/cookies">Cookie Policy</a>.
          </li>
        </ul>
        <p>
          {SITE.operator}, as the site operator, can see account details and activity in an admin panel, to run the
          service and stop abuse. Every admin action is logged.
        </p>
        <p>We disclose data to authorities only when Indian law requires it.</p>
      </>
    ),
  },
  {
    id: "where-its-stored",
    title: "Where it's stored",
    body: (
      <p>
        Our database is hosted by Neon in the United States (Ohio). Cloudflare, Google, GitHub and Resend also run their
        services on servers outside India, mainly in the United States. The DPDP Act allows this. For visitors in the EU and UK, these providers transfer data under the European
        Commission's standard contractual clauses or an equivalent safeguard.
      </p>
    ),
  },
  {
    id: "how-long",
    title: "How long we keep it",
    body: (
      <ul>
        <li>Your account, history, library, activity and preferences: until you delete them or your account.</li>
        <li>
          Deleting is immediate in our database. Deleted data can stay in the database provider's short-term backups for
          up to 7 days, and is then gone.
        </li>
        <li>Sign-in security records: a few minutes.</li>
        <li>Cloudflare request logs: up to 3 days.</li>
        <li>
          Emails we send you: in your inbox, under your control (account-deletion confirmations are sent right before
          your account row is deleted).
        </li>
      </ul>
    ),
  },
  {
    id: "your-rights",
    title: "Your rights",
    body: (
      <>
        <p>You can, at any time:</p>
        <ul>
          <li>
            <strong>Get a copy of your data:</strong> <a href="/settings">Settings → Download my data</a> gives you
            everything we store about you as a file.
          </li>
          <li>
            <strong>Delete it:</strong> remove single searches or saved resources from your dashboard, clear all your
            history, or delete your account and everything in it, from <a href="/settings">Settings</a>.
          </li>
          <li>
            <strong>Correct it:</strong> your name, email and picture come from Google or GitHub. Change them there and
            sign in again, or write to us.
          </li>
          <li>
            <strong>Withdraw consent:</strong> stop using LearnOpto and delete your account. This doesn't affect
            processing that happened before.
          </li>
          <li>
            <strong>Nominate someone</strong> to exercise these rights for you if you die or can't, by writing to us.
          </li>
          <li>
            <strong>Complain:</strong> write to {mail(SITE.privacyEmail)} first; we reply within 30 days. If you're not
            satisfied, you can complain to the Data Protection Board of India.
          </li>
        </ul>
        <p>
          If you're in the EU or UK, you also have the right to object to or restrict processing, to take your data to
          another service (the download is machine-readable JSON), and to complain to your local data protection
          authority.
        </p>
      </>
    ),
  },
  {
    id: "children",
    title: "Children",
    body: (
      <p>
        LearnOpto is for people aged 18 and over. If you're under 18, use it only with your parent or guardian's consent;
        they can ask us to delete your account at any time. If we learn that a child is using LearnOpto without that
        consent, we'll delete the account.
      </p>
    ),
  },
  {
    id: "cookies",
    title: "Cookies",
    body: (
      <p>
        We use one cookie to keep you signed in and one that protects sign-in for a few minutes. Both are essential, so
        there's nothing to accept and nothing that tracks you. The <a href="/cookies">Cookie Policy</a> lists everything
        stored in your browser.
      </p>
    ),
  },
  {
    id: "security",
    title: "Security",
    body: (
      <ul>
        <li>Everything travels over HTTPS.</li>
        <li>
          Your session is a signed token in a cookie that page scripts can't read. "Sign out of all devices" in{" "}
          <a href="/settings">Settings</a> ends every session at once.
        </li>
        <li>Only the site operator can open the admin panel, and every admin action is logged.</li>
      </ul>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: (
      <p>
        When this policy changes, the date at the top changes. If a change affects how your data is used, we'll tell you
        on your dashboard or by email before it takes effect.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    body: (
      <p>
        Privacy questions, requests and complaints: {mail(SITE.privacyEmail)}. Anything else: {mail(SITE.supportEmail)}.
      </p>
    ),
  },
];

export default function PrivacyPolicy() {
  return (
    <LegalPage
      title="Privacy Policy"
      seoTitle="Privacy Policy — LearnOpto"
      description="What LearnOpto collects, why, who receives it, how long it's kept, and how to download or delete your data."
      path="/privacy"
      summary={[
        "We collect your Google or GitHub profile basics and what you do on LearnOpto: searches, saved resources, links you open and your preferences.",
        "We use it to run your history, library, stats and suggestions, to keep the service safe, and to build a future learning model. Deleted data isn't used.",
        "Search topics are sent to Google's Gemini AI, so don't put personal information in them.",
        "No ads, no tracking cookies, and we never sell your data.",
        <>
          Download or delete your data at any time in <a href="/settings">Settings</a>.
        </>,
      ]}
      sections={sections}
    />
  );
}
