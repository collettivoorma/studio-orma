# Studio Orma / Dispatch

## One-time launch setup (Brevo + Cloudflare)

1. Create or sign into the Studio Orma Brevo account. Set up a verified **Studio Orma** sender and authenticate the sending domain if available. The website collects addresses only after this setup; no monthly campaign is automatically sent.
2. In Brevo, make a dedicated contacts list called **Studio Orma — Dispatch**. Note its numeric list ID.
3. Create and activate a Brevo transactional email template for double opt-in. Import the HTML in [confirmation-template.html](confirmation-template.html), subject **Conferma la tua iscrizione — Studio Orma**. The API-specific confirmation link is `{{ params.DOIurl }}` (see [Brevo's DOI endpoint](https://developers.brevo.com/reference/create-doi-contact)); do not replace it with a normal URL. Note the numeric template ID.
4. Review the [newsletter privacy notice](https://studioorma.it/newsletter/privacy/) against Studio Orma's actual arrangements (including the Brevo DPA, retention, sender identity and transfers) before activating collection. The notice is a starting point, not a legal compliance certification. Disable individual tracking on marketing campaigns if it has not been separately authorized.
5. In Brevo create a dedicated API key with only the permissions needed for contact lookup and DOI subscription. Keep it private.
6. In Cloudflare go to **Workers & Pages → studio-orma → Settings → Variables and Secrets**. Add the following as **Secrets**, then deploy:
   - `BREVO_API_KEY`: the API key (do not put it in GitHub or chat).
   - `BREVO_LIST_ID`: numeric ID of the Dispatch list.
   - `BREVO_DOI_TEMPLATE_ID`: numeric ID of the active confirmation template.

   The Worker already contains the `NEWSLETTER_RATE_LIMITER` binding; it limits repeated requests per IP and email. If a namespace ID conflict arises in the Cloudflare account, change the ID to an unused positive integer in `wrangler.jsonc`. Do not add a duplicate binding.
7. Test using an address that you control, not a real subscriber. Check both signup locations, that an address is not added as a newsletter subscriber before confirmation, receipt of the confirmation email, its link and redirect, and that the confirmed contact is present in the Dispatch list. Test unsubscribe during the first draft campaign. The public form remains closed until the settings are present; the mocked tests do not prove actual email delivery.

## Monthly issue workflow

- Open [dispatch-template.html](dispatch-template.html). Replace every bracketed editorial placeholder with that month's material; uncomment the optional image tags if images are supplied and use absolute HTTPS URLs, clear alt text and credits.
- Update the links to the specific event, interview and article pages.
- In Brevo create a draft email campaign using the HTML editor. Import the completed template; set the subject, preview text and sender. Brevo substitutes `{{ mirror }}` and `{{ unsubscribe }}` in the campaign email.
- Choose only the confirmed Dispatch list. Preview on desktop/mobile and send a test to an address you control. Verify that every link works and test the unsubscribe mechanism.
- Approve and schedule/send the campaign after editorial review. No campaign is sent by this repository.

## Tests

`node --test tests/newsletter.test.mjs` (uses mocked Brevo responses, no messages are sent).
