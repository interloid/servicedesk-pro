import type { Metadata } from "next";

import { PaymentSuccess } from "@/features/billing/components/payment-success";
import { isDemoMode } from "@/lib/demo-mode";

export const metadata: Metadata = {
  title: "Payment confirmation",
  robots: { index: false, follow: false },
};

export default function PaymentSuccessPage() {
  return <PaymentSuccess demoMode={isDemoMode()} />;
}
