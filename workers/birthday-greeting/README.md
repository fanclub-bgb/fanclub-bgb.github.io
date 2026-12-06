# Birthday greetings

This Cloudflare Worker reads the public member list, checks birthdays against the current date in `Europe/Berlin`, and asks the OpenAI API for an individual German greeting for each birthday. Only the member's name and, when present, function are sent; members without a function are not given one in the greeting. Birth dates, entry dates, and member IDs are not sent to OpenAI. The response is cached per day, requests are limited to 60 per IP per minute, and only the configured site origins are allowed.

## Deploy

1. Install or use Wrangler and log in to the Cloudflare account:

   ```powershell
   npx wrangler login
   npx wrangler secret put OPENAI_API_KEY --config workers\birthday-greeting\wrangler.toml
   ```

   Enter the existing OpenAI API key when prompted. Worker secrets are configured per Worker, so the key used by the match-forecast Worker must also be set for this Worker.

2. Deploy the Worker:

   ```powershell
   npx wrangler deploy --config workers\birthday-greeting\wrangler.toml
   ```

   Wrangler prints the Worker URL. The birthday endpoint is that URL followed by `/api/birthday`.

3. In the GitHub repository settings, add the Actions **repository variable** `BIRTHDAY_GREETING_URL` with the complete HTTPS endpoint, for example `https://bgb-birthday-greeting.<workers-subdomain>.workers.dev/api/birthday`.

4. Push or manually run the GitHub Pages workflow to rebuild the site with the endpoint configured.

The Worker allows the production site and `http://localhost:4321` by default. Change `ALLOWED_ORIGINS` if the site is hosted at a different origin. If rate-limit namespace ID `725002` is already used by another Worker in the Cloudflare account, change it to a unique numeric ID before deploying.
