import { LegalPage, type LegalSection } from "@/components/legal/LegalPage";
import { SITE } from "@/lib/site";

const Row = ({ name, purpose, lasts }: { name: string; purpose: string; lasts: string }) => (
  <tr>
    <td className="whitespace-nowrap">
      <code>{name}</code>
    </td>
    <td>{purpose}</td>
    <td className="whitespace-nowrap">{lasts}</td>
  </tr>
);

const Table = ({ children }: { children: React.ReactNode }) => (
  <div className="-mx-1 overflow-x-auto px-1">
    <table>
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th scope="col">What it's for</th>
          <th scope="col">How long</th>
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  </div>
);

const sections: LegalSection[] = [
  {
    id: "cookies-we-set",
    title: "Cookies LearnOpto sets",
    body: (
      <>
        <p>Both are essential: without them you can't sign in safely.</p>
        <Table>
          <Row
            name="token"
            purpose="Keeps you signed in. Page scripts can't read it, and it's only sent over HTTPS."
            lasts="7 days, or until you sign out"
          />
          <Row
            name="oauth_state"
            purpose="Protects sign-in with Google or GitHub from being forged."
            lasts="5 minutes; deleted when sign-in finishes"
          />
        </Table>
        <p>
          Cloudflare, which protects the site, may also set a security cookie (such as <code>__cf_bm</code>) when it needs
          to tell people from bots. It lasts up to 30 minutes and isn't used to track you.
        </p>
      </>
    ),
  },
  {
    id: "browser-storage",
    title: "Other things stored in your browser",
    body: (
      <>
        <p>These stay on your device and are never sent to us.</p>
        <Table>
          <Row name="theme" purpose="Remembers light or dark mode." lasts="Until you change it" />
          <Row
            name="learnopto:pendingSearch"
            purpose="Runs the search you asked for before signing in, once you're signed in."
            lasts="Until it runs or the tab closes"
          />
          <Row
            name="learnopto:returnTo"
            purpose="Brings you back to the page you opened before signing in."
            lasts="Until you're signed in or the tab closes"
          />
        </Table>
      </>
    ),
  },
  {
    id: "third-parties",
    title: "Content from other sites",
    body: (
      <ul>
        <li>
          <strong>Video thumbnails</strong> load from YouTube's image servers, which see your IP address the way any
          website you load an image from does. They don't set cookies.
        </li>
        <li>
          <strong>The video player</strong> loads only when you press play on a video inside LearnOpto. It uses YouTube's
          privacy-enhanced mode (<code>youtube-nocookie.com</code>); once a video plays, YouTube may store data in your
          browser under its own <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">privacy policy</a>.
          Prefer not to? Use "Open" to watch on YouTube instead, or don't press play.
        </li>
        <li>
          <strong>Your profile picture</strong> loads from Google or GitHub.
        </li>
      </ul>
    ),
  },
  {
    id: "no-banner",
    title: "Why there's no cookie banner",
    body: (
      <p>
        We only use storage that's strictly necessary for the service you asked for, and no analytics or advertising
        cookies, so the law doesn't require asking first. If we ever add anything optional, we'll ask before it's set.
      </p>
    ),
  },
  {
    id: "control",
    title: "Controlling cookies",
    body: (
      <p>
        You can see and delete cookies in your browser's settings. Deleting or blocking <code>token</code> signs you out,
        and blocking <code>oauth_state</code> stops sign-in from working. Questions:{" "}
        <a href={`mailto:${SITE.privacyEmail}`}>{SITE.privacyEmail}</a>.
      </p>
    ),
  },
];

export default function CookiePolicy() {
  return (
    <LegalPage
      title="Cookie Policy"
      seoTitle="Cookie Policy — LearnOpto"
      description="Every cookie and browser storage item LearnOpto uses: two essential sign-in cookies, no analytics, no advertising."
      path="/cookies"
      summary={[
        "Two cookies, both needed to sign you in safely. No analytics, advertising or tracking cookies.",
        "Your theme and a pending search are remembered in your browser and never sent to us.",
        "YouTube's player loads only when you press play on a video.",
      ]}
      sections={sections}
    />
  );
}
