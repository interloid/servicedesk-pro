import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage, LegalSection } from "@/components/marketing/legal-page";
import { getCachedPlatformSettings } from "@/features/platform-admin/services/platform-settings.service";
import { APP_ROUTES } from "@/lib/routes";

/*
 * Plain-English privacy notice. Every claim here is checked against the code:
 *   - Sentry: src/config/sentry.ts turns off user info, cookies, headers,
 *     bodies and query strings; src/instrumentation-client.ts samples 10% of
 *     page loads for performance traces.
 *   - AI: src/features/chatbot (portal chat, agent assist). The provider is
 *     CHATBOT_PROVIDER: Anthropic by default, Groq when configured.
 *   - Email: supabase/functions/_shared/gmail.ts (the Gmail API).
 *   - Cookies: the Supabase session cookies, sd-remember, sd_tenant and the
 *     sidebar state. No analytics or advertising scripts are loaded.
 * When any of those change, change this page and its date with them.
 */

const UPDATED = "December 16, 2026";
const DESCRIPTION =
  "What the help desk collects, which services process it (hosting, error reporting, the AI provider and email), the cookies it sets, and how to reach us.";

export async function generateMetadata(): Promise<Metadata> {
  const { platformName } = await getCachedPlatformSettings();

  return {
    title: "Privacy notice",
    description: DESCRIPTION,
    alternates: { canonical: APP_ROUTES.PRIVACY },
    robots: { index: true, follow: true },
    openGraph: {
      type: "article",
      url: APP_ROUTES.PRIVACY,
      siteName: platformName,
      title: `Privacy notice | ${platformName}`,
      description: DESCRIPTION,
    },
  };
}

export default async function PrivacyPage() {
  const { platformName, supportEmail } = await getCachedPlatformSettings();
  const contact = supportEmail ? (
    <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
  ) : (
    "the support address shown in the footer"
  );

  return (
    <LegalPage
      title="Privacy notice"
      updated={UPDATED}
      supportEmail={supportEmail}
    >
      <LegalSection id="who" heading="Who we are">
        <p>
          {platformName} (&ldquo;we&rdquo;) runs this help desk service: the
          staff app, the customer portal and this website. Questions about this
          notice go to {contact}.
        </p>
        <p>
          A workspace belongs to the business that set it up. That business
          decides what goes into its tickets and portal, and we hold that data
          on its behalf. If you are a customer of one of those businesses,
          contact them first about the requests you sent them; we will help them
          answer you.
        </p>
      </LegalSection>

      <LegalSection id="collect" heading="What we collect">
        <ul>
          <li>
            <strong>Account details:</strong> your name, email address, role
            and, if you add one, a profile photo. Passwords are handled by our
            sign-in provider and stored only as a secure hash; we never see
            them.
          </li>
          <li>
            <strong>Workspace content:</strong> tickets, replies, internal
            notes, attachments, customer records and settings that you or your
            team enter.
          </li>
          <li>
            <strong>Billing records:</strong> your plan, invoices and payment
            status. Card and bank details are entered on PayPal and never reach
            us.
          </li>
          <li>
            <strong>Activity and technical records:</strong> an audit log of
            changes made in a workspace, and server logs that include IP
            addresses, kept for security and troubleshooting.
          </li>
        </ul>
        <p>
          We use this to run the service, keep it secure, bill for it and answer
          support requests. We do not sell it, and we do not use it for
          advertising.
        </p>
      </LegalSection>

      <LegalSection id="processors" heading="Services that process data for us">
        <ul>
          <li>
            <strong>Hosting and database:</strong> the app runs on Vercel, and
            its database, file storage and sign-in run on Supabase.
          </li>
          <li>
            <strong>Error reporting (Sentry):</strong> when something breaks,
            the error message and the code location are sent to Sentry, along
            with timing data for a sample of page loads. We have turned off the
            collection of user details, cookies, request headers, request bodies
            and URL query strings, so ticket text and sign-in tokens are not
            sent.
          </li>
          <li>
            <strong>AI provider:</strong> the portal&apos;s AI assistant, and
            the AI tools for staff (thread summaries, suggested replies and
            ticket triage), send the relevant text to an AI provider to produce
            an answer: Anthropic by default, or Groq if the service is
            configured to use it. For the portal assistant, that is what you
            type and the details of your own requests that it looks up. For the
            staff tools, it is the ticket&apos;s messages. We do not use this
            text to train AI models.
          </li>
          <li>
            <strong>Email:</strong> invitations, password resets, ticket
            notifications and billing emails are sent through Google&apos;s
            Gmail service, so the recipient&apos;s address and the message pass
            through Google.
          </li>
          <li>
            <strong>Payments:</strong> PayPal processes subscription payments
            and refunds.
          </li>
        </ul>
        <p>
          Some of these providers are based in the United States, so your data
          may be processed there.
        </p>
      </LegalSection>

      <LegalSection id="cookies" heading="Cookies">
        <p>
          We set only the cookies the service needs to work: sign-in cookies
          that keep you signed in, a cookie that remembers whether you chose to
          stay signed in, one that remembers which workspace you last used, and
          one that remembers whether the staff sidebar is open.
        </p>
        <p>
          There are no analytics, tracking or advertising cookies, and no
          third-party analytics scripts.
        </p>
      </LegalSection>

      <LegalSection id="retention" heading="How long we keep it">
        <p>
          Workspace content is kept while the workspace exists. A closed
          workspace is switched off but its content is kept, so it can be
          restored; the business that owns it can ask us to delete it for good.
          Billing records are kept as long as tax and accounting rules require.
          Error reports are deleted by Sentry under its own retention period.
        </p>
      </LegalSection>

      <LegalSection id="rights" heading="Your rights">
        <p>
          Depending on where you live, you can ask to see, correct, export or
          delete your personal data, or object to how it is used. Email{" "}
          {contact} and we will reply within 30 days. If you are a customer of a
          business that uses this service, we may pass your request to that
          business. You can also complain to your local data protection
          authority.
        </p>
      </LegalSection>

      <LegalSection id="changes" heading="Changes to this notice">
        <p>
          When this notice changes, the date at the top changes with it. Read it
          together with our <Link href={APP_ROUTES.TERMS}>terms of use</Link>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
