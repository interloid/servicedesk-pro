import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage, LegalSection } from "@/components/marketing/legal-page";
import { getCachedPlatformSettings } from "@/features/platform-admin/services/platform-settings.service";
import { APP_ROUTES } from "@/lib/routes";

/* Plain-English terms of use. When they change, change UPDATED with them. */

const UPDATED = "December 16, 2026";
const DESCRIPTION =
  "The terms for using the help desk: accounts, acceptable use, your content, plans and billing, the AI assistant, and the limits of our liability.";

export async function generateMetadata(): Promise<Metadata> {
  const { platformName } = await getCachedPlatformSettings();

  return {
    title: "Terms of use",
    description: DESCRIPTION,
    alternates: { canonical: APP_ROUTES.TERMS },
    robots: { index: true, follow: true },
    openGraph: {
      type: "article",
      url: APP_ROUTES.TERMS,
      siteName: platformName,
      title: `Terms of use | ${platformName}`,
      description: DESCRIPTION,
    },
  };
}

export default async function TermsPage() {
  const { platformName, supportEmail } = await getCachedPlatformSettings();
  const contact = supportEmail ? (
    <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
  ) : (
    "the support address shown in the footer"
  );

  return (
    <LegalPage
      title="Terms of use"
      updated={UPDATED}
      supportEmail={supportEmail}
    >
      <LegalSection id="agreement" heading="These terms">
        <p>
          These terms cover your use of {platformName} (&ldquo;the
          service&rdquo;): the staff app, the customer portal and this website.
          By creating a workspace, accepting an invitation or using a customer
          portal, you agree to them. If you set up a workspace for a business,
          you agree on its behalf and confirm you may do so.
        </p>
      </LegalSection>

      <LegalSection id="accounts" heading="Your account">
        <ul>
          <li>Give accurate details and keep them up to date.</li>
          <li>
            Keep your password private. You are responsible for what happens
            under your account, and should tell us at once if you think someone
            else has used it.
          </li>
          <li>
            Workspace admins decide who joins their workspace and what each
            person can do there.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="use" heading="Acceptable use">
        <p>Don&apos;t use the service to:</p>
        <ul>
          <li>break the law or infringe anyone else&apos;s rights;</li>
          <li>send spam, malware or harmful content;</li>
          <li>
            try to reach another workspace&apos;s data, get around usage limits,
            or disrupt the service;
          </li>
          <li>
            store payment card numbers, health records or other special
            categories of data the service is not designed for.
          </li>
        </ul>
        <p>
          We may suspend a workspace or account that breaks these rules. We will
          tell you why, unless the law or a security risk prevents it.
        </p>
      </LegalSection>

      <LegalSection id="content" heading="Your content">
        <p>
          You keep ownership of everything you put into the service. You give us
          permission to store, process and display it only as needed to run the
          service for you. How we handle personal data is set out in our{" "}
          <Link href={APP_ROUTES.PRIVACY}>privacy notice</Link>.
        </p>
      </LegalSection>

      <LegalSection id="ai" heading="The AI assistant">
        <p>
          Some features use AI to answer customers in the portal, summarize
          tickets, suggest replies and triage new requests. AI can make
          mistakes: check important details before relying on them. The portal
          assistant can&apos;t create a request without your confirmation, and
          staff review a suggested reply before it is sent.
        </p>
      </LegalSection>

      <LegalSection id="billing" heading="Plans and billing">
        <p>
          The Free plan has no time limit. Paid plans are billed monthly or
          yearly in advance through PayPal, and renew until canceled. You can
          change or cancel your plan from the billing page in your workspace; a
          canceled plan stays active until the end of the period you paid for.
          Prices and plan limits are shown on the pricing section of this
          website and may change, with notice before your next renewal.
        </p>
      </LegalSection>

      <LegalSection id="availability" heading="Availability and changes">
        <p>
          We work to keep the service running and your data safe, but we
          can&apos;t promise it will always be available or free of errors. We
          may change or remove features, and will give notice of changes that
          significantly affect paid plans.
        </p>
      </LegalSection>

      <LegalSection id="liability" heading="Liability">
        <p>
          The service is provided &ldquo;as is&rdquo;. As far as the law allows,
          we are not liable for indirect or consequential losses, such as lost
          profits or lost data, and our total liability to you is limited to
          what you paid us in the 12 months before the claim. Nothing in these
          terms limits liability that cannot be limited by law.
        </p>
      </LegalSection>

      <LegalSection id="ending" heading="Ending your use">
        <p>
          You can stop using the service at any time. A workspace admin can ask
          us to close the workspace and delete its content by emailing {contact}
          .
        </p>
      </LegalSection>

      <LegalSection id="contact" heading="Changes and contact">
        <p>
          When these terms change, the date at the top changes with it, and we
          will tell workspace admins about significant changes. Questions go to{" "}
          {contact}.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
