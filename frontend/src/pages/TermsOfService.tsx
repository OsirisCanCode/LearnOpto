import { LegalPage, type LegalSection } from "@/components/legal/LegalPage";
import { SITE } from "@/lib/site";

const mail = (address: string) => <a href={`mailto:${address}`}>{address}</a>;

const sections: LegalSection[] = [
  {
    id: "agreement",
    title: "Agreeing to these terms",
    body: (
      <>
        <p>
          LearnOpto ({SITE.url}) is run by {SITE.operator}, based in India ("we"). By signing in or using LearnOpto you
          agree to these terms and to how we handle data as described in the <a href="/privacy">Privacy Policy</a>. If you
          don't agree, please don't use LearnOpto.
        </p>
      </>
    ),
  },
  {
    id: "the-service",
    title: "What LearnOpto is",
    body: (
      <>
        <p>
          LearnOpto is a free tool that uses AI to find learning resources (videos, podcasts, documentation and courses)
          on any topic, and keeps your searches and saved resources in one place.
        </p>
        <ul>
          <li>Each account has a daily search limit, shown under the search box on your dashboard.</li>
          <li>
            We may change features or limits, pause the service for maintenance, or stop it. If we stop it, we'll give
            notice on the site first so you can download your data.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "accounts",
    title: "Your account",
    body: (
      <ul>
        <li>You sign in with Google or GitHub. Keep that account secure; anything done through it on LearnOpto is on you.</li>
        <li>One account per person, used by that person.</li>
        <li>
          You must be 18 or over, or have your parent or guardian's consent to use LearnOpto.
        </li>
        <li>
          You can delete your account at any time from <a href="/settings">Settings</a>; this deletes all its data.
        </li>
      </ul>
    ),
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    body: (
      <>
        <p>Don't:</p>
        <ul>
          <li>use scripts, bots or scrapers to search or collect results, or try to get around the daily limit;</li>
          <li>try to break, probe or overload LearnOpto, or get into anyone else's account or data;</li>
          <li>resell or republish LearnOpto's results as your own service;</li>
          <li>use LearnOpto for anything illegal, or search for content that is illegal to access.</li>
        </ul>
      </>
    ),
  },
  {
    id: "ai-results",
    title: "AI results and other people's content",
    body: (
      <ul>
        <li>
          Results are chosen by an AI model (Google Gemini). We check every link automatically before showing it, but
          results can still be wrong, out of date, or stop working later.
        </li>
        <li>
          Popularity labels such as "2M views" or "4.7/5" are the AI's estimates, not live figures from those sites.
        </li>
        <li>
          The videos, podcasts, articles and courses belong to their creators and are on their own sites, under their own
          terms. Linking to them isn't an endorsement, and we aren't responsible for their content.
        </li>
        <li>Use your own judgement before relying on, paying for, or acting on any resource.</li>
      </ul>
    ),
  },
  {
    id: "your-data",
    title: "Your data",
    body: (
      <p>
        Your searches, saved resources and activity are yours. You let us store and process them to run LearnOpto and for
        the other purposes in the <a href="/privacy">Privacy Policy</a>, including building a future learning model, until
        you delete them. You can download or delete them at any time in <a href="/settings">Settings</a>.
      </p>
    ),
  },
  {
    id: "suspension",
    title: "Suspension and closing accounts",
    body: (
      <p>
        If an account breaks these terms or puts the service or other people at risk, we may suspend or delete it. Where
        it's safe to, we'll tell you why by email, and you can reply to {mail(SITE.supportEmail)} to ask us to reconsider.
      </p>
    ),
  },
  {
    id: "disclaimers",
    title: "No guarantees",
    body: (
      <p>
        LearnOpto is free and provided as it is, without guarantees that it will always be available, error-free or fit
        for a particular purpose. This doesn't limit any rights you have under consumer protection law that can't be
        excluded.
      </p>
    ),
  },
  {
    id: "liability",
    title: "Limits on liability",
    body: (
      <p>
        To the extent the law allows, we aren't liable for indirect or consequential losses, lost data you could have
        downloaded, or losses caused by third-party sites you reach through LearnOpto. Nothing here limits liability that
        can't be limited by law, such as for fraud.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to these terms",
    body: (
      <p>
        When these terms change, the date at the top changes. For changes that matter, we'll tell you on your dashboard
        or by email before they apply. If you keep using LearnOpto after that, the new terms apply.
      </p>
    ),
  },
  {
    id: "law",
    title: "Governing law",
    body: (
      <p>
        These terms are governed by the laws of India, and the courts of India have jurisdiction over any dispute. Please
        write to us first; most problems are quicker to sort out by email.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    body: (
      <p>
        Questions about these terms: {mail(SITE.supportEmail)}. About your data: {mail(SITE.privacyEmail)}.
      </p>
    ),
  },
];

export default function TermsOfService() {
  return (
    <LegalPage
      title="Terms of Service"
      seoTitle="Terms of Service — LearnOpto"
      description="The rules for using LearnOpto: your account, acceptable use, AI results, your data, and governing law (India)."
      path="/terms"
      summary={[
        "LearnOpto is free. Sign in with Google or GitHub, one account per person, 18+ or with a parent's consent.",
        "Don't automate searches, get around the daily limit, or try to break the service.",
        "Results are AI-picked and link-checked, but can be wrong; popularity labels are estimates.",
        "Your data is yours: download or delete it any time.",
        "Indian law applies.",
      ]}
      sections={sections}
    />
  );
}
