import React from "react";

type PublicLegalViewProps = { page: "privacy" | "terms" };

export default function PublicLegalView({ page }: PublicLegalViewProps) {
  const isPrivacy = page === "privacy";
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 px-5 py-12">
      <article className="max-w-3xl mx-auto space-y-6 leading-relaxed">
        <a href="/" className="text-emerald-400 hover:underline">← MissedRevenue.org</a>
        <h1 className="text-3xl font-bold">{isPrivacy ? "Privacy Notice" : "Terms of Use"}</h1>
        <p className="text-sm text-slate-400">Effective date: December 4, 2026</p>
        {isPrivacy ? (
          <>
            <p>This notice describes how MissedRevenue.org and its Opportunity Radar service handle information. Dashboard features and connected providers may change; the operator should keep this notice aligned with the services and settings actually in use.</p>
            <h2 className="text-xl font-semibold">Information collected</h2>
            <p>If you submit a request, we collect the business and contact details you provide, your selected industry and deal-value range (if provided), the problem description, and optional notes. The public site records the page path and referring-page host for visit analytics. The hosting provider may process technical request data such as IP address and server logs.</p>
            <h2 className="text-xl font-semibold">How information is used and shared</h2>
            <p>Request details are used to review and respond to your inquiry and may be stored in the application’s opportunity database and internal task/memory records. If configured, a new-request alert may be sent to the operator through Telegram. Dashboard users may submit messages, attachments, screen content, configured public-source text, and prospect details to enabled AI providers such as Google Gemini, OpenAI, or an Ollama-compatible model endpoint for analysis and drafting. During an active voice session, microphone audio is streamed to Deepgram for live processing; this application does not intentionally save a microphone recording. Campaign image or video prompts may be sent to Runway when that feature is used. Firebase may support sign-in, and Google Places, Supabase, Gmail, Mailgun, n8n, and Telegram may process data when their related dashboard features are used. Cloudflare, Render, and other hosting providers may process request metadata, stored records, and application logs. Providers handle data under their own terms and privacy notices.</p>
            <p>Google Places search results are displayed temporarily in the session and are not intentionally scored, enriched, or stored in the CRM by this application. Please follow Google’s attribution and use requirements when viewing those results.</p>
            <h2 className="text-xl font-semibold">Marketing email preferences</h2>
            <p>Commercial email sent through the dashboard includes the sender’s business identity, postal address, and an opt-out instruction. Opt-out requests received through the configured inbound email workflow are added to a suppression list so the address is blocked from later commercial outreach. You can also contact the operator using the address below.</p>
            <h2 className="text-xl font-semibold">Retention and choices</h2>
            <p>The application does not currently enforce an automatic retention period for inquiry records or PAC conversation history; records may remain in the configured data store and its backups until deleted. Email opt-out records are retained in a suppression list to prevent future commercial email to those addresses. You may ask the operator to correct or delete your inquiry by emailing <a className="text-emerald-400 underline" href="mailto:katyc@krechet.academy">katyc@krechet.academy</a>. The operator will review requests subject to applicable recordkeeping requirements.</p>
            <h2 className="text-xl font-semibold">Security and contact</h2>
            <p>Reasonable technical measures are used, but no internet transmission or storage system can be guaranteed absolutely secure. Do not submit passwords, payment-card details, health information, or other sensitive personal information through the public form. Privacy questions: <a className="text-emerald-400 underline" href="mailto:katyc@krechet.academy">katyc@krechet.academy</a>.</p>
          </>
        ) : (
          <>
            <p>By using MissedRevenue.org or Opportunity Radar, you agree to these terms. If you do not agree, do not use the service.</p>
            <h2 className="text-xl font-semibold">Estimates and AI output</h2>
            <p>The calculator provides illustrative estimates based only on assumptions and values selected by the visitor. It does not measure actual losses, establish that any inquiry was missed, predict recovered revenue, or provide financial advice. AI-generated summaries, lead scores, classifications, recommendations, and drafts can be incomplete or inaccurate; verify source material and facts before relying on them or contacting anyone.</p>
            <h2 className="text-xl font-semibold">Acceptable use and third-party services</h2>
            <p>You are responsible for using the service lawfully and respecting third-party terms, privacy rights, intellectual-property rights, and platform rules. Do not use it to send unlawful, deceptive, harassing, or unsolicited bulk communications. The app may prepare drafts and discovery suggestions; it does not automatically publish social posts. Review each source, recipient, message, and community rule before acting. Third-party services, integrations, and source data are subject to their providers’ terms and availability.</p>
            <h2 className="text-xl font-semibold">Availability and limitations</h2>
            <p>The service and its outputs are provided “as is” and may change, be unavailable, or contain errors. No particular business result, lead volume, revenue recovery, or system uptime is guaranteed. To the extent permitted by law, the operator disclaims implied warranties and liability for indirect or consequential loss. Nothing in these terms limits rights that cannot legally be limited.</p>
            <h2 className="text-xl font-semibold">Contact</h2>
            <p>Questions about these terms: <a className="text-emerald-400 underline" href="mailto:katyc@krechet.academy">katyc@krechet.academy</a>.</p>
          </>
        )}
      </article>
    </main>
  );
}
